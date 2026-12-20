/**
 * Animação do "Como jogar": mostra, com a Partida de verdade, uma peça completando uma linha,
 * a cascata (o que ficou sem apoio despenca) e a corrente (a queda completa outra linha, ×2).
 *
 * Roda só enquanto a tela está aberta. Repete sozinha depois de uma pausa curta.
 */
import { desenharBloco } from '../desenho/blocos';
import type { Evento, Partida } from '../logica/partida';
import { COLUNAS, LINHAS } from '../logica/tipos';
import { LINHAS_VISIVEIS_DEMO, criarPartidaDemo, prepararDemo, proximoComandoDemo } from './cenario-demo';

/** Ritmo de cada passo da corrente na demonstração (mais lento que no jogo, para dar para ver). */
const MS_POR_PASSO = 420;
/** Intervalo entre os comandos que guiam a peça. */
const MS_POR_COMANDO = 170;
/** Depois do fim da corrente, quando a legenda final aparece. */
const MS_ATE_LEGENDA_FINAL = 1100;
/** Pausa antes de a peça começar a se mover, e depois do fim da corrente, antes de repetir. */
const MS_ESPERA_INICIO = 900;
const MS_ESPERA_FIM = 2600;
/** Quanto tempo a faixa de uma linha que sumiu fica brilhando. */
const MS_BRILHO_LIMPEZA = 520;

type Etapa = 'peca' | 'limpeza' | 'cascata' | 'corrente' | 'fim';

const LEGENDAS: Record<Etapa, string> = {
  peca: '1. A peça desce e completa uma linha.',
  limpeza: '2. A linha completa some: é a limpeza.',
  cascata: '3. O que ficou sem apoio despenca: é a cascata.',
  corrente: '4. A queda completou outra linha: corrente! O 2º elo vale ×2.',
  fim: 'Prepare quedas assim para encadear elos: ×2, ×3, ×4…',
};

interface Brilho {
  linhas: number[];
  inicio: number;
}

export class DemoCascata {
  private readonly ctx: CanvasRenderingContext2D | null;
  private partida: Partida = criarPartidaDemo(MS_POR_PASSO);
  private quadroPedido = 0;
  private ultimo: number | null = null;
  private relogio = 0;
  private proximoComando = MS_ESPERA_INICIO;
  private reiniciarEm: number | null = null;
  private legendaFinalEm: number | null = null;
  private etapa: Etapa = 'peca';
  private brilhos: Brilho[] = [];
  private rotulo: { texto: string; inicio: number } | null = null;
  private cel = 0;
  private dpr = 1;
  private cores = { poco: '#0b3a46', grade: 'rgba(255,255,255,0.05)', brilho: '#e9fffb', texto: '#ffffff' };

  constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly legenda: HTMLElement,
  ) {
    this.ctx = canvas.getContext('2d');
  }

  iniciar(): void {
    this.parar();
    this.lerCores();
    this.reiniciar();
    this.ajustarTamanho();
    this.quadroPedido = requestAnimationFrame(this.quadro);
  }

  parar(): void {
    if (this.quadroPedido) cancelAnimationFrame(this.quadroPedido);
    this.quadroPedido = 0;
    this.ultimo = null;
  }

  private reiniciar(): void {
    this.partida = criarPartidaDemo(MS_POR_PASSO);
    prepararDemo(this.partida);
    this.partida.eventos();
    this.relogio = 0;
    this.proximoComando = MS_ESPERA_INICIO;
    this.reiniciarEm = null;
    this.legendaFinalEm = null;
    this.brilhos = [];
    this.rotulo = null;
    this.mudarEtapa('peca');
  }

  private readonly quadro = (agora: number): void => {
    const dt = this.ultimo === null ? 0 : Math.min(agora - this.ultimo, 100);
    this.ultimo = agora;
    this.relogio += dt;
    this.ajustarTamanho();
    this.passo(dt);
    this.desenhar();
    this.quadroPedido = requestAnimationFrame(this.quadro);
  };

  private passo(dt: number): void {
    if (this.reiniciarEm !== null) {
      if (this.legendaFinalEm !== null && this.relogio >= this.legendaFinalEm) {
        this.legendaFinalEm = null;
        this.mudarEtapa('fim');
      }
      if (this.relogio >= this.reiniciarEm) this.reiniciar();
      return;
    }
    if (this.relogio < MS_ESPERA_INICIO) return;
    if (this.relogio >= this.proximoComando) {
      const comando = proximoComandoDemo(this.partida);
      if (comando) this.partida.aplicar(comando);
      this.proximoComando = this.relogio + MS_POR_COMANDO;
    }
    this.partida.avancar(dt);
    for (const evento of this.partida.eventos()) this.tratar(evento);
  }

  private tratar(evento: Evento): void {
    if (evento.tipo === 'limpeza') {
      this.brilhos.push({ linhas: [...evento.linhasLimpas], inicio: this.relogio });
      this.mudarEtapa(evento.elo >= 2 ? 'corrente' : 'limpeza');
      this.rotulo = { texto: evento.elo >= 2 ? `Corrente ×${evento.elo}` : 'Limpeza ×1', inicio: this.relogio };
    } else if (evento.tipo === 'queda' && this.etapa === 'limpeza') {
      this.mudarEtapa('cascata');
    } else if (evento.tipo === 'correnteTerminou' || evento.tipo === 'surgiu' || evento.tipo === 'fim') {
      if (this.reiniciarEm === null && this.etapa !== 'peca') {
        this.reiniciarEm = this.relogio + MS_ESPERA_FIM;
        this.legendaFinalEm = this.relogio + MS_ATE_LEGENDA_FINAL;
      }
    }
  }

  private mudarEtapa(etapa: Etapa): void {
    this.etapa = etapa;
    this.legenda.textContent = LEGENDAS[etapa];
    this.legenda.dataset.etapa = etapa;
  }

  private lerCores(): void {
    const css = getComputedStyle(this.canvas);
    const ler = (nome: string, padrao: string) => css.getPropertyValue(nome).trim() || padrao;
    this.cores = {
      poco: ler('--poco', this.cores.poco),
      grade: ler('--poco-grade', this.cores.grade),
      brilho: ler('--espuma', this.cores.brilho),
      texto: ler('--brilho', this.cores.texto),
    };
  }

  private ajustarTamanho(): void {
    const largura = this.canvas.clientWidth;
    if (!largura) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const cel = Math.max(4, Math.floor((largura * dpr) / COLUNAS));
    if (cel === this.cel && dpr === this.dpr) return;
    this.cel = cel;
    this.dpr = dpr;
    this.canvas.width = cel * COLUNAS;
    this.canvas.height = cel * LINHAS_VISIVEIS_DEMO;
  }

  private desenhar(): void {
    const ctx = this.ctx;
    if (!ctx || !this.cel) return;
    const cel = this.cel;
    const primeira = LINHAS - LINHAS_VISIVEIS_DEMO;
    const { poco, peca } = this.partida.estado();

    ctx.fillStyle = this.cores.poco;
    ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
    ctx.strokeStyle = this.cores.grade;
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let c = 1; c < COLUNAS; c++) {
      ctx.moveTo(c * cel + 0.5, 0);
      ctx.lineTo(c * cel + 0.5, this.canvas.height);
    }
    for (let l = 1; l < LINHAS_VISIVEIS_DEMO; l++) {
      ctx.moveTo(0, l * cel + 0.5);
      ctx.lineTo(this.canvas.width, l * cel + 0.5);
    }
    ctx.stroke();

    for (let l = primeira; l < LINHAS; l++) {
      for (let c = 0; c < COLUNAS; c++) {
        const bloco = poco[l][c];
        if (bloco) desenharBloco(ctx, bloco.forma, c * cel, (l - primeira) * cel, cel);
      }
    }
    if (peca) {
      for (const [l, c] of peca.celulas) {
        if (l >= primeira) desenharBloco(ctx, peca.forma, c * cel, (l - primeira) * cel, cel);
      }
    }

    // As linhas que acabaram de sumir brilham como espuma por um instante.
    this.brilhos = this.brilhos.filter((b) => this.relogio - b.inicio < MS_BRILHO_LIMPEZA);
    for (const b of this.brilhos) {
      const t = (this.relogio - b.inicio) / MS_BRILHO_LIMPEZA;
      ctx.globalAlpha = 0.85 * (1 - t);
      ctx.fillStyle = this.cores.brilho;
      for (const l of b.linhas) {
        if (l >= primeira) ctx.fillRect(0, (l - primeira) * cel, this.canvas.width, cel);
      }
    }
    ctx.globalAlpha = 1;

    if (this.rotulo) {
      const t = Math.min((this.relogio - this.rotulo.inicio) / 250, 1);
      const tamanho = Math.round(cel * (0.9 + 0.25 * t));
      ctx.font = `800 ${tamanho}px system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineWidth = Math.max(2, cel * 0.12);
      ctx.strokeStyle = 'rgba(0, 20, 30, 0.85)';
      ctx.fillStyle = this.cores.texto;
      const x = this.canvas.width / 2;
      const y = cel * 1.3;
      ctx.strokeText(this.rotulo.texto, x, y);
      ctx.fillText(this.rotulo.texto, x, y);
    }
  }
}
