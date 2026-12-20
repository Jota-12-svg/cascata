/**
 * Desenho das prévias de peça: as 3 próximas e a reserva (issue #6).
 * Cada prévia é um canvas pequeno, repintado só quando a peça mostrada (ou o tamanho) muda.
 */
import type { Forma } from '../logica/tipos';
import { ROTACOES } from '../logica/formas';
import { desenharBloco } from './blocos';

const DPR_MAXIMO = 2;

export class DesenhoPrevia {
  private readonly canvases: HTMLCanvasElement[] = [];
  private chave = '';

  /**
   * @param container elemento onde as prévias ficam (ex.: #proximas, #painel-reserva)
   * @param quantas   quantas peças mostrar (3 nas próximas, 1 na reserva)
   */
  constructor(private readonly container: HTMLElement, quantas: number) {
    for (let i = 0; i < quantas; i++) {
      const c = document.createElement('canvas');
      c.className = 'previa-peca';
      c.setAttribute('aria-hidden', 'true');
      this.canvases.push(c);
      container.appendChild(c);
    }
  }

  /**
   * Mostra as formas (null = vazio). `apagada` deixa a prévia translúcida (ex.: reserva já
   * usada nesta peça).
   */
  desenhar(formas: readonly (Forma | null | undefined)[], apagada = false): void {
    const dpr = Math.min(window.devicePixelRatio || 1, DPR_MAXIMO);
    const larguraCss = Math.max(24, Math.floor(this.container.clientWidth || 80));
    const chave = `${formas.join(',')}|${apagada}|${larguraCss}|${dpr}`;
    if (chave === this.chave) return;
    this.chave = chave;

    this.canvases.forEach((canvas, i) => {
      // A primeira próxima é maior; as seguintes, menores.
      const fator = i === 0 ? 1 : 0.8;
      const lCss = Math.floor(larguraCss * fator);
      const aCss = Math.floor(lCss * 0.62);
      canvas.style.width = `${lCss}px`;
      canvas.style.height = `${aCss}px`;
      canvas.width = Math.round(lCss * dpr);
      canvas.height = Math.round(aCss * dpr);
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      const forma = formas[i];
      if (!forma) return;
      const celulas = ROTACOES[forma][0];
      let minL = Infinity, maxL = -Infinity, minC = Infinity, maxC = -Infinity;
      for (const [l, c] of celulas) {
        minL = Math.min(minL, l); maxL = Math.max(maxL, l);
        minC = Math.min(minC, c); maxC = Math.max(maxC, c);
      }
      const larg = maxC - minC + 1;
      const alt = maxL - minL + 1;
      const cel = Math.floor(Math.min(canvas.width / 4.6, canvas.height / 2.6));
      const x0 = (canvas.width - larg * cel) / 2;
      const y0 = (canvas.height - alt * cel) / 2;
      ctx.globalAlpha = apagada ? 0.35 : 1;
      for (const [l, c] of celulas) desenharBloco(ctx, forma, x0 + (c - minC) * cel, y0 + (l - minL) * cel, cel);
      ctx.globalAlpha = 1;
    });
  }
}
