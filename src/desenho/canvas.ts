/**
 * Desenho do poço no Canvas 2D (versão do esqueleto, issue #1; o acabamento é do issue #6).
 *
 * O tamanho CSS do canvas vem do layout; aqui o backing store acompanha clientWidth × dpr
 * por um ResizeObserver, para ficar nítido em qualquer tela e ao girar o celular.
 */
import type { EstadoPartida } from '../logica/partida';
import { COLUNAS, LINHAS } from '../logica/tipos';
import { desenharBloco } from './blocos';

export class DesenhoPoco {
  private readonly ctx: CanvasRenderingContext2D;
  private largura = 0;
  private altura = 0;
  private readonly observador: ResizeObserver | null = null;

  constructor(private readonly canvas: HTMLCanvasElement) {
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas 2D indisponível.');
    this.ctx = ctx;
    this.ajustarTamanho();
    if (typeof ResizeObserver !== 'undefined') {
      this.observador = new ResizeObserver(() => this.ajustarTamanho());
      this.observador.observe(canvas);
    } else {
      window.addEventListener('resize', () => this.ajustarTamanho());
    }
  }

  /** Recalcula o backing store a partir do tamanho CSS atual. */
  ajustarTamanho(): void {
    const dpr = Math.min(window.devicePixelRatio || 1, 3);
    const largura = Math.max(1, Math.round(this.canvas.clientWidth * dpr));
    const altura = Math.max(1, Math.round(this.canvas.clientHeight * dpr));
    if (largura !== this.largura || altura !== this.altura) {
      this.largura = largura;
      this.altura = altura;
      this.canvas.width = largura;
      this.canvas.height = altura;
    }
  }

  desenhar(estado: EstadoPartida): void {
    const { ctx } = this;
    const lado = Math.floor(Math.min(this.largura / COLUNAS, this.altura / LINHAS));
    if (lado <= 0) return;
    const x0 = Math.floor((this.largura - lado * COLUNAS) / 2);
    const y0 = Math.floor((this.altura - lado * LINHAS) / 2);

    ctx.clearRect(0, 0, this.largura, this.altura);
    ctx.fillStyle = '#062a33';
    ctx.fillRect(x0, y0, lado * COLUNAS, lado * LINHAS);
    ctx.strokeStyle = 'rgba(160, 235, 230, 0.07)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let c = 1; c < COLUNAS; c++) {
      ctx.moveTo(x0 + c * lado + 0.5, y0);
      ctx.lineTo(x0 + c * lado + 0.5, y0 + lado * LINHAS);
    }
    for (let l = 1; l < LINHAS; l++) {
      ctx.moveTo(x0, y0 + l * lado + 0.5);
      ctx.lineTo(x0 + lado * COLUNAS, y0 + l * lado + 0.5);
    }
    ctx.stroke();

    estado.poco.forEach((linha, l) =>
      linha.forEach((bloco, c) => {
        if (bloco) desenharBloco(ctx, bloco.forma, x0 + c * lado, y0 + l * lado, lado);
      }),
    );

    if (estado.peca && estado.sombra) {
      for (const [l, c] of estado.sombra) desenharBloco(ctx, estado.peca.forma, x0 + c * lado, y0 + l * lado, lado, 'sombra');
    }
    if (estado.peca) {
      for (const [l, c] of estado.peca.celulas) desenharBloco(ctx, estado.peca.forma, x0 + c * lado, y0 + l * lado, lado);
    }
  }
}
