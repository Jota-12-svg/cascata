/**
 * Ponto de entrada do desenho (issue #6) para o main.ts: o poço no canvas, as 3 próximas
 * (#proximas) e a reserva (#painel-reserva), com o tema do Cascata.
 *
 * O main só faz `new DesenhoPoco(canvas)` e, a cada quadro, `desenho.desenhar(estado, agora)`.
 * O tamanho do canvas acompanha o espaço do #painel-poco (definido pelo layout).
 */
import './tema.css';
import type { Forma, Poco, Posicao } from '../logica/tipos';
import { DesenhoPoco as DesenhoDoPoco, type VistaCorrente } from './poco';
import { DesenhoPrevia } from './previas';

/** O que o desenho lê do estado da partida (EstadoPartida satisfaz esta forma). */
export interface VistaJogo {
  readonly poco: Poco;
  readonly peca: { readonly forma: Forma; readonly celulas: readonly Posicao[] } | null;
  readonly sombra: readonly Posicao[] | null;
  readonly fase: string;
  readonly corrente?: VistaCorrente | null;
  readonly proximas: readonly Forma[];
  readonly reserva: Forma | null;
  readonly podeGuardar: boolean;
}

export class DesenhoPoco {
  private readonly poco: DesenhoDoPoco;
  private readonly proximas: DesenhoPrevia | null;
  private readonly reserva: DesenhoPrevia | null;

  constructor(canvas: HTMLCanvasElement) {
    this.poco = new DesenhoDoPoco(canvas);
    this.poco.acompanharTamanho();
    const proximas = document.getElementById('proximas');
    const reserva = document.getElementById('painel-reserva');
    this.proximas = proximas ? new DesenhoPrevia(proximas, 3) : null;
    this.reserva = reserva ? new DesenhoPrevia(reserva, 1) : null;
  }

  /** Desenha um quadro. `tempo` em ms (o do requestAnimationFrame). */
  desenhar(estado: VistaJogo, tempo: number = performance.now()): void {
    this.poco.desenhar({ ...estado, corrente: estado.corrente ?? null }, tempo);
    this.proximas?.desenhar(estado.proximas);
    this.reserva?.desenhar([estado.reserva], !estado.podeGuardar);
  }

  /** Nova partida: descarta efeitos e animações em andamento. */
  reiniciar(): void {
    this.poco.reiniciar();
  }
}
