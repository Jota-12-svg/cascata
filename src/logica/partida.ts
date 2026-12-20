/**
 * A partida do Cascata: o estado completo do jogo e as regras que o fazem andar.
 *
 * Código puro, sem DOM. O laço do navegador (src/main.ts) só faz três coisas com ela:
 * `aplicar(comando)` quando o jogador age, `avancar(ms)` a cada quadro e `estado()` para
 * desenhar. Os testes e o módulo de lógica do README usam exatamente a mesma interface.
 *
 * Fases:
 * - `caindo`: há uma peça em jogo, que o jogador controla e a gravidade puxa.
 * - `corrente`: a peça assentou e houve limpeza. A partida percorre os passos da corrente
 *   (limpezas e quedas da cascata) no ritmo de `msPorPassoCorrente`, e só no fim surge a
 *   próxima peça. Com `msPorPassoCorrente = 0` (o padrão), tudo se resolve no ato de assentar.
 * - `fim`: a peça nova não coube onde surge.
 */
import { celulasDaPeca, posicaoDeSurgimento } from './formas';
import { cabe, copiarPoco, maiorIdDePeca, pocoDeEntrada, pocoVazio, type PocoInicial } from './poco';
import {
  descreverPasso,
  duracaoDoPasso,
  nivelPorLinhas,
  resolverCorrente,
  type Elo,
  type EstadoCorrente,
  type ResultadoCorrente,
  type TemposCorrente,
} from './cascata';
import { girarComEmpurrao, type Sentido } from './rotacao';
import { Sorteio } from './sorteio';
import type { Forma, PecaEmJogo, Poco, Posicao } from './tipos';

export type { Elo, EstadoCorrente, PassoCorrente, ResultadoCorrente, TemposCorrente } from './cascata';

export type Comando =
  | 'esquerda'
  | 'direita'
  | 'girarHorario'
  | 'girarAntiHorario'
  | 'acelerar'
  | 'quedaInstantanea'
  | 'guardar';

export type Fase = 'caindo' | 'corrente' | 'fim';

/** Eventos que a partida emite para o som, o desenho e as telas (ver `eventos()`). */
export type Evento =
  | { tipo: 'surgiu'; forma: Forma }
  | { tipo: 'moveu'; direcao: -1 | 1 }
  | { tipo: 'girou'; sentido: 1 | -1 }
  /** A peça em jogo foi para a reserva (`forma`); em seguida vem um 'surgiu' com a que entrou. */
  | { tipo: 'guardou'; forma: Forma }
  /** Queda instantânea de `linhas` linhas; em seguida vem o 'assentou'. */
  | { tipo: 'quedaInstantanea'; linhas: number }
  | { tipo: 'assentou'; celulas: Posicao[] }
  | { tipo: 'limpeza'; elo: number; multiplicador: number; linhas: number; linhasLimpas: number[]; pontos: number }
  /** `caindo`: células que desceram 1 linha neste passo, na posição de antes dele. */
  | { tipo: 'queda'; elo: number; caindo: Posicao[] }
  | { tipo: 'correnteTerminou'; elos: Elo[] }
  | { tipo: 'fim'; pontos: number };

export interface OpcoesPartida {
  /** Semente do sorteio (a mesma semente repete a mesma sequência de peças). */
  semente?: number;
  /** Peças que saem primeiro, nesta ordem. Depois delas o sorteio segue em rodadas de 7. */
  sequencia?: readonly Forma[];
  /** Poço inicial: 20×10 de `{ forma, peca } | null`, ou linhas de texto (ver `pocoDeTexto`). */
  poco?: PocoInicial;
  /**
   * Duração de cada passo da corrente, em ms: um número para todos os passos, ou
   * `{ limpeza, queda }` (o jogo na tela usa `TEMPOS_CORRENTE_TELA` de cascata.ts).
   * 0 = instantâneo (padrão): a corrente inteira se resolve no ato de assentar.
   */
  msPorPassoCorrente?: number | TemposCorrente;
}

