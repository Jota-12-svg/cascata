/**
 * Tipos comuns da lógica do Cascata. Código puro: nada aqui conhece DOM ou Canvas.
 * O vocabulário segue o CONTEXT.md (poço, peça, bloco, fragmento, limpeza, corrente, elo).
 */

/** Colunas do poço. */
export const COLUNAS = 10;
/** Linhas visíveis do poço. A linha 0 é a do topo, e o topo funciona como parede. */
export const LINHAS = 20;

/** As 7 formas de 4 blocos. As letras são só identificadores internos, nunca aparecem na tela. */
export type Forma = 'I' | 'O' | 'T' | 'S' | 'Z' | 'J' | 'L';
export const FORMAS: readonly Forma[] = ['I', 'O', 'T', 'S', 'Z', 'J', 'L'];

/**
 * Um bloco do poço. `peca` é o id da peça de onde o bloco veio (único na partida e crescente):
 * é isso que permite à cascata saber quais blocos formam um fragmento.
 */
export interface Bloco {
  readonly forma: Forma;
  readonly peca: number;
}

/** Uma célula do poço: um bloco ou vazia. */
export type Celula = Bloco | null;

/** O poço, indexado `poco[linha][coluna]`, com `LINHAS` linhas e `COLUNAS` colunas. */
export type Poco = Celula[][];

/** Rotação da peça: 0 = como surge, 1 = um giro horário, 2 = dois, 3 = um giro anti-horário. */
export type Rotacao = 0 | 1 | 2 | 3;

/** Posição de uma célula: [linha, coluna]. */
export type Posicao = readonly [linha: number, coluna: number];

/**
 * A peça em jogo. `linha` e `coluna` são o canto superior esquerdo da caixa da forma
 * (pode ser negativo: a caixa sai do poço, os blocos não).
 */
export interface PecaEmJogo {
  readonly forma: Forma;
  readonly rotacao: Rotacao;
  readonly linha: number;
  readonly coluna: number;
  /** Id que os blocos levam para o poço ao assentar. */
  readonly id: number;
}
