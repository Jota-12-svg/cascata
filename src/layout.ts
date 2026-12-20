/**
 * Layout responsivo (issue #5): calcula o tamanho da célula do poço para que poço, próximas,
 * reserva, placar e botões caibam na tela sem rolagem, no computador e no celular em pé.
 *
 * O CSS (`layout.css`) decide a disposição (colunas laterais, barra de botões) e publica no
 * #jogo a variável `--colunas-laterais` (quantas colunas há ao lado do poço); a largura de
 * uma coluna lateral (`--lateral`) é medida no #painel-info. Aqui se mede o espaço do #app que a barra de botões deixa
 * livre e se grava `--celula` em pixels inteiros, para a grade do poço ficar nítida. O #jogo
 * tem o tamanho do conteúdo, então medir o #app (e não o #jogo) não cria ciclo.
 */
import { COLUNAS, LINHAS } from './logica/tipos';

export interface EspacoDoJogo {
  /** Espaço livre para o #jogo inteiro (poço e colunas laterais), em px. */
  largura: number;
  altura: number;
  /** Largura de cada coluna lateral, em px. */
  lateral: number;
  colunasLaterais: number;
  /** Vão entre o poço e as colunas laterais, em px. */
  vao: number;
}

/** Menor célula aceita: abaixo disso o jogo fica ilegível. */
export const CELULA_MINIMA = 8;

/** Maior célula inteira em que o poço (10 × 20) cabe no espaço que as colunas laterais deixam. */
export function tamanhoDaCelula(espaco: EspacoDoJogo): number {
  const larguraPoco = espaco.largura - espaco.colunasLaterais * (espaco.lateral + espaco.vao);
  const celula = Math.floor(Math.min(larguraPoco / COLUNAS, espaco.altura / LINHAS));
  return Number.isFinite(celula) ? Math.max(CELULA_MINIMA, celula) : CELULA_MINIMA;
}

function px(valor: string): number {
  const n = parseFloat(valor);
  return Number.isFinite(n) ? n : 0;
}

/** Mede o espaço livre para o #jogo dentro do #app, descontando a barra de botões se visível. */
export function medirEspaco(
  app: HTMLElement,
  jogo: HTMLElement,
  controles: HTMLElement | null,
  colunaLateral: HTMLElement | null,
): EspacoDoJogo {
  const ea = getComputedStyle(app);
  const ej = getComputedStyle(jogo);
  // A largura da coluna lateral é medida no elemento, porque o getComputedStyle devolve
  // --lateral como texto ("clamp(…)"), sem resolver. Ela não depende de --celula: sem ciclo.
  const lateral = colunaLateral ? colunaLateral.getBoundingClientRect().width : 0;
  let largura = app.clientWidth - px(ea.paddingLeft) - px(ea.paddingRight);
  let altura = app.clientHeight - px(ea.paddingTop) - px(ea.paddingBottom);
  if (controles && getComputedStyle(controles).display !== 'none') {
    if (ea.flexDirection.startsWith('row')) largura -= controles.offsetWidth + px(ea.columnGap);
    else altura -= controles.offsetHeight + px(ea.rowGap);
  }
  largura -= px(ej.paddingLeft) + px(ej.paddingRight);
  altura -= px(ej.paddingTop) + px(ej.paddingBottom);
  return {
    largura,
    altura,
    lateral,
    colunasLaterais: px(ej.getPropertyValue('--colunas-laterais')),
    vao: px(ej.columnGap),
  };
}

/**
 * Atualiza `--celula` no #app a cada mudança de tamanho (janela, rotação, barra do navegador
 * do celular). Devolve a função que desinstala.
 */
export function instalarLayout(
  app: HTMLElement,
  jogo: HTMLElement,
  controles: HTMLElement | null,
  colunaLateral: HTMLElement | null,
  acoes: HTMLElement | null = null,
): () => void {
  let ultima = -1;
  let ultimoFundo = -1;
  const raiz = app.ownerDocument.documentElement;
  const atualizar = () => {
    const celula = tamanhoDaCelula(medirEspaco(app, jogo, controles, colunaLateral));
    if (celula !== ultima) {
      ultima = celula;
      app.style.setProperty('--celula', `${celula}px`);
    }
    // Onde terminam os botões pausar/mudo: as telas (overlay) começam abaixo disso, para o
    // mudo, que fica por cima delas, nunca cobrir o cartão.
    if (acoes) {
      const fundo = Math.ceil(acoes.getBoundingClientRect().bottom);
      if (fundo !== ultimoFundo) {
        ultimoFundo = fundo;
        raiz.style.setProperty('--acoes-fundo', `${fundo}px`);
      }
    }
  };

  atualizar();
  const desfazer: (() => void)[] = [];
  if (typeof ResizeObserver !== 'undefined') {
    const observador = new ResizeObserver(atualizar);
    observador.observe(app);
    if (controles) observador.observe(controles);
    if (colunaLateral) observador.observe(colunaLateral);
    desfazer.push(() => observador.disconnect());
  }
  // A troca de disposição (media query) pode mudar --lateral sem mudar o tamanho do #app.
  for (const evento of ['resize', 'orientationchange'] as const) {
    window.addEventListener(evento, atualizar);
    desfazer.push(() => window.removeEventListener(evento, atualizar));
  }
  return () => desfazer.forEach((f) => f());
}
