/**
 * Tocador dos efeitos sonoros, gerados na hora pela Web Audio API (sem arquivo de áudio).
 *
 * - O contexto de áudio só nasce num gesto do jogador (toque, clique ou tecla), como exigem o
 *   Chrome e o Safari do iPhone. Antes disso os efeitos são ignorados em silêncio.
 * - O mudo zera o volume geral na hora (silencia até o que já está tocando), deixa de criar
 *   sons novos e fica salvo no navegador.
 * - Erro de áudio nunca derruba o jogo: o som é enfeite, a partida continua sem ele.
 */
import type { Evento } from '../logica/partida';
import * as E from './efeitos';
import { armazenamentoPadrao, gravarMudo, lerMudo, type ArmazenamentoMudo } from './mudo';

/** Volume geral, antes do compressor. */
const VOLUME_GERAL = 0.7;
/** Intervalo mínimo entre duas gotas da cascata, em segundos (evita metralhadora de som). */
const INTERVALO_GOTA = 0.07;

export interface OpcoesSom {
  /** Onde salvar o mudo. Padrão: `localStorage`. `null` desliga a persistência. */
  armazenamento?: ArmazenamentoMudo | null;
  /** Cria o contexto de áudio. Padrão: `AudioContext` (ou `webkitAudioContext` no Safari antigo). */
  criarContexto?: () => AudioContext | null;
}

type OuvinteMudo = (mudo: boolean) => void;

/** O pedaço de `partida.estado()` que o som acompanha (o passo atual da corrente). */
export interface EstadoParaSom {
  corrente: {
    indice: number;
    passo: { tipo: string; elo: number; linhasLimpas?: readonly number[] };
  } | null;
}

function contextoDoNavegador(): AudioContext | null {
  const g = globalThis as unknown as {
    AudioContext?: typeof AudioContext;
    webkitAudioContext?: typeof AudioContext;
  };
  const Construtor = g.AudioContext ?? g.webkitAudioContext;
  return Construtor ? new Construtor() : null;
}

/**
 * Safari do iPhone (Audio Session API): por padrão o Web Audio obedece à chave de
 * silencioso, e quem testa com ela ligada acha que o jogo não tem som. 'playback' toca mesmo
 * assim; quem não quer som usa o mudo do jogo, que suspende o áudio. Nos outros navegadores a
 * API não existe e nada muda.
 */
function usarSessaoDeJogo(): void {
  const nav = (globalThis as { navigator?: { audioSession?: { type: string } } }).navigator;
  const sessao = nav?.audioSession;
  if (!sessao) return;
  try {
    sessao.type = 'playback';
  } catch {
    // Tipo não aceito: fica o padrão do navegador.
  }
}

export class Som {
  private ctx: AudioContext | null = null;
  private saida: GainNode | null = null;
  private ruido: AudioBuffer | null = null;
  private semAudio = false;
  private _mudo: boolean;
  private ultimaGota = -Infinity;
  /** Sincronia com a tela: o main chama acompanharEstado, e os elos tocam no início do passo. */
  private acompanhando = false;
  private emCorrente = false;
  private ultimoPasso = -1;
  private readonly elosTocados = new Set<number>();
  private readonly armazenamento: ArmazenamentoMudo | null;
  private readonly criarContexto: () => AudioContext | null;
  private readonly ouvintes = new Set<OuvinteMudo>();

  constructor(opcoes: OpcoesSom = {}) {
    this.armazenamento = opcoes.armazenamento === undefined ? armazenamentoPadrao() : opcoes.armazenamento;
    this.criarContexto = opcoes.criarContexto ?? contextoDoNavegador;
    this._mudo = lerMudo(this.armazenamento);
  }

  get mudo(): boolean {
    return this._mudo;
  }

  /** Liga ou desliga o mudo, salva a escolha e avisa quem mostra o estado (o botão). */
  definirMudo(mudo: boolean): void {
    if (mudo === this._mudo) return;
    this._mudo = mudo;
    gravarMudo(this.armazenamento, mudo);
    this.aplicarVolume();
    for (const ouvinte of [...this.ouvintes]) ouvinte(mudo);
  }

  alternarMudo(): boolean {
    this.definirMudo(!this._mudo);
    return this._mudo;
  }

