/**
 * Botões de toque do celular (issue #5): mover para os lados, girar (horário), acelerar,
 * queda instantânea e guardar. O botão de pausa fica junto do mudo, em `src/celular.ts`.
 *
 * - Cada botão age no `pointerdown`, sem esperar o dedo sair (sem o atraso do `click`).
 * - Segurar ◀/▶ repete o movimento como o teclado; segurar "Acelerar" continua descendo.
 * - Vários dedos ao mesmo tempo funcionam: cada dedo segura o seu botão.
 * - A repetição anda pelo `atualizar(ms)` do laço do jogo, então para sozinha na pausa.
 */
import type { Comando } from '../logica/partida';

/** Mesmos tempos do teclado: atraso antes de repetir e intervalo da repetição, em ms. */
export const ATRASO_REPETICAO = 170;
export const INTERVALO_REPETICAO = 50;
/** Intervalo da descida enquanto "Acelerar" está apertado, em ms. */
export const INTERVALO_ACELERAR = 50;

export interface DefinicaoBotao {
  comando: Comando;
  /** Texto curto visível embaixo do ícone. */
  rotulo: string;
  /** Nome completo para leitores de tela. */
  descricao: string;
  /** Classe usada pelo layout para posicionar o botão. */
  area: string;
  icone: string;
  /** Segurar repete: atraso antes da primeira repetição (ms). Ausente: não repete. */
  atraso?: number;
  intervalo?: number;
}

const svg = (caminho: string) =>
  `<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">${caminho}</svg>`;
const traco = 'fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"';

export const BOTOES: readonly DefinicaoBotao[] = [
  {
    comando: 'esquerda', rotulo: 'Esquerda', descricao: 'Mover para a esquerda', area: 'toque-esquerda',
    icone: svg(`<path ${traco} d="M15 5l-7 7 7 7"/>`), atraso: ATRASO_REPETICAO, intervalo: INTERVALO_REPETICAO,
  },
  {
    comando: 'direita', rotulo: 'Direita', descricao: 'Mover para a direita', area: 'toque-direita',
    icone: svg(`<path ${traco} d="M9 5l7 7-7 7"/>`), atraso: ATRASO_REPETICAO, intervalo: INTERVALO_REPETICAO,
  },
  {
    comando: 'acelerar', rotulo: 'Acelerar', descricao: 'Acelerar a queda', area: 'toque-acelerar',
    icone: svg(`<path ${traco} d="M6 8l6 6 6-6"/>`), atraso: INTERVALO_ACELERAR, intervalo: INTERVALO_ACELERAR,
  },
  {
    comando: 'quedaInstantanea', rotulo: 'Queda', descricao: 'Queda instantânea', area: 'toque-queda',
    icone: svg(`<path ${traco} d="M6 5l6 6 6-6M6 11l6 6 6-6"/><path fill="currentColor" d="M5 19h14v2H5z"/>`),
  },
  {
    comando: 'guardar', rotulo: 'Guardar', descricao: 'Guardar a peça na reserva', area: 'toque-guardar',
    icone: svg(`<rect ${traco} x="4" y="7" width="16" height="13" rx="2"/><path ${traco} d="M12 3v9M8.5 8.5L12 12l3.5-3.5"/>`),
  },
  {
    comando: 'girarHorario', rotulo: 'Girar', descricao: 'Girar no sentido horário', area: 'toque-girar',
    icone: svg(`<path ${traco} d="M19 12a7 7 0 1 1-2.05-4.95"/><path ${traco} d="M19 4v4.5h-4.5"/>`),
  },
];

interface Segurado {
  def: DefinicaoBotao;
  espera: number;
}

export class Toque {
  /** Botões apertados, por dedo (pointerId). */
  private readonly dedos = new Map<number, HTMLButtonElement>();
  /** Repetições em curso, por comando. */
  private readonly segurados = new Map<Comando, Segurado>();
  private readonly botoes: HTMLButtonElement[] = [];
  private readonly desfazer: (() => void)[] = [];

