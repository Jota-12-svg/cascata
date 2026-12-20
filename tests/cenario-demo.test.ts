import { describe, expect, it } from 'vitest';
import type { Evento } from '../src/logica/partida';
import { pocoParaTexto } from '../src/logica/poco';
import {
  LINHAS_VISIVEIS_DEMO,
  criarPartidaDemo,
  prepararDemo,
  proximoComandoDemo,
} from '../src/telas/cenario-demo';
import { LINHAS } from '../src/logica/tipos';

/** Roda a demonstração do "Como jogar" como a animação roda, até a corrente terminar. */
function rodarDemo() {
  const partida = criarPartidaDemo(100);
  prepararDemo(partida);
  const eventos: Evento[] = [];
  for (let i = 0; i < 2000; i++) {
    const comando = proximoComandoDemo(partida);
    if (comando) partida.aplicar(comando);
    partida.avancar(50);
    eventos.push(...partida.eventos());
    if (eventos.some((e) => e.tipo === 'correnteTerminou')) break;
  }
  return { partida, eventos };
}

describe('animação do "Como jogar"', () => {
  it('a peça começa logo acima da parte mostrada, já alinhada com o encaixe', () => {
    const partida = criarPartidaDemo(100);
    prepararDemo(partida);
    const peca = partida.estado().peca!;
    const linhas = peca.celulas.map(([l]) => l);
    const colunas = peca.celulas.map(([, c]) => c);
    expect(Math.max(...linhas)).toBe(LINHAS - LINHAS_VISIVEIS_DEMO - 1);
    expect(Math.min(...colunas)).toBe(8);
  });

  it('a peça completa uma linha e a cascata provoca uma corrente de 2 elos', () => {
    const { eventos } = rodarDemo();
    const limpezas = eventos.filter((e) => e.tipo === 'limpeza');
    expect(limpezas.map((e) => e.elo)).toEqual([1, 2]);
    const fim = eventos.find((e) => e.tipo === 'correnteTerminou');
    expect(fim?.tipo === 'correnteTerminou' && fim.elos.map((e) => e.numero)).toEqual([1, 2]);
  });

  it('a cascata acontece entre os dois elos (algo despenca e completa a linha de baixo)', () => {
    const { eventos } = rodarDemo();
    const tipos = eventos
      .filter((e) => e.tipo === 'limpeza' || e.tipo === 'queda')
      .map((e) => (e.tipo === 'limpeza' ? `limpeza${e.elo}` : 'queda'));
    const i1 = tipos.indexOf('limpeza1');
    const i2 = tipos.indexOf('limpeza2');
    expect(i1).toBeGreaterThanOrEqual(0);
    expect(tipos.slice(i1 + 1, i2)).toContain('queda');
  });

  it('o segundo elo vale o dobro', () => {
    const { partida } = rodarDemo();
    const elos = partida.estado().ultimaCorrente;
    expect(elos).toHaveLength(2);
    expect(elos[0].pontos).toBe(100);
    expect(elos[1].pontos).toBe(200);
  });

  it('nenhuma linha fica completa no fim e a partida não acabou', () => {
    const { partida } = rodarDemo();
    const estado = partida.estado();
    expect(estado.fim).toBe(false);
    expect(pocoParaTexto(estado.poco).some((l) => !l.includes('.'))).toBe(false);
  });
});
