/**
 * Teclado do jogo (issue #2, Controle).
 *
 * | Tecla        | Ação                                   |
 * |--------------|----------------------------------------|
 * | ← / →        | mover (segurar repete)                 |
 * | ↑ ou X       | girar no sentido horário               |
 * | Z            | girar no sentido anti-horário          |
 * | ↓            | acelerar (segurar continua acelerando) |
 * | Espaço       | queda instantânea                      |
 * | C ou Shift   | guardar (reserva)                      |
 * | P ou Esc     | pausar e continuar                     |
 * | M            | mudo (ligado de fora, por `registrar`) |
 *
 * Uso no main:
 * ```ts
 * const teclado = new Teclado(window, (comando) => partida.aplicar(comando), {
 *   jogando: () => fluxo.jogando,
 *   alternarPausa: () => fluxo.alternarPausa(),
 * });
 * teclado.registrar('m', () => som.alternarMudo());
 * // a cada quadro com a partida rodando:
 * teclado.atualizar(ms);
 * ```
 * A repetição anda no tempo que o laço passa em `atualizar`, que só é chamado com a partida
 * rodando: na pausa nada repete. Fora da partida (telas), as teclas do jogo ficam livres para
 * a página (Espaço e setas nos botões das telas), e digitar num campo de texto não aciona nada.
 */
import type { Comando } from '../logica/partida';

/** Espera antes de ←/→ começarem a repetir, em ms. */
export const ATRASO_REPETICAO = 170;
/** Intervalo entre repetições de ←/→ depois da espera, em ms. */
export const INTERVALO_REPETICAO = 50;
/** Intervalo entre os passos de ↓ enquanto a tecla está segurada, em ms. */
export const INTERVALO_ACELERAR = 40;

export interface OpcoesTeclado {
  /** Verdadeiro com a partida rodando. Sem isto, o teclado considera que está sempre rodando. */
  jogando?: () => boolean;
  /** P ou Esc. */
  alternarPausa?: () => void;
}

type Direcao = 'esquerda' | 'direita';

/** Teclas de um toque só (`KeyboardEvent.key` em minúsculas). */
const TOQUE: Readonly<Record<string, Comando>> = {
  arrowup: 'girarHorario',
  x: 'girarHorario',
  z: 'girarAntiHorario',
  ' ': 'quedaInstantanea',
  spacebar: 'quedaInstantanea',
  c: 'guardar',
  shift: 'guardar',
};

const DIRECAO: Readonly<Record<string, Direcao>> = {
  arrowleft: 'esquerda',
  arrowright: 'direita',
  left: 'esquerda',
  right: 'direita',
};

const ACELERAR = new Set(['arrowdown', 'down']);
const PAUSA = new Set(['p', 'escape', 'esc']);

/** Repetições no máximo por chamada de `atualizar` (protege contra um quadro muito longo). */
const MAX_REPETICOES_POR_QUADRO = 20;

export class Teclado {
  /** Direções seguradas; a última apertada é a que vale. */
  private direcoes: Direcao[] = [];
  private esperaDirecao = 0;
  private acelerando = false;
  private esperaAcelerar = 0;
  private readonly extras = new Map<string, () => void>();
  private readonly aoApertar = (e: Event) => this.apertou(e as KeyboardEvent);
  private readonly aoSoltar = (e: Event) => this.soltou(e as KeyboardEvent);
  private readonly aoPerderFoco = () => this.soltarTudo();

  constructor(
    private readonly alvo: EventTarget,
    private readonly aoComando: (comando: Comando) => void,
    private readonly opcoes: OpcoesTeclado = {},
  ) {
    alvo.addEventListener('keydown', this.aoApertar);
    alvo.addEventListener('keyup', this.aoSoltar);
    alvo.addEventListener('blur', this.aoPerderFoco);
  }

  /** Liga uma tecla a mais (ex.: 'm' para o mudo). Vale em qualquer tela, menos digitando num campo. */
  registrar(tecla: string, acao: () => void): void {
    this.extras.set(tecla.toLowerCase(), acao);
  }