  /** Avisa a cada troca do mudo. Devolve a função que cancela o aviso. */
  aoMudarMudo(ouvinte: OuvinteMudo): () => void {
    this.ouvintes.add(ouvinte);
    return () => this.ouvintes.delete(ouvinte);
  }

  /**
   * Chamar dentro de um gesto do jogador: cria o contexto de áudio (na primeira vez) e o
   * retoma se o navegador o suspendeu (aba em segundo plano, ligação no iPhone).
   */
  destravar(): void {
    if (this.semAudio || !this.gestoValido()) return;
    try {
      if (!this.ctx) {
        usarSessaoDeJogo();
        const ctx = this.criarContexto();
        if (!ctx) {
          this.semAudio = true;
          return;
        }
        this.ctx = ctx;
        const compressor = ctx.createDynamicsCompressor();
        compressor.connect(ctx.destination);
        this.saida = ctx.createGain();
        this.saida.connect(compressor);
        this.aplicarVolume();
        // Safari antigo só libera o áudio depois de tocar algo dentro do gesto.
        const vazio = ctx.createBufferSource();
        vazio.buffer = ctx.createBuffer(1, 1, ctx.sampleRate);
        vazio.connect(ctx.destination);
        vazio.start(0);
      }
      if (this._mudo) {
        if (this.ctx.state === 'running') void this.ctx.suspend().catch(() => undefined);
      } else if (this.ctx.state !== 'running') {
        void this.ctx.resume().catch(() => undefined);
      }
    } catch {
      this.semAudio = true;
      this.ctx = null;
      this.saida = null;
    }
  }

  /** Toca um efeito agora. Sem áudio liberado, ou no mudo, não faz nada. */
  tocar(efeito: E.Efeito): void {
    const { ctx, saida } = this;
    if (this._mudo || !ctx || !saida || ctx.state !== 'running') return;
    try {
      const t0 = ctx.currentTime + 0.005;
      for (const camada of efeito) this.tocarCamada(ctx, saida, camada, t0);
    } catch {
      // Som é enfeite: falha de áudio não interrompe a partida.
    }
  }

  /**
   * Traduz um evento da partida no efeito correspondente.
   *
   * A Partida emite `limpeza` e `queda` no FIM de cada passo da corrente, mas a tela mostra o
   * passo desde o INÍCIO. Quando o main também chama `acompanharEstado`, o som de cada elo sai
   * no início do passo, junto com o respingo na tela; o evento só toca o elo que o estado não
   * chegou a mostrar (passo que começou e terminou no mesmo quadro, ou corrente instantânea).
   */
  tratarEvento(evento: Evento): void {
    switch (evento.tipo) {
      case 'moveu':
        this.tocar(E.MOVER);
        break;
      case 'girou':
        this.tocar(E.GIRAR);
        break;
      case 'guardou':
        this.tocar(E.GUARDAR);
        break;
      case 'quedaInstantanea':
        this.tocar(E.QUEDA_INSTANTANEA);
        break;
      case 'assentou':
        this.tocar(E.ASSENTAR);
        break;
      case 'limpeza':
        this.tocarElo(evento.elo, evento.linhas);
        break;
      case 'queda':
        if (!this.acompanhando) this.gota();
        break;
      case 'correnteTerminou':
        this.elosTocados.clear();
        break;
      case 'fim':
        this.tocar(E.FIM);
        break;
      default:
        break;
    }
  }

  tratarEventos(eventos: readonly Evento[]): void {
    for (const evento of eventos) this.tratarEvento(evento);
  }

  /**
   * Chamar a cada quadro com `partida.estado()`: toca o elo (e as gotas da cascata) no
   * instante em que o passo começa na tela.
   */
  acompanharEstado(estado: EstadoParaSom): void {
    this.acompanhando = true;
    const corrente = estado.corrente;
    if (!corrente) {
      this.emCorrente = false;
      return;
    }
    if (!this.emCorrente) {
      this.emCorrente = true;
      this.elosTocados.clear();
      this.ultimoPasso = -1;
    }
    if (corrente.indice === this.ultimoPasso) return;
    this.ultimoPasso = corrente.indice;
    const passo = corrente.passo;
    if (passo.tipo === 'limpeza') this.tocarElo(passo.elo, passo.linhasLimpas?.length ?? 1);
    else this.gota();
  }

