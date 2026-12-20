/**
 * Desenho do poço no canvas (issue #6): fundo de água, blocos como pedras molhadas, sombra,
 * peça em jogo e a animação da corrente (linhas virando espuma, fragmentos escorrendo como
 * água, respingos e o rótulo de cada elo).
 *
 * A animação lê o estado da partida (`estado().corrente`). Durante um passo da corrente o
 * poço do estado ainda é o de ANTES dele, e `progresso` vai de 0 a 1:
 * - limpeza: as `linhasLimpas` ainda estão cheias; o desenho as mostra virando espuma;
 * - queda: cada célula de `caindo` desce de `linha` para `linha + 1` com o progresso.
 * O resultado de cada passo é sempre o da lógica (F8: a animação só suaviza). O respingo e
 * o rótulo do elo saem no INÍCIO da limpeza, junto com a espuma.
 *
 * Desempenho (Q5):
 * - devicePixelRatio limitado a 2;
 * - os blocos parados ficam numa camada própria, repintada só nas células que mudam;
 * - por quadro: 1 fundo + 2 fios d'água + 1 camada + peça, sombra, blocos animados e efeitos.
 */
import { COLUNAS, LINHAS, type Forma, type Poco, type Posicao } from '../logica/tipos';
import { desenharBloco, limparSpritesBlocos, spriteBloco } from './blocos';
import { Efeitos, FundoAgua, SpritesAgua } from './agua';

/** Um passo da corrente, como o estado da partida descreve. */
export type VistaPasso =
  | {
      readonly tipo: 'limpeza';
      readonly elo: number;
      readonly multiplicador: number;
      readonly linhasLimpas: readonly number[];
      readonly pontos: number;
    }
  | { readonly tipo: 'queda'; readonly elo: number; readonly caindo: readonly Posicao[] };

/** A corrente em andamento, como o estado da partida descreve. */
export interface VistaCorrente {
  readonly elo: number;
  readonly multiplicador: number;
  readonly passo: VistaPasso;
  /** 0..1 dentro do passo atual. */
  readonly progresso: number;
  /** Posição do passo atual na corrente (a partir de 0). */
  readonly indice: number;
}

/** O que o desenho do poço lê do estado da partida a cada quadro. */
export interface VistaPoco {
  /** Durante a corrente: o poço de antes do passo atual. */
  readonly poco: Poco;
  readonly peca: { readonly forma: Forma; readonly celulas: readonly Posicao[] } | null;
  readonly sombra: readonly Posicao[] | null;
  readonly fase: string;
  readonly corrente: VistaCorrente | null;
}

const DPR_MAXIMO = 2;

export interface OpcoesDesenhoPoco {
  /**
   * Primeira linha do poço a mostrar (padrão 0 = o poço inteiro). Ex.: a demonstração do
   * "Como jogar" mostra só as últimas 7 linhas com `primeiraLinha: LINHAS - 7`.
   */
  primeiraLinha?: number;
}

function prefereMenosMovimento(): boolean {
  return typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
}

export class DesenhoPoco {
  private readonly ctx: CanvasRenderingContext2D;
  /** Lado da célula em px do canvas. */
  private cel = 1;
  private readonly fundo = new FundoAgua();
  private readonly sprites = new SpritesAgua();
  private readonly efeitos = new Efeitos();
  private readonly camada: HTMLCanvasElement;
  private camadaCtx: CanvasRenderingContext2D | null;
  /** O que está pintado em cada célula da camada (0 = vazio), para repintar só o que mudou. */
  private readonly chavesCamada = new Int32Array(LINHAS * COLUNAS);
  private camadaValida = false;
  private readonly animadas = new Set<number>();
  private ultimoTempo = -1;
  private brilho = 0; // clarão do elo (0..1), decai com o tempo
  /** Passo da corrente já anunciado (respingo, rótulo, pingos); -1 fora da corrente. */
  private passoAnunciado = -1;
  private readonly menosMovimento = prefereMenosMovimento();
  private observador: ResizeObserver | null = null;
  private aoRedimensionarJanela: (() => void) | null = null;
  /** Primeira linha mostrada e quantas linhas aparecem. */
  private readonly topo: number;
  private readonly visiveis: number;

