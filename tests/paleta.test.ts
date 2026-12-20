import { describe, expect, it } from 'vitest';
import { FORMAS, type Forma } from '../src/logica/tipos';
import { ESTILO_FORMAS, FORMAS_POR_LUMINANCIA, luminanciaCinza } from '../src/desenho/paleta';

/** Matiz (0–360) e saturação (0–1) de uma cor #rrggbb. */
function matizSaturacao(hex: string): { h: number; s: number } {
  const n = parseInt(hex.slice(1), 16);
  const r = ((n >> 16) & 255) / 255;
  const g = ((n >> 8) & 255) / 255;
  const b = (n & 255) / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const d = max - min;
  let h = 0;
  if (d > 0) {
    if (max === r) h = 60 * (((g - b) / d) % 6);
    else if (max === g) h = 60 * ((b - r) / d + 2);
    else h = 60 * ((r - g) / d + 4);
  }
  if (h < 0) h += 360;
  const l = (max + min) / 2;
  const s = d === 0 ? 0 : d / (1 - Math.abs(2 * l - 1));
  return { h, s };
}

/** Faixas de matiz do esquema tradicional do gênero, por forma (F18). */
const TRADICIONAL: Record<Forma, [number, number]> = {
  I: [170, 200], // ciano
  O: [45, 65], // amarelo
  T: [270, 310], // roxo
  S: [90, 150], // verde
  Z: [345, 375], // vermelho (dá a volta no 0)
  J: [215, 250], // azul
  L: [20, 40], // laranja
};

function noIntervalo(h: number, [a, b]: [number, number]): boolean {
  return (h >= a && h <= b) || (h + 360 >= a && h + 360 <= b);
}

describe('paleta das formas (F18, F19)', () => {
  it('tem estilo para as 7 formas', () => {
    expect(Object.keys(ESTILO_FORMAS).sort()).toEqual([...FORMAS].sort());
    expect([...FORMAS_POR_LUMINANCIA].sort()).toEqual([...FORMAS].sort());
  });

  it('nenhuma forma usa a cor tradicional dela no gênero', () => {
    for (const forma of FORMAS) {
      const { h, s } = matizSaturacao(ESTILO_FORMAS[forma].base);
      const repeteTradicional = s > 0.35 && noIntervalo(h, TRADICIONAL[forma]);
      expect(repeteTradicional, `${forma} (${ESTILO_FORMAS[forma].base}) repete a cor tradicional`).toBe(false);
    }
  });

  it('cada forma tem um desenho próprio', () => {
    const padroes = FORMAS.map((f) => ESTILO_FORMAS[f].padrao);
    expect(new Set(padroes).size).toBe(7);
  });

  it('as luminâncias em cinza ficam espaçadas (distinguíveis sem cor)', () => {
    const lum = FORMAS_POR_LUMINANCIA.map((f) => luminanciaCinza(ESTILO_FORMAS[f].base));
    for (let i = 1; i < lum.length; i++) {
      expect(lum[i - 1] - lum[i], `${FORMAS_POR_LUMINANCIA[i - 1]} x ${FORMAS_POR_LUMINANCIA[i]}`).toBeGreaterThanOrEqual(20);
    }
  });

  it('o desenho contrasta com a cor do bloco, mesmo em cinza', () => {
    for (const forma of FORMAS) {
      const e = ESTILO_FORMAS[forma];
      const contraste = Math.abs(luminanciaCinza(e.base) - luminanciaCinza(e.traco));
      expect(contraste, forma).toBeGreaterThanOrEqual(60);
    }
  });
});
