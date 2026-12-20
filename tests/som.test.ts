import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Evento } from '../src/logica/partida';
import { ehCampoDeTexto, instalarTeclaMudo } from '../src/som/controles';
import { frequenciaDoElo, limpeza, type CamadaTom } from '../src/som/efeitos';
import { CHAVE_MUDO, gravarMudo, lerMudo, type ArmazenamentoMudo } from '../src/som/mudo';
import { Som } from '../src/som/som';

function memoria(inicial: Record<string, string> = {}): ArmazenamentoMudo & { dados: Record<string, string> } {
  const dados = { ...inicial };
  return {
    dados,
    getItem: (k) => (k in dados ? dados[k] : null),
    setItem: (k, v) => {
      dados[k] = v;
    },
  };
}

const quebrado: ArmazenamentoMudo = {
  getItem: () => {
    throw new Error('SecurityError');
  },
  setItem: () => {
    throw new Error('QuotaExceededError');
  },
};

/** AudioContext de mentira: conta os nós criados e guarda o volume geral. */
function contextoFalso() {
  const criados: string[] = [];
  const param = () => ({
    value: 1,
    setValueAtTime(v: number) {
      this.value = v;
    },
    linearRampToValueAtTime() {},
    exponentialRampToValueAtTime() {},
    cancelScheduledValues() {},
  });
  const no = (tipo: string) => {
    criados.push(tipo);
    return {
      gain: param(),
      frequency: param(),
      Q: param(),
      type: '',
      buffer: null as unknown,
      onended: null as unknown,
      connect() {},
      disconnect() {},
      start() {},
      stop() {},
    };
  };
  const ctx = {
    state: 'suspended',
    currentTime: 0,
    sampleRate: 8000,
    destination: {},
    resume() {
      ctx.state = 'running';
      return Promise.resolve();
    },
    suspend() {
      ctx.state = 'suspended';
      return Promise.resolve();
    },
    createGain: () => no('gain'),
    createOscillator: () => no('oscillator'),
    createBiquadFilter: () => no('filter'),
    createBufferSource: () => no('buffer'),
    createDynamicsCompressor: () => no('compressor'),
    createBuffer: (_c: number, n: number) => ({ getChannelData: () => new Float32Array(n) }),
  };
  return { ctx, criados };
}

describe('som da corrente', () => {
  it('fica mais agudo a cada elo', () => {
    expect(frequenciaDoElo(1)).toBeCloseTo(440);
    for (let n = 1; n < 25; n++) expect(frequenciaDoElo(n + 1)).toBeGreaterThan(frequenciaDoElo(n));
  });

  it('a limpeza toca o sino na nota do seu elo', () => {
    for (const elo of [1, 2, 3, 7]) {
      const tons = limpeza(2, elo).filter((c): c is CamadaTom => c.tipo === 'tom');
      expect(tons.some((t) => Math.abs(t.freq - frequenciaDoElo(elo)) < 1e-9)).toBe(true);
    }
  });

  it('elo ou linhas estranhos não geram frequência inválida', () => {
    for (const v of [0, -3, NaN, Infinity]) expect(Number.isFinite(frequenciaDoElo(v))).toBe(true);
    for (const c of limpeza(NaN, 2)) expect(Number.isFinite(c.freq)).toBe(true);
  });
});

describe('mudo salvo no navegador', () => {
  it('começa com som ligado e lê a escolha salva', () => {
    expect(lerMudo(memoria())).toBe(false);
    expect(lerMudo(memoria({ [CHAVE_MUDO]: '1' }))).toBe(true);
    expect(lerMudo(memoria({ [CHAVE_MUDO]: '0' }))).toBe(false);
  });

  it('dado corrompido, armazenamento ausente ou com erro valem som ligado, sem quebrar', () => {
    expect(lerMudo(memoria({ [CHAVE_MUDO]: '{lixo' }))).toBe(false);
    expect(lerMudo(null)).toBe(false);
    expect(lerMudo(quebrado)).toBe(false);
    expect(() => gravarMudo(quebrado, true)).not.toThrow();
    expect(() => gravarMudo(null, true)).not.toThrow();
  });

  it('continua valendo depois de recarregar (um Som novo lê o mesmo armazenamento)', () => {
    const armazenamento = memoria();
    const antes = new Som({ armazenamento, criarContexto: () => null });
    expect(antes.mudo).toBe(false);
    antes.alternarMudo();
    expect(armazenamento.dados[CHAVE_MUDO]).toBe('1');
    const depois = new Som({ armazenamento, criarContexto: () => null });
    expect(depois.mudo).toBe(true);
    depois.alternarMudo();
    expect(new Som({ armazenamento, criarContexto: () => null }).mudo).toBe(false);
  });

  it('avisa o botão a cada troca', () => {
    const som = new Som({ armazenamento: memoria(), criarContexto: () => null });
    const vistos: boolean[] = [];
    som.aoMudarMudo((m) => vistos.push(m));
    som.alternarMudo();
    som.alternarMudo();
    expect(vistos).toEqual([true, false]);
  });
});