  /** Não liga nenhum ouvinte global: para acompanhar o tamanho, chame `acompanharTamanho()`. */
  constructor(
    private readonly canvas: HTMLCanvasElement,
    opcoes: OpcoesDesenhoPoco = {},
  ) {
    this.topo = Math.min(LINHAS - 1, Math.max(0, Math.floor(opcoes.primeiraLinha ?? 0)));
    this.visiveis = LINHAS - this.topo;
    const ctx = canvas.getContext('2d', { alpha: false });
    if (!ctx) throw new Error('Canvas 2D indisponível.');
    this.ctx = ctx;
    this.camada = document.createElement('canvas');
    this.camadaCtx = this.camada.getContext('2d');
  }

  /**
   * Ajusta o canvas ao espaço do elemento pai (proporção 10×20, células inteiras, sem
   * borrar) e passa a acompanhar o redimensionamento e o giro da tela.
   */
  acompanharTamanho(): void {
    const pai = this.canvas.parentElement;
    if (!pai) return;
    const ajustar = () => this.redimensionar(pai.clientWidth, pai.clientHeight);
    ajustar();
    if (typeof ResizeObserver === 'function') {
      this.observador?.disconnect();
      this.observador = new ResizeObserver(ajustar);
      this.observador.observe(pai);
    } else {
      this.aoRedimensionarJanela = ajustar;
      window.addEventListener('resize', ajustar);
    }
  }

  /** Desliga o acompanhamento de tamanho e apaga os efeitos (ex.: ao fechar uma tela). */
  destruir(): void {
    this.observador?.disconnect();
    this.observador = null;
    if (this.aoRedimensionarJanela) window.removeEventListener('resize', this.aoRedimensionarJanela);
    this.aoRedimensionarJanela = null;
    this.reiniciar();
  }

  /** Define o tamanho do poço a partir do espaço disponível, em px CSS. */
  redimensionar(larguraCss: number, alturaCss: number): void {
    if (larguraCss <= 0 || alturaCss <= 0) return;
    const dpr = Math.min(window.devicePixelRatio || 1, DPR_MAXIMO);
    const celCss = Math.max(4, Math.floor(Math.min(larguraCss / COLUNAS, alturaCss / this.visiveis)));
    const cel = Math.max(4, Math.round(celCss * dpr));
    this.canvas.style.width = `${celCss * COLUNAS}px`;
    this.canvas.style.height = `${celCss * this.visiveis}px`;
    if (cel === this.cel && this.canvas.width === cel * COLUNAS) return;
    this.cel = cel;
    this.canvas.width = cel * COLUNAS;
    this.canvas.height = cel * this.visiveis;
    this.camada.width = this.canvas.width;
    this.camada.height = this.canvas.height;
    this.camadaCtx = this.camada.getContext('2d');
    this.camadaValida = false;
    limparSpritesBlocos();
    this.fundo.preparar(this.canvas.width, this.canvas.height, cel);
    this.sprites.preparar(cel);
  }

  /** Apaga efeitos pendentes (nova partida). */
  reiniciar(): void {
    this.efeitos.limpar();
    this.brilho = 0;
    this.passoAnunciado = -1;
    this.camadaValida = false;
  }

