/**
 * Controle da peça (issue #2): sorteio, surgimento, mover e girar com empurrão na parede,
 * gravidade, queda acelerada e instantânea, assentar, sombra, próximas, reserva e fim de jogo.
 */
import { describe, expect, it } from 'vitest';
import {
  MAX_REINICIOS_ASSENTAR,
  Partida,
  TEMPO_ASSENTAR,
  intervaloGravidade,
  type Comando,
} from '../src/logica/partida';
import { empurroes } from '../src/logica/rotacao';
import { Sorteio } from '../src/logica/sorteio';
import { FORMAS, type Forma, type Posicao } from '../src/logica/tipos';

type Par = [number, number];

const ordenar = (c: readonly Posicao[]): Par[] =>
  c.map(([l, col]) => [l, col] as Par).sort((a, b) => a[0] - b[0] || a[1] - b[1]);

function celulas(p: Partida): Par[] {
  const peca = p.estado().peca;
  if (!peca) throw new Error('sem peça em jogo');
  return ordenar(peca.celulas);
}

const linhasDe = (c: Par[]) => [...new Set(c.map(([l]) => l))];
const colunasDe = (c: Par[]) => [...new Set(c.map(([, col]) => col))].sort((a, b) => a - b);
const topo = (p: Partida) => Math.min(...celulas(p).map(([l]) => l));

/** Aplica o comando `vezes` vezes e conta quantas tiveram efeito. */
function repetir(p: Partida, comando: Comando, vezes: number): number {
  let ok = 0;
  for (let i = 0; i < vezes; i++) if (p.aplicar(comando)) ok++;
  return ok;
}

/** Poço vazio com as linhas dadas por índice (0 = topo). */
function poco(linhas: Record<number, string>): string[] {
  return Array.from({ length: 20 }, (_, i) => linhas[i] ?? '..........');
}

function partida(forma: Forma, pocoInicial?: readonly string[]): Partida {
  return new Partida({ sequencia: [forma, 'O', 'O', 'O'], poco: pocoInicial });
}

// ---------------------------------------------------------------- F4

describe('sorteio em rodadas (F4)', () => {
  it('a partir da primeira peça, cada bloco de 7 tem as 7 formas', () => {
    for (const semente of [1, 2, 3, 42, 12345, 987654321]) {
      const s = new Sorteio({ semente });
      const saida = Array.from({ length: 700 }, () => s.proxima());
      for (let i = 0; i < saida.length; i += 7) {
        expect([...saida.slice(i, i + 7)].sort(), `semente ${semente}, rodada ${i / 7}`).toEqual(
          [...FORMAS].sort(),
        );
      }
    }
  });

  it('sem semente também sorteia em rodadas', () => {
    const s = new Sorteio();
    for (let r = 0; r < 20; r++) {
      expect(new Set(Array.from({ length: 7 }, () => s.proxima())).size).toBe(7);
    }
  });

  it('a mesma semente repete a sequência, e espiar não tira peça', () => {
    const a = new Sorteio({ semente: 7 });
    const b = new Sorteio({ semente: 7 });
    expect(a.espiar(30)).toEqual(b.espiar(30));
    const espiadas = a.espiar(3);
    expect([a.proxima(), a.proxima(), a.proxima()]).toEqual(espiadas);
  });

  it('a sequência dada sai primeiro, na ordem', () => {
    const s = new Sorteio({ semente: 1, sequencia: ['Z', 'Z', 'I'] });
    expect([s.proxima(), s.proxima(), s.proxima()]).toEqual(['Z', 'Z', 'I']);
    expect(new Set(Array.from({ length: 7 }, () => s.proxima())).size).toBe(7);
  });

  it('na partida, a reserva não altera a sequência: as peças tiradas do sorteio seguem as rodadas', () => {
    const semente = 2024;
    const referencia = new Sorteio({ semente });
    const esperada = Array.from({ length: 300 }, () => referencia.proxima());

    const p = new Partida({ semente });
    const tiradas: Forma[] = [p.estado().peca!.forma];
    p.eventos();
    for (let i = 0; i < 60 && !p.estado().fim; i++) {
      // Guarda com frequência; a peça que volta da reserva não sai do sorteio.
      if (i % 3 !== 2) {
        const tinhaReserva = p.estado().reserva !== null;
        if (p.aplicar('guardar')) {
          const surgiu = p.eventos().filter((e) => e.tipo === 'surgiu');
          expect(surgiu).toHaveLength(1);
          if (!tinhaReserva && surgiu[0].tipo === 'surgiu') tiradas.push(surgiu[0].forma);
        }
      }
      repetir(p, i % 2 ? 'esquerda' : 'direita', i % 5);
      p.aplicar('quedaInstantanea');
      for (const e of p.eventos()) if (e.tipo === 'surgiu') tiradas.push(e.forma);
      if (p.estado().fim) break; // a peça que não coube saiu do sorteio, mas não surgiu
      expect(p.estado().proximas).toEqual(esperada.slice(tiradas.length, tiradas.length + 3));
    }
    expect(tiradas.length).toBeGreaterThan(20);
    expect(tiradas).toEqual(esperada.slice(0, tiradas.length));
    for (let i = 0; i + 7 <= tiradas.length; i += 7) expect(new Set(tiradas.slice(i, i + 7)).size).toBe(7);
  });
});

