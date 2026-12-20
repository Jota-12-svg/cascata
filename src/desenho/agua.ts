/**
 * Água do tema Cascata (issue #6): o fundo do poço escorrendo, os rastros de água dos
 * fragmentos que caem na cascata, os respingos da limpeza e o rótulo de cada elo.
 *
 * Desempenho (Q5): tudo é pré-pintado em sprites na criação ou no redimensionamento. Por
 * quadro só há drawImage, fillRect e, no máximo, alguns fillText. As partículas vêm de um
 * vetor de tamanho fixo (sem criar objetos por quadro).
 */

const MAX_PARTICULAS = 160;
const FONTE_ROTULO = 'ui-rounded, "SF Pro Rounded", "Segoe UI", system-ui, sans-serif';
const MAX_ROTULOS = 4;

function novoCanvas(l: number, a: number): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(l));
  c.height = Math.max(1, Math.round(a));
  return c;
}

/** Gerador pseudoaleatório pequeno e determinístico (o desenho não usa Math.random no fundo). */
function aleatorio(semente: number): () => number {
  let s = semente >>> 0 || 1;
  return () => {
    s ^= s << 13;
    s ^= s >>> 17;
    s ^= s << 5;
    return (s >>> 0) / 4294967296;
  };
}

// ---------------------------------------------------------------------------------------
// Fundo do poço: água descendo devagar

export class FundoAgua {
  private fundo: HTMLCanvasElement = novoCanvas(1, 1);
  private fios: HTMLCanvasElement = novoCanvas(1, 1);
  private altura = 1;

  /** Pinta de novo o fundo e o padrão de fios d'água para o tamanho do poço (px do canvas). */
  preparar(largura: number, altura: number, cel: number): void {
    this.altura = Math.round(altura);

    // Fundo estático: degradê de água funda + grade discreta.
    this.fundo = novoCanvas(largura, altura);
    const f = this.fundo.getContext('2d');
    if (f) {
      const g = f.createLinearGradient(0, 0, 0, altura);
      g.addColorStop(0, '#062a37');
      g.addColorStop(0.55, '#04202b');
      g.addColorStop(1, '#03161f');
      f.fillStyle = g;
      f.fillRect(0, 0, largura, altura);
      f.fillStyle = 'rgba(120, 220, 220, 0.055)';
      const colunas = Math.round(largura / cel);
      const linhas = Math.round(altura / cel);
      for (let c = 1; c < colunas; c++) f.fillRect(Math.round(c * cel), 0, 1, altura);
      for (let l = 1; l < linhas; l++) f.fillRect(0, Math.round(l * cel), largura, 1);
      // Brilho da superfície no alto do poço.
      const topo = f.createLinearGradient(0, 0, 0, cel * 2);
      topo.addColorStop(0, 'rgba(143, 240, 228, 0.16)');
      topo.addColorStop(1, 'rgba(143, 240, 228, 0)');
      f.fillStyle = topo;
      f.fillRect(0, 0, largura, cel * 2);
    }

    // Fios d'água: faixas verticais finas e translúcidas, repetíveis na vertical.
    this.fios = novoCanvas(largura, altura);
    const w = this.fios.getContext('2d');
    if (w) {
      const rnd = aleatorio(7);
      const quantos = Math.max(6, Math.round(largura / (cel * 0.7)));
      for (let i = 0; i < quantos; i++) {
        const x = rnd() * largura;
        const espessura = Math.max(1, cel * (0.04 + rnd() * 0.08));
        const y0 = rnd() * altura;
        const comprimento = altura * (0.25 + rnd() * 0.45);
        const alfa = 0.05 + rnd() * 0.09;
        for (const desloc of [0, -altura]) {
          const g = w.createLinearGradient(0, y0 + desloc, 0, y0 + desloc + comprimento);
          g.addColorStop(0, 'rgba(143, 240, 228, 0)');
          g.addColorStop(0.5, `rgba(143, 240, 228, ${alfa})`);
          g.addColorStop(1, 'rgba(143, 240, 228, 0)');
          w.fillStyle = g;
          w.fillRect(x, y0 + desloc, espessura, comprimento);
        }
      }
    }
  }

  /** Desenha o fundo e os fios escorrendo; `tempo` em ms. */
  desenhar(ctx: CanvasRenderingContext2D, tempo: number, movimento: boolean): void {
    ctx.drawImage(this.fundo, 0, 0);
    const a = this.altura;
    const y = movimento ? Math.floor(((tempo * 0.018) % 1) * a) : 0;
    ctx.drawImage(this.fios, 0, y - a);
    ctx.drawImage(this.fios, 0, y);
  }
}

// ---------------------------------------------------------------------------------------
// Sprites de água para efeitos

