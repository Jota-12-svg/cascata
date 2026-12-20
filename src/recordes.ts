/**
 * Recordes: os 5 melhores resultados, guardados no navegador.
 *
 * Código puro: as regras (quem entra, ordem, empate) não dependem do navegador.
 * O armazenamento entra por parâmetro (`localStorage` no jogo, um objeto qualquer nos testes).
 */

export interface Recorde {
  /** De 1 a 3 letras maiúsculas. */
  apelido: string;
  pontos: number;
  /** Ordem de chegada (milissegundos desde 1970). No empate, o mais antigo fica na frente. */
  quando: number;
}

export const MAX_RECORDES = 5;
export const MAX_LETRAS_APELIDO = 3;
export const CHAVE_RECORDES = 'cascata.recordes';

/** O mínimo de `Storage` que os recordes usam. */
export interface Armazenamento {
  getItem(chave: string): string | null;
  setItem(chave: string, valor: string): void;
}

const LETRA = /\p{L}/u;

/**
 * Deixa só letras, em maiúsculas, no máximo 3. Serve para o campo de apelido enquanto a
 * pessoa digita.
 */
export function normalizarApelido(texto: string): string {
  return Array.from(texto.normalize('NFC'))
    .filter((c) => LETRA.test(c))
    .join('')
    .toLocaleUpperCase('pt-BR')
    .slice(0, MAX_LETRAS_APELIDO);
}

/** Apelido aceito: de 1 a 3 letras. */
export function apelidoValido(apelido: string): boolean {
  const letras = Array.from(apelido);
  return (
    letras.length >= 1 &&
    letras.length <= MAX_LETRAS_APELIDO &&
    letras.every((c) => LETRA.test(c))
  );
}

/**
 * Uma pontuação entra nos recordes se houver vaga (menos de 5 guardados) ou se superar a 5ª.
 * Empatar com a 5ª não basta: no empate, a mais antiga fica.
 */
export function entraNosRecordes(lista: readonly Recorde[], pontos: number): boolean {
  if (!Number.isFinite(pontos) || pontos <= 0) return false;
  if (lista.length < MAX_RECORDES) return true;
  const quinta = ordenar(lista)[MAX_RECORDES - 1];
  return pontos > quinta.pontos;
}

/**
 * Devolve a lista nova com o recorde inserido no lugar certo e cortada em 5.
 * O novo fica atrás de quem tem a mesma pontuação (é o mais recente).
 * Se ele não entra, a lista volta igual.
 */
export function inserirRecorde(lista: readonly Recorde[], novo: Recorde): Recorde[] {
  const atual = ordenar(lista);
  if (!entraNosRecordes(atual, novo.pontos) || !apelidoValido(novo.apelido)) return atual;
  let posicao = atual.findIndex((r) => r.pontos < novo.pontos);
  if (posicao === -1) posicao = atual.length;
  return [...atual.slice(0, posicao), novo, ...atual.slice(posicao)].slice(0, MAX_RECORDES);
}

/** Posição (0 a 4) que `pontos` ocuparia, ou -1 se não entra. */
export function posicaoNosRecordes(lista: readonly Recorde[], pontos: number): number {
  if (!entraNosRecordes(lista, pontos)) return -1;
  const atual = ordenar(lista);
  const posicao = atual.findIndex((r) => r.pontos < pontos);
  return posicao === -1 ? atual.length : posicao;
}

/**
 * Lê os recordes guardados. Dado corrompido, de formato errado ou armazenamento indisponível
 * nunca quebra o jogo: o que não presta é descartado.
 */
export function lerRecordes(armazenamento: Armazenamento | null | undefined): Recorde[] {
  let texto: string | null = null;
  try {
    texto = armazenamento?.getItem(CHAVE_RECORDES) ?? null;
  } catch {
    return [];
  }
  if (!texto) return [];
  let dados: unknown;
  try {
    dados = JSON.parse(texto);
  } catch {
    return [];
  }
  if (!Array.isArray(dados)) return [];
  const validos = dados.filter(ehRecorde).map((r) => ({
    apelido: r.apelido,
    pontos: Math.floor(r.pontos),
    quando: r.quando,
  }));
  return ordenar(validos).slice(0, MAX_RECORDES);
}

/** Guarda os recordes. Se o navegador recusar (modo privado, cota cheia), segue sem guardar. */
export function gravarRecordes(
  armazenamento: Armazenamento | null | undefined,
  lista: readonly Recorde[],
): boolean {
  try {
    armazenamento?.setItem(CHAVE_RECORDES, JSON.stringify(ordenar(lista).slice(0, MAX_RECORDES)));
    return !!armazenamento;
  } catch {
    return false;
  }
}

/** Pontos decrescentes; no empate, o mais antigo primeiro. Não altera a lista recebida. */
function ordenar(lista: readonly Recorde[]): Recorde[] {
  return [...lista].sort((a, b) => b.pontos - a.pontos || a.quando - b.quando);
}

function ehRecorde(valor: unknown): valor is Recorde {
  if (typeof valor !== 'object' || valor === null) return false;
  const r = valor as Record<string, unknown>;
  return (
    typeof r.apelido === 'string' &&
    apelidoValido(r.apelido) &&
    r.apelido === r.apelido.toLocaleUpperCase('pt-BR') &&
    typeof r.pontos === 'number' &&
    Number.isFinite(r.pontos) &&
    r.pontos > 0 &&
    typeof r.quando === 'number' &&
    Number.isFinite(r.quando)
  );
}
