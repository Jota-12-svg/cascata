import { describe, expect, it } from 'vitest';
import { CELULA_MINIMA, tamanhoDaCelula } from '../src/layout';

describe('tamanho da célula do poço', () => {
  it('computador 1280×800: a altura manda e tudo cabe na largura', () => {
    const espaco = { largura: 1260, altura: 780, lateral: 192, colunasLaterais: 2, vao: 12 };
    const celula = tamanhoDaCelula(espaco);
    expect(celula).toBe(39);
    expect(celula * 20).toBeLessThanOrEqual(espaco.altura);
    expect(celula * 10 + 2 * (192 + 12)).toBeLessThanOrEqual(espaco.largura);
  });

  it('celular em pé 390×844: a largura manda, coluna lateral ao lado', () => {
    // 390 − 12 de margem; 844 − 12 de margem − 169 da barra de botões − 12 de vão.
    const espaco = { largura: 378, altura: 651, lateral: 78, colunasLaterais: 1, vao: 10 };
    const celula = tamanhoDaCelula(espaco);
    expect(celula).toBe(29);
    expect(celula * 10 + 78 + 10).toBeLessThanOrEqual(espaco.largura);
    expect(celula * 20).toBeLessThanOrEqual(espaco.altura);
  });

  it('é sempre inteiro e nunca menor que o mínimo, mesmo sem espaço', () => {
    expect(tamanhoDaCelula({ largura: 0, altura: 0, lateral: 0, colunasLaterais: 0, vao: 0 })).toBe(CELULA_MINIMA);
    expect(tamanhoDaCelula({ largura: NaN, altura: 500, lateral: 0, colunasLaterais: 0, vao: 0 })).toBe(CELULA_MINIMA);
    expect(Number.isInteger(tamanhoDaCelula({ largura: 333.7, altura: 701.3, lateral: 0, colunasLaterais: 0, vao: 0 }))).toBe(true);
  });
});
