import { describe, expect, it } from 'vitest';
import { celulasDaPeca, posicaoDeSurgimento, ROTACOES } from '../src/logica/formas';
import { criarPartida, intervaloGravidade, type Evento } from '../src/logica/partida';
import { pocoDeTexto, pocoVazio } from '../src/logica/poco';
import { COLUNAS, FORMAS, LINHAS, type Forma } from '../src/logica/tipos';

const colunasDe = (celulas: readonly (readonly [number, number])[]) => [...new Set(celulas.map(([, c]) => c))].sort((a, b) => a - b);

describe('formas', () => {
  it('existem as 7 formas, todas com 4 blocos em cada rotação', () => {
    expect(FORMAS).toHaveLength(7);
    for (const forma of FORMAS) {
      for (const rotacao of ROTACOES[forma]) expect(rotacao).toHaveLength(4);
    }
  });

  it('a forma quadrada é igual em todas as rotações, e a reta alterna deitada e em pé', () => {
    for (const r of ROTACOES.O) expect(r).toEqual(ROTACOES.O[0]);
    expect(new Set(ROTACOES.I[0].map(([l]) => l)).size).toBe(1);
    expect(new Set(ROTACOES.I[1].map(([, c]) => c)).size).toBe(1);
  });

  it.each<[Forma, number[]]>([
    ['I', [3, 4, 5, 6]],
    ['O', [4, 5]],
    ['T', [3, 4, 5]],
    ['S', [3, 4, 5]],
    ['Z', [3, 4, 5]],
    ['J', [3, 4, 5]],
    ['L', [3, 4, 5]],
  ])('a forma %s surge centralizada no topo, nas colunas %j', (forma, colunas) => {
    const celulas = celulasDaPeca({ forma, ...posicaoDeSurgimento(forma) });
    expect(colunasDe(celulas)).toEqual(colunas);
    expect(Math.min(...celulas.map(([l]) => l))).toBe(0);
  });
});

describe('poço', () => {
  it('tem 10 colunas e 20 linhas', () => {
    const poco = pocoVazio();
    expect(poco).toHaveLength(LINHAS);
    for (const linha of poco) expect(linha).toHaveLength(COLUNAS);
    expect([LINHAS, COLUNAS]).toEqual([20, 10]);
  });

  it('pocoDeTexto põe as linhas no fundo e dá um id de peça por caractere', () => {
    const poco = pocoDeTexto(['ab........', 'aaT.......']);
    expect(poco[18][0]).toEqual({ forma: expect.any(String), peca: 1 });
    expect(poco[18][1]?.peca).toBe(2);
    expect(poco[19][0]?.peca).toBe(1);
    expect(poco[19][1]?.peca).toBe(1);
    expect(poco[19][2]).toEqual({ forma: 'T', peca: 3 });
    expect(poco[19][3]).toBeNull();
    expect(poco[0].every((c) => c === null)).toBe(true);
  });
});

