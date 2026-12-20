import { describe, expect, it } from 'vitest';
import {
  CHAVE_RECORDES,
  MAX_RECORDES,
  apelidoValido,
  entraNosRecordes,
  gravarRecordes,
  inserirRecorde,
  lerRecordes,
  normalizarApelido,
  posicaoNosRecordes,
  type Armazenamento,
  type Recorde,
} from '../src/recordes';

function memoria(inicial: Record<string, string> = {}): Armazenamento & { dados: Record<string, string> } {
  const dados = { ...inicial };
  return {
    dados,
    getItem: (c) => (c in dados ? dados[c] : null),
    setItem: (c, v) => {
      dados[c] = v;
    },
  };
}

let relogio = 0;
function r(apelido: string, pontos: number, quando = ++relogio): Recorde {
  return { apelido, pontos, quando };
}

function cinco(): Recorde[] {
  return [r('AAA', 5000), r('BBB', 4000), r('CCC', 3000), r('DDD', 2000), r('EEE', 1000)];
}

describe('apelido', () => {
  it('aceita de 1 a 3 letras', () => {
    expect(apelidoValido('A')).toBe(true);
    expect(apelidoValido('AB')).toBe(true);
    expect(apelidoValido('ABC')).toBe(true);
    expect(apelidoValido('ÇÃO')).toBe(true);
  });

  it('recusa vazio, mais de 3 letras, números e símbolos', () => {
    expect(apelidoValido('')).toBe(false);
    expect(apelidoValido('ABCD')).toBe(false);
    expect(apelidoValido('A1')).toBe(false);
    expect(apelidoValido('A B')).toBe(false);
    expect(apelidoValido('A!')).toBe(false);
  });

  it('normaliza o que a pessoa digita: só letras, maiúsculas, no máximo 3', () => {
    expect(normalizarApelido('jota')).toBe('JOT');
    expect(normalizarApelido(' a1b-c ')).toBe('ABC');
    expect(normalizarApelido('ção')).toBe('ÇÃO');
    expect(normalizarApelido('123')).toBe('');
  });
});

describe('quem entra nos recordes', () => {
  it('com vaga sobrando, qualquer pontuação positiva entra', () => {
    expect(entraNosRecordes([], 1)).toBe(true);
    expect(entraNosRecordes([r('AAA', 9000)], 10)).toBe(true);
  });

  it('partida sem pontos não entra', () => {
    expect(entraNosRecordes([], 0)).toBe(false);
  });

  it('com 5 guardados, só entra quem supera a 5ª', () => {
    const lista = cinco();
    expect(entraNosRecordes(lista, 1001)).toBe(true);
    expect(entraNosRecordes(lista, 999)).toBe(false);
  });

  it('empatar com a 5ª não basta: a mais antiga fica', () => {
    const lista = cinco();
    expect(entraNosRecordes(lista, 1000)).toBe(false);
    expect(inserirRecorde(lista, r('NOV', 1000))).toEqual(lista);
  });
});

describe('inserir', () => {
  it('guarda no máximo 5, em ordem decrescente, e a 5ª antiga sai', () => {
    const lista = inserirRecorde(cinco(), r('NOV', 3500));
    expect(lista).toHaveLength(MAX_RECORDES);
    expect(lista.map((x) => x.apelido)).toEqual(['AAA', 'BBB', 'NOV', 'CCC', 'DDD']);
  });

  it('no empate, o mais antigo fica na frente', () => {
    const antigo = r('ANT', 3000);
    const lista = inserirRecorde([antigo], r('NOV', 3000));
    expect(lista.map((x) => x.apelido)).toEqual(['ANT', 'NOV']);
  });

  it('empate no meio da lista: o novo fica atrás de todos os iguais', () => {
    const lista = inserirRecorde(cinco(), r('NOV', 4000));
    expect(lista.map((x) => x.apelido)).toEqual(['AAA', 'BBB', 'NOV', 'CCC', 'DDD']);
  });

  it('informa a posição que a pontuação ocuparia', () => {
    expect(posicaoNosRecordes(cinco(), 6000)).toBe(0);
    expect(posicaoNosRecordes(cinco(), 4000)).toBe(2);
    expect(posicaoNosRecordes(cinco(), 1001)).toBe(4);
    expect(posicaoNosRecordes(cinco(), 1000)).toBe(-1);
    expect(posicaoNosRecordes([], 10)).toBe(0);
  });

  it('não altera a lista recebida', () => {
    const lista = cinco();
    const copia = structuredClone(lista);
    inserirRecorde(lista, r('NOV', 9999));
    expect(lista).toEqual(copia);
  });

  it('recusa apelido inválido', () => {
    expect(inserirRecorde([], r('', 100))).toEqual([]);
    expect(inserirRecorde([], r('ABCD', 100))).toEqual([]);
  });
});

describe('guardar no navegador', () => {
  it('continua lá depois de recarregar (ler o que foi gravado)', () => {
    const armazenamento = memoria();
    const lista = inserirRecorde(cinco(), r('NOV', 4500));
    gravarRecordes(armazenamento, lista);
    expect(lerRecordes(armazenamento)).toEqual(lista);
  });

  it('sem nada guardado, a lista é vazia', () => {
    expect(lerRecordes(memoria())).toEqual([]);
    expect(lerRecordes(null)).toEqual([]);
  });

  it('dado corrompido não quebra: JSON inválido vira lista vazia', () => {
    expect(lerRecordes(memoria({ [CHAVE_RECORDES]: '{nao é json' }))).toEqual([]);
    expect(lerRecordes(memoria({ [CHAVE_RECORDES]: '"texto"' }))).toEqual([]);
    expect(lerRecordes(memoria({ [CHAVE_RECORDES]: 'null' }))).toEqual([]);
    expect(lerRecordes(memoria({ [CHAVE_RECORDES]: '{"a":1}' }))).toEqual([]);
  });

  it('dado corrompido não quebra: itens inválidos são descartados e o resto é ordenado', () => {
    const sujo = JSON.stringify([
      { apelido: 'BOM', pontos: 100, quando: 2 },
      { apelido: 'MAU', pontos: 'muito', quando: 1 },
      { apelido: 'LONGO', pontos: 500, quando: 1 },
      { apelido: 'TOP', pontos: 900, quando: 3 },
      null,
      42,
      { apelido: 'INF', pontos: null, quando: 1 },
      { apelido: 'NEG', pontos: -5, quando: 1 },
      { apelido: 'XYZ', pontos: 300 },
    ]);
    const lista = lerRecordes(memoria({ [CHAVE_RECORDES]: sujo }));
    expect(lista.map((x) => x.apelido)).toEqual(['TOP', 'BOM']);
  });

  it('mais de 5 guardados: fica com os 5 melhores', () => {
    const muitos = [...cinco(), r('FFF', 100), r('GGG', 9000)];
    const lista = lerRecordes(memoria({ [CHAVE_RECORDES]: JSON.stringify(muitos) }));
    expect(lista.map((x) => x.apelido)).toEqual(['GGG', 'AAA', 'BBB', 'CCC', 'DDD']);
  });

  it('navegador que recusa ler ou gravar não quebra o jogo', () => {
    const quebrado: Armazenamento = {
      getItem: () => {
        throw new Error('bloqueado');
      },
      setItem: () => {
        throw new Error('cota cheia');
      },
    };
    expect(lerRecordes(quebrado)).toEqual([]);
    expect(gravarRecordes(quebrado, cinco())).toBe(false);
  });
});