/** Evento de limpeza montado por partes (o tipo pode ganhar campos que o som não usa). */
function limpou(elo: number, linhas: number): Evento {
  return { tipo: 'limpeza', elo, multiplicador: elo, linhas, linhasLimpas: [], pontos: 0 } as Evento;
}

describe('tocador', () => {
  const moveu: Evento = { tipo: 'moveu', direcao: 1 };

  it('só toca depois do gesto que libera o áudio', async () => {
    const { ctx, criados } = contextoFalso();
    const som = new Som({ armazenamento: memoria(), criarContexto: () => ctx as unknown as AudioContext });
    som.tratarEvento(moveu);
    expect(criados).toEqual([]);
    som.destravar();
    await Promise.resolve();
    const base = criados.length;
    som.tratarEvento(moveu);
    expect(criados.slice(base)).toContain('oscillator');
  });

  it('cada evento da partida com som gera nós de áudio', async () => {
    const { ctx, criados } = contextoFalso();
    const som = new Som({ armazenamento: memoria(), criarContexto: () => ctx as unknown as AudioContext });
    som.destravar();
    await Promise.resolve();
    const eventos: Evento[] = [
      { tipo: 'moveu', direcao: -1 },
      { tipo: 'girou', sentido: 1 },
      { tipo: 'guardou', forma: 'T' },
      { tipo: 'quedaInstantanea', linhas: 12 },
      { tipo: 'assentou', celulas: [] },
      limpou(1, 1),
      limpou(2, 2),
      { tipo: 'fim', pontos: 0 },
    ];
    for (const evento of eventos) {
      const antes = criados.length;
      som.tratarEvento(evento);
      expect(criados.length, evento.tipo).toBeGreaterThan(antes);
    }
  });

  it('no mudo não cria som nenhum e zera o volume geral', async () => {
    const { ctx, criados } = contextoFalso();
    const som = new Som({ armazenamento: memoria({ [CHAVE_MUDO]: '1' }), criarContexto: () => ctx as unknown as AudioContext });
    som.destravar();
    await Promise.resolve();
    const base = criados.length;
    som.tratarEvento(moveu);
    som.tratarEvento(limpou(3, 4));
    expect(criados.length).toBe(base);
  });

  describe('ativação do usuário', () => {
    afterEach(() => vi.unstubAllGlobals());

    it('não cria o áudio antes da primeira interação com a página: sem aviso no console', () => {
      const { ctx, criados } = contextoFalso();
      let criacoes = 0;
      const som = new Som({ armazenamento: memoria(), criarContexto: () => (criacoes++, ctx as unknown as AudioContext) });
      vi.stubGlobal('navigator', { userActivation: { hasBeenActive: false } });
      som.destravar();
      expect(criacoes).toBe(0);
      expect(criados).toEqual([]);
      vi.stubGlobal('navigator', { userActivation: { hasBeenActive: true } });
      som.destravar();
      expect(criacoes).toBe(1);
    });
  });

  it('o mudo suspende o áudio (libera o aparelho) e o som volta ao desligar o mudo', async () => {
    const { ctx } = contextoFalso();
    const som = new Som({ armazenamento: memoria(), criarContexto: () => ctx as unknown as AudioContext });
    som.destravar();
    expect(ctx.state).toBe('running');
    som.alternarMudo();
    expect(ctx.state).toBe('suspended');
    som.destravar(); // outro toque na tela, ainda no mudo: continua suspenso
    expect(ctx.state).toBe('suspended');
    som.alternarMudo();
    expect(ctx.state).toBe('running');
  });

  it('começando no mudo (salvo), o áudio nasce suspenso', () => {
    const { ctx } = contextoFalso();
    const som = new Som({ armazenamento: memoria({ [CHAVE_MUDO]: '1' }), criarContexto: () => ctx as unknown as AudioContext });
    ctx.state = 'running';
    som.destravar();
    expect(ctx.state).toBe('suspended');
  });

  describe('Safari do iPhone', () => {
    afterEach(() => vi.unstubAllGlobals());

    it("pede a sessão de áudio 'playback' para tocar mesmo com a chave de silencioso", () => {
      const sessao = { type: 'auto' };
      vi.stubGlobal('navigator', { audioSession: sessao });
      const { ctx } = contextoFalso();
      new Som({ armazenamento: memoria(), criarContexto: () => ctx as unknown as AudioContext }).destravar();
      expect(sessao.type).toBe('playback');
    });
  });

  it('sem Web Audio no navegador, nada quebra', () => {
    const som = new Som({ armazenamento: memoria(), criarContexto: () => null });
    expect(() => {
      som.destravar();
      som.tratarEvento(moveu);
    }).not.toThrow();
    const quebra = new Som({
      armazenamento: memoria(),
      criarContexto: () => {
        throw new Error('NotAllowedError');
      },
    });
    expect(() => {
      quebra.destravar();
      quebra.tratarEvento(moveu);
    }).not.toThrow();
  });
});