/** Peça em jogo como aparece no estado: com as células já em coordenadas do poço. */
export interface PecaNoEstado extends PecaEmJogo {
  celulas: Posicao[];
}

/** O estado completo da partida, em objetos novos (pode guardar e comparar à vontade). */
export interface EstadoPartida {
  /** O poço, com a origem (peça) de cada bloco. Durante a corrente, é o poço do passo atual. */
  poco: Poco;
  peca: PecaNoEstado | null;
  /** Células onde a peça em jogo assentaria numa queda instantânea. */
  sombra: Posicao[] | null;
  /** As 3 próximas peças, na ordem em que vão entrar. */
  proximas: Forma[];
  reserva: Forma | null;
  podeGuardar: boolean;
  pontos: number;
  nivel: number;
  linhas: number;
  /** Elos da corrente provocada pela última peça assentada (vazio se ela não limpou nada). */
  ultimaCorrente: Elo[];
  /**
   * Na fase 'corrente', o passo que está acontecendo agora (para o desenho animar) e o seu
   * progresso de 0 a 1. Fora dela, null.
   */
  corrente: EstadoCorrente | null;
  fase: Fase;
  fim: boolean;
}

/** Intervalo da gravidade no nível k, em ms: max(50, 1000 × 0,85^(k−1)). */
export function intervaloGravidade(nivel: number): number {
  return Math.max(50, 1000 * Math.pow(0.85, nivel - 1));
}

/** Tempo que a peça encostada fica sem cair antes de assentar, em ms. */
export const TEMPO_ASSENTAR = 500;
/** Quantas vezes por peça um movimento ou rotação bem-sucedido reinicia a contagem de assentar. */
export const MAX_REINICIOS_ASSENTAR = 15;

const MAX_EVENTOS = 500;
const QUANTAS_PROXIMAS = 3;

export class Partida {
  private poco: Poco;
  private peca: PecaEmJogo | null = null;
  private readonly sorteio: Sorteio;
  private proximoId: number;
  private reserva: Forma | null = null;
  private podeGuardar = true;
  private pontos = 0;
  private nivel = 1;
  private linhas = 0;
  private ultimaCorrente: Elo[] = [];
  private fase: Fase = 'caindo';
  private readonly temposCorrente: TemposCorrente;

  private acumGravidade = 0;
  /** Tempo que a peça em jogo está encostada sem cair (assenta ao chegar a TEMPO_ASSENTAR). */
  private acumAssentar = 0;
  /** Reinícios da contagem de assentar já usados pela peça em jogo (até MAX_REINICIOS_ASSENTAR). */
  private reinicios = 0;
  /** Linha mais baixa que um bloco da peça em jogo já alcançou. */
  private linhaMaisBaixa = 0;
  private acumCorrente = 0;
  private corrente: ResultadoCorrente | null = null;
  private indicePasso = 0;
  private fila: Evento[] = [];

  constructor(opcoes: OpcoesPartida = {}) {
    this.poco = opcoes.poco ? pocoDeEntrada(opcoes.poco) : pocoVazio();
    this.sorteio = new Sorteio({ semente: opcoes.semente, sequencia: opcoes.sequencia });
    this.proximoId = maiorIdDePeca(this.poco) + 1;
    const ms = opcoes.msPorPassoCorrente ?? 0;
    this.temposCorrente = typeof ms === 'number' ? { limpeza: ms, queda: ms } : { ...ms };
    this.surgir(this.sorteio.proxima());
  }

  /** Aplica um comando do jogador. Retorna verdadeiro se ele teve efeito. */
  aplicar(comando: Comando): boolean {
    if (this.fase !== 'caindo' || !this.peca) return false;
    switch (comando) {
      case 'esquerda':
        return this.mover(-1);
      case 'direita':
        return this.mover(1);
      case 'girarHorario':
        return this.girar('horario');
      case 'girarAntiHorario':
        return this.girar('antiHorario');
      case 'acelerar':
        return this.acelerar();
      case 'quedaInstantanea':
        return this.quedaInstantanea();
      case 'guardar':
        return this.guardar();
      default:
        return false;
    }
  }

