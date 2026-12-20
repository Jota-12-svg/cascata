/**
 * Teclado (issue #2, F11): todas as teclas, repetição ao segurar ←/→ e ↓, pausa e campos de texto.
 * Roda no node: o alvo é um EventTarget e as teclas são eventos com `key`.
 */
import { describe, expect, it } from 'vitest';
import {
  ATRASO_REPETICAO,
  INTERVALO_ACELERAR,
  INTERVALO_REPETICAO,
  Teclado,
  type OpcoesTeclado,
} from '../src/entrada/teclado';
import type { Comando } from '../src/logica/partida';

interface Tecla {
  key: string;
  repeat?: boolean;
  target?: unknown;
}

function evento(tipo: 'keydown' | 'keyup', t: Tecla): Event {
  const e = new Event(tipo, { cancelable: true });
  Object.defineProperties(e, {
    key: { value: t.key },
    repeat: { value: t.repeat ?? false },
    ctrlKey: { value: false },
    metaKey: { value: false },
    altKey: { value: false },
  });
  if (t.target) Object.defineProperty(e, 'target', { value: t.target });
  return e;
}

function montar(opcoes: OpcoesTeclado = {}) {
  const alvo = new EventTarget();
  const comandos: Comando[] = [];
  const teclado = new Teclado(alvo, (c) => comandos.push(c), opcoes);
  const apertar = (key: string, extra: Partial<Tecla> = {}) => {
    const e = evento('keydown', { key, ...extra });
    alvo.dispatchEvent(e);
    return e;
  };
  const soltar = (key: string) => {
    const e = evento('keyup', { key });
    alvo.dispatchEvent(e);
    return e;
  };
  return { alvo, teclado, comandos, apertar, soltar };
}

describe('teclas (F11)', () => {
  it('cada tecla dá o seu comando', () => {
    const { comandos, apertar, soltar } = montar();
    const tabela: [string, Comando][] = [
      ['ArrowLeft', 'esquerda'],
      ['ArrowRight', 'direita'],
      ['ArrowUp', 'girarHorario'],
      ['x', 'girarHorario'],
      ['X', 'girarHorario'],
      ['z', 'girarAntiHorario'],
      ['Z', 'girarAntiHorario'],
      ['ArrowDown', 'acelerar'],
      [' ', 'quedaInstantanea'],
      ['c', 'guardar'],
      ['C', 'guardar'],
      ['Shift', 'guardar'],
    ];
    for (const [key, comando] of tabela) {
      comandos.length = 0;
      apertar(key);
      soltar(key);
      expect(comandos, key).toEqual([comando]);
    }
  });

  it('com a partida rodando, as teclas do jogo não fazem a ação padrão da página', () => {
    const { apertar } = montar({ jogando: () => true });
    expect(apertar(' ').defaultPrevented).toBe(true);
    expect(apertar('ArrowDown').defaultPrevented).toBe(true);
    expect(apertar('a').defaultPrevented).toBe(false);
  });

  it('fora da partida, nenhuma tecla do jogo age e a página fica livre', () => {
    const { comandos, apertar } = montar({ jogando: () => false });
    for (const key of ['ArrowLeft', 'ArrowUp', ' ', 'c', 'ArrowDown']) {
      expect(apertar(key).defaultPrevented).toBe(false);
    }
    expect(comandos).toEqual([]);
  });

  it('P e Esc pausam e continuam, e soltam as teclas seguradas', () => {
    let pausas = 0;
    const { teclado, comandos, apertar } = montar({ alternarPausa: () => pausas++ });
    apertar('ArrowLeft');
    apertar('p');
    apertar('P');
    apertar('Escape');
    expect(pausas).toBe(3);
    comandos.length = 0;
    teclado.atualizar(1000);
    expect(comandos).toEqual([]); // a esquerda segurada foi esquecida
  });

  it('segurar uma tecla de toque único não repete (giro, queda, guardar)', () => {
    const { comandos, apertar } = montar();
    apertar('ArrowUp');
    apertar('ArrowUp', { repeat: true });
    apertar(' ');
    apertar(' ', { repeat: true });
    expect(comandos).toEqual(['girarHorario', 'quedaInstantanea']);
  });

  it('M e outras teclas entram por registrar', () => {
    let mudo = 0;
    const { teclado, apertar, comandos } = montar({ jogando: () => false });
    teclado.registrar('M', () => mudo++);
    apertar('m');
    apertar('M');
    apertar('m', { repeat: true });
    expect(mudo).toBe(2);
    expect(comandos).toEqual([]);
  });

  it('digitando num campo de texto, nada é acionado', () => {
    let pausas = 0;
    const { comandos, apertar } = montar({ alternarPausa: () => pausas++ });
    const campo = { tagName: 'INPUT' };
    for (const key of ['z', 'x', 'c', 'p', ' ']) apertar(key, { target: campo });
    expect(comandos).toEqual([]);
    expect(pausas).toBe(0);
  });
});