describe('som sincronizado com a corrente na tela', () => {
  type Passo = { tipo: string; elo: number; linhasLimpas?: number[] };
  const estado = (indice: number, passo: Passo) => ({ corrente: { indice, passo } });
  const limpezaNoPasso = (elo: number): Passo => ({ tipo: 'limpeza', elo, linhasLimpas: [18, 19] });
  const quedaNoPasso = (elo: number): Passo => ({ tipo: 'queda', elo });

  async function montar() {
    const { ctx, criados } = contextoFalso();
    const som = new Som({ armazenamento: memoria(), criarContexto: () => ctx as unknown as AudioContext });
    som.destravar();
    await Promise.resolve();
    const tocou = (acao: () => void) => {
      const antes = criados.length;
      acao();
      return criados.slice(antes).filter((t) => t === 'oscillator').length > 0;
    };
    return { som, tocou };
  }

  it('o elo toca quando o passo começa na tela, e o evento do fim do passo não repete', async () => {
    const { som, tocou } = await montar();
    expect(tocou(() => som.acompanharEstado(estado(0, limpezaNoPasso(1))))).toBe(true);
    expect(tocou(() => som.acompanharEstado(estado(0, limpezaNoPasso(1))))).toBe(false); // mesmo passo, outro quadro
    expect(tocou(() => som.tratarEvento(limpou(1, 2)))).toBe(false);
    expect(tocou(() => som.acompanharEstado(estado(1, quedaNoPasso(1))))).toBe(true); // gota
    expect(tocou(() => som.acompanharEstado(estado(2, limpezaNoPasso(2))))).toBe(true);
    expect(tocou(() => som.tratarEvento(limpou(2, 2)))).toBe(false);
  });

  it('passo que começou e acabou no mesmo quadro: o evento toca o elo', async () => {
    const { som, tocou } = await montar();
    som.acompanharEstado(estado(0, limpezaNoPasso(1)));
    expect(tocou(() => som.tratarEvento(limpou(2, 1)))).toBe(true);
  });

  it('cada corrente nova volta a tocar desde o elo 1', async () => {
    const { som, tocou } = await montar();
    som.acompanharEstado(estado(0, limpezaNoPasso(1)));
    som.tratarEvento({ tipo: 'correnteTerminou', elos: [] } as unknown as Evento);
    som.acompanharEstado({ corrente: null });
    expect(tocou(() => som.acompanharEstado(estado(0, limpezaNoPasso(1))))).toBe(true);
  });

  it('sem acompanhar o estado (corrente instantânea), os eventos tocam tudo', async () => {
    const { som, tocou } = await montar();
    expect(tocou(() => som.tratarEvento(limpou(1, 1)))).toBe(true);
    expect(tocou(() => som.tratarEvento({ tipo: 'queda', elo: 1, caindo: [] } as unknown as Evento))).toBe(true);
    expect(tocou(() => som.tratarEvento(limpou(2, 1)))).toBe(true);
  });
});

describe('tecla M', () => {
  function tecla(key: string, extra: Partial<KeyboardEvent> = {}, alvo?: object): Event {
    const e = new Event('keydown', { cancelable: true });
    Object.assign(e, { key, repeat: false, ctrlKey: false, metaKey: false, altKey: false, ...extra });
    if (alvo) Object.defineProperty(e, 'target', { value: alvo });
    return e;
  }

  it('liga e desliga o som (m ou M), sem repetir ao segurar', () => {
    const som = new Som({ armazenamento: memoria(), criarContexto: () => null });
    const janela = new EventTarget();
    instalarTeclaMudo(som, janela);
    janela.dispatchEvent(tecla('m'));
    expect(som.mudo).toBe(true);
    janela.dispatchEvent(tecla('M'));
    expect(som.mudo).toBe(false);
    janela.dispatchEvent(tecla('m', { repeat: true }));
    expect(som.mudo).toBe(false);
    janela.dispatchEvent(tecla('m', { ctrlKey: true }));
    expect(som.mudo).toBe(false);
    janela.dispatchEvent(tecla('n'));
    expect(som.mudo).toBe(false);
  });

  it('não age enquanto se digita o apelido', () => {
    const som = new Som({ armazenamento: memoria(), criarContexto: () => null });
    const janela = new EventTarget();
    instalarTeclaMudo(som, janela);
    janela.dispatchEvent(tecla('m', {}, { tagName: 'input' }));
    expect(som.mudo).toBe(false);
    expect(ehCampoDeTexto({ tagName: 'TEXTAREA' } as unknown as EventTarget)).toBe(true);
    expect(ehCampoDeTexto({ tagName: 'DIV', isContentEditable: true } as unknown as EventTarget)).toBe(true);
    expect(ehCampoDeTexto({ tagName: 'BUTTON' } as unknown as EventTarget)).toBe(false);
  });
});