describe('surgimento (F4)', () => {
  it('a peça nova surge no topo, centralizada (largura ímpar arredonda para a esquerda)', () => {
    expect(celulas(partida('I'))).toEqual([[0, 3], [0, 4], [0, 5], [0, 6]]);
    expect(celulas(partida('O'))).toEqual([[0, 4], [0, 5], [1, 4], [1, 5]]);
    expect(celulas(partida('T'))).toEqual([[0, 4], [1, 3], [1, 4], [1, 5]]);
    for (const f of ['T', 'S', 'Z', 'J', 'L'] as Forma[]) {
      const c = celulas(partida(f));
      expect(Math.min(...c.map(([l]) => l))).toBe(0);
      expect(colunasDe(c)).toEqual([3, 4, 5]);
    }
  });
});

// ---------------------------------------------------------------- F5

describe('mover (F5)', () => {
  it('move até a parede, nos dois lados, sem atravessar', () => {
    const p = partida('T');
    expect(repetir(p, 'esquerda', 10)).toBe(3);
    expect(colunasDe(celulas(p))).toEqual([0, 1, 2]);
    expect(repetir(p, 'direita', 20)).toBe(7);
    expect(colunasDe(celulas(p))).toEqual([7, 8, 9]);
  });

  it('não atravessa blocos', () => {
    const p = partida('O', poco({ 1: '..x.......' }));
    expect(p.aplicar('esquerda')).toBe(true);
    expect(p.aplicar('esquerda')).toBe(false);
    expect(colunasDe(celulas(p))).toEqual([3, 4]);
  });
});

describe('girar (F5)', () => {
  it('gira nos dois sentidos e volta à posição de origem', () => {
    const p = partida('T');
    p.aplicar('acelerar');
    const inicio = celulas(p);
    expect(p.aplicar('girarHorario')).toBe(true);
    expect(celulas(p)).not.toEqual(inicio);
    expect(p.aplicar('girarAntiHorario')).toBe(true);
    expect(celulas(p)).toEqual(inicio);
    expect(repetir(p, 'girarAntiHorario', 4)).toBe(4);
    expect(celulas(p)).toEqual(inicio);
    expect(repetir(p, 'girarHorario', 4)).toBe(4);
    expect(celulas(p)).toEqual(inicio);
  });

  it('a reta gira logo que surge (o topo empurra para baixo)', () => {
    const p = partida('I');
    expect(p.aplicar('girarHorario')).toBe(true);
    const c = celulas(p);
    expect(colunasDe(c)).toHaveLength(1);
    expect(linhasDe(c)).toEqual([0, 1, 2, 3]);
    const q = partida('I');
    expect(q.aplicar('girarAntiHorario')).toBe(true);
    expect(linhasDe(celulas(q))).toEqual([0, 1, 2, 3]);
  });

  it('nunca atravessa nada: depois de qualquer rotação, as células estão livres e dentro do poço', () => {
    const inicial = poco({ 12: 'x..x...x..', 15: '.x...xx...', 18: 'xx.xx.xxx.', 19: 'x.xxxx.xxx' });
    for (const forma of FORMAS) {
      const p = partida(forma, inicial);
      const comandos: Comando[] = ['girarHorario', 'esquerda', 'girarAntiHorario', 'acelerar', 'direita'];
      for (let i = 0; i < 200 && p.estado().peca?.forma === forma; i++) {
        p.aplicar(comandos[(i * 7) % comandos.length]);
        const e = p.estado();
        if (!e.peca || e.peca.forma !== forma) break;
        for (const [l, c] of e.peca.celulas) {
          expect(l >= 0 && l < 20 && c >= 0 && c < 10).toBe(true);
          expect(e.poco[l][c]).toBeNull();
        }
      }
    }
  });
});

