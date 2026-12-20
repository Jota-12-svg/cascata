/**
 * Rotação da peça com empurrão na parede (issue #2, Controle).
 *
 * Girar no lugar é a primeira tentativa. Se a peça girada colidir (parede, fundo ou bloco),
 * o empurrão tenta posições deslocadas até 2 colunas para os lados ou 1 linha para cima, da
 * menor para a maior, e a rotação só falha se nenhuma servir.
 *
 * O topo do poço também é parede: se a peça girada sairia por cima (a reta logo que surge,
 * deitada na linha 0, fica em pé uma linha acima dela), o empurrão a desce o tanto que sairia,
 * com as mesmas tentativas para os lados.
 */
import { celulasDaPeca } from './formas';
import type { PecaEmJogo, Rotacao } from './tipos';

export type Sentido = 'horario' | 'antiHorario';

/** Deslocamento tentado: colunas (negativo = esquerda) e linhas (negativo = para cima). */
export interface Empurrao {
  readonly colunas: number;
  readonly linhas: number;
}

/**
 * As posições tentadas, em ordem: no lugar; 1 coluna para cada lado; 1 linha para cima;
 * 2 colunas para cada lado. No horário o primeiro lado tentado é a esquerda, no anti-horário
 * a direita (a peça "rola" para o lado em que gira).
 */
export function empurroes(sentido: Sentido): readonly Empurrao[] {
  const lado = sentido === 'horario' ? -1 : 1;
  return [
    { colunas: 0, linhas: 0 },
    { colunas: lado, linhas: 0 },
    { colunas: -lado, linhas: 0 },
    { colunas: 0, linhas: -1 },
    { colunas: 2 * lado, linhas: 0 },
    { colunas: -2 * lado, linhas: 0 },
  ];
}

/** Rotação seguinte no sentido pedido (0 → 1 → 2 → 3 → 0 no horário). */
export function rotacaoSeguinte(rotacao: Rotacao, sentido: Sentido): Rotacao {
  return ((rotacao + (sentido === 'horario' ? 1 : 3)) % 4) as Rotacao;
}

/**
 * Gira a peça no sentido pedido. Devolve a peça girada (talvez empurrada) ou `null` se
 * nenhuma posição couber. `cabe` diz se uma peça cabe no poço.
 */
export function girarComEmpurrao(
  peca: PecaEmJogo,
  sentido: Sentido,
  cabe: (peca: PecaEmJogo) => boolean,
): PecaEmJogo | null {
  const rotacao = rotacaoSeguinte(peca.rotacao, sentido);
  const tentativas = [...empurroes(sentido)];
  const acimaDoTopo = -Math.min(0, ...celulasDaPeca({ ...peca, rotacao }).map(([l]) => l));
  if (acimaDoTopo > 0) {
    for (const e of empurroes(sentido)) {
      if (e.linhas === 0) tentativas.push({ colunas: e.colunas, linhas: acimaDoTopo });
    }
  }
  for (const e of tentativas) {
    const tentativa: PecaEmJogo = {
      ...peca,
      rotacao,
      linha: peca.linha + e.linhas,
      coluna: peca.coluna + e.colunas,
    };
    if (cabe(tentativa)) return tentativa;
  }
  return null;
}
