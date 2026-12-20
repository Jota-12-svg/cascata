/**
 * Controles do som na página: a tecla M, o botão de mudo e a liberação do áudio no primeiro
 * gesto do jogador.
 */
import type { Som } from './som';

/** Verdadeiro quando o alvo é um campo onde se digita (o apelido do recorde, por exemplo). */
export function ehCampoDeTexto(alvo: EventTarget | null): boolean {
  const el = alvo as (HTMLElement & { isContentEditable?: boolean }) | null;
  if (!el || typeof el.tagName !== 'string') return false;
  const tag = el.tagName.toUpperCase();
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || el.isContentEditable === true;
}

/** Verdadeiro para um aperto da tecla M sem modificadores e fora de campo de texto. */
export function ehTeclaMudo(e: KeyboardEvent): boolean {
  if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return false;
  if (e.key !== 'm' && e.key !== 'M') return false;
  return !ehCampoDeTexto(e.target);
}

/** A tecla M liga e desliga o som em qualquer tela. Devolve a função que desinstala. */
export function instalarTeclaMudo(som: Som, alvo: EventTarget): () => void {
  const aoApertar = (e: Event) => {
    if (!ehTeclaMudo(e as KeyboardEvent)) return;
    e.preventDefault();
    som.destravar();
    som.alternarMudo();
  };
  alvo.addEventListener('keydown', aoApertar);
  return () => alvo.removeEventListener('keydown', aoApertar);
}

const GESTOS = ['pointerdown', 'pointerup', 'touchend', 'keydown', 'click'] as const;

/**
 * Libera o áudio a cada gesto do jogador. O primeiro cria o contexto; os seguintes o retomam
 * se o navegador o suspendeu (custa uma comparação quando já está tocando).
 */
export function instalarDestravamento(som: Som, alvo: EventTarget): () => void {
  const aoGesto = () => som.destravar();
  for (const tipo of GESTOS) alvo.addEventListener(tipo, aoGesto, { capture: true, passive: true });
  return () => {
    for (const tipo of GESTOS) alvo.removeEventListener(tipo, aoGesto, { capture: true });
  };
}

const ICONE_SOM =
  '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path fill="currentColor" d="M4 9h4l5-4v14l-5-4H4z"/><path fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" d="M16 9.5a3.5 3.5 0 0 1 0 5M18.5 7a7 7 0 0 1 0 10"/></svg>';
const ICONE_MUDO =
  '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path fill="currentColor" d="M4 9h4l5-4v14l-5-4H4z"/><path fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" d="M16.5 9.5l5 5M21.5 9.5l-5 5"/></svg>';

/**
 * Botão de mudo: alterna o som, mostra o estado (ícone e `aria-pressed`) e acompanha as trocas
 * feitas pela tecla M.
 */
export function criarBotaoMudo(som: Som, doc: Document = document): HTMLButtonElement {
  const botao = doc.createElement('button');
  botao.type = 'button';
  botao.id = 'botao-mudo';
  botao.className = 'cascata-botao botao-acao';
  botao.setAttribute('aria-label', 'Mudo');
  const mostrar = (mudo: boolean) => {
    botao.innerHTML = mudo ? ICONE_MUDO : ICONE_SOM;
    botao.setAttribute('aria-pressed', String(mudo));
    botao.title = mudo ? 'Ligar o som (M)' : 'Desligar o som (M)';
  };
  mostrar(som.mudo);
  som.aoMudarMudo(mostrar);
  // O mouse não deixa o foco no botão: senão o Espaço (queda instantânea) o apertaria de novo.
  botao.addEventListener('mousedown', (e) => e.preventDefault());
  botao.addEventListener('click', () => {
    som.destravar();
    som.alternarMudo();
    botao.blur();
  });
  return botao;
}
