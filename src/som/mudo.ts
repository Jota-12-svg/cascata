/**
 * Guarda a escolha de mudo no navegador, para continuar valendo depois de recarregar.
 *
 * O armazenamento pode faltar (modo privado antigo do Safari), lançar erro ou guardar lixo:
 * em qualquer desses casos o som fica ligado e nada quebra.
 */

export const CHAVE_MUDO = 'cascata.mudo';

/** O pedaço do `Storage` que usamos. Permite testar sem navegador. */
export interface ArmazenamentoMudo {
  getItem(chave: string): string | null;
  setItem(chave: string, valor: string): void;
}

/** O `localStorage` da página, ou `null` se não existir ou se o acesso for negado. */
export function armazenamentoPadrao(): ArmazenamentoMudo | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
}

/** Lê a escolha salva. Ausente, corrompida ou ilegível vale "som ligado" (`false`). */
export function lerMudo(armazenamento: ArmazenamentoMudo | null): boolean {
  if (!armazenamento) return false;
  try {
    return armazenamento.getItem(CHAVE_MUDO) === '1';
  } catch {
    return false;
  }
}

/** Salva a escolha. Se o navegador recusar, a escolha vale só até recarregar. */
export function gravarMudo(armazenamento: ArmazenamentoMudo | null, mudo: boolean): void {
  if (!armazenamento) return;
  try {
    armazenamento.setItem(CHAVE_MUDO, mudo ? '1' : '0');
  } catch {
    // Cota cheia ou armazenamento bloqueado: segue sem persistir.
  }
}