  /** Avança o tempo da partida em `ms` milissegundos. */
  avancar(ms: number): void {
    if (!Number.isFinite(ms) || ms <= 0) return;
    let resto = ms;
    let guarda = 0;
    while (resto > 0 && this.fase !== 'fim' && guarda++ < 100_000) {
      if (this.fase === 'caindo') {
        resto = this.avancarCaindo(resto);
      } else {
        const falta = this.duracaoDoPassoAtual() - this.acumCorrente;
        if (resto < falta) {
          this.acumCorrente += resto;
          resto = 0;
        } else {
          resto -= falta;
          this.acumCorrente = 0;
          this.avancarPassoCorrente();
        }
      }
    }
  }

  /** O estado completo, em objetos novos. */
  estado(): EstadoPartida {
    const peca = this.peca ? { ...this.peca, celulas: celulasDaPeca(this.peca) } : null;
    return {
      poco: copiarPoco(this.poco),
      peca,
      sombra: this.peca ? this.sombra(this.peca) : null,
      proximas: this.sorteio.espiar(QUANTAS_PROXIMAS),
      reserva: this.reserva,
      podeGuardar: this.podeGuardar,
      pontos: this.pontos,
      nivel: this.nivel,
      linhas: this.linhas,
      ultimaCorrente: this.ultimaCorrente.map((e) => ({ ...e })),
      corrente: this.estadoDaCorrente(),
      fase: this.fase,
      fim: this.fase === 'fim',
    };
  }

  /** Esvazia e devolve a fila de eventos desde a última chamada (no máximo os 500 mais recentes). */
  eventos(): Evento[] {
    const saida = this.fila;
    this.fila = [];
    return saida;
  }

  // ---------------------------------------------------------------- internos

  private emitir(evento: Evento): void {
    this.fila.push(evento);
    if (this.fila.length > MAX_EVENTOS) this.fila.splice(0, this.fila.length - MAX_EVENTOS);
  }

  private cabePeca(peca: PecaEmJogo): boolean {
    return cabe(this.poco, celulasDaPeca(peca));
  }

  private surgir(forma: Forma): void {
    const pos = posicaoDeSurgimento(forma);
    const peca: PecaEmJogo = { forma, ...pos, id: this.proximoId++ };
    this.acumGravidade = 0;
    this.acumAssentar = 0;
    this.reinicios = 0;
    this.linhaMaisBaixa = peca.linha;
    if (!this.cabePeca(peca)) {
      this.peca = null;
      this.fase = 'fim';
      this.emitir({ tipo: 'fim', pontos: this.pontos });
      return;
    }
    this.peca = peca;
    this.fase = 'caindo';
    this.emitir({ tipo: 'surgiu', forma });
  }

  // ------------------------------------------------ controle da peça (issue #2)

  /**
   * Avança o tempo com a peça em jogo e devolve a parte de `ms` que sobrou (se ela assentar no
   * meio do caminho, o resto vale para o que vem depois: a corrente ou a próxima peça).
   *
   * Solta, a peça desce 1 linha a cada `intervaloGravidade(nível)`. Encostada, ela assenta
   * depois de TEMPO_ASSENTAR sem cair. A gravidade segue no seu ritmo enquanto a peça está
   * encostada, então, se ela sair de uma beirada, cai no tique seguinte, como se não tivesse parado.
   */
  private avancarCaindo(ms: number): number {
    const intervalo = intervaloGravidade(this.nivel);
    if (this.encostada()) {
      const falta = TEMPO_ASSENTAR - this.acumAssentar;
      if (ms < falta) {
        this.acumAssentar += ms;
        this.acumGravidade = (this.acumGravidade + ms) % intervalo;
        return 0;
      }
      this.acumGravidade = (this.acumGravidade + falta) % intervalo;
      this.assentar();
      return ms - falta;
    }
    const falta = Math.max(0, intervalo - this.acumGravidade);
    if (ms < falta) {
      this.acumGravidade += ms;
      return 0;
    }
    this.acumGravidade = 0;
    this.descer();
    return ms - falta;
  }