  /** Desenha um quadro. `tempo` em ms (o do requestAnimationFrame). */
  desenhar(v: VistaPoco, tempo: number): void {
    const dt = this.ultimoTempo < 0 ? 16 : Math.min(100, Math.max(0, tempo - this.ultimoTempo));
    this.ultimoTempo = tempo;
    const ctx = this.ctx;
    const cel = this.cel;
    const largura = this.canvas.width;
    const altura = this.canvas.height;

    const corrente = v.fase === 'corrente' ? v.corrente : null;
    this.anunciarPasso(corrente);

    this.fundo.desenhar(ctx, tempo, !this.menosMovimento);

    // Blocos parados (camada) e, na corrente, os que estão animando.
    this.animadas.clear();
    if (corrente) {
      const passo = corrente.passo;
      if (passo.tipo === 'limpeza') {
        for (const l of passo.linhasLimpas) for (let c = 0; c < COLUNAS; c++) this.animadas.add(l * COLUNAS + c);
      } else {
        for (const [l, c] of passo.caindo) this.animadas.add(l * COLUNAS + c);
      }
    }
    this.atualizarCamada(v.poco);
    ctx.drawImage(this.camada, 0, 0);
    if (corrente) {
      const p = Math.min(1, Math.max(0, corrente.progresso));
      if (corrente.passo.tipo === 'limpeza') this.desenharLimpeza(v.poco, corrente.passo.linhasLimpas, p);
      else this.desenharQueda(v.poco, corrente.passo.caindo, p);
    }

    // Sombra e peça em jogo.
    if (v.peca) {
      if (v.sombra) {
        for (const [l, c] of v.sombra) {
          if (l >= this.topo) desenharBloco(ctx, v.peca.forma, c * cel, (l - this.topo) * cel, cel, 'sombra');
        }
      }
      for (const [l, c] of v.peca.celulas) {
        if (l >= this.topo) desenharBloco(ctx, v.peca.forma, c * cel, (l - this.topo) * cel, cel);
      }
    }

    // Clarão do elo.
    if (this.brilho > 0.01) {
      ctx.fillStyle = `rgba(143, 240, 228, ${(this.brilho * 0.22).toFixed(3)})`;
      ctx.fillRect(0, 0, largura, altura);
      this.brilho = Math.max(0, this.brilho - dt / 380);
    }

    this.efeitos.atualizar(dt, cel);
    this.efeitos.desenhar(ctx, this.sprites, cel, largura);

    if (v.fase === 'fim') {
      ctx.fillStyle = 'rgba(3, 22, 31, 0.55)';
      ctx.fillRect(0, 0, largura, altura);
    }
  }

  // -------------------------------------------------------------------------------------

  /** No início de cada passo: respingo e rótulo (limpeza) ou pingos (queda). */
  private anunciarPasso(corrente: VistaCorrente | null): void {
    if (!corrente) {
      this.passoAnunciado = -1;
      return;
    }
    if (corrente.indice === this.passoAnunciado) return;
    this.passoAnunciado = corrente.indice;
    const passo = corrente.passo;
    if (passo.tipo === 'limpeza') this.mostrarElo(passo.elo, passo.multiplicador, passo.linhasLimpas, passo.pontos);
    else this.pingos(passo.caindo);
  }

  /**
   * Atualiza a camada dos blocos parados, repintando só as células que mudaram desde o
   * último quadro (na corrente, só as que caem ou somem).
   */
  private atualizarCamada(poco: Poco): void {
    const ctx = this.camadaCtx;
    if (!ctx) return;
    const cel = this.cel;
    const chaves = this.chavesCamada;
    const animadas = this.animadas;
    if (!this.camadaValida) {
      ctx.clearRect(0, 0, this.camada.width, this.camada.height);
      chaves.fill(0);
      this.camadaValida = true;
    }
    for (let l = this.topo; l < LINHAS; l++) {
      const linha = poco[l];
      const y = (l - this.topo) * cel;
      for (let c = 0; c < COLUNAS; c++) {
        const i = l * COLUNAS + c;
        const b = linha ? linha[c] : null;
        const chave = b && !animadas.has(i) ? b.peca * 128 + b.forma.charCodeAt(0) : 0;
        if (chave === chaves[i]) continue;
        chaves[i] = chave;
        ctx.clearRect(c * cel, y, cel, cel);
        if (b && chave) desenharBloco(ctx, b.forma, c * cel, y, cel);
      }
    }
  }