describe('empurrão na parede (F5)', () => {
  it('a ordem das tentativas: no lugar, 1 para os lados, 1 para cima, 2 para os lados', () => {
    expect(empurroes('horario')).toEqual([
      { colunas: 0, linhas: 0 },
      { colunas: -1, linhas: 0 },
      { colunas: 1, linhas: 0 },
      { colunas: 0, linhas: -1 },
      { colunas: -2, linhas: 0 },
      { colunas: 2, linhas: 0 },
    ]);
    expect(empurroes('antiHorario')[1]).toEqual({ colunas: 1, linhas: 0 });
  });

  it('reta em pé na parede esquerda: deita empurrada para a direita', () => {
    const p = partida('I');
    repetir(p, 'acelerar', 5);
    p.aplicar('girarHorario');
    repetir(p, 'esquerda', 10);
    expect(colunasDe(celulas(p))).toEqual([0]);
    expect(p.aplicar('girarAntiHorario')).toBe(true);
    const c = celulas(p);
    expect(linhasDe(c)).toHaveLength(1);
    expect(colunasDe(c)).toEqual([0, 1, 2, 3]);
  });

  it('reta em pé na parede direita: deita empurrada para a esquerda', () => {
    const p = partida('I');
    repetir(p, 'acelerar', 5);
    p.aplicar('girarHorario');
    repetir(p, 'direita', 10);
    expect(colunasDe(celulas(p))).toEqual([9]);
    expect(p.aplicar('girarHorario')).toBe(true);
    const c = celulas(p);
    expect(linhasDe(c)).toHaveLength(1);
    expect(colunasDe(c)).toEqual([6, 7, 8, 9]);
  });

  it('T encostada nas duas paredes gira empurrada', () => {
    const p = partida('T');
    repetir(p, 'acelerar', 3);
    p.aplicar('girarHorario'); // de pé, ponta para a direita
    repetir(p, 'esquerda', 10);
    expect(colunasDe(celulas(p))).toEqual([0, 1]);
    expect(p.aplicar('girarHorario')).toBe(true); // deitada não caberia: vai 1 para a direita
    expect(colunasDe(celulas(p))).toEqual([0, 1, 2]);

    const q = partida('T');
    repetir(q, 'acelerar', 3);
    q.aplicar('girarAntiHorario'); // de pé, ponta para a esquerda
    repetir(q, 'direita', 10);
    expect(colunasDe(celulas(q))).toEqual([8, 9]);
    expect(q.aplicar('girarAntiHorario')).toBe(true);
    expect(colunasDe(celulas(q))).toEqual([7, 8, 9]);
  });

  it('reta encostada em blocos à esquerda: deita 2 colunas para a direita', () => {
    const blocos: Record<number, string> = {};
    for (let l = 10; l < 20; l++) blocos[l] = '...x......';
    const p = partida('I', poco(blocos));
    p.aplicar('acelerar');
    p.aplicar('girarHorario'); // em pé na coluna 5
    p.aplicar('esquerda'); // coluna 4, encostada nos blocos da coluna 3
    repetir(p, 'acelerar', 12); // linhas 12 a 15
    expect(celulas(p)).toEqual([[12, 4], [13, 4], [14, 4], [15, 4]]);
    expect(p.aplicar('girarAntiHorario')).toBe(true);
    expect(celulas(p)).toEqual([[13, 4], [13, 5], [13, 6], [13, 7]]);
  });

  it('reta encostada em blocos à direita: deita 1 coluna para a esquerda', () => {
    const blocos: Record<number, string> = {};
    for (let l = 10; l < 20; l++) blocos[l] = '.....x....';
    const p = partida('I', poco(blocos));
    p.aplicar('acelerar');
    p.aplicar('girarHorario');
    p.aplicar('esquerda');
    repetir(p, 'acelerar', 12);
    expect(colunasDe(celulas(p))).toEqual([4]);
    expect(p.aplicar('girarHorario')).toBe(true);
    expect(celulas(p)).toEqual([[14, 1], [14, 2], [14, 3], [14, 4]]);
  });

  it('T deitada no fundo gira subindo 1 linha', () => {
    const p = partida('T');
    expect(repetir(p, 'acelerar', 30)).toBe(18);
    expect(p.aplicar('girarHorario')).toBe(true);
    expect(celulas(p)).toEqual([[17, 4], [18, 4], [18, 5], [19, 4]]);
  });

  it('só falha se nenhuma posição servir, e aí a peça fica como estava', () => {
    const blocos: Record<number, string> = {};
    for (let l = 8; l < 20; l++) blocos[l] = 'xxxx.xxxxx';
    const p = partida('I', poco(blocos));
    p.aplicar('acelerar');
    p.aplicar('girarHorario');
    p.aplicar('esquerda'); // coluna 4, o vão
    repetir(p, 'acelerar', 30); // desce no vão até o fundo
    const antes = celulas(p);
    expect(antes).toEqual([[16, 4], [17, 4], [18, 4], [19, 4]]);
    expect(p.aplicar('girarHorario')).toBe(false);
    expect(p.aplicar('girarAntiHorario')).toBe(false);
    expect(celulas(p)).toEqual(antes);
  });
});

