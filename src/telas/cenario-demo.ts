/**
 * Cenário da animação do "Como jogar": uma peça completa uma linha, o que fica sem apoio
 * despenca (cascata) e completa outra linha (corrente, elo 2).
 *
 * Usa a Partida de verdade (src/logica): a animação mostra exatamente a regra do jogo.
 * Código puro, testável sem navegador.
 */
import { criarPartida, type Comando, type Partida } from '../logica/partida';
import { COLUNAS, LINHAS, type Bloco, type Forma, type Poco } from '../logica/tipos';

/** Linhas do fundo do poço mostradas na animação. */
export const LINHAS_VISIVEIS_DEMO = 7;

/**
 * As linhas de baixo do poço. Cada letra é uma peça diferente; `.` é vazio.
 * - Linha de baixo: falta só a 1ª coluna.
 * - Penúltima: faltam as 2 últimas colunas, onde a peça quadrada vai encaixar.
 * - `v`: pedaço de peça em pé sobre a penúltima linha. Quando ela some, ele despenca para o
 *   buraco da linha de baixo e a completa: segundo elo.
 */
const DESENHO = [
  'v.........',
  'v.........',
  'aabbbccc..',
  '.ddeeffggg',
];

const FORMA_DE: Record<string, Forma> = {
  v: 'L',
  a: 'S',
  b: 'T',
  c: 'J',
  d: 'Z',
  e: 'I',
  f: 'T',
  g: 'S',
};

/** A peça que o jogador encaixa na demonstração. */
export const PECA_DEMO: Forma = 'O';
/** Coluna mais à esquerda onde a peça da demonstração encaixa. */
const COLUNA_ALVO = 8;

export function pocoDemo(): Poco {
  const poco: Poco = Array.from({ length: LINHAS }, () => Array<Bloco | null>(COLUNAS).fill(null));
  const ids = new Map<string, number>();
  const inicio = LINHAS - DESENHO.length;
  DESENHO.forEach((texto, i) => {
    [...texto].forEach((ch, c) => {
      if (ch === '.') return;
      if (!ids.has(ch)) ids.set(ch, ids.size + 1);
      poco[inicio + i][c] = { forma: FORMA_DE[ch], peca: ids.get(ch)! };
    });
  });
  return poco;
}

/** Cria a partida da demonstração. `msPorPasso` é o ritmo de cada passo da corrente. */
export function criarPartidaDemo(msPorPasso: number): Partida {
  return criarPartida({
    poco: pocoDemo(),
    sequencia: [PECA_DEMO, 'T', 'I', 'L', 'J', 'S', 'Z'],
    msPorPassoCorrente: msPorPasso,
  });
}

/**
 * Leva a peça da demonstração, fora da vista, até logo acima das linhas mostradas e já na
 * coluna do encaixe. Assim a animação começa com a peça entrando por cima.
 */
export function prepararDemo(partida: Partida): void {
  const primeiraVisivel = LINHAS - LINHAS_VISIVEIS_DEMO;
  for (let i = 0; i < 100; i++) {
    const peca = partida.estado().peca;
    if (!peca) return;
    const comando = proximoComandoDemo(partida);
    const linhaMax = Math.max(...peca.celulas.map(([l]) => l));
    if (comando === 'acelerar' && linhaMax >= primeiraVisivel - 1) return;
    if (!comando || !partida.aplicar(comando)) return;
  }
}

/**
 * O próximo comando para levar a peça da demonstração até o encaixe: anda para a direita até
 * a coluna certa e depois acelera para baixo. `null` quando não há peça para guiar.
 */
export function proximoComandoDemo(partida: Partida): Comando | null {
  const estado = partida.estado();
  if (estado.fase !== 'caindo' || !estado.peca) return null;
  const colunaMin = Math.min(...estado.peca.celulas.map(([, c]) => c));
  if (colunaMin < COLUNA_ALVO) return 'direita';
  if (colunaMin > COLUNA_ALVO) return 'esquerda';
  return 'acelerar';
}