describe('repetição ao segurar (F11)', () => {
  it('←: move na hora, espera e depois repete', () => {
    const { teclado, comandos, apertar, soltar } = montar();
    apertar('ArrowLeft');
    expect(comandos).toEqual(['esquerda']);
    teclado.atualizar(ATRASO_REPETICAO - 1);
    expect(comandos).toHaveLength(1);
    teclado.atualizar(1);
    expect(comandos).toHaveLength(2);
    teclado.atualizar(INTERVALO_REPETICAO * 3);
    expect(comandos).toHaveLength(5);
    soltar('ArrowLeft');
    teclado.atualizar(1000);
    expect(comandos).toHaveLength(5);
    expect(new Set(comandos)).toEqual(new Set(['esquerda']));
  });

  it('a repetição do sistema (keydown com repeat) não move a mais', () => {
    const { comandos, apertar } = montar();
    apertar('ArrowRight');
    apertar('ArrowRight', { repeat: true });
    apertar('ArrowRight', { repeat: true });
    expect(comandos).toEqual(['direita']);
  });

  it('← e → juntas: vale a última apertada; ao soltá-la, volta a outra', () => {
    const { teclado, comandos, apertar, soltar } = montar();
    apertar('ArrowLeft');
    apertar('ArrowRight');
    expect(comandos).toEqual(['esquerda', 'direita']);
    teclado.atualizar(ATRASO_REPETICAO);
    expect(comandos.at(-1)).toBe('direita');
    soltar('ArrowRight');
    comandos.length = 0;
    teclado.atualizar(ATRASO_REPETICAO);
    expect(comandos).toEqual(['esquerda']);
  });

  it('↓ segurada continua acelerando', () => {
    const { teclado, comandos, apertar, soltar } = montar();
    apertar('ArrowDown');
    teclado.atualizar(INTERVALO_ACELERAR * 5);
    expect(comandos).toEqual(Array(6).fill('acelerar'));
    soltar('ArrowDown');
    teclado.atualizar(1000);
    expect(comandos).toHaveLength(6);
  });

  it('perder o foco solta tudo', () => {
    const { alvo, teclado, comandos, apertar } = montar();
    apertar('ArrowLeft');
    apertar('ArrowDown');
    alvo.dispatchEvent(new Event('blur'));
    comandos.length = 0;
    teclado.atualizar(1000);
    expect(comandos).toEqual([]);
  });

  it('um quadro longo não dispara uma rajada sem fim', () => {
    const { teclado, comandos, apertar } = montar();
    apertar('ArrowLeft');
    teclado.atualizar(60_000);
    expect(comandos.length).toBeLessThanOrEqual(21);
  });

  it('desligar remove os ouvintes', () => {
    const { teclado, comandos, apertar } = montar();
    teclado.desligar();
    apertar('ArrowLeft');
    expect(comandos).toEqual([]);
  });
});
