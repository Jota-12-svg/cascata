/**
 * Desenho dos blocos como "pedras molhadas" (issue #6).
 *
 * Desempenho (Q5): cada combinação forma × tamanho × variante é pintada UMA vez num canvas
 * fora da tela (sprite) e depois só copiada com drawImage. Nada de shadowBlur, filter ou
 * gradiente por quadro. Usa só API de Canvas 2D que o Safari do iPhone tem (sem
 * ctx.filter, sem roundRect, sem OffscreenCanvas).
 */
import type { Forma } from '../logica/tipos';
import { ESTILO_FORMAS, type EstiloForma } from './paleta';

/** normal = bloco do poço ou da peça; sombra = projeção de onde a peça assentaria. */
export type Variante = 'normal' | 'sombra';

const cache = new Map<string, HTMLCanvasElement>();
/** Teto do cache: protege a memória de canvas (Safari do iPhone) se algum chamador variar o tamanho. */
const MAX_SPRITES = 120;

/** Apaga os sprites guardados (chamar quando o tamanho das células mudar muito). */
export function limparSpritesBlocos(): void {
  cache.clear();
}

/**
 * Sprite pronto de um bloco com `tamanho` pixels de lado (pixels do canvas, já com o
 * devicePixelRatio aplicado).
 */
export function spriteBloco(forma: Forma, tamanho: number, variante: Variante = 'normal'): HTMLCanvasElement {
  const lado = Math.max(4, Math.round(tamanho));
  const chave = `${forma}|${lado}|${variante}`;
  let sprite = cache.get(chave);
  if (!sprite) {
    sprite = document.createElement('canvas');
    sprite.width = lado;
    sprite.height = lado;
    const ctx = sprite.getContext('2d');
    if (ctx) {
      if (variante === 'sombra') pintarSombra(ctx, ESTILO_FORMAS[forma], lado);
      else pintarBloco(ctx, ESTILO_FORMAS[forma], lado);
    }
    if (cache.size >= MAX_SPRITES) cache.clear();
    cache.set(chave, sprite);
  }
  return sprite;
}

/** Copia o sprite do bloco para (x, y) do contexto. */
export function desenharBloco(
  ctx: CanvasRenderingContext2D,
  forma: Forma,
  x: number,
  y: number,
  tamanho: number,
  variante: Variante = 'normal',
): void {
  ctx.drawImage(spriteBloco(forma, tamanho, variante), Math.round(x), Math.round(y));
}

// ---------------------------------------------------------------------------------------
// Pintura (só roda na criação do sprite)