  /** Toca a limpeza do elo uma vez só por corrente, viesse do estado ou do evento. */
  private tocarElo(elo: number, linhas: number): void {
    if (this.elosTocados.has(elo)) return;
    this.elosTocados.add(elo);
    this.tocar(E.limpeza(linhas, elo));
  }

  /**
   * Criar ou retomar o áudio antes de qualquer interação com a página faz o Chrome avisar no
   * console (no toque, o primeiro `pointerdown` ainda não conta; o `pointerup` já). Onde o
   * navegador informa a ativação, esperamos a primeira; depois dela o Chrome libera o áudio.
   * No Safari, se o evento não for um gesto, o contexto fica suspenso e o próximo toque o retoma.
   */
  private gestoValido(): boolean {
    const nav = (globalThis as { navigator?: { userActivation?: { hasBeenActive: boolean } } }).navigator;
    const ativacao = nav?.userActivation;
    return !ativacao || ativacao.hasBeenActive;
  }

  private gota(): void {
    const agora = this.ctx?.currentTime ?? 0;
    if (agora - this.ultimaGota < INTERVALO_GOTA) return;
    this.ultimaGota = agora;
    this.tocar(E.CAIR_FRAGMENTO);
  }

  /**
   * Mudo: volume zero na hora e o contexto suspenso, o que libera o áudio do aparelho (a
   * música de outro app volta no iPhone). Sem mudo: volume de volta e o contexto retomado (a
   * troca vem sempre de um gesto, o botão ou a tecla M).
   */
  private aplicarVolume(): void {
    const { ctx, saida } = this;
    if (!ctx || !saida) return;
    try {
      const alvo = this._mudo ? 0 : VOLUME_GERAL;
      saida.gain.cancelScheduledValues(ctx.currentTime);
      saida.gain.setValueAtTime(alvo, ctx.currentTime);
      if (this._mudo) {
        if (ctx.state === 'running') void ctx.suspend().catch(() => undefined);
      } else if (ctx.state !== 'running' && this.gestoValido()) {
        void ctx.resume().catch(() => undefined);
      }
    } catch {
      // Som é enfeite.
    }
  }

  private bufferDeRuido(ctx: AudioContext): AudioBuffer {
    if (!this.ruido) {
      const amostras = ctx.sampleRate;
      const buffer = ctx.createBuffer(1, amostras, ctx.sampleRate);
      const dados = buffer.getChannelData(0);
      for (let i = 0; i < amostras; i++) dados[i] = Math.random() * 2 - 1;
      this.ruido = buffer;
    }
    return this.ruido;
  }

  private tocarCamada(ctx: AudioContext, saida: AudioNode, camada: E.Camada, t0: number): void {
    const inicio = t0 + camada.inicio;
    const fim = inicio + camada.duracao;
    const envelope = ctx.createGain();
    envelope.gain.setValueAtTime(0.0001, inicio);
    envelope.gain.linearRampToValueAtTime(camada.volume, inicio + 0.006);
    envelope.gain.exponentialRampToValueAtTime(0.0001, fim);
    envelope.connect(saida);

    let fonte: AudioScheduledSourceNode;
    if (camada.tipo === 'tom') {
      const osc = ctx.createOscillator();
      osc.type = camada.onda;
      osc.frequency.setValueAtTime(camada.freq, inicio);
      if (camada.freqFinal) osc.frequency.exponentialRampToValueAtTime(camada.freqFinal, fim);
      osc.connect(envelope);
      osc.start(inicio);
      fonte = osc;
    } else {
      const filtro = ctx.createBiquadFilter();
      filtro.type = camada.filtro;
      filtro.Q.value = camada.q;
      filtro.frequency.setValueAtTime(camada.freq, inicio);
      if (camada.freqFinal) filtro.frequency.exponentialRampToValueAtTime(camada.freqFinal, fim);
      filtro.connect(envelope);
      const ruido = ctx.createBufferSource();
      ruido.buffer = this.bufferDeRuido(ctx);
      ruido.connect(filtro);
      // Começa num ponto qualquer do ruído, para dois respingos seguidos não soarem iguais.
      ruido.start(inicio, Math.random() * 0.5);
      fonte = ruido;
    }
    fonte.onended = () => envelope.disconnect();
    fonte.stop(fim + 0.02);
  }
}
