/**
 * Sorteio das peças em rodadas: cada rodada de 7 peças contém as 7 formas, embaralhadas.
 * Determinístico a partir de uma semente, para que testes e o módulo de lógica reproduzam
 * uma partida.
 */
import { FORMAS, type Forma } from './tipos';

/** Gerador pseudoaleatório (mulberry32): mesma semente, mesma sequência. Retorna [0, 1). */
export function geradorAleatorio(semente: number): () => number {
  let s = semente >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export interface OpcoesSorteio {
  /** Semente do embaralhamento. Sem semente, usa uma aleatória. */
  semente?: number;
  /** Peças que saem primeiro, nesta ordem. Depois delas o sorteio segue em rodadas de 7. */
  sequencia?: readonly Forma[];
}

export class Sorteio {
  private readonly fila: Forma[];
  private readonly aleatorio: () => number;

  constructor(opcoes: OpcoesSorteio = {}) {
    this.aleatorio = geradorAleatorio(opcoes.semente ?? Math.floor(Math.random() * 2 ** 32));
    this.fila = [...(opcoes.sequencia ?? [])];
  }

  /** Tira a próxima peça da fila. */
  proxima(): Forma {
    this.garantir(1);
    return this.fila.shift() as Forma;
  }

  /** As próximas `n` peças, na ordem em que vão sair, sem tirá-las da fila. */
  espiar(n: number): Forma[] {
    this.garantir(n);
    return this.fila.slice(0, n);
  }

  private garantir(n: number): void {
    while (this.fila.length < n) this.fila.push(...this.rodada());
  }

  private rodada(): Forma[] {
    const formas = [...FORMAS];
    for (let i = formas.length - 1; i > 0; i--) {
      const j = Math.floor(this.aleatorio() * (i + 1));
      [formas[i], formas[j]] = [formas[j], formas[i]];
    }
    return formas;
  }
}
