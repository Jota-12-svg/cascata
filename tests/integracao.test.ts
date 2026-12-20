/**
 * Integração e robustez da lógica (Q1): partidas longas com comandos aleatórios, rápidos e
 * misturados, conferindo a cada passo que o estado continua consistente.
 *
 * As conferências juntam os problemas numa lista e fazem um `expect` só por passo: milhares de
 * `expect` por passo deixariam a suíte lenta sem conferir nada a mais.
 */
import { describe, expect, it } from 'vitest';
import { criarPartida, type Comando, type EstadoPartida, type Partida } from '../src/logica/partida';
import { geradorAleatorio } from '../src/logica/sorteio';
import { COLUNAS, FORMAS, LINHAS } from '../src/logica/tipos';

const COMANDOS: Comando[] = [
  'esquerda',
  'direita',
  'girarHorario',
  'girarAntiHorario',
  'acelerar',
  'quedaInstantanea',
  'guardar',
];

const formaValida = (f: unknown) => (FORMAS as readonly unknown[]).includes(f);
const dentro = (l: number, c: number) => l >= 0 && l < LINHAS && c >= 0 && c < COLUNAS;

/** Devolve a lista de inconsistências do estado (vazia = tudo certo). */
function problemas(e: EstadoPartida, anterior: EstadoPartida | null): string[] {
  const erros: string[] = [];
  const falha = (cond: boolean, msg: string) => {
    if (!cond) erros.push(msg);
  };

  // Poço 20 × 10, cada bloco com forma válida e id de peça positivo.
  falha(e.poco.length === LINHAS, `poço com ${e.poco.length} linhas`);
  const porPeca = new Map<number, number>();
  e.poco.forEach((linha, l) => {
    falha(linha.length === COLUNAS, `linha ${l} com ${linha.length} colunas`);
    linha.forEach((bloco, c) => {
      if (!bloco) return;
      falha(formaValida(bloco.forma), `forma inválida em ${l},${c}`);
      falha(Number.isInteger(bloco.peca) && bloco.peca > 0, `id de peça inválido em ${l},${c}`);
      porPeca.set(bloco.peca, (porPeca.get(bloco.peca) ?? 0) + 1);
    });
  });
  for (const [id, n] of porPeca) falha(n <= 4, `a peça ${id} tem ${n} blocos no poço`);

  // Peça em jogo: 4 células dentro do poço, sem sobrepor bloco.
  if (e.peca) {
    falha(e.peca.celulas.length === 4, 'peça sem 4 células');
    for (const [l, c] of e.peca.celulas) {
      falha(dentro(l, c), `peça fora do poço em ${l},${c}`);
      falha(!dentro(l, c) || e.poco[l][c] === null, `peça sobre bloco em ${l},${c}`);
    }
    // Sombra: 4 células, no mesmo lugar ou abaixo da peça, sem sobrepor bloco.
    const sombra = e.sombra;
    falha(sombra !== null && sombra.length === 4, 'sombra ausente ou sem 4 células');
    if (sombra && sombra.length === 4) {
      falha(sombra[0][0] >= e.peca.celulas[0][0], 'sombra acima da peça');
      for (const [l, c] of sombra) {
        falha(dentro(l, c), `sombra fora do poço em ${l},${c}`);
        falha(!dentro(l, c) || e.poco[l][c] === null, `sombra sobre bloco em ${l},${c}`);
      }
    }
  }

  falha(e.proximas.length === 3 && e.proximas.every(formaValida), `próximas inválidas: ${e.proximas}`);
  falha(e.reserva === null || formaValida(e.reserva), `reserva inválida: ${e.reserva}`);

  falha(['caindo', 'corrente', 'fim'].includes(e.fase), `fase inválida: ${e.fase}`);
  falha(e.fim === (e.fase === 'fim'), 'fim e fase discordam');
  falha(e.fase !== 'caindo' || e.peca !== null, 'caindo sem peça');
  falha(e.fase === 'caindo' || e.peca === null, `peça em jogo na fase ${e.fase}`);

  falha(Number.isInteger(e.pontos) && e.pontos >= 0, `pontos inválidos: ${e.pontos}`);
  falha(Number.isInteger(e.linhas) && e.linhas >= 0, `linhas inválidas: ${e.linhas}`);
  if (e.fase !== 'corrente') {
    falha(e.nivel === 1 + Math.floor(e.linhas / 10), `nível ${e.nivel} com ${e.linhas} linhas`);
  }
  for (const elo of e.ultimaCorrente) falha(elo.linhas > 0 && elo.pontos > 0, 'elo sem linhas ou pontos');

  if (anterior) {
    falha(e.pontos >= anterior.pontos, 'pontos diminuíram');
    falha(e.linhas >= anterior.linhas, 'linhas diminuíram');
    falha(e.nivel >= anterior.nivel, 'nível diminuiu');
    falha(!anterior.fim || e.fim, 'saiu do fim de jogo');
  }
  return erros;
}

