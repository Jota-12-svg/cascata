import { describe, expect, it } from 'vitest';
import { TEMPOS_CORRENTE_TELA } from '../src/logica/cascata';
import { criarPartida, type Evento, type Partida } from '../src/logica/partida';

/** Deixa a gravidade levar a peça até assentar, de 1 em 1 ms. Devolve os eventos até ali. */
function assentarPorGravidade(partida: Partida): Evento[] {
  const eventos: Evento[] = [];
  for (let ms = 0; ms < 60_000; ms++) {
    partida.avancar(1);
    const novos = partida.eventos();
    eventos.push(...novos);
    if (novos.some((e) => e.tipo === 'assentou')) return eventos;
  }
  throw new Error('a peça não assentou em 60 s');
}

// A reta (I) surge deitada nas colunas 3 a 6, cai e completa a linha 18. O `x` passa pelo
// vão e completa a linha 19: corrente de 2 elos.
const POCO_DOIS_ELOS = [
  'x.........', // 17
  'rrr....rrr', // 18
  '.sssssssss', // 19
];

describe('corrente dentro da partida', () => {
  it('resolve a cascata e soma os pontos de cada elo', () => {
    const partida = criarPartida({ poco: POCO_DOIS_ELOS, sequencia: ['I', 'O'] });
    const eventos = assentarPorGravidade(partida);

    const limpezas = eventos.filter((e) => e.tipo === 'limpeza');
    expect(limpezas).toEqual([
      { tipo: 'limpeza', elo: 1, multiplicador: 1, linhas: 1, linhasLimpas: [18], pontos: 100 },
      { tipo: 'limpeza', elo: 2, multiplicador: 2, linhas: 1, linhasLimpas: [19], pontos: 200 },
    ]);
    expect(eventos.filter((e) => e.tipo === 'queda')).toEqual([
      { tipo: 'queda', elo: 1, caindo: [[17, 0]] },
      { tipo: 'queda', elo: 1, caindo: [[18, 0]] },
    ]);

    const estado = partida.estado();
    expect(estado.pontos).toBe(300);
    expect(estado.linhas).toBe(2);
    expect(estado.ultimaCorrente).toEqual([
      { numero: 1, linhas: 1, pontos: 100 },
      { numero: 2, linhas: 1, pontos: 200 },
    ]);
    expect(estado.poco.every((linha) => linha.every((b) => b === null))).toBe(true);
    // Com o tempo padrão (0), a próxima peça já surgiu.
    expect(estado.fase).toBe('caindo');
    expect(estado.peca?.forma).toBe('O');
  });

  it('a próxima peça só surge quando a corrente termina, no ritmo dos tempos por passo', () => {
    const partida = criarPartida({
      poco: POCO_DOIS_ELOS,
      sequencia: ['I', 'O'],
      msPorPassoCorrente: TEMPOS_CORRENTE_TELA,
    });
    assentarPorGravidade(partida);
    const { limpeza, queda } = TEMPOS_CORRENTE_TELA;

    // Passos: limpeza (elo 1), queda, queda, limpeza (elo 2).
    let estado = partida.estado();
    expect(estado.fase).toBe('corrente');
    expect(estado.peca).toBeNull();
    expect(estado.corrente).toMatchObject({ elo: 1, multiplicador: 1, indice: 0, total: 4, progresso: 0 });
    expect(estado.corrente?.passo).toEqual({ tipo: 'limpeza', elo: 1, multiplicador: 1, linhasLimpas: [18], pontos: 100 });
    // Durante a limpeza a linha cheia ainda está no poço, e nenhum comando age.
    expect(estado.poco[18].every((b) => b !== null)).toBe(true);
    expect(partida.aplicar('esquerda')).toBe(false);

    partida.avancar(limpeza - 1);
    expect(partida.estado().pontos).toBe(0);
    partida.avancar(1);
    estado = partida.estado();
    expect(estado.pontos).toBe(100);
    expect(estado.corrente?.passo).toEqual({ tipo: 'queda', elo: 1, caindo: [[17, 0]] });

    partida.avancar(queda / 2);
    expect(partida.estado().corrente?.progresso).toBeCloseTo(0.5);
    partida.avancar(queda / 2 + queda);
    estado = partida.estado();
    expect(estado.corrente?.passo).toMatchObject({ tipo: 'limpeza', elo: 2, multiplicador: 2 });
    expect(estado.fase).toBe('corrente');
    expect(estado.peca).toBeNull();

    partida.avancar(limpeza - 1);
    expect(partida.estado().fase).toBe('corrente');
    partida.avancar(1);
    estado = partida.estado();
    expect(estado.fase).toBe('caindo');
    expect(estado.corrente).toBeNull();
    expect(estado.peca?.forma).toBe('O');
    expect(estado.pontos).toBe(300);
  });

  it('a pausa (não avançar) congela a corrente onde ela estiver', () => {
    const partida = criarPartida({
      poco: POCO_DOIS_ELOS,
      sequencia: ['I', 'O'],
      msPorPassoCorrente: TEMPOS_CORRENTE_TELA,
    });
    assentarPorGravidade(partida);
    partida.avancar(TEMPOS_CORRENTE_TELA.limpeza + 10);
    const antes = partida.estado();
    // Comandos durante a corrente não mudam nada.
    for (const comando of ['esquerda', 'direita', 'quedaInstantanea', 'guardar'] as const) {
      expect(partida.aplicar(comando)).toBe(false);
    }
    partida.avancar(0);
    partida.avancar(Number.NaN);
    expect(partida.estado()).toEqual(antes);
  });

  it('todos os elos usam o nível de quando a peça assentou; o nível novo vale depois (R3)', () => {
    // A reta completa a linha 9 (elo 1). O `x`, de 9 blocos, desce pelo vão da coluna 0 e
    // completa as linhas 10 a 18 (elo 2, 9 linhas). Com 10 linhas limpas o nível já seria
    // 2, mas o elo 3 (o `w` caindo no buraco da linha 19) ainda vale no nível 1.
    const partida = criarPartida({
      sequencia: ['I', 'O'],
      poco: [
        'x.........', // 0
        'x.........',
        'x.........',
        'x.........',
        'x.........',
        'x.........',
        'x.........',
        'x.........',
        'x........w', // 8
        'aaa....aaa', // 9
        '.bbbbbbbbb', // 10
        '.ccccccccc',
        '.ddddddddd',
        '.eeeeeeeee',
        '.fffffffff',
        '.ggggggggg',
        '.hhhhhhhhh',
        '.iiiiiiiii',
        '.jjjjjjjjj', // 18
        'kkkkkkkkk.', // 19
      ],
    });
    expect(partida.estado().nivel).toBe(1);
    assentarPorGravidade(partida);

    const estado = partida.estado();
    expect(estado.ultimaCorrente).toEqual([
      { numero: 1, linhas: 1, pontos: 100 * 1 * 1 },
      { numero: 2, linhas: 9, pontos: (700 + 250 * 5) * 1 * 2 },
      { numero: 3, linhas: 1, pontos: 100 * 1 * 3 },
    ]);
    expect(estado.pontos).toBe(100 + 3900 + 300);
    expect(estado.linhas).toBe(11);
    expect(estado.nivel).toBe(2);
    expect(estado.poco.every((linha) => linha.every((b) => b === null))).toBe(true);
  });

  it('a corrente parte só da peça que assentou: sem linha completa, nada cai', () => {
    // O `t` está solto no ar no poço inicial. Sem limpeza não há cascata, então ele fica.
    const partida = criarPartida({
      sequencia: ['O', 'O'],
      poco: [
        '.......t..', // 16
        '..........',
        '..........',
        '..........',
      ],
    });
    const eventos = assentarPorGravidade(partida);
    expect(eventos.some((e) => e.tipo === 'limpeza' || e.tipo === 'queda')).toBe(false);
    const estado = partida.estado();
    expect(estado.poco[16][7]).not.toBeNull();
    expect(estado.ultimaCorrente).toEqual([]);
    expect(estado.pontos).toBe(0);
  });
});
