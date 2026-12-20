/**
 * Fluxo entre as telas do jogo: Início, Como jogar, partida em andamento, Pausa e Fim de jogo.
 *
 * Código puro (sem DOM). Quem desenha as telas e quem roda o laço do jogo só ouvem as
 * mudanças e consultam `fluxo.jogando`. A lógica da partida só avança enquanto `jogando`
 * for verdadeiro; em qualquer outra tela nada cai e o tempo não corre.
 */

export type Tela = 'inicio' | 'como-jogar' | 'jogando' | 'pausa' | 'fim';

/** Por que o jogo pausou: pelo jogador (P, Esc, botão) ou porque a aba/janela perdeu o foco. */
export type MotivoPausa = 'jogador' | 'foco';

export interface ResultadoPartida {
  pontos: number;
  nivel: number;
  linhas: number;
}

type OuvinteTela = (tela: Tela, anterior: Tela) => void;
type OuvinteNovaPartida = () => void;

export class Fluxo {
  private _tela: Tela = 'inicio';
  private _voltarDoComoJogar: Tela = 'inicio';
  private _motivoPausa: MotivoPausa | null = null;
  private _resultado: ResultadoPartida | null = null;
  private _partidaEmAndamento = false;
  private readonly ouvintesTela = new Set<OuvinteTela>();
  private readonly ouvintesNovaPartida = new Set<OuvinteNovaPartida>();

  get tela(): Tela {
    return this._tela;
  }

  /** Verdadeiro só com a partida rodando: a lógica avança e os comandos da peça valem. */
  get jogando(): boolean {
    return this._tela === 'jogando';
  }

  /** Há uma partida começada e não terminada (rodando ou pausada). */
  get partidaEmAndamento(): boolean {
    return this._partidaEmAndamento;
  }

  get motivoPausa(): MotivoPausa | null {
    return this._partidaEmAndamento && this._tela !== 'jogando' ? this._motivoPausa : null;
  }

  /** Resultado da última partida terminada (para a tela de fim). */
  get resultado(): ResultadoPartida | null {
    return this._resultado;
  }

  /** Começa uma partida nova, de qualquer tela. Avisa quem cria a partida antes de trocar a tela. */
  novaPartida(): void {
    this._partidaEmAndamento = true;
    this._resultado = null;
    this._motivoPausa = null;
    for (const ouvinte of [...this.ouvintesNovaPartida]) ouvinte();
    this.irPara('jogando');
  }

  /** Pausa a partida em andamento. Fora da partida, não faz nada. */
  pausar(motivo: MotivoPausa = 'jogador'): void {
    if (this._tela !== 'jogando') return;
    this._motivoPausa = motivo;
    this.irPara('pausa');
  }

  /** Continua a partida pausada. Só o jogador continua: nada chama isto sozinho. */
  continuar(): void {
    if (this._tela !== 'pausa') return;
    this._motivoPausa = null;
    this.irPara('jogando');
  }

  /**
   * P, Esc ou o botão de pausa: pausa ou continua. No "Como jogar", volta para a tela de onde
   * veio. Nas outras telas não faz nada.
   */
  alternarPausa(): void {
    if (this._tela === 'jogando') this.pausar('jogador');
    else if (this._tela === 'pausa') this.continuar();
    else if (this._tela === 'como-jogar') this.fecharComoJogar();
  }

  /** Abre o "Como jogar" a partir do Início ou da Pausa. */
  abrirComoJogar(): void {
    if (this._tela !== 'inicio' && this._tela !== 'pausa' && this._tela !== 'fim') return;
    this._voltarDoComoJogar = this._tela;
    this.irPara('como-jogar');
  }

  /** Fecha o "Como jogar" e volta para a tela de onde veio (a partida pausada continua pausada). */
  fecharComoJogar(): void {
    if (this._tela !== 'como-jogar') return;
    const destino = this._voltarDoComoJogar;
    this._voltarDoComoJogar = 'inicio';
    this.irPara(destino);
  }

  /** Volta para o Início. Uma partida pausada é abandonada. */
  irParaInicio(): void {
    this._partidaEmAndamento = false;
    this._motivoPausa = null;
    this._voltarDoComoJogar = 'inicio';
    this.irPara('inicio');
  }

  /** A partida acabou: mostra a tela de fim. Chamadas repetidas ou fora da partida são ignoradas. */
  terminarPartida(resultado: ResultadoPartida): void {
    if (this._tela !== 'jogando') return;
    this._partidaEmAndamento = false;
    this._resultado = { ...resultado };
    this.irPara('fim');
  }

  /** Ouve cada troca de tela. Devolve a função que para de ouvir. */
  aoMudar(ouvinte: OuvinteTela): () => void {
    this.ouvintesTela.add(ouvinte);
    return () => this.ouvintesTela.delete(ouvinte);
  }

  /** Ouve o pedido de partida nova (quem roda a lógica cria a partida aqui). */
  aoNovaPartida(ouvinte: OuvinteNovaPartida): () => void {
    this.ouvintesNovaPartida.add(ouvinte);
    return () => this.ouvintesNovaPartida.delete(ouvinte);
  }

  private irPara(tela: Tela): void {
    const anterior = this._tela;
    if (anterior === tela) return;
    this._tela = tela;
    for (const ouvinte of [...this.ouvintesTela]) ouvinte(tela, anterior);
  }
}

/** O mínimo de `window`/`document` que a pausa automática usa. */
export interface AlvoFoco {
  addEventListener(tipo: string, ouvinte: () => void): void;
  removeEventListener(tipo: string, ouvinte: () => void): void;
}
export interface DocumentoVisivel extends AlvoFoco {
  readonly visibilityState: string;
}

/**
 * Pausa automática: quando a aba fica oculta ou a janela perde o foco durante a partida, o
 * jogo pausa. Ao voltar, continua pausado até o jogador pedir. Devolve a função que desliga.
 */
export function instalarPausaAutomatica(
  fluxo: Fluxo,
  janela: AlvoFoco,
  documento: DocumentoVisivel,
): () => void {
  const aoPerderFoco = () => fluxo.pausar('foco');
  const aoMudarVisibilidade = () => {
    if (documento.visibilityState === 'hidden') fluxo.pausar('foco');
  };
  janela.addEventListener('blur', aoPerderFoco);
  janela.addEventListener('pagehide', aoPerderFoco);
  documento.addEventListener('visibilitychange', aoMudarVisibilidade);
  return () => {
    janela.removeEventListener('blur', aoPerderFoco);
    janela.removeEventListener('pagehide', aoPerderFoco);
    documento.removeEventListener('visibilitychange', aoMudarVisibilidade);
  };
}
