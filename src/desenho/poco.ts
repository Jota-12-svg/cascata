/**
 * Desenho do poço no canvas (issue #6): fundo de água, blocos como pedras molhadas, sombra,
 * peça em jogo e a animação da corrente (linhas virando espuma, fragmentos escorrendo como
 * água, respingos e o rótulo de cada elo).
 *
 * Desempenho (Q5):
 * - devicePixelRatio limitado a 2;
 * - os blocos parados ficam numa camada própria, repintada só quando o poço muda;
 * - por quadro: 1 fundo + 2 fios d'água + 1 camada + peça, sombra, blocos caindo e efeitos.
 */
import { COLUNAS, LINHAS, type Forma, type PecaEmJogo, type Poco } from '../logica/tipos';
import { celulasDaPeca } from '../logica/formas';
import { cabe } from '../logica/poco';
import { desenharBloco, limparSpritesBlocos } from './blocos';
import { Efeitos, FundoAgua, SpritesAgua } from './agua';

/** Um passo da corrente, como a lógica (cascata.ts) expõe no estado. */
export interface VistaPasso {
  readonly tipo: 'limpeza' | 'queda';
  readonly elo: number;
  /** Limpeza: índices das linhas que somem. */
  readonly linhas?: readonly number[];
  /** Queda: células que descem 1 linha neste passo, na posição de antes do passo. */
  readonly caindo?: readonly { readonly linha: number; readonly coluna: number }[];
  readonly pontos?: number;
  readonly multiplicador?: number;
}

export interface VistaCorrente {
  readonly elo: number;
  readonly multiplicador: number;
  readonly passo: VistaPasso;
  /** 0..1 dentro do passo atual. */
  readonly progresso: number;
  readonly indice: number;
  readonly total: number;
}

/** O que o desenho do poço precisa saber da partida a cada quadro. */
export interface VistaPoco {
  readonly poco: Poco;
  /** Peça em jogo (null durante a corrente ou no fim). */
  readonly peca: PecaEmJogo | null;
  readonly fase: 'jogando' | 'corrente' | 'fim' | string;
  readonly corrente: VistaCorrente | null;
}

/** Evento de limpeza (elo) vindo da fila de eventos da partida. */
export interface EventoElo {
  readonly tipo: 'elo';
  readonly elo: number;
  readonly multiplicador: number;
  readonly linhas: readonly number[];
  readonly pontos: number;
}

const DPR_MAXIMO = 2;

function prefereMenosMovimento(): boolean {
  return typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
}

export class DesenhoPoco {
  private readonly ctx: CanvasRenderingContext2D;
  /** Lado da célula em px do canvas. */
  private cel = 1;
  private dpr = 1;
  private readonly fundo = new FundoAgua();
  private readonly sprites = new SpritesAgua();
  private readonly efeitos = new Efeitos();
  private camada: HTMLCanvasElement;
  private camadaCtx: CanvasRenderingContext2D | null;
  /** O que está pintado em cada célula da camada (0 = vazio), para repintar só o que mudou. */
  private readonly chavesCamada = new Int32Array(LINHAS * COLUNAS);
  private camadaValida = false;
  private ultimoTempo = -1;
  private brilho = 0; // clarão do elo (0..1), decai com o tempo
  private ultimoPassoComPingo = '';
  private readonly menosMovimento = prefereMenosMovimento();
  private observador: ResizeObserver | null = null;

  constructor(private readonly canvas: HTMLCanvasElement) {
    const ctx = canvas.getContext('2d', { alpha: false });
    if (!ctx) throw new Error('Canvas 2D indisponível');
    this.ctx = ctx;
    this.camada = document.createElement('canvas');
    this.camadaCtx = this.camada.getContext('2d');
  }

