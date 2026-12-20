/**
 * Teclado (versão do esqueleto, issue #1: só ←/→ com repetição ao segurar).
 * Dono a partir daqui: issue #2 (Controle G1), que completa as demais teclas.
 *
 * Uso no main: `const teclado = new Teclado(window, (comando) => partida.aplicar(comando))`
 * e `teclado.atualizar(ms)` a cada quadro em que o jogo está rodando.
 */
import type { Comando } from '../logica/partida';

/** Atraso antes de começar a repetir, e intervalo da repetição, em ms. */
const ATRASO_REPETICAO = 170;
const INTERVALO_REPETICAO = 50;

const TECLAS_MOVER: Record<string, 'esquerda' | 'direita'> = {
  ArrowLeft: 'esquerda',
  ArrowRight: 'direita',
};

export class Teclado {
  private segurando: 'esquerda' | 'direita' | null = null;
  private espera = 0;
  private readonly aoApertar = (e: Event) => this.apertou(e as KeyboardEvent);
  private readonly aoSoltar = (e: Event) => this.soltou(e as KeyboardEvent);
  private readonly aoPerderFoco = () => this.soltarTudo();

  constructor(
    private readonly alvo: EventTarget,
    private readonly aoComando: (comando: Comando) => void,
  ) {
    alvo.addEventListener('keydown', this.aoApertar);
    alvo.addEventListener('keyup', this.aoSoltar);
    alvo.addEventListener('blur', this.aoPerderFoco);
  }

  /** Chamar a cada quadro com o tempo passado, para a repetição ao segurar. */
  atualizar(ms: number): void {
    if (!this.segurando || !(ms > 0)) return;
    this.espera -= ms;
    let guarda = 0;
    while (this.espera <= 0 && guarda++ < 20) {
      this.aoComando(this.segurando);
      this.espera += INTERVALO_REPETICAO;
    }
    if (this.espera <= 0) this.espera = INTERVALO_REPETICAO;
  }

  /** Esquece as teclas seguradas (ao pausar ou perder o foco). */
  soltarTudo(): void {
    this.segurando = null;
  }

  desligar(): void {
    this.alvo.removeEventListener('keydown', this.aoApertar);
    this.alvo.removeEventListener('keyup', this.aoSoltar);
    this.alvo.removeEventListener('blur', this.aoPerderFoco);
  }

  private apertou(e: KeyboardEvent): void {
    const comando = TECLAS_MOVER[e.key];
    if (!comando) return;
    e.preventDefault();
    if (e.repeat) return;
    this.segurando = comando;
    this.espera = ATRASO_REPETICAO;
    this.aoComando(comando);
  }

  private soltou(e: KeyboardEvent): void {
    if (TECLAS_MOVER[e.key] === this.segurando) this.segurando = null;
  }
}
