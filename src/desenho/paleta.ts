/**
 * Paleta das 7 formas no tema Cascata (issue #6, F18 e F19).
 *
 * Cada forma é uma "pedra" de rio ou um tom de água, com:
 * - uma cor própria que NÃO repete o esquema tradicional do gênero (ver teste em
 *   tests/paleta.test.ts);
 * - uma luminância própria, espaçada das outras (~28 níveis de cinza entre vizinhas);
 * - um desenho (padrão) próprio, para continuar distinguível em tons de cinza.
 */
import type { Forma } from '../logica/tipos';

export type Padrao =
  | 'estratos' // linhas horizontais de sedimento
  | 'pintas' // pintas claras de rocha porosa
  | 'ondas' // duas ondas
  | 'divisas' // setas em V
  | 'listras' // listras diagonais
  | 'bolhas' // bolhas de ar
  | 'anel'; // ondulação concêntrica (gota na água)

export interface EstiloForma {
  /** Nome do material, só para documentação e para o "Como jogar". */
  nome: string;
  /** Cor média do bloco. */
  base: string;
  /** Tom claro (luz de cima). */
  claro: string;
  /** Tom escuro (sombra de baixo). */
  escuro: string;
  /** Cor do desenho sobre o bloco. */
  traco: string;
  padrao: Padrao;
}

export const ESTILO_FORMAS: Record<Forma, EstiloForma> = {
  J: {
    nome: 'Espuma',
    base: '#ddf6f1',
    claro: '#ffffff',
    escuro: '#a9ddd6',
    traco: '#4fa9a6',
    padrao: 'bolhas',
  },
  I: {
    nome: 'Areia',
    base: '#ebd29a',
    claro: '#fbecc6',
    escuro: '#bc9e60',
    traco: '#9a7d45',
    padrao: 'estratos',
  },
  T: {
    nome: 'Turquesa',
    base: '#3cd3c6',
    claro: '#9af2e8',
    escuro: '#1a9a93',
    traco: '#e8fffb',
    padrao: 'ondas',
  },
  Z: {
    nome: 'Jade',
    base: '#58af7a',
    claro: '#93d6aa',
    escuro: '#357c53',
    traco: '#1f5a39',
    padrao: 'listras',
  },
  L: {
    nome: 'Ametista',
    base: '#8478c4',
    claro: '#b9aff0',
    escuro: '#5a4f99',
    traco: '#e3ddff',
    padrao: 'anel',
  },
  S: {
    nome: 'Lago fundo',
    base: '#2f70bc',
    claro: '#6ba3e6',
    escuro: '#1c4c88',
    traco: '#bfe0ff',
    padrao: 'divisas',
  },
  O: {
    nome: 'Basalto',
    base: '#3b4a66',
    claro: '#6a7b9a',
    escuro: '#232e44',
    traco: '#b8c6dc',
    padrao: 'pintas',
  },
};

/** Ordem de exibição (da mais clara para a mais escura), usada no "Como jogar" e em testes. */
export const FORMAS_POR_LUMINANCIA: Forma[] = ['J', 'I', 'T', 'Z', 'L', 'S', 'O'];

/** Luminância em tons de cinza (0–255), pela fórmula Rec. 709 sobre os valores sRGB. */
export function luminanciaCinza(hex: string): number {
  const n = parseInt(hex.slice(1), 16);
  const r = (n >> 16) & 255;
  const g = (n >> 8) & 255;
  const b = n & 255;
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