  /** Fragmentos escorrendo: a pedra desce uma linha, com um rastro de água acima. */
  private desenharQueda(poco: Poco, caindo: readonly Posicao[], p: number): void {
    const ctx = this.ctx;
    const cel = this.cel;
    const suave = p * (2 - p); // desacelera no fim do passo
    for (const [l, c] of caindo) {
      const b = poco[l]?.[c];
      if (!b) continue;
      const x = c * cel;
      if (l + 1 < this.topo) continue;
      const y = (l - this.topo + suave) * cel;
      // Rastro só acima do bloco mais alto de cada coluna que cai.
      if (!this.animadas.has((l - 1) * COLUNAS + c)) {
        ctx.drawImage(this.sprites.rastro, x, y - cel * 1.75);
      }
      desenharBloco(ctx, b.forma, x, y, cel);
    }
  }

  /** Linhas da limpeza: as pedras encolhem e viram uma faixa de espuma. */
  private desenharLimpeza(poco: Poco, linhas: readonly number[], t: number): void {
    const ctx = this.ctx;
    const cel = this.cel;
    const largura = this.canvas.width;
    const encolhe = 1 - t;
    for (const l of linhas) {
      if (l < this.topo) continue;
      const linha = poco[l];
      const y = (l - this.topo) * cel;
      if (encolhe > 0.05 && linha) {
        const lado = cel * encolhe;
        const desloc = (cel - lado) / 2;
        ctx.globalAlpha = Math.min(1, encolhe * 1.4);
        for (let c = 0; c < COLUNAS; c++) {
          const b = linha[c];
          // Sprite do tamanho da célula, reduzido no drawImage (não cria sprite por tamanho).
          if (b) ctx.drawImage(spriteBloco(b.forma, cel), c * cel + desloc, y + desloc, lado, lado);
        }
        ctx.globalAlpha = 1;
      }
      const a = t < 0.25 ? t / 0.25 : 1 - (t - 0.25) / 0.75;
      ctx.globalAlpha = Math.max(0, a);
      const alturaFaixa = cel * (0.6 + 0.6 * t);
      ctx.drawImage(this.sprites.espuma, 0, y + (cel - alturaFaixa) / 2, largura, alturaFaixa);
      ctx.globalAlpha = 1;
    }
  }

  private pingos(caindo: readonly Posicao[]): void {
    if (this.menosMovimento) return;
    const cel = this.cel;
    const base = new Map<number, number>();
    for (const [l, c] of caindo) base.set(c, Math.max(base.get(c) ?? -1, l));
    let n = 0;
    for (const [c, l] of base) {
      if (n++ % 2 === 0 && l + 1 >= this.topo) this.efeitos.pingo(c * cel + cel / 2, (l + 1 - this.topo) * cel, cel);
    }
  }

  private mostrarElo(elo: number, multiplicador: number, linhas: readonly number[], pontos: number): void {
    const cel = this.cel;
    const largura = this.canvas.width;
    const altura = this.canvas.height;
    const forca = Math.max(1, elo);
    if (!this.menosMovimento) {
      for (const l of linhas) {
        if (l >= this.topo) this.efeitos.respingoLinha((l - this.topo) * cel + cel / 2, largura, cel, forca);
      }
    }
    this.brilho = Math.min(1, 0.35 + 0.2 * forca);
    // O rótulo fica logo ACIMA das linhas que somem (sem cobrir a espuma) e sempre dentro
    // do poço, com espaço para a segunda linha de texto.
    const maisAlta = linhas.length ? Math.min(...linhas) : LINHAS - this.visiveis / 2;
    const tam = cel * 0.95;
    const yIdeal = (maisAlta - this.topo) * cel - tam * 1.1;
    const y = Math.min(Math.max(yIdeal, tam * 0.8), altura - tam * 1.6);
    const textoPontos = `+${pontos.toLocaleString('pt-BR')}`;
    if (elo >= 2) {
      this.efeitos.rotulo(`Corrente ×${multiplicador}`, `elo ${elo} · ${textoPontos}`, largura / 2, y, 1 + 0.12 * Math.min(4, elo - 2));
    } else {
      this.efeitos.rotulo(textoPontos, '', largura / 2, y, 0.8);
    }
  }
}
