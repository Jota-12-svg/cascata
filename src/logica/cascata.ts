/**
 * Cascata e corrente: a regra própria do Cascata (rubrica F7 e F8).
 *
 * Lógica pura, sem navegador. Nenhuma função altera o poço recebido: todas devolvem
 * poços novos. Os objetos Bloco são compartilhados entre os poços, porque não mudam.
 *
 * Vocabulário (CONTEXT.md):
 * - limpeza: as linhas completas de um mesmo instante somem juntas;
 * - fragmento: blocos encostados lado a lado (não na diagonal) que vieram da mesma peça;
 * - cascata: depois de uma limpeza, todo fragmento sem apoio cai, em passos de 1 linha,
 *   todos juntos, até nenhum ficar sem apoio;
 * - corrente: as limpezas encadeadas a partir de uma peça assentada. Cada uma é um elo,
 *   e o elo n multiplica os pontos da sua limpeza por n.
 *
 * A Partida chama `resolverCorrente(poco, nivel)` ao assentar a peça e percorre os
 * `passos` no tempo. Cada passo traz o poço de DEPOIS dele. O passo de queda traz também
 * as células que descem (`caindo`), para o desenho animar a queda.
 */
import type { Poco, Posicao } from './tipos';

/** Blocos encostados lado a lado (não na diagonal) que vieram da mesma peça. */
export interface Fragmento {
  peca: number;
  /** Ordenadas de cima para baixo e da esquerda para a direita. */
  celulas: Posicao[];
}

/** Uma limpeza dentro de uma corrente. */
export interface Elo {
  /** 1 = a limpeza da própria peça, 2 = a primeira provocada pela cascata, e assim por diante. */
  numero: number;
  /** Quantas linhas sumiram juntas nesta limpeza. */
  linhas: number;
  /** Pontos desta limpeza: base(linhas) × nível × elo. */
  pontos: number;
}

/** Um passo da corrente, na ordem em que acontece. `poco` é o poço logo DEPOIS do passo. */
export type PassoCorrente =
  | {
      tipo: 'limpeza';
      poco: Poco;
      elo: number;
      /** Igual ao elo: o elo n multiplica a limpeza por n. */
      multiplicador: number;
      /** Índices das linhas que sumiram (a linha 0 é o topo). */
      linhasLimpas: number[];
      pontos: number;
    }
  | {
      tipo: 'queda';
      poco: Poco;
      /** Elo cuja limpeza provocou esta queda. */
      elo: number;
      /** Células que descem 1 linha neste passo, na posição de ANTES do passo. */
      caindo: Posicao[];
    };

/** O que acontece depois que uma peça assenta. */
export interface ResultadoCorrente {
  passos: PassoCorrente[];
  /** Poço depois que a corrente termina. */
  pocoFinal: Poco;
  /** Vazio se a peça assentada não completou nenhuma linha. */
  elos: Elo[];
  /** Soma dos pontos dos elos. */
  pontos: number;
  /** Total de linhas limpas na corrente. */
  linhas: number;
}

// ---------------------------------------------------------------------------
// Pontos e nível (F7)
// ---------------------------------------------------------------------------

const BASE_ATE_4 = [0, 100, 250, 450, 700];

/** Base de uma limpeza: 1 = 100, 2 = 250, 3 = 450, 4 = 700; com 5 ou mais, 700 + 250 × (linhas − 4). */
export function basePontos(linhas: number): number {
  if (!Number.isInteger(linhas) || linhas <= 0) return 0;
  return linhas <= 4 ? BASE_ATE_4[linhas] : 700 + 250 * (linhas - 4);
}

/** Pontos de uma limpeza: base(linhas) × nível × elo. */
export function pontosDaLimpeza(linhas: number, nivel: number, elo: number): number {
  return basePontos(linhas) * nivel * elo;
}

/** Nível = 1 + ⌊linhas limpas ÷ 10⌋ (as linhas das correntes contam). */
export function nivelPorLinhas(linhas: number): number {
  return 1 + Math.floor(Math.max(0, linhas) / 10);
}

// ---------------------------------------------------------------------------
// Limpeza
// ---------------------------------------------------------------------------

function copiar(poco: Poco): Poco {
  return poco.map((linha) => linha.slice());
}

/** Índices das linhas completas, de cima para baixo. */
export function linhasCompletas(poco: Poco): number[] {
  const cheias: number[] = [];
  poco.forEach((linha, i) => {
    if (linha.length > 0 && linha.every((celula) => celula !== null)) cheias.push(i);
  });
  return cheias;
}

/**
 * Esvazia as linhas indicadas. Nada desce aqui: quem desce o que ficou sem apoio é a
 * cascata, fragmento por fragmento.
 */