export class SpritesAgua {
  gota: HTMLCanvasElement = novoCanvas(1, 1);
  rastro: HTMLCanvasElement = novoCanvas(1, 1);
  espuma: HTMLCanvasElement = novoCanvas(1, 1);
  private cel = 0;

  preparar(cel: number): void {
    if (Math.round(cel) === this.cel) return;
    this.cel = Math.round(cel);

    // Gota: círculo de água com núcleo claro.
    const lg = Math.max(4, Math.round(cel * 0.32));
    this.gota = novoCanvas(lg, lg);
    const g = this.gota.getContext('2d');
    if (g) {
      const r = lg / 2;
      const grad = g.createRadialGradient(r * 0.8, r * 0.7, 0, r, r, r);
      grad.addColorStop(0, 'rgba(232, 251, 248, 0.95)');
      grad.addColorStop(0.5, 'rgba(143, 240, 228, 0.75)');
      grad.addColorStop(1, 'rgba(47, 211, 198, 0)');
      g.fillStyle = grad;
      g.fillRect(0, 0, lg, lg);
    }

    // Rastro: água escorrendo acima de um bloco que cai (1 célula de largura, 2 de altura).
    this.rastro = novoCanvas(cel, cel * 2);
    const t = this.rastro.getContext('2d');
    if (t) {
      const grad = t.createLinearGradient(0, 0, 0, cel * 2);
      grad.addColorStop(0, 'rgba(143, 240, 228, 0)');
      grad.addColorStop(1, 'rgba(143, 240, 228, 0.42)');
      t.fillStyle = grad;
      const x0 = cel * 0.18;
      const l = cel * 0.64;
      t.fillRect(x0, 0, l, cel * 2);
      // Dois filetes mais claros.
      t.fillStyle = 'rgba(232, 251, 248, 0.35)';
      t.fillRect(cel * 0.32, cel * 0.6, Math.max(1, cel * 0.06), cel * 1.4);
      t.fillRect(cel * 0.62, cel * 0.9, Math.max(1, cel * 0.05), cel * 1.1);
    }

    // Espuma: faixa horizontal clara para a linha que some (1 célula de altura, 1 de largura,
    // esticada na largura do poço com drawImage).
    this.espuma = novoCanvas(8, cel);
    const e = this.espuma.getContext('2d');
    if (e) {
      const grad = e.createLinearGradient(0, 0, 0, cel);
      grad.addColorStop(0, 'rgba(232, 251, 248, 0.25)');
      grad.addColorStop(0.5, 'rgba(255, 255, 255, 0.95)');
      grad.addColorStop(1, 'rgba(143, 240, 228, 0.35)');
      e.fillStyle = grad;
      e.fillRect(0, 0, 8, cel);
    }
  }
}

// ---------------------------------------------------------------------------------------
// Partículas (respingos) e rótulos de elo

interface Particula {
  viva: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  vida: number; // ms restantes
  duracao: number;
  escala: number;
}

interface Rotulo {
  vivo: boolean;
  texto: string;
  subtexto: string;
  x: number;
  y: number;
  vida: number;
  duracao: number;
  escala: number;
  /** Tamanho da fonte em px, calculado no primeiro quadro (cabe na largura do poço). */
  tam: number;
}

export class Efeitos {
  private particulas: Particula[] = [];
  private rotulos: Rotulo[] = [];
  private proxima = 0;
  private rnd = aleatorio(12345);

  constructor() {
    for (let i = 0; i < MAX_PARTICULAS; i++) {
      this.particulas.push({ viva: false, x: 0, y: 0, vx: 0, vy: 0, vida: 0, duracao: 1, escala: 1 });
    }
    for (let i = 0; i < MAX_ROTULOS; i++) {
      this.rotulos.push({ vivo: false, texto: '', subtexto: '', x: 0, y: 0, vida: 0, duracao: 1, escala: 1, tam: 0 });
    }
  }

  /** Há algo animando? (para o laço de desenho saber se precisa de mais quadros). */
  get ativo(): boolean {
    return this.particulas.some((p) => p.viva) || this.rotulos.some((r) => r.vivo);
  }

  limpar(): void {
    for (const p of this.particulas) p.viva = false;
    for (const r of this.rotulos) r.vivo = false;
  }