// ---------------------------------------------------------------- F6

describe('gravidade (F6)', () => {
  it('intervalo por nível: max(0,05 s, 1 s × 0,85^(k−1))', () => {
    expect(intervaloGravidade(1)).toBe(1000);
    expect(intervaloGravidade(2)).toBeCloseTo(850, 9);
    expect(intervaloGravidade(3)).toBeCloseTo(722.5, 9);
    expect(intervaloGravidade(19)).toBeCloseTo(1000 * 0.85 ** 18, 9);
    expect(intervaloGravidade(20)).toBe(50);
    expect(intervaloGravidade(99)).toBe(50);
  });

  it('no nível 1 a peça desce 1 linha por segundo', () => {
    const p = partida('T');
    p.avancar(999);
    expect(topo(p)).toBe(0);
    p.avancar(1);
    expect(topo(p)).toBe(1);
    p.avancar(3000);
    expect(topo(p)).toBe(4);
  });

  it('a mudança de nível vale na hora: no nível 2 a peça seguinte desce a cada 0,85 s', () => {
    // 12 linhas quase cheias; cada reta em pé na coluna 9 limpa 4: três retas = nível 2.
    const blocos: Record<number, string> = {};
    for (let l = 8; l < 20; l++) blocos[l] = 'xxxxxxxxx.';
    const p = new Partida({ sequencia: ['I', 'I', 'I', 'T'], poco: poco(blocos) });
    for (let i = 0; i < 3; i++) {
      p.aplicar('girarHorario');
      repetir(p, 'direita', 10);
      p.aplicar('quedaInstantanea');
    }
    expect(p.estado().linhas).toBe(12);
    expect(p.estado().nivel).toBe(2);
    expect(p.estado().peca!.forma).toBe('T');
    p.avancar(849);
    expect(topo(p)).toBe(0);
    p.avancar(1);
    expect(topo(p)).toBe(1);
  });
});

describe('queda acelerada e instantânea (F6)', () => {
  it('acelerar desce 1 linha e dá +1 por linha', () => {
    const p = partida('T');
    expect(repetir(p, 'acelerar', 5)).toBe(5);
    expect(p.estado().pontos).toBe(5);
    expect(topo(p)).toBe(5);
  });

  it('acelerar encostada não desce nem pontua', () => {
    const p = partida('T');
    expect(repetir(p, 'acelerar', 30)).toBe(18);
    expect(p.estado().pontos).toBe(18);
  });

  it('queda instantânea dá +2 por linha e assenta na hora', () => {
    const p = partida('T');
    const id = p.estado().peca!.id;
    expect(p.aplicar('quedaInstantanea')).toBe(true);
    const e = p.estado();
    expect(e.pontos).toBe(36); // 18 linhas
    expect(e.poco[19].slice(3, 6).map((b) => b?.peca)).toEqual([id, id, id]);
    expect(e.poco[18][4]?.peca).toBe(id);
    expect(e.peca!.forma).toBe('O');
  });

  it('os pontos de queda não são multiplicados pelo nível', () => {
    const blocos: Record<number, string> = {};
    for (let l = 8; l < 20; l++) blocos[l] = 'xxxxxxxxx.';
    const p = new Partida({ sequencia: ['I', 'I', 'I', 'T'], poco: poco(blocos) });
    for (let i = 0; i < 3; i++) {
      p.aplicar('girarHorario');
      repetir(p, 'direita', 10);
      p.aplicar('quedaInstantanea');
    }
    expect(p.estado().nivel).toBe(2);
    const antes = p.estado().pontos;
    repetir(p, 'acelerar', 2);
    expect(p.estado().pontos - antes).toBe(2);
    const meio = p.estado().pontos;
    p.aplicar('quedaInstantanea'); // T de 2 até o fundo (linha 18): 16 linhas
    expect(p.estado().pontos - meio).toBe(32);
  });
});

