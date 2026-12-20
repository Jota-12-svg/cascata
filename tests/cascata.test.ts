import { describe, expect, it } from 'vitest';
import {
  basePontos,
  cascata,
  encontrarFragmentos,
  fragmentosSemApoio,
  limparLinhas,
  linhasCompletas,
  nivelPorLinhas,
  pontosDaLimpeza,
  resolverCorrente,
  type PassoCorrente,
} from '../src/logica/cascata';
import { pocoDeTexto } from '../src/logica/poco';
import type { Poco } from '../src/logica/tipos';

/**
 * Monta o fundo de um poço a partir de texto (cada letra é uma peça: letras iguais, mesma
 * peça) e devolve também um `desenhar` que volta ao texto com as mesmas letras, para
 * comparar o resultado mostrando de que peça veio cada bloco.
 */
function montar(linhas: string[]) {
  const poco = pocoDeTexto(linhas);
  const letraDoId = new Map<number, string>();
  for (const linha of poco) for (const bloco of linha) if (bloco) letraDoId.set(bloco.peca, '');
  const ids = new Map<string, number>();
  for (const texto of linhas) {
    for (const ch of texto) {
      if (ch === '.' || ch === ' ' || ids.has(ch)) continue;
      ids.set(ch, ids.size + 1);
      letraDoId.set(ids.size, ch);
    }
  }
  const desenhar = (p: Poco, quantas = linhas.length): string[] =>
    p.slice(p.length - quantas).map((l) => l.map((b) => (b ? letraDoId.get(b.peca) || '?' : '.')).join(''));
  return { poco, desenhar };
}

describe('pontos e nível (F7)', () => {
  it('base: 1 = 100, 2 = 250, 3 = 450, 4 = 700', () => {
    expect([1, 2, 3, 4].map(basePontos)).toEqual([100, 250, 450, 700]);
  });

  it('base com 5 ou mais linhas: 700 + 250 × (linhas − 4)', () => {
    expect(basePontos(5)).toBe(950);
    expect(basePontos(6)).toBe(1200);
    expect(basePontos(8)).toBe(1700);
  });

  it('sem linha não vale nada', () => {
    expect(basePontos(0)).toBe(0);
  });

  it('limpeza vale base × nível × elo', () => {
    expect(pontosDaLimpeza(1, 1, 1)).toBe(100);
    expect(pontosDaLimpeza(2, 3, 2)).toBe(1500);
    expect(pontosDaLimpeza(5, 2, 3)).toBe(950 * 2 * 3);
  });

  it('nível = 1 + ⌊linhas ÷ 10⌋', () => {
    expect([0, 9, 10, 19, 20, 35].map(nivelPorLinhas)).toEqual([1, 1, 2, 2, 3, 4]);
  });
});

describe('limpeza', () => {
  it('acha as linhas completas, de cima para baixo', () => {
    const { poco } = montar([
      'aaaa......',
      'bbbbbbbbbb',
      'cccccccccc',
    ]);
    expect(linhasCompletas(poco)).toEqual([18, 19]);
  });

  it('esvazia as linhas sem descer o resto (quem desce é a cascata)', () => {
    const { poco, desenhar } = montar([
      'aaaa......',
      'bbbbbbbbbb',
      'cc........',
    ]);
    expect(desenhar(limparLinhas(poco, [18]))).toEqual([
      'aaaa......',
      '..........',
      'cc........',
    ]);
  });

  it('não altera o poço recebido', () => {
    const { poco, desenhar } = montar(['bbbbbbbbbb']);
    limparLinhas(poco, [19]);
    expect(desenhar(poco)).toEqual(['bbbbbbbbbb']);
  });
});

describe('fragmentos (D16)', () => {
  it('blocos da mesma peça encostados lado a lado formam um fragmento; na diagonal, não', () => {
    const { poco } = montar([
      'aa.b......',
      '..a.......',
      'cc........',
    ]);
    const fragmentos = encontrarFragmentos(poco);
    expect(fragmentos.map((f) => f.celulas)).toEqual([
      [[17, 0], [17, 1]],
      [[17, 3]],
      [[18, 2]],
      [[19, 0], [19, 1]],
    ]);
    // O primeiro e o terceiro vieram da mesma peça, mas só se tocam na diagonal.
    expect(fragmentos[0].peca).toBe(fragmentos[2].peca);
  });

  it('peças diferentes encostadas nunca formam um fragmento só', () => {
    const { poco } = montar(['aabb......']);
    expect(encontrarFragmentos(poco)).toHaveLength(2);
  });
});

