import { describe, expect, it } from 'vitest';
import { ATRASO_REPETICAO, BOTOES, INTERVALO_ACELERAR, INTERVALO_REPETICAO, Toque } from '../src/entrada/toque';
import type { Comando } from '../src/logica/partida';

/** Elemento mínimo de mentira: o bastante para o Toque montar e ouvir os botões, sem navegador. */
class ElementoFalso extends EventTarget {
  readonly filhos: ElementoFalso[] = [];
  readonly dataset: Record<string, string> = {};
  readonly atributos: Record<string, string> = {};
  readonly classes = new Set<string>();
  readonly classList = {
    add: (c: string) => this.classes.add(c),
    remove: (c: string) => this.classes.delete(c),
  };
  className = '';
  innerHTML = '';
  type = '';
  tabIndex = 0;
  capturas: number[] = [];
  constructor(readonly ownerDocument: { createElement: () => ElementoFalso }) {
    super();
  }
  setAttribute(nome: string, valor: string) {
    this.atributos[nome] = valor;
  }
  appendChild(filho: ElementoFalso) {
    this.filhos.push(filho);
    return filho;
  }
  remove() {}
  setPointerCapture(id: number) {
    this.capturas.push(id);
  }
}

function montar() {
  const doc = { createElement: (): ElementoFalso => new ElementoFalso(doc) };
  const container = new ElementoFalso(doc);
  const comandos: Comando[] = [];
  const toque = new Toque(container as unknown as HTMLElement, (c) => comandos.push(c));
  const botao = (comando: Comando) => {
    const b = container.filhos.find((f) => f.dataset.comando === comando);
    if (!b) throw new Error(`sem botão ${comando}`);
    return b;
  };
  const ponteiro = (tipo: string, pointerId: number, button = 0) => {
    const e = new Event(tipo, { cancelable: true });
    Object.assign(e, { pointerId, button });
    return e;
  };
  const apertar = (comando: Comando, dedo = 1) => botao(comando).dispatchEvent(ponteiro('pointerdown', dedo));
  const soltar = (comando: Comando, dedo = 1) => botao(comando).dispatchEvent(ponteiro('pointerup', dedo));
  return { container, toque, comandos, botao, apertar, soltar, ponteiro };
}

describe('botões de toque', () => {
  it('existem os 6 botões de jogo da F12 (a pausa fica nas ações), com nome em português', () => {
    const { container } = montar();
    const comandos = container.filhos.map((f) => f.dataset.comando).sort();
    expect(comandos).toEqual(['acelerar', 'direita', 'esquerda', 'girarHorario', 'guardar', 'quedaInstantanea']);
    for (const f of container.filhos) {
      expect(f.atributos['aria-label']).toMatch(/[a-zà-ú]/i);
      expect(f.tabIndex).toBe(-1);
    }
    expect(BOTOES.map((b) => b.rotulo)).toEqual(['Esquerda', 'Direita', 'Acelerar', 'Queda', 'Guardar', 'Girar']);
  });

  it('cada botão age já no toque (pointerdown), uma vez', () => {
    const { comandos, apertar, soltar } = montar();
    for (const c of ['girarHorario', 'quedaInstantanea', 'guardar'] as Comando[]) {
      apertar(c);
      soltar(c);
    }
    expect(comandos).toEqual(['girarHorario', 'quedaInstantanea', 'guardar']);
  });

  it('o toque não vira foco, seleção nem clique emulado (preventDefault) e captura o dedo', () => {
    const { botao, ponteiro } = montar();
    const e = ponteiro('pointerdown', 7);
    botao('esquerda').dispatchEvent(e);
    expect(e.defaultPrevented).toBe(true);
    expect(botao('esquerda').capturas).toEqual([7]);
  });

  it('girar, queda e guardar não repetem ao segurar', () => {
    const { toque, comandos, apertar } = montar();
    apertar('girarHorario');
    toque.atualizar(1000);
    expect(comandos).toEqual(['girarHorario']);
  });

  it('segurar ◀ repete como o teclado: atraso e depois intervalo fixo', () => {
    const { toque, comandos, apertar, soltar } = montar();
    apertar('esquerda');
    expect(comandos).toHaveLength(1);
    toque.atualizar(ATRASO_REPETICAO - 1);
    expect(comandos).toHaveLength(1);
    toque.atualizar(1);
    expect(comandos).toHaveLength(2);
    toque.atualizar(INTERVALO_REPETICAO * 3);
    expect(comandos).toHaveLength(5);
    soltar('esquerda');
    toque.atualizar(1000);
    expect(comandos).toHaveLength(5);
    expect(new Set(comandos)).toEqual(new Set(['esquerda']));
  });

  it('segurar "Acelerar" continua descendo', () => {
    const { toque, comandos, apertar } = montar();
    apertar('acelerar');
    toque.atualizar(INTERVALO_ACELERAR * 4);
    expect(comandos.filter((c) => c === 'acelerar')).toHaveLength(5);
  });

  it('dois dedos: segurar ◀ e tocar Girar ao mesmo tempo', () => {
    const { toque, comandos, apertar, soltar } = montar();
    apertar('esquerda', 1);
    apertar('girarHorario', 2);
    soltar('girarHorario', 2);
    toque.atualizar(ATRASO_REPETICAO);
    expect(comandos).toEqual(['esquerda', 'girarHorario', 'esquerda']);
  });

  it('▶ apertado com ◀ segurado: vale o último', () => {
    const { toque, comandos, apertar } = montar();
    apertar('esquerda', 1);
    apertar('direita', 2);
    toque.atualizar(ATRASO_REPETICAO);
    expect(comandos).toEqual(['esquerda', 'direita', 'direita']);
  });

  it('soltarTudo (pausa, troca de tela) para as repetições e apaga os botões', () => {
    const { toque, comandos, apertar, botao } = montar();
    apertar('direita');
    expect(botao('direita').classes.has('ativo')).toBe(true);
    toque.soltarTudo();
    toque.atualizar(1000);
    expect(comandos).toEqual(['direita']);
    expect(botao('direita').classes.has('ativo')).toBe(false);
  });

  it('dedo cancelado pelo navegador (pointercancel) solta o botão', () => {
    const { toque, comandos, apertar, botao, ponteiro } = montar();
    apertar('esquerda', 3);
    botao('esquerda').dispatchEvent(ponteiro('pointercancel', 3));
    toque.atualizar(1000);
    expect(comandos).toEqual(['esquerda']);
  });

  it('botão direito do mouse não age', () => {
    const { comandos, botao, ponteiro } = montar();
    botao('girarHorario').dispatchEvent(ponteiro('pointerdown', 1, 2));
    expect(comandos).toEqual([]);
  });
});
