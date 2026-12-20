/**
 * Receitas dos efeitos sonoros do Cascata, como dados puros (sem Web Audio).
 *
 * Cada efeito é uma lista de camadas: tons (osciladores) e ruído filtrado (água). O tocador em
 * `som.ts` só transforma essas camadas em nós de áudio. Separar assim deixa as regras do som
 * testáveis sem navegador, como a de que o som da corrente fica mais agudo a cada elo.
 */

export type Onda = 'sine' | 'triangle' | 'square' | 'sawtooth';
export type Filtro = 'lowpass' | 'highpass' | 'bandpass';

/** Um oscilador com envelope de ataque curto e decaimento exponencial. */
export interface CamadaTom {
  tipo: 'tom';
  onda: Onda;
  /** Frequência inicial, em Hz. */
  freq: number;
  /** Frequência ao fim da duração (glissando exponencial). Ausente: constante. */
  freqFinal?: number;
  /** Atraso a partir do disparo do efeito, em segundos. */
  inicio: number;
  /** Duração até o silêncio, em segundos. */
  duracao: number;
  /** Volume de pico (0 a 1, antes do volume geral). */
  volume: number;
}

/** Ruído branco passado por um filtro: respingo, borbulha, deslize de água. */
export interface CamadaRuido {
  tipo: 'ruido';
  filtro: Filtro;
  freq: number;
  freqFinal?: number;
  /** Fator Q do filtro. */
  q: number;
  inicio: number;
  duracao: number;
  volume: number;
}

export type Camada = CamadaTom | CamadaRuido;
export type Efeito = readonly Camada[];

/** Frequência do elo 1 (Lá 440 Hz). */
export const FREQ_ELO_BASE = 440;
/** Escala pentatônica maior, em semitons a partir da base: cada elo sobe um degrau. */
const PENTATONICA = [0, 2, 4, 7, 9] as const;

/**
 * Frequência do som da corrente no elo `n` (1, 2, 3…). Sobe um degrau da escala pentatônica a
 * cada elo e continua subindo de oitava em oitava, então é estritamente crescente em `n`.
 */
export function frequenciaDoElo(n: number): number {
  const elo = Math.max(1, Math.floor(Number.isFinite(n) ? n : 1));
  const degrau = elo - 1;
  const semitons = 12 * Math.floor(degrau / PENTATONICA.length) + PENTATONICA[degrau % PENTATONICA.length];
  return FREQ_ELO_BASE * 2 ** (semitons / 12);
}

/** Toque curto e seco ao mover a peça (repete rápido ao segurar, então é discreto). */
export const MOVER: Efeito = [{ tipo: 'tom', onda: 'triangle', freq: 330, freqFinal: 300, inicio: 0, duracao: 0.04, volume: 0.14 }];

/** "Plim" ascendente ao girar. */
export const GIRAR: Efeito = [{ tipo: 'tom', onda: 'triangle', freq: 520, freqFinal: 780, inicio: 0, duracao: 0.08, volume: 0.13 }];

/** Bolha baixa ao guardar ou trocar a peça da reserva. */
export const GUARDAR: Efeito = [
  { tipo: 'tom', onda: 'sine', freq: 300, freqFinal: 600, inicio: 0, duracao: 0.09, volume: 0.16 },
  { tipo: 'tom', onda: 'sine', freq: 450, freqFinal: 900, inicio: 0.06, duracao: 0.08, volume: 0.1 },
];

/** Deslize de água descendo, na queda instantânea (o assentar vem logo depois). */
export const QUEDA_INSTANTANEA: Efeito = [
  { tipo: 'ruido', filtro: 'bandpass', freq: 2400, freqFinal: 500, q: 1.2, inicio: 0, duracao: 0.12, volume: 0.22 },
];

/** Pedra molhada encostando: baque grave com um respingo curto. */
export const ASSENTAR: Efeito = [
  { tipo: 'tom', onda: 'sine', freq: 170, freqFinal: 62, inicio: 0, duracao: 0.16, volume: 0.42 },
  { tipo: 'ruido', filtro: 'lowpass', freq: 1100, freqFinal: 400, q: 0.7, inicio: 0, duracao: 0.07, volume: 0.14 },
];

/** Fragmento caindo na cascata: uma gota curta e grave. */
export const CAIR_FRAGMENTO: Efeito = [
  { tipo: 'tom', onda: 'sine', freq: 260, freqFinal: 140, inicio: 0, duracao: 0.06, volume: 0.1 },
];

/**
 * Limpeza do elo `elo` com `linhas` linhas: um respingo de água (maior quanto mais linhas) e o
 * sino da corrente, na frequência do elo. A partir do elo 2 o sino ganha brilho e uma gota que
 * sobe até a nota, para a corrente se destacar.
 */
export function limpeza(linhas: number, elo: number): Efeito {
  const n = Math.max(1, Math.min(Math.floor(linhas) || 1, 8));
  const f = frequenciaDoElo(elo);
  const camadas: Camada[] = [
    { tipo: 'ruido', filtro: 'bandpass', freq: 500, freqFinal: 2600 + 300 * n, q: 0.9, inicio: 0, duracao: 0.22 + 0.05 * n, volume: 0.2 + 0.03 * n },
    { tipo: 'tom', onda: 'sine', freq: f, inicio: 0.02, duracao: 0.55, volume: 0.24 },
    { tipo: 'tom', onda: 'triangle', freq: f * 2, inicio: 0.02, duracao: 0.25, volume: 0.05 },
  ];
  // Uma nota a mais por linha além da primeira: arpejo curto sobre a nota do elo.
  for (let i = 1; i < n; i++) {
    camadas.push({ tipo: 'tom', onda: 'sine', freq: f * 2 ** ((PENTATONICA[i % 5] + 12 * Math.floor(i / 5)) / 12), inicio: 0.02 + 0.045 * i, duracao: 0.3, volume: 0.1 });
  }
  if (elo >= 2) {
    camadas.push(
      { tipo: 'tom', onda: 'sine', freq: f / 2, freqFinal: f, inicio: 0, duracao: 0.09, volume: 0.16 },
      { tipo: 'tom', onda: 'sine', freq: f * 3, inicio: 0.03, duracao: 0.4, volume: 0.06 },
    );
  }
  return camadas;
}

/** Fim de jogo: três notas descendo devagar. */
export const FIM: Efeito = [
  { tipo: 'tom', onda: 'triangle', freq: 392, inicio: 0, duracao: 0.35, volume: 0.18 },
  { tipo: 'tom', onda: 'triangle', freq: 330, inicio: 0.22, duracao: 0.35, volume: 0.18 },
  { tipo: 'tom', onda: 'triangle', freq: 262, freqFinal: 196, inicio: 0.44, duracao: 0.7, volume: 0.2 },
];