describe('assentar (F6)', () => {
  function encostada(): Partida {
    const p = partida('T');
    repetir(p, 'acelerar', 18);
    return p;
  }
  const idEmJogo = (p: Partida) => p.estado().peca!.id;

  it('assenta depois de 0,5 s encostada sem cair', () => {
    expect(TEMPO_ASSENTAR).toBe(500);
    const p = encostada();
    const id = idEmJogo(p);
    p.avancar(499);
    expect(idEmJogo(p)).toBe(id);
    p.avancar(1);
    expect(idEmJogo(p)).not.toBe(id);
  });

  it('pela gravidade também: chega ao fundo e assenta 0,5 s depois', () => {
    const p = partida('T');
    const id = idEmJogo(p);
    p.avancar(18_000); // 18 linhas: encostou agora
    expect(topo(p)).toBe(18);
    p.avancar(499);
    expect(idEmJogo(p)).toBe(id);
    p.avancar(1);
    expect(idEmJogo(p)).not.toBe(id);
  });

  it('cada movimento ou rotação bem-sucedido reinicia a contagem, no máximo 15 vezes', () => {
    expect(MAX_REINICIOS_ASSENTAR).toBe(15);
    const p = encostada();
    const id = idEmJogo(p);
    for (let i = 0; i < 15; i++) {
      p.avancar(400);
      const comando: Comando = i % 3 === 2 ? 'girarHorario' : i % 2 === 0 ? 'esquerda' : 'direita';
      expect(p.aplicar(comando)).toBe(true);
      expect(idEmJogo(p)).toBe(id);
    }
    // Os 15 reinícios acabaram: o 16º movimento não reinicia mais.
    p.avancar(400);
    expect(p.aplicar('esquerda')).toBe(true);
    p.avancar(99);
    expect(idEmJogo(p)).toBe(id);
    p.avancar(1);
    expect(idEmJogo(p)).not.toBe(id);
  });

  it('movimento que falha não reinicia', () => {
    const p = encostada();
    const id = idEmJogo(p);
    repetir(p, 'esquerda', 3);
    p.avancar(400);
    expect(p.aplicar('esquerda')).toBe(false);
    p.avancar(100);
    expect(idEmJogo(p)).not.toBe(id);
  });

  it('movimentos no ar não gastam os reinícios', () => {
    const p = partida('T');
    for (let i = 0; i < 20; i++) p.aplicar(i % 2 ? 'esquerda' : 'direita');
    repetir(p, 'acelerar', 18);
    const id = idEmJogo(p);
    for (let i = 0; i < 15; i++) {
      p.avancar(450);
      expect(p.aplicar(i % 2 ? 'esquerda' : 'direita')).toBe(true);
    }
    expect(idEmJogo(p)).toBe(id);
  });

  it('a reserva volta a valer quando a peça assenta', () => {
    const p = partida('T');
    expect(p.aplicar('guardar')).toBe(true);
    expect(p.estado().podeGuardar).toBe(false);
    expect(p.aplicar('guardar')).toBe(false);
    p.aplicar('quedaInstantanea');
    expect(p.estado().podeGuardar).toBe(true);
  });
});

// ---------------------------------------------------------------- F9

describe('sombra (F9)', () => {
  it('mostra exatamente onde a queda instantânea assenta', () => {
    const inicial = poco({ 16: '....x.....', 17: '..x.xx....', 18: 'xx.xxx.xx.', 19: 'xxxxx.xxx.' });
    for (const forma of FORMAS) {
      for (let desloc = -4; desloc <= 4; desloc++) {
        for (let giros = 0; giros < 4; giros++) {
          const p = partida(forma, inicial);
          p.aplicar('acelerar');
          repetir(p, 'girarHorario', giros);
          repetir(p, desloc < 0 ? 'esquerda' : 'direita', Math.abs(desloc));
          const id = p.estado().peca!.id;
          const sombra = ordenar(p.estado().sombra!);
          p.aplicar('quedaInstantanea');
          const blocos: Par[] = [];
          p.estado().poco.forEach((linha, l) => linha.forEach((b, c) => b?.peca === id && blocos.push([l, c])));
          expect(ordenar(blocos), `${forma} desloc ${desloc} giros ${giros}`).toEqual(sombra);
        }
      }
    }
  });
});