  /** Verdadeiro se a peça em jogo não pode descer (está encostada no fundo ou num bloco). */
  private encostada(): boolean {
    return this.peca !== null && !this.cabePeca({ ...this.peca, linha: this.peca.linha + 1 });
  }

  /**
   * Desce a peça 1 linha (quem chama já sabe que cabe). Ao chegar mais baixo do que já
   * esteve, ela "caiu" e a contagem de assentar recomeça. Voltar a uma linha por onde já passou
   * (depois de um empurrão para cima) não recomeça a contagem, senão a peça nunca assentaria.
   */
  private descer(): void {
    if (!this.peca) return;
    this.peca = { ...this.peca, linha: this.peca.linha + 1 };
    if (this.peca.linha > this.linhaMaisBaixa) {
      this.linhaMaisBaixa = this.peca.linha;
      this.acumAssentar = 0;
    }
  }

  /**
   * Põe a peça em `nova` depois de um movimento ou rotação bem-sucedido. Se ela estava
   * encostada (a contagem de assentar corria), a contagem recomeça, no máximo
   * MAX_REINICIOS_ASSENTAR vezes por peça. Depois disso, não recomeça mais.
   */
  private reposicionar(nova: PecaEmJogo): void {
    if (this.encostada() && this.reinicios < MAX_REINICIOS_ASSENTAR) {
      this.reinicios++;
      this.acumAssentar = 0;
    }
    this.peca = nova;
  }

  private mover(direcao: -1 | 1): boolean {
    if (!this.peca) return false;
    const movida = { ...this.peca, coluna: this.peca.coluna + direcao };
    if (!this.cabePeca(movida)) return false;
    this.reposicionar(movida);
    this.emitir({ tipo: 'moveu', direcao });
    return true;
  }

  /** Gira com empurrão na parede (ver rotacao.ts). Falha só se nenhuma posição servir. */
  private girar(sentido: Sentido): boolean {
    if (!this.peca) return false;
    const girada = girarComEmpurrao(this.peca, sentido, (p) => this.cabePeca(p));
    if (!girada) return false;
    this.reposicionar(girada);
    this.emitir({ tipo: 'girou', sentido: sentido === 'horario' ? 1 : -1 });
    return true;
  }

  /** Queda acelerada: desce 1 linha e dá +1 ponto, sem multiplicar pelo nível. Encostada, não faz nada. */
  private acelerar(): boolean {
    if (!this.peca || this.encostada()) return false;
    this.descer();
    this.acumGravidade = 0;
    this.pontos += 1;
    return true;
  }

  /** Queda instantânea: vai até a sombra, dá +2 por linha descida (sem nível) e assenta na hora. */
  private quedaInstantanea(): boolean {
    if (!this.peca) return false;
    const destino = this.posicaoDeQueda(this.peca);
    const linhas = destino.linha - this.peca.linha;
    this.peca = destino;
    this.pontos += 2 * linhas;
    this.emitir({ tipo: 'quedaInstantanea', linhas });
    this.assentar();
    return true;
  }

  /**
   * Reserva: na primeira vez guarda a peça em jogo e puxa a próxima; depois troca a peça em
   * jogo pela guardada, que entra no topo como peça nova. Vale uma vez por peça e volta a
   * valer quando uma peça assenta. Só tira peça do sorteio na primeira vez, e na ordem dele.
   */
  private guardar(): boolean {
    if (!this.peca || !this.podeGuardar) return false;
    const guardada = this.reserva;
    const forma = this.peca.forma;
    this.reserva = forma;
    this.podeGuardar = false;
    this.peca = null;
    this.emitir({ tipo: 'guardou', forma });
    this.surgir(guardada ?? this.sorteio.proxima());
    return true;
  }