describe('apoio', () => {
  it('o apoio sobe do fundo, de fragmento em fragmento', () => {
    const { poco } = montar([
      '..c.......',
      '..b.......',
      '..a.......',
      '..a.......',
    ]);
    expect(fragmentosSemApoio(poco)).toEqual([]);
  });

  it('quem está em cima de um fragmento sem apoio também fica sem apoio', () => {
    const { poco } = montar([
      '..c.......',
      '..b.......',
      '..........',
      '..........',
      'a.........',
    ]);
    expect(fragmentosSemApoio(poco).map((f) => f.celulas)).toEqual([[[15, 2]], [[16, 2]]]);
  });

  it('um bloco apoiado basta para o fragmento inteiro ficar', () => {
    const { poco } = montar([
      'ttt.......',
      't.........',
    ]);
    expect(fragmentosSemApoio(poco)).toEqual([]);
  });
});

describe('cascata (F8)', () => {
  it('fragmento de outra peça encostado ao lado não se prende: cai sozinho', () => {
    const { poco, desenhar } = montar([
      'ab........',
      'a.........',
      'a.........',
      'a.........',
    ]);
    const resultado = cascata(poco);
    expect(desenhar(resultado.poco)).toEqual([
      'a.........',
      'a.........',
      'a.........',
      'ab........',
    ]);
    expect(resultado.passos.map((p) => p.caindo)).toEqual([[[16, 1]], [[17, 1]], [[18, 1]]]);
  });

  it('passos de 1 linha: todos os soltos descem juntos, e cada um para ao encostar', () => {
    const { poco, desenhar } = montar([
      '.....b....', // linha 12
      '..........',
      '..........',
      '..........',
      '..a.......', // linha 16
      '..........',
      '..........',
      '..........',
    ]);
    const resultado = cascata(poco);
    expect(resultado.passos).toHaveLength(7);
    expect(resultado.passos[0].caindo).toEqual([[12, 5], [16, 2]]);
    expect(resultado.passos[2].caindo).toEqual([[14, 5], [18, 2]]);
    // Depois de 3 passos o `a` encostou no fundo; só o `b` continua.
    expect(resultado.passos[3].caindo).toEqual([[15, 5]]);
    expect(desenhar(resultado.poco, 1)).toEqual(['..a..b....']);
  });

  it('o passo traz o poço de depois dele', () => {
    const { poco, desenhar } = montar([
      'a.........',
      '..........',
      '..........',
    ]);
    const { passos } = cascata(poco);
    expect(desenhar(passos[0].poco)).toEqual([
      '..........',
      'a.........',
      '..........',
    ]);
  });

  it('sem fragmento solto, não há passo', () => {
    const { poco } = montar(['aa........']);
    const resultado = cascata(poco);
    expect(resultado.passos).toEqual([]);
    expect(resultado.poco).toEqual(poco);
  });
});