describe('próximas (F9)', () => {
  it('mostra as 3 próximas na ordem real', () => {
    const p = new Partida({ sequencia: ['T', 'S', 'Z', 'I', 'O', 'J', 'L'] });
    expect(p.estado().proximas).toEqual(['S', 'Z', 'I']);
    p.aplicar('quedaInstantanea');
    expect(p.estado().peca!.forma).toBe('S');
    expect(p.estado().proximas).toEqual(['Z', 'I', 'O']);
  });
});

describe('reserva (F9)', () => {
  it('na primeira vez guarda e puxa a próxima; depois troca; uma vez por peça', () => {
    const p = new Partida({ sequencia: ['T', 'S', 'Z', 'I', 'O', 'J', 'L'] });
    expect(p.estado().reserva).toBeNull();
    expect(p.aplicar('guardar')).toBe(true);
    expect(p.estado().reserva).toBe('T');
    expect(p.estado().peca!.forma).toBe('S');
    expect(p.estado().proximas).toEqual(['Z', 'I', 'O']);
    expect(p.aplicar('guardar')).toBe(false);

    p.aplicar('quedaInstantanea'); // S assenta, entra Z
    expect(p.estado().peca!.forma).toBe('Z');
    expect(p.aplicar('guardar')).toBe(true); // troca: a T entra no topo
    expect(p.estado().reserva).toBe('Z');
    expect(p.estado().peca!.forma).toBe('T');
    expect(celulas(p)).toEqual([[0, 4], [1, 3], [1, 4], [1, 5]]);
    expect(p.estado().proximas).toEqual(['I', 'O', 'J']);
    expect(p.aplicar('guardar')).toBe(false);
  });

  it('a peça que sai da reserva entra no topo, deitada como surge', () => {
    const p = new Partida({ sequencia: ['T', 'S', 'Z'] });
    p.aplicar('guardar'); // reserva T, em jogo S
    p.aplicar('quedaInstantanea'); // em jogo Z
    repetir(p, 'acelerar', 6);
    p.aplicar('girarHorario');
    p.aplicar('guardar'); // T volta
    expect(p.estado().peca!.rotacao).toBe(0);
    expect(celulas(p)).toEqual([[0, 4], [1, 3], [1, 4], [1, 5]]);
  });

  it('emite guardou e surgiu', () => {
    const p = new Partida({ sequencia: ['T', 'S'] });
    p.eventos();
    p.aplicar('guardar');
    expect(p.eventos()).toEqual([
      { tipo: 'guardou', forma: 'T' },
      { tipo: 'surgiu', forma: 'S' },
    ]);
  });
});

// ---------------------------------------------------------------- F10

describe('fim de jogo (F10)', () => {
  it('acaba quando a peça nova não cabe onde surge', () => {
    const p = new Partida({ sequencia: ['O'], poco: poco({ 1: 'xxxx.xxxxx' }) });
    expect(p.estado().fim).toBe(true);
    expect(p.estado().peca).toBeNull();
    for (const c of ['esquerda', 'girarHorario', 'acelerar', 'quedaInstantanea', 'guardar'] as Comando[]) {
      expect(p.aplicar(c)).toBe(false);
    }
  });

  it('a pilha chega ao topo e a partida acaba; depois nada quebra', () => {
    const p = new Partida({ semente: 1 });
    for (let i = 0; i < 200 && !p.estado().fim; i++) p.aplicar('quedaInstantanea');
    expect(p.estado().fim).toBe(true);
    expect(p.eventos().some((e) => e.tipo === 'fim')).toBe(true);
    p.avancar(10_000);
    expect(p.estado().fim).toBe(true);
  });

  it('a peça que volta da reserva e não cabe também encerra a partida', () => {
    const p = new Partida({ sequencia: ['I', 'T', 'S', 'O'], poco: poco({ 2: '.....xxx..' }) });
    p.aplicar('guardar'); // reserva I, entra T
    repetir(p, 'direita', 2); // T nas colunas 5-7, apoiada na linha 2
    p.aplicar('quedaInstantanea'); // assenta nas linhas 0-1, ocupando (0, 6)
    expect(p.estado().peca!.forma).toBe('S');
    expect(p.aplicar('guardar')).toBe(true); // a I voltaria na linha 0, colunas 3-6: não cabe
    expect(p.estado().fim).toBe(true);
    expect(p.estado().reserva).toBe('S');
  });
});