  /**
   * Respingo de uma linha que some: gotas saltam para os lados e caem como cachoeira.
   * `y` é o centro da linha e `largura` a largura do poço, em px do canvas.
   */
  respingoLinha(y: number, largura: number, cel: number, forca: number): void {
    const quantas = Math.min(28, 10 + forca * 6);
    for (let i = 0; i < quantas; i++) {
      const p = this.particulas[this.proxima];
      this.proxima = (this.proxima + 1) % MAX_PARTICULAS;
      const x = this.rnd() * largura;
      p.viva = true;
      p.x = x;
      p.y = y + (this.rnd() - 0.5) * cel * 0.6;
      p.vx = (this.rnd() - 0.5) * cel * 0.012 * (1 + forca * 0.3);
      p.vy = -cel * (0.004 + this.rnd() * 0.01) * (1 + forca * 0.25);
      p.duracao = 500 + this.rnd() * 450;
      p.vida = p.duracao;
      p.escala = 0.6 + this.rnd() * 0.8;
    }
  }

  /** Gotinhas que pingam de um bloco caindo (chamar poucas vezes por passo). */
  pingo(x: number, y: number, cel: number): void {
    const p = this.particulas[this.proxima];
    this.proxima = (this.proxima + 1) % MAX_PARTICULAS;
    p.viva = true;
    p.x = x + (this.rnd() - 0.5) * cel * 0.5;
    p.y = y;
    p.vx = 0;
    p.vy = cel * 0.004;
    p.duracao = 260 + this.rnd() * 200;
    p.vida = p.duracao;
    p.escala = 0.45 + this.rnd() * 0.3;
  }

  /** Rótulo flutuante do elo, por exemplo "Corrente ×3". */
  rotulo(texto: string, subtexto: string, x: number, y: number, escala: number): void {
    // O rótulo novo manda: os anteriores somem depressa para não encavalar.
    for (const q of this.rotulos) if (q.vivo) q.vida = Math.min(q.vida, 160);
    let r = this.rotulos.find((q) => !q.vivo);
    if (!r) {
      r = this.rotulos.reduce((a, b) => (a.vida < b.vida ? a : b));
    }
    r.vivo = true;
    r.texto = texto;
    r.subtexto = subtexto;
    r.x = x;
    r.y = y;
    r.duracao = 1300;
    r.vida = r.duracao;
    r.escala = escala;
    r.tam = 0;
  }

  atualizar(dt: number, cel: number): void {
    const gravidade = cel * 0.00006;
    for (const p of this.particulas) {
      if (!p.viva) continue;
      p.vida -= dt;
      if (p.vida <= 0) {
        p.viva = false;
        continue;
      }
      p.vy += gravidade * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
    }
    for (const r of this.rotulos) {
      if (!r.vivo) continue;
      r.vida -= dt;
      if (r.vida <= 0) r.vivo = false;
      else r.y -= cel * 0.0009 * dt;
    }
  }

  desenhar(ctx: CanvasRenderingContext2D, sprites: SpritesAgua, cel: number, largura: number): void {
    const gota = sprites.gota;
    for (const p of this.particulas) {
      if (!p.viva) continue;
      const t = p.vida / p.duracao;
      ctx.globalAlpha = t < 0.3 ? t / 0.3 : 1;
      const l = gota.width * p.escala;
      ctx.drawImage(gota, p.x - l / 2, p.y - l / 2, l, l);
    }
    ctx.globalAlpha = 1;

    for (const r of this.rotulos) {
      if (!r.vivo) continue;
      const t = 1 - r.vida / r.duracao; // 0 → 1
      const entrada = Math.min(1, t / 0.06);
      const saida = t > 0.7 ? 1 - (t - 0.7) / 0.3 : 1;
      ctx.globalAlpha = Math.max(0, Math.min(entrada, saida));
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      if (!r.tam) {
        // Fonte do tamanho da célula, reduzida se o texto não couber em 90% da largura.
        let base = cel * 0.95 * r.escala;
        ctx.font = `800 ${Math.round(base)}px ${FONTE_ROTULO}`;
        const w = ctx.measureText(r.texto).width;
        if (w > largura * 0.9) base *= (largura * 0.9) / w;
        r.tam = base;
      }
      const tam = Math.round(r.tam * (0.85 + 0.15 * entrada));
      const x = largura / 2;
      ctx.font = `800 ${tam}px ${FONTE_ROTULO}`;
      ctx.lineWidth = Math.max(2, tam * 0.16);
      ctx.strokeStyle = 'rgba(3, 22, 31, 0.9)';
      ctx.strokeText(r.texto, x, r.y);
      ctx.fillStyle = '#ffe3a3';
      ctx.fillText(r.texto, x, r.y);
      if (r.subtexto) {
        const sub = Math.round(tam * 0.5);
        ctx.font = `700 ${sub}px ${FONTE_ROTULO}`;
        ctx.lineWidth = Math.max(2, sub * 0.2);
        ctx.strokeText(r.subtexto, x, r.y + tam * 0.85);
        ctx.fillStyle = '#e8fbf8';
        ctx.fillText(r.subtexto, x, r.y + tam * 0.85);
      }
    }
    ctx.globalAlpha = 1;
  }
}