  /** Onde a peça pararia caindo direto: o destino da queda instantânea e a sombra. */
  private posicaoDeQueda(peca: PecaEmJogo): PecaEmJogo {
    let atual = peca;
    for (;;) {
      const abaixo = { ...atual, linha: atual.linha + 1 };
      if (!this.cabePeca(abaixo)) return atual;
      atual = abaixo;
    }
  }

  private sombra(peca: PecaEmJogo): Posicao[] {
    return celulasDaPeca(this.posicaoDeQueda(peca));
  }

  private assentar(): void {
    if (!this.peca) return;
    const peca = this.peca;
    const celulas = celulasDaPeca(peca);
    for (const [l, c] of celulas) this.poco[l][c] = { forma: peca.forma, peca: peca.id };
    this.peca = null;
    this.podeGuardar = true;
    this.emitir({ tipo: 'assentou', celulas });

    // A corrente inteira usa o nível deste instante; o nível novo só vale quando ela termina.
    const resultado = resolverCorrente(this.poco, this.nivel);
    this.ultimaCorrente = [];
    if (resultado.passos.length === 0) {
      this.surgir(this.sorteio.proxima());
      return;
    }
    this.corrente = resultado;
    this.indicePasso = 0;
    this.acumCorrente = 0;
    this.fase = 'corrente';
    // Passos de duração zero acontecem já; com tudo zerado, a corrente termina aqui mesmo.
    while (this.fase === 'corrente' && this.duracaoDoPassoAtual() === 0) this.avancarPassoCorrente();
  }

  private duracaoDoPassoAtual(): number {
    const passo = this.corrente?.passos[this.indicePasso];
    return passo ? duracaoDoPasso(passo, this.temposCorrente) : 0;
  }

  private estadoDaCorrente(): EstadoCorrente | null {
    const passo = this.corrente?.passos[this.indicePasso];
    if (this.fase !== 'corrente' || !this.corrente || !passo) return null;
    const duracao = this.duracaoDoPassoAtual();
    return {
      elo: passo.elo,
      multiplicador: passo.elo,
      passo: descreverPasso(passo),
      progresso: duracao > 0 ? Math.min(1, this.acumCorrente / duracao) : 1,
      indice: this.indicePasso,
      total: this.corrente.passos.length,
    };
  }

  private avancarPassoCorrente(): void {
    const corrente = this.corrente;
    if (!corrente) return;
    const passo = corrente.passos[this.indicePasso++];
    if (passo) {
      this.poco = copiarPoco(passo.poco);
      if (passo.tipo === 'limpeza') {
        this.pontos += passo.pontos;
        this.emitir({
          tipo: 'limpeza',
          elo: passo.elo,
          multiplicador: passo.multiplicador,
          linhas: passo.linhasLimpas.length,
          linhasLimpas: passo.linhasLimpas.slice(),
          pontos: passo.pontos,
        });
      } else {
        this.emitir({ tipo: 'queda', elo: passo.elo, caindo: passo.caindo.map(([l, c]) => [l, c] as const) });
      }
    }
    if (this.indicePasso >= corrente.passos.length) {
      // Fim da corrente: o poço final vale, o nível novo passa a valer e surge a próxima peça.
      this.poco = copiarPoco(corrente.pocoFinal);
      this.linhas += corrente.linhas;
      this.nivel = nivelPorLinhas(this.linhas);
      this.ultimaCorrente = corrente.elos.map((e) => ({ ...e }));
      this.corrente = null;
      this.emitir({ tipo: 'correnteTerminou', elos: this.ultimaCorrente.map((e) => ({ ...e })) });
      this.surgir(this.sorteio.proxima());
    }
  }
}

/** Atalho para criar uma partida (mesmo que `new Partida(opcoes)`). */
export function criarPartida(opcoes: OpcoesPartida = {}): Partida {
  return new Partida(opcoes);
}