  /**
   * Ajusta o canvas ao espaço do elemento pai (mantendo a proporção 10×20) e passa a
   * acompanhar o redimensionamento sozinho.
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
      window.addEventListener('resize', ajustar);
    }
  }

  /** Define o tamanho do poço a partir do espaço disponível, em px CSS. */
  redimensionar(larguraCss: number, alturaCss: number): void {
    if (larguraCss <= 0 || alturaCss <= 0) return;
    this.dpr = Math.min(window.devicePixelRatio || 1, DPR_MAXIMO);
    const celCss = Math.max(4, Math.floor(Math.min(larguraCss / COLUNAS, alturaCss / LINHAS)));
    const cel = Math.max(4, Math.round(celCss * this.dpr));
    if (cel === this.cel && this.canvas.width === cel * COLUNAS) return;
    this.cel = cel;
    this.canvas.width = cel * COLUNAS;
    this.canvas.height = cel * LINHAS;
    this.canvas.style.width = `${(cel * COLUNAS) / this.dpr}px`;
    this.canvas.style.height = `${(cel * LINHAS) / this.dpr}px`;
    this.camada.width = this.canvas.width;
    this.camada.height = this.canvas.height;
    this.camadaCtx = this.camada.getContext('2d');
    this.camadaValida = false;
    limparSpritesBlocos();
    this.fundo.preparar(this.canvas.width, this.canvas.height, cel);
    this.sprites.preparar(cel);
  }

  /** Recebe os eventos da partida que têm efeito visual (os outros são ignorados). */
  receberEventos(eventos: readonly { readonly tipo: string }[]): void {
    for (const e of eventos) {
      if (e.tipo === 'elo') this.mostrarElo(e as EventoElo);
    }
  }

