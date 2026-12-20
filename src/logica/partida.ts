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
import { Sorteio } from './sorteio';
import { COLUNAS, type Forma, type PecaEmJogo, type Poco, type Posicao } from './tipos';

export type Comando =
  | 'esquerda'
  | 'direita'
  | 'girarHorario'
  | 'girarAntiHorario'
  | 'acelerar'
  | 'quedaInstantanea'
  | 'guardar';

export type Fase = 'caindo' | 'corrente' | 'fim';

/** Uma limpeza dentro de uma corrente. */
export interface Elo {
  /** 1 = a limpeza da própria peça, 2 = a primeira provocada pela cascata, e assim por diante. */
  numero: number;
  /** Quantas linhas sumiram juntas nesta limpeza. */
  linhas: number;
  /** Pontos desta limpeza: base(linhas) × nível × elo. */
  pontos: number;
}

/** Um passo da corrente, na ordem em que acontece. `poco` é o poço logo depois do passo. */
export type PassoCorrente =
  | { tipo: 'limpeza'; poco: Poco; elo: number; linhasLimpas: number[]; pontos: number }
  | { tipo: 'queda'; poco: Poco; elo: number };

/** O que acontece depois que uma peça assenta. */
export interface ResultadoCorrente {
  passos: PassoCorrente[];
  pocoFinal: Poco;
  elos: Elo[];
  pontos: number;
  linhas: number;
}

/** Eventos que a partida emite para o som, o desenho e as telas (ver `eventos()`). */
export type Evento =
  | { tipo: 'surgiu'; forma: Forma }
  | { tipo: 'moveu'; direcao: -1 | 1 }
  | { tipo: 'girou'; sentido: 1 | -1 }
  | { tipo: 'assentou'; celulas: Posicao[] }
  | { tipo: 'limpeza'; elo: number; linhas: number; linhasLimpas: number[]; pontos: number }
  | { tipo: 'queda'; elo: number }
  | { tipo: 'correnteTerminou'; elos: Elo[] }
  | { tipo: 'fim'; pontos: number };

export interface OpcoesPartida {
  /** Semente do sorteio (a mesma semente repete a mesma sequência de peças). */
  semente?: number;
  /** Peças que saem primeiro, nesta ordem. Depois delas o sorteio segue em rodadas de 7. */
  sequencia?: readonly Forma[];
  /** Poço inicial: 20×10 de `{ forma, peca } | null`, ou linhas de texto (ver `pocoDeTexto`). */
  poco?: PocoInicial;
  /** Duração de cada passo da corrente, em ms. 0 = instantâneo (padrão). O jogo na tela usa > 0. */
  msPorPassoCorrente?: number;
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
  fase: Fase;
  fim: boolean;
}

/** Intervalo da gravidade no nível k, em ms: max(50, 1000 × 0,85^(k−1)). */
export function intervaloGravidade(nivel: number): number {
  return Math.max(50, 1000 * Math.pow(0.85, nivel - 1));
}

/** Base de pontos de uma limpeza: 100, 250, 450, 700 e, a partir de 5 linhas, 700 + 250 × (n − 4). */
export function basePontos(linhas: number): number {
  const tabela = [0, 100, 250, 450, 700];
  return linhas <= 4 ? tabela[linhas] ?? 0 : 700 + 250 * (linhas - 4);
}