  /** Chamar a cada quadro com a partida rodando, com o tempo passado: repete ←/→ e ↓ seguradas. */
  atualizar(ms: number): void {
    if (!(ms > 0)) return;
    const direcao = this.direcoes[this.direcoes.length - 1];
    if (direcao) {
      this.esperaDirecao -= ms;
      for (let i = 0; this.esperaDirecao <= 0 && i < MAX_REPETICOES_POR_QUADRO; i++) {
        this.aoComando(direcao);
        this.esperaDirecao += INTERVALO_REPETICAO;
      }
      if (this.esperaDirecao <= 0) this.esperaDirecao = INTERVALO_REPETICAO;
    }
    if (this.acelerando) {
      this.esperaAcelerar -= ms;
      for (let i = 0; this.esperaAcelerar <= 0 && i < MAX_REPETICOES_POR_QUADRO; i++) {
        this.aoComando('acelerar');
        this.esperaAcelerar += INTERVALO_ACELERAR;
      }
      if (this.esperaAcelerar <= 0) this.esperaAcelerar = INTERVALO_ACELERAR;
    }
  }

  /** Esquece as teclas seguradas (ao pausar, trocar de tela ou perder o foco). */
  soltarTudo(): void {
    this.direcoes = [];
    this.acelerando = false;
  }

  desligar(): void {
    this.alvo.removeEventListener('keydown', this.aoApertar);
    this.alvo.removeEventListener('keyup', this.aoSoltar);
    this.alvo.removeEventListener('blur', this.aoPerderFoco);
  }

  private jogando(): boolean {
    return this.opcoes.jogando ? this.opcoes.jogando() : true;
  }

  private apertou(e: KeyboardEvent): void {
    if (typeof e.key !== 'string' || e.ctrlKey || e.metaKey || e.altKey || digitando(e)) return;
    const tecla = e.key.toLowerCase();

    if (PAUSA.has(tecla)) {
      if (!this.opcoes.alternarPausa) return;
      e.preventDefault();
      if (e.repeat) return;
      this.soltarTudo();
      this.opcoes.alternarPausa();
      return;
    }

    const extra = this.extras.get(tecla);
    if (extra) {
      if (!e.repeat) extra();
      return;
    }

    const direcao = DIRECAO[tecla];
    const toque = TOQUE[tecla];
    const acelerar = ACELERAR.has(tecla);
    if (!direcao && !toque && !acelerar) return;
    if (!this.jogando()) return;
    // Com a partida rodando, as teclas do jogo não rolam a página nem acionam botões.
    e.preventDefault();
    if (e.repeat) return;

    if (direcao) {
      this.direcoes = this.direcoes.filter((d) => d !== direcao);
      this.direcoes.push(direcao);
      this.esperaDirecao = ATRASO_REPETICAO;
      this.aoComando(direcao);
    } else if (acelerar) {
      this.acelerando = true;
      this.esperaAcelerar = INTERVALO_ACELERAR;
      this.aoComando('acelerar');
    } else if (toque) {
      this.aoComando(toque);
    }
  }

  private soltou(e: KeyboardEvent): void {
    if (typeof e.key !== 'string') return;
    const tecla = e.key.toLowerCase();
    const direcao = DIRECAO[tecla];
    if (direcao) {
      const eraAVez = this.direcoes[this.direcoes.length - 1] === direcao;
      this.direcoes = this.direcoes.filter((d) => d !== direcao);
      // Soltou a que valia com a outra ainda segurada: a outra volta a valer, com a espera inicial.
      if (eraAVez && this.direcoes.length > 0) this.esperaDirecao = ATRASO_REPETICAO;
    } else if (ACELERAR.has(tecla)) {
      this.acelerando = false;
    }
    if ((direcao || TOQUE[tecla] || ACELERAR.has(tecla)) && !digitando(e) && this.jogando()) {
      e.preventDefault();
    }
  }
}

/** Verdadeiro se a tecla foi digitada num campo de texto (ex.: o apelido dos recordes). */
function digitando(e: Event): boolean {
  const alvo = e.target as { tagName?: unknown; isContentEditable?: unknown } | null;
  if (!alvo || typeof alvo.tagName !== 'string') return false;
  const tag = alvo.tagName.toUpperCase();
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || alvo.isContentEditable === true;
}