describe('partida: o caminho do esqueleto', () => {
  it('começa com uma peça em jogo e 3 próximas, na ordem da sequência', () => {
    const p = criarPartida({ sequencia: ['T', 'O', 'I', 'L'] });
    const e = p.estado();
    expect(e.peca?.forma).toBe('T');
    expect(e.proximas).toEqual(['O', 'I', 'L']);
    expect(e.fase).toBe('caindo');
    expect(e.fim).toBe(false);
  });

  it('a peça desce 1 linha por segundo no nível 1', () => {
    const p = criarPartida({ sequencia: ['O'] });
    const linha0 = p.estado().peca!.linha;
    p.avancar(999);
    expect(p.estado().peca!.linha).toBe(linha0);
    p.avancar(1);
    expect(p.estado().peca!.linha).toBe(linha0 + 1);
    p.avancar(2000);
    expect(p.estado().peca!.linha).toBe(linha0 + 3);
  });

  it('intervalo da gravidade segue max(0,05 s, 1 s × 0,85^(k−1))', () => {
    expect(intervaloGravidade(1)).toBe(1000);
    expect(intervaloGravidade(2)).toBeCloseTo(850);
    expect(intervaloGravidade(5)).toBeCloseTo(1000 * 0.85 ** 4);
    expect(intervaloGravidade(30)).toBe(50);
  });

  it('←/→ movem e param na parede', () => {
    const p = criarPartida({ sequencia: ['O'] });
    expect(p.aplicar('esquerda')).toBe(true);
    expect(colunasDe(p.estado().peca!.celulas)).toEqual([3, 4]);
    for (let i = 0; i < 10; i++) p.aplicar('esquerda');
    expect(colunasDe(p.estado().peca!.celulas)).toEqual([0, 1]);
    expect(p.aplicar('esquerda')).toBe(false);
    for (let i = 0; i < 20; i++) p.aplicar('direita');
    expect(colunasDe(p.estado().peca!.celulas)).toEqual([8, 9]);
    expect(p.aplicar('direita')).toBe(false);
  });

  it('não atravessa bloco do poço', () => {
    // Uma coluna de blocos na coluna 3, do fundo até a linha 0.
    const p = criarPartida({ sequencia: ['O'], poco: Array.from({ length: 20 }, () => '...x......') });
    expect(colunasDe(p.estado().peca!.celulas)).toEqual([4, 5]);
    expect(p.aplicar('esquerda')).toBe(false);
  });

  it('assenta no fundo, guarda de que peça veio cada bloco, e a próxima surge', () => {
    const p = criarPartida({ sequencia: ['O', 'T', 'I'] });
    const idO = p.estado().peca!.id;
    p.avancar(40_000); // O assenta em 19 s, T em mais 17 s; o I fica em jogo
    const e = p.estado();
    // O 'O' assentou no fundo, colunas 4 e 5.
    for (const [l, c] of [
      [18, 4],
      [18, 5],
      [19, 4],
      [19, 5],
    ]) {
      expect(e.poco[l][c]).toEqual({ forma: 'O', peca: idO });
    }
    // O 'T' também já assentou por cima, com outro id, e o 'I' está em jogo.
    const blocosT = e.poco.flat().filter((b) => b?.forma === 'T');
    expect(blocosT).toHaveLength(4);
    expect(new Set(blocosT.map((b) => b!.peca)).size).toBe(1);
    expect(blocosT[0]!.peca).not.toBe(idO);
    expect(e.peca?.forma).toBe('I');
  });

  it('peças assentadas não se fundem: cada uma mantém o próprio id', () => {
    const p = criarPartida({ sequencia: ['O', 'O'] });
    p.avancar(20_000); // assenta a primeira O
    p.aplicar('esquerda');
    p.aplicar('esquerda');
    p.avancar(20_000); // assenta a segunda O, ao lado
    const ids = new Set(p.estado().poco.flat().filter(Boolean).map((b) => b!.peca));
    expect(ids.size).toBe(2);
  });

  it('a partida acaba quando a peça nova não cabe onde surge', () => {
    const cheio = Array.from({ length: 20 }, (_, i) => (i < 2 ? '....xx....' : '.........x'));
    const p = criarPartida({ sequencia: ['O'], poco: cheio });
    const e = p.estado();
    expect(e.fim).toBe(true);
    expect(e.fase).toBe('fim');
    expect(e.peca).toBeNull();
    expect(p.aplicar('esquerda')).toBe(false);
    p.avancar(10_000); // nada quebra depois do fim
    expect(p.estado().fim).toBe(true);
  });

  it('emite eventos de mover, assentar e surgir', () => {
    const p = criarPartida({ sequencia: ['O', 'T'] });
    p.eventos();
    p.aplicar('direita');
    p.aplicar('direita');
    p.avancar(30_000);
    const tipos = p.eventos().map((e: Evento) => e.tipo);
    expect(tipos.slice(0, 2)).toEqual(['moveu', 'moveu']);
    expect(tipos).toContain('assentou');
    expect(tipos).toContain('surgiu');
  });

  it('limpa a linha completa e soma pontos (corrente mínima do esqueleto)', () => {
    // Fundo com um buraco de 2 colunas (4 e 5) nas duas últimas linhas: a O completa as duas.
    const p = criarPartida({ sequencia: ['O', 'T'], poco: ['aaaa..bbbb', 'cccc..dddd'] });
    p.avancar(30_000);
    const e = p.estado();
    expect(e.linhas).toBe(2);
    expect(e.pontos).toBe(250);
    // Somem os blocos das peças a, b, c, d (ids 1–4) e a própria O (id 5); só fica a T, que assentou depois.
    expect(e.poco.flat().filter((b) => b && b.peca <= 5)).toHaveLength(0);
  });

  it('tempo inválido (negativo, NaN, infinito) não muda nada', () => {
    const p = criarPartida({ sequencia: ['O'] });
    const antes = p.estado();
    p.avancar(-5);
    p.avancar(Number.NaN);
    p.avancar(Number.POSITIVE_INFINITY);
    expect(p.estado()).toEqual(antes);
  });

  it('o estado devolvido é uma cópia: mexer nele não altera a partida', () => {
    const p = criarPartida({ sequencia: ['O'] });
    const e = p.estado();
    e.poco[19][0] = { forma: 'I', peca: 99 };
    e.proximas.length = 0;
    expect(p.estado().poco[19][0]).toBeNull();
    expect(p.estado().proximas).toHaveLength(3);
  });

  it('a mesma semente repete a mesma sequência de peças', () => {
    const a = criarPartida({ semente: 42 });
    const b = criarPartida({ semente: 42 });
    expect(a.estado().peca?.forma).toBe(b.estado().peca?.forma);
    expect(a.estado().proximas).toEqual(b.estado().proximas);
  });
});
