/**
 * Operações básicas sobre o poço: criar, copiar, testar se uma peça cabe e montar um poço a
 * partir de texto (útil em testes e no módulo de lógica do README).
 */
import { COLUNAS, FORMAS, LINHAS, type Bloco, type Celula, type Forma, type Poco, type Posicao } from './tipos';

export function pocoVazio(): Poco {
  return Array.from({ length: LINHAS }, () => Array<Celula>(COLUNAS).fill(null));
}

/** Cópia rasa por linha (os blocos são imutáveis, então podem ser compartilhados). */
export function copiarPoco(poco: Poco): Poco {
  return poco.map((linha) => linha.slice());
}

export function dentroDoPoco(linha: number, coluna: number): boolean {
  return linha >= 0 && linha < LINHAS && coluna >= 0 && coluna < COLUNAS;
}

/** Verdadeiro se todas as células estão dentro do poço e vazias. */
export function cabe(poco: Poco, celulas: readonly Posicao[]): boolean {
  for (const [l, c] of celulas) {
    if (!dentroDoPoco(l, c) || poco[l][c] !== null) return false;
  }
  return true;
}

/** Maior id de peça presente no poço (0 se vazio). */
export function maiorIdDePeca(poco: Poco): number {
  let maior = 0;
  for (const linha of poco) for (const bloco of linha) if (bloco && bloco.peca > maior) maior = bloco.peca;
  return maior;
}

/** Entrada aceita para montar um poço inicial. */
export type PocoInicial = Poco | readonly (readonly (Bloco | null)[])[] | readonly string[];

/**
 * Monta um poço a partir de linhas de texto. Cada caractere é uma coluna: `.` ou espaço é
 * vazio, e qualquer outro caractere é um bloco. Caracteres iguais = mesma peça (mesmo `peca`),
 * caracteres diferentes = peças diferentes. Se o caractere for uma das letras de forma em
 * maiúscula (I O T S Z J L), o bloco leva essa forma; senão recebe uma forma fixa derivada do
 * caractere (a forma só muda o desenho, nunca a regra).
 *
 * Com menos de 20 linhas, as linhas dadas ficam no fundo do poço e o resto fica vazio.
 *
 * Exemplo (fundo do poço, a peça `a` partida em dois fragmentos pela linha do meio):
 * ```
 * pocoDeTexto([
 *   'a.........',
 *   'aaaaaaaaa.',
 *   'bbbb.cccc.',
 * ])
 * ```
 */
export function pocoDeTexto(linhas: readonly string[]): Poco {
  if (linhas.length > LINHAS) throw new Error(`O poço tem ${LINHAS} linhas; recebi ${linhas.length}.`);
  const poco = pocoVazio();
  const ids = new Map<string, number>();
  const deslocamento = LINHAS - linhas.length;
  linhas.forEach((texto, i) => {
    if (texto.length > COLUNAS) throw new Error(`A linha "${texto}" passa de ${COLUNAS} colunas.`);
    for (let c = 0; c < texto.length; c++) {
      const ch = texto[c];
      if (ch === '.' || ch === ' ') continue;
      let id = ids.get(ch);
      if (id === undefined) {
        id = ids.size + 1;
        ids.set(ch, id);
      }
      poco[i + deslocamento][c] = { forma: formaDoCaractere(ch), peca: id };
    }
  });
  return poco;
}

function formaDoCaractere(ch: string): Forma {
  if ((FORMAS as readonly string[]).includes(ch)) return ch as Forma;
  return FORMAS[ch.charCodeAt(0) % FORMAS.length];
}

/**
 * Normaliza qualquer `PocoInicial` num poço 20×10 novo. Uma matriz de blocos precisa ter
 * exatamente 20 linhas de 10 colunas.
 */
export function pocoDeEntrada(entrada: PocoInicial): Poco {
  if (entrada.length > 0 && typeof entrada[0] === 'string') return pocoDeTexto(entrada as readonly string[]);
  const matriz = entrada as readonly (readonly (Bloco | null)[])[];
  if (matriz.length === 0) return pocoVazio();
  if (matriz.length !== LINHAS || matriz.some((l) => l.length !== COLUNAS)) {
    throw new Error(`O poço inicial precisa ter ${LINHAS} linhas de ${COLUNAS} colunas.`);
  }
  return matriz.map((linha) => linha.map((b) => (b ? { forma: b.forma, peca: b.peca } : null)));
}

/** Representação em texto do poço (cada bloco vira a sua forma), útil para depurar testes. */
export function pocoParaTexto(poco: Poco): string[] {
  return poco.map((linha) => linha.map((b) => (b ? b.forma : '.')).join(''));
}