/** Nível pelo total de linhas limpas: 1 + ⌊linhas ÷ 10⌋. */
export function nivelPorLinhas(linhas: number): number {
  return 1 + Math.floor(linhas / 10);
}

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
  private readonly msPorPassoCorrente: number;

  private acumGravidade = 0;
  private acumCorrente = 0;
  private corrente: ResultadoCorrente | null = null;
  private indicePasso = 0;
  private fila: Evento[] = [];

  constructor(opcoes: OpcoesPartida = {}) {
    this.poco = opcoes.poco ? pocoDeEntrada(opcoes.poco) : pocoVazio();
    this.sorteio = new Sorteio({ semente: opcoes.semente, sequencia: opcoes.sequencia });
    this.proximoId = maiorIdDePeca(this.poco) + 1;
    const ms = opcoes.msPorPassoCorrente ?? 0;
    this.msPorPassoCorrente = Number.isFinite(ms) && ms > 0 ? ms : 0;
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
      default:
        // Girar, acelerar, queda instantânea e guardar: issue #2 (Controle).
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
        const falta = intervaloGravidade(this.nivel) - this.acumGravidade;
        if (resto < falta) {
          this.acumGravidade += resto;
          resto = 0;
        } else {
          resto -= falta;
          this.acumGravidade = 0;
          this.passoGravidade();
        }
      } else {
        const falta = this.msPorPassoCorrente - this.acumCorrente;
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

  private mover(direcao: -1 | 1): boolean {
    if (!this.peca) return false;
    const movida = { ...this.peca, coluna: this.peca.coluna + direcao };
    if (!this.cabePeca(movida)) return false;
    this.peca = movida;
    this.emitir({ tipo: 'moveu', direcao });
    return true;
  }

  private passoGravidade(): void {
    if (!this.peca) return;
    const descida = { ...this.peca, linha: this.peca.linha + 1 };
    if (this.cabePeca(descida)) this.peca = descida;
    else this.assentar();
  }

  private sombra(peca: PecaEmJogo): Posicao[] {
    let atual = peca;
    for (;;) {
      const abaixo = { ...atual, linha: atual.linha + 1 };
      if (!this.cabePeca(abaixo)) return celulasDaPeca(atual);
      atual = abaixo;
    }
  }

  private assentar(): void {
    if (!this.peca) return;
    const peca = this.peca;
    const celulas = celulasDaPeca(peca);
    for (const [l, c] of celulas) this.poco[l][c] = { forma: peca.forma, peca: peca.id };
    this.peca = null;
    this.podeGuardar = true;
    this.emitir({ tipo: 'assentou', celulas });

    const resultado = resolverCorrenteProvisorio(this.poco, this.nivel);
    this.ultimaCorrente = [];
    if (resultado.passos.length === 0) {
      this.surgir(this.sorteio.proxima());
      return;
    }
    this.corrente = resultado;
    this.indicePasso = 0;
    this.acumCorrente = 0;
    this.fase = 'corrente';
    if (this.msPorPassoCorrente === 0) {
      while (this.fase === 'corrente') this.avancarPassoCorrente();
    }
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
          linhas: passo.linhasLimpas.length,
          linhasLimpas: passo.linhasLimpas,
          pontos: passo.pontos,
        });
      } else {
        this.emitir({ tipo: 'queda', elo: passo.elo });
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

/**
 * PROVISÓRIO (esqueleto, issue #1): limpa as linhas completas e desce o resto, sem cascata.
 * O issue #3 (Cascata G1) troca esta função pelo `resolverCorrente` de cascata.ts, com a
 * mesma assinatura e o mesmo `ResultadoCorrente`.
 */
function resolverCorrenteProvisorio(poco: Poco, nivel: number): ResultadoCorrente {
  const completas = poco.flatMap((linha, i) => (linha.every((b) => b !== null) ? [i] : []));
  if (completas.length === 0) return { passos: [], pocoFinal: copiarPoco(poco), elos: [], pontos: 0, linhas: 0 };
  const semLinhas = poco.map((linha, i) => (completas.includes(i) ? Array(COLUNAS).fill(null) : linha.slice()));
  const restantes = poco.filter((_, i) => !completas.includes(i)).map((linha) => linha.slice());
  const vazias = completas.map(() => Array(COLUNAS).fill(null));
  const pocoFinal = [...vazias, ...restantes];
  const pontos = basePontos(completas.length) * nivel * 1;
  return {
    passos: [
      { tipo: 'limpeza', poco: semLinhas, elo: 1, linhasLimpas: completas, pontos },
      { tipo: 'queda', poco: pocoFinal, elo: 1 },
    ],
    pocoFinal,
    elos: [{ numero: 1, linhas: completas.length, pontos }],
    pontos,
    linhas: completas.length,
  };
}