  constructor(
    container: HTMLElement,
    private readonly aoComando: (comando: Comando) => void,
  ) {
    const doc = container.ownerDocument;
    for (const def of BOTOES) {
      const botao = doc.createElement('button');
      botao.type = 'button';
      botao.className = `cascata-botao botao-toque ${def.area}`;
      botao.dataset.comando = def.comando;
      botao.tabIndex = -1; // é controle de toque; no teclado valem as teclas
      botao.setAttribute('aria-label', def.descricao);
      botao.innerHTML = `${def.icone}<span class="rotulo-toque">${def.rotulo}</span>`;
      this.ouvir(botao, 'pointerdown', (e) => this.apertou(def, botao, e as PointerEvent));
      for (const fim of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) {
        this.ouvir(botao, fim, (e) => this.soltou((e as PointerEvent).pointerId));
      }
      this.ouvir(botao, 'contextmenu', (e) => e.preventDefault());
      container.appendChild(botao);
      this.botoes.push(botao);
    }
    // Safari do iPhone: sem lupa, sem menu de toque longo e sem zoom de toque duplo nos botões.
    this.ouvir(container, 'touchstart', (e) => e.preventDefault(), { passive: false });
    this.ouvir(container, 'touchmove', (e) => e.preventDefault(), { passive: false });
  }

  /** Chamar a cada quadro em que a partida roda, com o tempo passado, para as repetições. */
  atualizar(ms: number): void {
    if (!(ms > 0)) return;
    for (const segurado of this.segurados.values()) {
      const intervalo = segurado.def.intervalo ?? INTERVALO_REPETICAO;
      segurado.espera -= ms;
      let guarda = 0;
      while (segurado.espera <= 0 && guarda++ < 20) {
        this.aoComando(segurado.def.comando);
        segurado.espera += intervalo;
      }
      if (segurado.espera <= 0) segurado.espera = intervalo;
    }
  }

  /** Esquece os botões segurados (ao pausar, trocar de tela ou perder o foco). */
  soltarTudo(): void {
    this.segurados.clear();
    this.dedos.clear();
    for (const botao of this.botoes) botao.classList.remove('ativo');
  }

  desligar(): void {
    this.soltarTudo();
    for (const desfaz of this.desfazer.splice(0)) desfaz();
    for (const botao of this.botoes.splice(0)) botao.remove();
  }

  private apertou(def: DefinicaoBotao, botao: HTMLButtonElement, e: PointerEvent): void {
    if (e.button !== undefined && e.button > 0) return; // só o botão principal do mouse
    e.preventDefault();
    try {
      botao.setPointerCapture(e.pointerId);
    } catch {
      // Sem captura o botão ainda funciona; só o soltar fora dele que não é visto.
    }
    this.dedos.set(e.pointerId, botao);
    botao.classList.add('ativo');
    if (def.atraso !== undefined) {
      // Esquerda e direita se excluem, como no teclado: vale o último apertado.
      if (def.comando === 'esquerda') this.segurados.delete('direita');
      if (def.comando === 'direita') this.segurados.delete('esquerda');
      this.segurados.set(def.comando, { def, espera: def.atraso });
    }
    this.aoComando(def.comando);
  }

  private soltou(pointerId: number): void {
    const botao = this.dedos.get(pointerId);
    if (!botao) return;
    this.dedos.delete(pointerId);
    // Outro dedo ainda pode estar no mesmo botão.
    if ([...this.dedos.values()].includes(botao)) return;
    botao.classList.remove('ativo');
    const comando = botao.dataset.comando as Comando;
    this.segurados.delete(comando);
  }

  private ouvir(
    alvo: EventTarget,
    tipo: string,
    fn: (e: Event) => void,
    opcoes?: AddEventListenerOptions,
  ): void {
    alvo.addEventListener(tipo, fn, opcoes);
    this.desfazer.push(() => alvo.removeEventListener(tipo, fn, opcoes));
  }
}
