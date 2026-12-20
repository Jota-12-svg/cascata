/**
 * As 7 formas, suas 4 rotações e a posição em que cada peça nova surge.
 *
 * Cada forma é desenhada numa caixa quadrada (I 4×4, O 2×2, as demais 3×3). Girar no sentido
 * horário gira a caixa: a célula (l, c) vai para (c, n − 1 − l).
 */
import { COLUNAS, type Forma, type PecaEmJogo, type Posicao, type Rotacao } from './tipos';

const DESENHOS: Record<Forma, readonly string[]> = {
  I: ['....', '####', '....', '....'],
  O: ['##', '##'],
  T: ['.#.', '###', '...'],
  S: ['.##', '##.', '...'],
  Z: ['##.', '.##', '...'],
  J: ['#..', '###', '...'],
  L: ['..#', '###', '...'],
};

function celulasDoDesenho(desenho: readonly string[]): Posicao[] {
  const celulas: Posicao[] = [];
  desenho.forEach((linha, l) => {
    for (let c = 0; c < linha.length; c++) if (linha[c] === '#') celulas.push([l, c]);
  });
  return celulas;
}

function girarHorario(celulas: readonly Posicao[], lado: number): Posicao[] {
  return celulas
    .map(([l, c]) => [c, lado - 1 - l] as const)
    .sort((a, b) => a[0] - b[0] || a[1] - b[1]);
}

/** Lado da caixa de cada forma. */
export const LADO_CAIXA: Record<Forma, number> = { I: 4, O: 2, T: 3, S: 3, Z: 3, J: 3, L: 3 };

/** ROTACOES[forma][rotacao] = células ocupadas, relativas ao canto da caixa. */
export const ROTACOES: Record<Forma, readonly (readonly Posicao[])[]> = (() => {
  const tabela = {} as Record<Forma, Posicao[][]>;
  for (const forma of Object.keys(DESENHOS) as Forma[]) {
    const lado = LADO_CAIXA[forma];
    const r0 = celulasDoDesenho(DESENHOS[forma]);
    const r1 = girarHorario(r0, lado);
    const r2 = girarHorario(r1, lado);
    const r3 = girarHorario(r2, lado);
    tabela[forma] = [r0, r1, r2, r3];
  }
  return tabela;
})();

/** Células da peça em jogo, em coordenadas do poço. */
export function celulasDaPeca(peca: Pick<PecaEmJogo, 'forma' | 'rotacao' | 'linha' | 'coluna'>): Posicao[] {
  return ROTACOES[peca.forma][peca.rotacao].map(([l, c]) => [l + peca.linha, c + peca.coluna] as const);
}

/**
 * Onde a peça nova surge: o bloco mais alto na linha 0 do poço e a forma centralizada nas
 * colunas (largura ímpar arredonda para a esquerda: a T ocupa as colunas 3, 4 e 5).
 */
export function posicaoDeSurgimento(forma: Forma): { linha: number; coluna: number; rotacao: Rotacao } {
  const celulas = ROTACOES[forma][0];
  const linhaMin = Math.min(...celulas.map(([l]) => l));
  const colMin = Math.min(...celulas.map(([, c]) => c));
  const colMax = Math.max(...celulas.map(([, c]) => c));
  const largura = colMax - colMin + 1;
  return {
    linha: -linhaMin,
    coluna: Math.floor((COLUNAS - largura) / 2) - colMin,
    rotacao: 0,
  };
}