describe('corrente (F7 e F8)', () => {
  it('sem linha completa não há corrente e o poço fica igual', () => {
    const { poco } = montar([
      '.ab.......',
      'aab.......',
    ]);
    const resultado = resolverCorrente(poco, 1);
    expect(resultado.elos).toEqual([]);
    expect(resultado.passos).toEqual([]);
    expect(resultado.pontos).toBe(0);
    expect(resultado.linhas).toBe(0);
    expect(resultado.pocoFinal).toEqual(poco);
  });

  it('o "telhado" apoiado numa ponta fica, e o vão embaixo dele permanece', () => {
    // A peça `t` é um telhado de 3 blocos apoiado só na ponta esquerda (sobre o `p`).
    const { poco, desenhar } = montar([
      '.ttt......',
      '.p........',
      'cccccccccc',
    ]);
    const resultado = resolverCorrente(poco, 1);
    expect(desenhar(resultado.pocoFinal)).toEqual([
      '..........',
      '.ttt......',
      '.p........',
    ]);
    expect(resultado.elos).toEqual([{ numero: 1, linhas: 1, pontos: 100 }]);
  });

  it('sem nenhum apoio, o telhado cai inteiro', () => {
    const { poco, desenhar } = montar([
      '.ttt......',
      '..........',
      'cccccccccc',
      '.....d....',
    ]);
    const resultado = resolverCorrente(poco, 1);
    expect(desenhar(resultado.pocoFinal)).toEqual([
      '..........',
      '..........',
      '..........',
      '.ttt.d....',
    ]);
  });

  it('a peça partida pela limpeza vira fragmentos independentes', () => {
    // A peça `z` atravessa a linha que some: o bloco de cima fica solto e cai até o
    // fundo, em vez de ficar pendurado no pedaço de baixo da mesma peça.
    const { poco, desenhar } = montar([
      '...z......',
      'xxxzzxxxxx',
      '....z.....',
    ]);
    const resultado = resolverCorrente(poco, 1);
    expect(desenhar(resultado.pocoFinal)).toEqual([
      '..........',
      '..........',
      '...zz.....',
    ]);
    // Os dois pedaços continuam sendo da mesma peça, mas caíram cada um por si.
    expect(resultado.passos.filter((p) => p.tipo === 'queda')).toHaveLength(2);
  });

  it('a cascata completa outra linha: elo 2, que vale ×2', () => {
    // A linha 18 some; o `x` passa pelo vão e cai no buraco da linha 19, completando-a.
    const { poco, desenhar } = montar([
      'x.........',
      'rrrrrrrrrr',
      '.sssssssss',
    ]);
    const resultado = resolverCorrente(poco, 1);
    expect(resultado.elos).toEqual([
      { numero: 1, linhas: 1, pontos: 100 },
      { numero: 2, linhas: 1, pontos: 200 },
    ]);
    expect(resultado.pontos).toBe(300);
    expect(resultado.linhas).toBe(2);
    expect(desenhar(resultado.pocoFinal)).toEqual(['..........', '..........', '..........']);
    expect(resultado.passos.map((p) => p.tipo)).toEqual(['limpeza', 'queda', 'queda', 'limpeza']);
  });

  it('três elos, com limpeza dupla no meio, todos no nível de quando a peça assentou', () => {
    const { poco, desenhar } = montar([
      'y.........', // 13
      'x........w', // 14
      'rrrrrrrrrr', // 15: completa (elo 1)
      '.sssssssss', // 16
      '.ttttttttt', // 17
      'uuuuuuuuu.', // 18
      '.vvvvvvvvv', // 19
    ]);
    const resultado = resolverCorrente(poco, 2);
    expect(resultado.elos).toEqual([
      { numero: 1, linhas: 1, pontos: 100 * 2 * 1 },
      { numero: 2, linhas: 2, pontos: 250 * 2 * 2 },
      { numero: 3, linhas: 1, pontos: 100 * 2 * 3 },
    ]);
    expect(resultado.pontos).toBe(200 + 1000 + 600);
    expect(resultado.linhas).toBe(4);
    expect(desenhar(resultado.pocoFinal, 1)).toEqual(['.vvvvvvvvv']);

    const limpezas = resultado.passos.filter(
      (p): p is Extract<PassoCorrente, { tipo: 'limpeza' }> => p.tipo === 'limpeza',
    );
    expect(limpezas.map((p) => [p.elo, p.multiplicador, p.linhasLimpas])).toEqual([
      [1, 1, [15]],
      [2, 2, [16, 17]],
      [3, 3, [18]],
    ]);
  });

  it('só verifica as linhas quando nada mais cai', () => {
    // Caindo pelo vão da coluna 0, o `x` completa a linha 17 e depois a 18 por um instante.
    // Como ainda está caindo, nenhuma delas conta: só a linha 19, onde ele para.
    const { poco, desenhar } = montar([
      'x.........', // 15
      'rrrrrrrrrr', // 16: completa (elo 1)
      '.sssssssss', // 17
      '.ttttttttt', // 18
      '.uuuuuuuuu', // 19
    ]);
    const resultado = resolverCorrente(poco, 1);
    const limpezas = resultado.passos.flatMap((p) => (p.tipo === 'limpeza' ? [p.linhasLimpas] : []));
    expect(limpezas).toEqual([[16], [19]]);
    expect(desenhar(resultado.pocoFinal)).toEqual([
      '..........',
      '..........',
      '..........',
      '.sssssssss',
      '.ttttttttt',
    ]);
  });

  it('é determinística e não altera o poço recebido', () => {
    const linhas = ['x.........', 'rrrrrrrrrr', '.sssssssss'];
    const { poco, desenhar } = montar(linhas);
    const a = resolverCorrente(poco, 1);
    const b = resolverCorrente(poco, 1);
    expect(a).toEqual(b);
    expect(desenhar(poco)).toEqual(linhas);
  });

  it('cada passo de queda diz quais células descem, na posição de antes', () => {
    const { poco } = montar([
      'x.........',
      'rrrrrrrrrr',
      '.sssssssss',
    ]);
    const quedas = resolverCorrente(poco, 1).passos.filter((p) => p.tipo === 'queda');
    expect(quedas.map((p) => (p.tipo === 'queda' ? p.caindo : null))).toEqual([[[17, 0]], [[18, 0]]]);
  });
});