export function limparLinhas(poco: Poco, linhas: readonly number[]): Poco {
  const novo = copiar(poco);
  for (const i of linhas) {
    if (i >= 0 && i < novo.length) novo[i] = novo[i].map(() => null);
  }
  return novo;
}

// ---------------------------------------------------------------------------
// Fragmentos e apoio (F8)
// ---------------------------------------------------------------------------

const VIZINHOS: readonly Posicao[] = [
  [-1, 0],
  [1, 0],
  [0, -1],
  [0, 1],
];

interface Rotulagem {
  fragmentos: Fragmento[];
  /** Índice do fragmento de cada célula, ou -1 se vazia. */
  rotulo: number[][];
}

function rotular(poco: Poco): Rotulagem {
  const rotulo = poco.map((linha) => linha.map(() => -1));
  const fragmentos: Fragmento[] = [];

  for (let l = 0; l < poco.length; l++) {
    for (let c = 0; c < poco[l].length; c++) {
      const bloco = poco[l][c];
      if (bloco === null || rotulo[l][c] !== -1) continue;

      const id = fragmentos.length;
      const celulas: Posicao[] = [];
      const pilha: Posicao[] = [[l, c]];
      rotulo[l][c] = id;
      while (pilha.length > 0) {
        const atual = pilha.pop() as Posicao;
        celulas.push(atual);
        for (const [dl, dc] of VIZINHOS) {
          const nl = atual[0] + dl;
          const nc = atual[1] + dc;
          const vizinho = poco[nl]?.[nc];
          if (vizinho && vizinho.peca === bloco.peca && rotulo[nl][nc] === -1) {
            rotulo[nl][nc] = id;
            pilha.push([nl, nc]);
          }
        }
      }
      celulas.sort(porLinhaEColuna);
      fragmentos.push({ peca: bloco.peca, celulas });
    }
  }
  return { fragmentos, rotulo };
}

function porLinhaEColuna(a: Posicao, b: Posicao): number {
  return a[0] - b[0] || a[1] - b[1];
}

/** Todos os fragmentos do poço, na ordem em que aparecem lendo de cima para baixo. */
export function encontrarFragmentos(poco: Poco): Fragmento[] {
  return rotular(poco).fragmentos;
}

/**
 * Marca quais fragmentos têm apoio. Um fragmento tem apoio se algum bloco dele está no
 * fundo ou logo acima de um bloco de fragmento com apoio: o apoio sobe a partir do fundo.
 */
function marcarApoio({ fragmentos, rotulo }: Rotulagem): boolean[] {
  const apoiado = fragmentos.map(() => false);
  const fila: number[] = [];
  const marcar = (id: number) => {
    if (id >= 0 && !apoiado[id]) {
      apoiado[id] = true;
      fila.push(id);
    }
  };
  for (const id of rotulo[rotulo.length - 1] ?? []) marcar(id);
  for (let i = 0; i < fila.length; i++) {
    for (const [linha, coluna] of fragmentos[fila[i]].celulas) {
      if (linha > 0) marcar(rotulo[linha - 1][coluna]);
    }
  }
  return apoiado;
}

/** Os fragmentos sem apoio: os que cairiam no próximo passo da cascata. */
export function fragmentosSemApoio(poco: Poco): Fragmento[] {
  const rotulagem = rotular(poco);
  const apoiado = marcarApoio(rotulagem);
  return rotulagem.fragmentos.filter((_, i) => !apoiado[i]);
}

/**
 * Um passo da cascata: todos os fragmentos sem apoio descem 1 linha juntos. Devolve o
 * poço depois do passo e as células que desceram (na posição de antes), ou null se
 * nenhum fragmento está sem apoio.
 */
export function passoDeQueda(poco: Poco): { poco: Poco; caindo: Posicao[] } | null {
  const soltos = fragmentosSemApoio(poco);
  if (soltos.length === 0) return null;

  const caindo = soltos.flatMap((f) => f.celulas).sort(porLinhaEColuna);
  const novo = copiar(poco);
  // Um bloco sem apoio nunca está no fundo nem logo acima de um bloco parado, então a
  // célula de destino está vazia ou é a de outro bloco que também desce.
  for (const [linha, coluna] of caindo) novo[linha][coluna] = null;
  for (const [linha, coluna] of caindo) novo[linha + 1][coluna] = poco[linha][coluna];
  return { poco: novo, caindo };
}