/** Joga uma partida aleatória e devolve o estado final. Confere o estado a cada passo. */
function jogarAleatorio(partida: Partida, semente: number, passos: number, conferir = true): EstadoPartida {
  const rnd = geradorAleatorio(semente);
  let anterior: EstadoPartida | null = null;
  for (let i = 0; i < passos; i++) {
    const r = rnd();
    if (r < 0.55) {
      // Rajada de 1 a 4 comandos no mesmo instante (teclas apertadas juntas).
      const n = 1 + Math.floor(rnd() * 4);
      for (let k = 0; k < n; k++) partida.aplicar(COMANDOS[Math.floor(rnd() * COMANDOS.length)]);
    } else if (r < 0.97) {
      partida.avancar(rnd() * 120);
    } else {
      partida.avancar(500 + rnd() * 3000); // um quadro muito atrasado
    }
    const eventos = partida.eventos();
    if (conferir) {
      const e = partida.estado();
      const erros = problemas(e, anterior);
      if (eventos.length > 500) erros.push(`${eventos.length} eventos num passo`);
      if (erros.length > 0) expect.fail(`passo ${i}: ${erros.join('; ')}`);
      anterior = e;
    }
  }
  return partida.estado();
}

describe('integração: partidas longas com comandos aleatórios', () => {
  it.each([1, 2, 3, 4, 5, 6])('semente %i, resolução instantânea da corrente', (semente) => {
    const p = criarPartida({ semente });
    const fim = jogarAleatorio(p, semente * 7919, 4000);
    expect(problemas(fim, null)).toEqual([]);
  });

  it.each([11, 12, 13])('semente %i, corrente animada (passos de 90 ms)', (semente) => {
    const p = criarPartida({ semente, msPorPassoCorrente: 90 });
    const fim = jogarAleatorio(p, semente * 104729, 4000);
    expect(problemas(fim, null)).toEqual([]);
  });

  it('comandos durante a corrente animada não têm efeito', () => {
    // A O completa as duas linhas de baixo; com passos de 1 s a corrente fica visível.
    const p = criarPartida({ sequencia: ['O', 'T'], poco: ['aaaa..bbbb', 'cccc..dddd'], msPorPassoCorrente: 1000 });
    let guarda = 0;
    while (p.estado().fase === 'caindo' && guarda++ < 1000) p.avancar(100);
    expect(p.estado().fase).toBe('corrente');
    for (const c of COMANDOS) expect(p.aplicar(c)).toBe(false);
    p.avancar(10_000);
    expect(p.estado().fase).toBe('caindo');
    expect(p.estado().peca?.forma).toBe('T');
  });

  it('a mesma semente e os mesmos comandos levam ao mesmo estado (determinismo)', () => {
    const a = jogarAleatorio(criarPartida({ semente: 99 }), 5, 3000, false);
    const b = jogarAleatorio(criarPartida({ semente: 99 }), 5, 3000, false);
    expect(a).toEqual(b);
  });

  it('avançar o tempo em fatias pequenas ou de uma vez dá o mesmo resultado', () => {
    const a = criarPartida({ semente: 3 });
    const b = criarPartida({ semente: 3 });
    for (let i = 0; i < 600; i++) a.avancar(50);
    b.avancar(30_000);
    expect(a.estado()).toEqual(b.estado());
  });

  it('a partida chega ao fim sozinha, sem erro, e continua estável depois', () => {
    const p = criarPartida({ semente: 8 });
    let guarda = 0;
    while (!p.estado().fim && guarda++ < 10_000) p.avancar(1000);
    expect(p.estado().fim).toBe(true);
    for (const c of COMANDOS) expect(p.aplicar(c)).toBe(false);
    p.avancar(60_000);
    expect(p.estado().fim).toBe(true);
    expect(p.eventos().filter((e) => e.tipo === 'fim').length).toBeLessThanOrEqual(1);
  });

  it('um avanço enorme de tempo termina rápido (sem laço preso)', () => {
    const p = criarPartida({ semente: 21 });
    const t0 = Date.now();
    p.avancar(1e9);
    expect(Date.now() - t0).toBeLessThan(2000);
    expect(problemas(p.estado(), null)).toEqual([]);
  });
});
