/**
 * Legenda das teclas ao lado do poço, no computador (Q2: entender o jogo na primeira partida
 * sem ajuda). Some em aparelhos de toque e em telas em pé, onde os botões já dizem o que fazem.
 *
 * Monte depois das prévias da reserva, para a legenda ficar embaixo delas.
 */

const TECLAS: readonly (readonly [teclas: string, acao: string])[] = [
  ['<kbd>←</kbd> <kbd>→</kbd>', 'mover'],
  ['<kbd>↑</kbd> <kbd>X</kbd>', 'girar ↻'],
  ['<kbd>Z</kbd>', 'girar ↺'],
  ['<kbd>↓</kbd>', 'acelerar'],
  ['<kbd>Espaço</kbd>', 'queda instantânea'],
  ['<kbd>C</kbd>', 'guardar'],
  ['<kbd>P</kbd>', 'pausar'],
  ['<kbd>M</kbd>', 'som'],
];

export function montarLegendaTeclas(painel: HTMLElement): () => void {
  const legenda = document.createElement('section');
  legenda.className = 'legenda-teclas';
  legenda.setAttribute('aria-label', 'Teclas');
  legenda.innerHTML =
    '<h2>Teclas</h2><dl>' +
    TECLAS.map(([teclas, acao]) => `<dt>${teclas}</dt><dd>${acao}</dd>`).join('') +
    '</dl>';
  painel.append(legenda);
  return () => legenda.remove();
}