  /** Apaga efeitos pendentes (nova partida). */
  reiniciar(): void {
    this.efeitos.limpar();
    this.brilho = 0;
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

    this.fundo.desenhar(ctx, tempo, !this.menosMovimento);

    // Blocos parados (camada em cache) e, na corrente, os que estão animando.
    const passo = v.fase === 'corrente' && v.corrente ? v.corrente.passo : null;
    const progresso = v.corrente ? Math.min(1, Math.max(0, v.corrente.progresso)) : 0;
    const excluidas = this.celulasAnimadas(passo);
    this.atualizarCamada(v.poco, excluidas);
    ctx.drawImage(this.camada, 0, 0);
    if (passo) this.desenharPasso(v.poco, v.corrente as VistaCorrente, passo, progresso);

    // Sombra e peça em jogo.
    if (v.peca && v.fase !== 'corrente') {
      const celulas = celulasDaPeca(v.peca);
      let queda = 0;
      while (cabe(v.poco, celulas.map(([l, c]) => [l + queda + 1, c] as const))) queda++;
      if (queda > 0) {
        for (const [l, c] of celulas) {
          if (l + queda >= 0) desenharBloco(ctx, v.peca.forma, c * cel, (l + queda) * cel, cel, 'sombra');
        }
      }
      for (const [l, c] of celulas) {
        if (l >= 0) desenharBloco(ctx, v.peca.forma, c * cel, l * cel, cel);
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

  /** Chaves "linha,coluna" das células que o passo atual anima (ficam fora da camada). */
  private celulasAnimadas(passo: VistaPasso | null): Set<number> | null {
    if (!passo) return null;
    const s = new Set<number>();
    if (passo.tipo === 'limpeza' && passo.linhas) {
      for (const l of passo.linhas) for (let c = 0; c < COLUNAS; c++) s.add(l * COLUNAS + c);
    } else if (passo.tipo === 'queda' && passo.caindo) {
      for (const p of passo.caindo) s.add(p.linha * COLUNAS + p.coluna);
    }
    return s;
  }

  /**
   * Atualiza a camada dos blocos parados, repintando só as células que mudaram desde o
   * último quadro (na corrente, só as que caíram ou sumiram).
   */
  private atualizarCamada(poco: Poco, excluidas: Set<number> | null): void {
    const ctx = this.camadaCtx;
    if (!ctx) return;
    const cel = this.cel;
    const chaves = this.chavesCamada;
    if (!this.camadaValida) {
      ctx.clearRect(0, 0, this.camada.width, this.camada.height);
      chaves.fill(0);
      this.camadaValida = true;
    }
    for (let l = 0; l < LINHAS; l++) {
      const linha = poco[l];
      for (let c = 0; c < COLUNAS; c++) {
        const i = l * COLUNAS + c;
        const b = linha ? linha[c] : null;
        const chave = b && !(excluidas && excluidas.has(i)) ? b.peca * 128 + b.forma.charCodeAt(0) : 0;
        if (chave === chaves[i]) continue;
        chaves[i] = chave;
        ctx.clearRect(c * cel, l * cel, cel, cel);
        if (b && chave) desenharBloco(ctx, b.forma, c * cel, l * cel, cel);
      }
    }
  }

  private desenharPasso(poco: Poco, corrente: VistaCorrente, passo: VistaPasso, t: number): void {
    const ctx = this.ctx;
    const cel = this.cel;
    const largura = this.canvas.width;

    if (passo.tipo === 'limpeza' && passo.linhas) {
      // As pedras da linha encolhem e viram espuma.
      const encolhe = 1 - t;
      for (const l of passo.linhas) {
        const linha = poco[l];
        if (!linha) continue;
        if (encolhe > 0.05) {
          const lado = cel * encolhe;
          const desloc = (cel - lado) / 2;
          ctx.globalAlpha = Math.min(1, encolhe * 1.4);
          for (let c = 0; c < COLUNAS; c++) {
            const b = linha[c];
            if (b) desenharBloco(ctx, b.forma, c * cel + desloc, l * cel + desloc, lado);
          }
          ctx.globalAlpha = 1;
        }
        // Faixa de espuma: acende rápido e se desfaz.
        const a = t < 0.25 ? t / 0.25 : 1 - (t - 0.25) / 0.75;
        ctx.globalAlpha = Math.max(0, a);
        const alturaFaixa = cel * (0.6 + 0.6 * t);
        ctx.drawImage(this.sprites.espuma, 0, l * cel + (cel - alturaFaixa) / 2, largura, alturaFaixa);
        ctx.globalAlpha = 1;
      }
      return;
    }

    if (passo.tipo === 'queda' && passo.caindo) {
      // Fragmentos escorrendo: rastro de água acima e a pedra descendo suave.
      const caindo = new Set<number>();
      for (const p of passo.caindo) caindo.add(p.linha * COLUNAS + p.coluna);
      const dy = t * cel;
      for (const p of passo.caindo) {
        const b = poco[p.linha]?.[p.coluna];
        if (!b) continue;
        const x = p.coluna * cel;
        const y = p.linha * cel + dy;
        if (!caindo.has((p.linha - 1) * COLUNAS + p.coluna)) {
          ctx.drawImage(this.sprites.rastro, x, y - cel * 2 + cel * 0.25);
        }
        desenharBloco(ctx, b.forma as Forma, x, y, cel);
      }
      // Alguns pingos por passo, saindo da base de cada coluna que cai.
      const chavePasso = `${corrente.indice}`;
      if (!this.menosMovimento && chavePasso !== this.ultimoPassoComPingo) {
        this.ultimoPassoComPingo = chavePasso;
        const base = new Map<number, number>();
        for (const p of passo.caindo) base.set(p.coluna, Math.max(base.get(p.coluna) ?? -1, p.linha));
        let n = 0;
        for (const [c, l] of base) {
          if (n++ % 2 === 0) this.efeitos.pingo(c * cel + cel / 2, (l + 1) * cel, cel);
        }
      }
    }
  }

  private mostrarElo(e: EventoElo): void {
    const cel = this.cel;
    const largura = this.canvas.width;
    const forca = Math.max(1, e.elo);
    if (!this.menosMovimento) {
      for (const l of e.linhas) this.efeitos.respingoLinha(l * cel + cel / 2, largura, cel, forca);
    }
    this.brilho = Math.min(1, 0.35 + 0.2 * forca);
    const linhaMedia = e.linhas.length ? e.linhas.reduce((a, b) => a + b, 0) / e.linhas.length : LINHAS / 2;
    const y = Math.max(cel * 1.5, linhaMedia * cel);
    const pontos = `+${e.pontos.toLocaleString('pt-BR')}`;
    if (e.elo >= 2) {
      this.efeitos.rotulo(`Corrente ×${e.multiplicador}`, `elo ${e.elo} · ${pontos}`, largura / 2, y, 1 + 0.12 * (e.elo - 2));
    } else {
      this.efeitos.rotulo(pontos, '', largura / 2, y, 0.8);
    }
  }
}