/** A cascata inteira: passos de 1 linha até nenhum fragmento ficar sem apoio. */
export function cascata(poco: Poco): { poco: Poco; passos: { poco: Poco; caindo: Posicao[] }[] } {
  const passos: { poco: Poco; caindo: Posicao[] }[] = [];
  let atual = poco;
  // Nenhum bloco desce mais que a altura do poço, e cada passo desce pelo menos um.
  for (let guarda = 0; guarda < poco.length; guarda++) {
    const passo = passoDeQueda(atual);
    if (passo === null) break;
    passos.push(passo);
    atual = passo.poco;
  }
  return { poco: atual, passos };
}

// ---------------------------------------------------------------------------
// Corrente (F7 e F8)
// ---------------------------------------------------------------------------

/**
 * Resolve a corrente provocada por uma peça que acabou de assentar (o poço já tem os
 * blocos dela).
 *
 * Enquanto houver linha completa: limpeza (o próximo elo), depois a cascata até nada
 * mais cair, e só então nova verificação. Todos os elos usam o `nivel` recebido, o do
 * momento em que a peça assentou. O nível novo só vale depois da corrente (F7).
 */
export function resolverCorrente(poco: Poco, nivel: number): ResultadoCorrente {
  const elos: Elo[] = [];
  const passos: PassoCorrente[] = [];
  let atual = poco;
  let pontos = 0;
  let linhas = 0;

  for (;;) {
    const cheias = linhasCompletas(atual);
    if (cheias.length === 0) break;

    const elo = elos.length + 1;
    const pontosDoElo = pontosDaLimpeza(cheias.length, nivel, elo);
    elos.push({ numero: elo, linhas: cheias.length, pontos: pontosDoElo });
    pontos += pontosDoElo;
    linhas += cheias.length;

    atual = limparLinhas(atual, cheias);
    passos.push({ tipo: 'limpeza', poco: atual, elo, multiplicador: elo, linhasLimpas: cheias, pontos: pontosDoElo });

    const queda = cascata(atual);
    for (const passo of queda.passos) {
      passos.push({ tipo: 'queda', poco: passo.poco, elo, caindo: passo.caindo });
    }
    atual = queda.poco;
  }

  return { passos, pocoFinal: atual, elos, pontos, linhas };
}

// ---------------------------------------------------------------------------
// Tempo de cada passo na tela
// ---------------------------------------------------------------------------

/** Duração de cada tipo de passo da corrente, em milissegundos. Zero resolve na hora. */
export interface TemposCorrente {
  /** O sumiço das linhas de uma limpeza. */
  limpeza: number;
  /** Cada passo de queda de 1 linha da cascata. */
  queda: number;
}

/** Ritmo do jogo na tela: a limpeza demora o bastante para ser vista, e a queda escorre. */
export const TEMPOS_CORRENTE_TELA: Readonly<TemposCorrente> = { limpeza: 350, queda: 80 };

/** Duração de um passo conforme os tempos. */
export function duracaoDoPasso(passo: PassoCorrente, tempos: TemposCorrente): number {
  const ms = passo.tipo === 'limpeza' ? tempos.limpeza : tempos.queda;
  return Number.isFinite(ms) && ms > 0 ? ms : 0;
}

/** O passo como o estado da partida o mostra: sem o poço, e em objetos novos. */
export type DescricaoPasso =
  | { tipo: 'limpeza'; elo: number; multiplicador: number; linhasLimpas: number[]; pontos: number }
  | { tipo: 'queda'; elo: number; caindo: Posicao[] };

/**
 * A corrente em andamento, para o desenho. Durante o passo, o poço da partida ainda é o
 * de ANTES dele: na limpeza, as `linhasLimpas` ainda estão cheias e somem quando o
 * progresso chega a 1; na queda, cada célula de `caindo` desce de `linha` para
 * `linha + 1` conforme o progresso.
 */
export interface EstadoCorrente {
  /** Elo do passo atual: o da limpeza, ou o da limpeza que provocou a queda. */
  elo: number;
  /** Igual ao elo: o elo n multiplica a limpeza por n. */
  multiplicador: number;
  passo: DescricaoPasso;
  /** Quanto do passo atual já passou, de 0 a 1. */
  progresso: number;
  /** Posição do passo atual (a partir de 0) e total de passos da corrente. */
  indice: number;
  total: number;
}

export function descreverPasso(passo: PassoCorrente): DescricaoPasso {
  if (passo.tipo === 'limpeza') {
    const { elo, multiplicador, linhasLimpas, pontos } = passo;
    return { tipo: 'limpeza', elo, multiplicador, linhasLimpas: linhasLimpas.slice(), pontos };
  }
  return { tipo: 'queda', elo: passo.elo, caindo: passo.caindo.map(([l, c]) => [l, c] as const) };
}