function caminhoArredondado(ctx: CanvasRenderingContext2D, x: number, y: number, l: number, a: number, r: number): void {
  const rr = Math.min(r, l / 2, a / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.lineTo(x + l - rr, y);
  ctx.quadraticCurveTo(x + l, y, x + l, y + rr);
  ctx.lineTo(x + l, y + a - rr);
  ctx.quadraticCurveTo(x + l, y + a, x + l - rr, y + a);
  ctx.lineTo(x + rr, y + a);
  ctx.quadraticCurveTo(x, y + a, x, y + a - rr);
  ctx.lineTo(x, y + rr);
  ctx.quadraticCurveTo(x, y, x + rr, y);
  ctx.closePath();
}

function pintarBloco(ctx: CanvasRenderingContext2D, e: EstiloForma, s: number): void {
  const m = Math.max(1, s * 0.045); // vão entre pedras
  const l = s - 2 * m;
  const r = s * 0.22;

  // 1. Corpo da pedra: luz de cima à esquerda, sombra embaixo à direita.
  const corpo = ctx.createLinearGradient(m, m, m + l * 0.35, m + l);
  corpo.addColorStop(0, e.claro);
  corpo.addColorStop(0.45, e.base);
  corpo.addColorStop(1, e.escuro);
  caminhoArredondado(ctx, m, m, l, l, r);
  ctx.fillStyle = corpo;
  ctx.fill();

  // 2. Desenho próprio da forma, recortado dentro da pedra.
  ctx.save();
  caminhoArredondado(ctx, m, m, l, l, r);
  ctx.clip();
  pintarPadrao(ctx, e, m, l);
  ctx.restore();

  // 3. Borda molhada: contorno escuro e filete de luz no alto.
  caminhoArredondado(ctx, m + 0.5, m + 0.5, l - 1, l - 1, r);
  ctx.lineWidth = Math.max(1, s * 0.04);
  ctx.strokeStyle = e.escuro;
  ctx.stroke();

  ctx.save();
  caminhoArredondado(ctx, m, m, l, l, r);
  ctx.clip();
  ctx.beginPath();
  ctx.moveTo(m + r, m + l * 0.08);
  ctx.quadraticCurveTo(m + l * 0.5, m + l * 0.02, m + l - r, m + l * 0.08);
  ctx.lineWidth = Math.max(1, s * 0.05);
  ctx.strokeStyle = 'rgba(255,255,255,0.45)';
  ctx.lineCap = 'round';
  ctx.stroke();

  // 4. Brilho de água (reflexo especular) no canto de cima.
  const bx = m + l * 0.3;
  const by = m + l * 0.26;
  const brilho = ctx.createRadialGradient(bx, by, 0, bx, by, l * 0.3);
  brilho.addColorStop(0, 'rgba(255,255,255,0.55)');
  brilho.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = brilho;
  ctx.beginPath();
  ctx.ellipse(bx, by, l * 0.3, l * 0.17, -0.5, 0, Math.PI * 2);
  ctx.fill();

  // 5. Gota escorrendo na base (a pedra está molhada).
  ctx.fillStyle = 'rgba(255,255,255,0.35)';
  ctx.beginPath();
  ctx.ellipse(m + l * 0.78, m + l * 0.8, l * 0.05, l * 0.075, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function pintarSombra(ctx: CanvasRenderingContext2D, e: EstiloForma, s: number): void {
  const m = Math.max(1, s * 0.08);
  const l = s - 2 * m;
  const r = s * 0.2;
  caminhoArredondado(ctx, m, m, l, l, r);
  ctx.fillStyle = hexComAlfa(e.base, 0.16);
  ctx.fill();
  ctx.lineWidth = Math.max(1, s * 0.06);
  ctx.setLineDash([Math.max(2, s * 0.14), Math.max(2, s * 0.09)]);
  ctx.strokeStyle = hexComAlfa(e.claro, 0.75);
  ctx.stroke();
  ctx.setLineDash([]);
}

function pintarPadrao(ctx: CanvasRenderingContext2D, e: EstiloForma, m: number, l: number): void {
  const p = (fx: number) => m + l * fx; // posição relativa dentro da pedra
  ctx.strokeStyle = e.traco;
  ctx.fillStyle = e.traco;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.lineWidth = Math.max(1, l * 0.075);
  ctx.globalAlpha = 0.85;

  switch (e.padrao) {
    case 'estratos': {
      // Camadas de areia: três linhas quase retas, levemente onduladas.
      for (const fy of [0.32, 0.55, 0.78]) {
        ctx.beginPath();
        ctx.moveTo(p(-0.05), p(fy));
        ctx.bezierCurveTo(p(0.3), p(fy - 0.05), p(0.6), p(fy + 0.05), p(1.05), p(fy - 0.02));
        ctx.stroke();
      }
      break;
    }
    case 'pintas': {
      // Rocha porosa: pintas claras em posições fixas.
      const pintas: [number, number, number][] = [
        [0.25, 0.3, 0.07], [0.62, 0.22, 0.05], [0.78, 0.5, 0.075], [0.42, 0.52, 0.06],
        [0.2, 0.72, 0.055], [0.58, 0.78, 0.07], [0.85, 0.82, 0.045], [0.35, 0.9, 0.04],
      ];
      for (const [fx, fy, fr] of pintas) {
        ctx.beginPath();
        ctx.arc(p(fx), p(fy), l * fr, 0, Math.PI * 2);
        ctx.fill();
      }
      break;
    }
    case 'ondas': {
      // Duas ondas largas de espuma.
      for (const fy of [0.42, 0.72]) {
        ctx.beginPath();
        ctx.moveTo(p(-0.05), p(fy));
        ctx.quadraticCurveTo(p(0.15), p(fy - 0.16), p(0.35), p(fy));
        ctx.quadraticCurveTo(p(0.55), p(fy + 0.16), p(0.75), p(fy));
        ctx.quadraticCurveTo(p(0.95), p(fy - 0.16), p(1.15), p(fy));
        ctx.stroke();
      }
      break;
    }
    case 'divisas': {
      // Duas setas em V apontando para baixo (água descendo).
      for (const fy of [0.3, 0.6]) {
        ctx.beginPath();
        ctx.moveTo(p(0.15), p(fy));
        ctx.lineTo(p(0.5), p(fy + 0.22));
        ctx.lineTo(p(0.85), p(fy));
        ctx.stroke();
      }
      break;
    }
    case 'listras': {
      // Listras diagonais finas de jade.
      ctx.lineWidth = Math.max(1, l * 0.065);
      for (const f of [-0.3, 0.05, 0.4, 0.75]) {
        ctx.beginPath();
        ctx.moveTo(p(f), p(1.05));
        ctx.lineTo(p(f + 0.6), p(-0.05));
        ctx.stroke();
      }
      break;
    }
    case 'bolhas': {
      // Bolhas de ar de tamanhos diferentes.
      ctx.lineWidth = Math.max(1, l * 0.06);
      const bolhas: [number, number, number][] = [
        [0.35, 0.62, 0.17], [0.7, 0.35, 0.11], [0.72, 0.75, 0.07],
      ];
      for (const [fx, fy, fr] of bolhas) {
        ctx.beginPath();
        ctx.arc(p(fx), p(fy), l * fr, 0, Math.PI * 2);
        ctx.stroke();
      }
      break;
    }
    case 'anel': {
      // Gota caindo na água: dois anéis concêntricos e um ponto no centro.
      ctx.lineWidth = Math.max(1, l * 0.065);
      for (const fr of [0.17, 0.33]) {
        ctx.beginPath();
        ctx.arc(p(0.5), p(0.54), l * fr, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.beginPath();
      ctx.arc(p(0.5), p(0.54), l * 0.06, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
  }
  ctx.globalAlpha = 1;
}

function hexComAlfa(hex: string, alfa: number): string {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${alfa})`;
}
