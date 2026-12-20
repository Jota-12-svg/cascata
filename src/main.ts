/**
 * Laço do navegador: liga a lógica (src/logica), o desenho, a entrada e as telas.
 *
 * Regras do laço:
 * - a partida só avança quando o fluxo está em 'jogando';
 * - o tempo de cada quadro é limitado (um quadro atrasado nunca vira um salto de segundos);
 * - ao voltar de qualquer pausa o tempo acumulado é descartado.
 */
import './layout.css';
import { instalarCelular } from './celular';
import { DesenhoPoco } from './desenho/canvas';
import { Teclado } from './entrada/teclado';
import { Fluxo, instalarPausaAutomatica } from './fluxo';
import { montarTelas } from './telas/telas';
import { montarLegendaTeclas } from './telas/legenda';
import { criarPartida, type Evento, type Partida } from './logica/partida';
import { TEMPOS_CORRENTE_TELA } from './logica/cascata';

/** Duração de cada passo da corrente na tela: a limpeza demora o bastante para ser vista, a queda escorre. */
const MS_POR_PASSO_CORRENTE = TEMPOS_CORRENTE_TELA;
/** Maior intervalo entre quadros que a lógica aceita de uma vez. */
const MAX_DT = 100;

function elemento<T extends HTMLElement>(id: string): T {
  const el = document.getElementById(id);
  if (!el) throw new Error(`Elemento #${id} não encontrado.`);
  return el as T;
}

const canvas = elemento<HTMLCanvasElement>('poco');
const pontosEl = elemento('pontos');
const nivelEl = elemento('nivel');
const linhasEl = elemento('linhas');

const desenho = new DesenhoPoco(canvas);
const fluxo = new Fluxo();
let partida: Partida = criarPartida({ msPorPassoCorrente: MS_POR_PASSO_CORRENTE });

// Celular e som (issue #5): botões de toque, pausar/mudo na tela, tecla M, efeitos sonoros e layout.
const celular = instalarCelular({
  fluxo,
  aplicar: (comando) => {
    if (fluxo.jogando) partida.aplicar(comando);
  },
});

/** Começa uma partida nova (as telas chamam isto pelos botões, via fluxo.novaPartida()). */
export function novaPartida(): void {
  fluxo.novaPartida();
}

fluxo.aoNovaPartida(() => {
  partida = criarPartida({ msPorPassoCorrente: MS_POR_PASSO_CORRENTE });
  desenho.reiniciar();
  ultimoQuadro = null;
});

fluxo.aoMudar(() => {
  // Qualquer troca de tela zera o relógio do quadro: voltar da pausa não traz tempo acumulado.
  ultimoQuadro = null;
  teclado.soltarTudo();
});

const teclado = new Teclado(
  window,
  (comando) => {
    if (fluxo.jogando) partida.aplicar(comando);
  },
  { jogando: () => fluxo.jogando, alternarPausa: () => fluxo.alternarPausa() },
);

/** Repassa os eventos da partida a quem reage a eles (som, telas, efeitos). */
function tratarEventos(eventos: Evento[]): void {
  celular.tratarEventos(eventos);
  for (const evento of eventos) {
    if (evento.tipo === 'fim') {
      const { pontos, nivel, linhas } = partida.estado();
      fluxo.terminarPartida({ pontos, nivel, linhas });
    }
  }
}

let ultimoTexto = '';
function atualizarPlacar(pontos: number, nivel: number, linhas: number): void {
  const texto = `${pontos}|${nivel}|${linhas}`;
  if (texto === ultimoTexto) return;
  ultimoTexto = texto;
  pontosEl.textContent = String(pontos);
  nivelEl.textContent = String(nivel);
  linhasEl.textContent = String(linhas);
}

let ultimoQuadro: number | null = null;
function quadro(agora: number): void {
  const dt = ultimoQuadro === null ? 0 : Math.min(Math.max(agora - ultimoQuadro, 0), MAX_DT);
  ultimoQuadro = agora;
  if (fluxo.jogando) {
    teclado.atualizar(dt);
    celular.atualizar(dt);
    partida.avancar(dt);
  }
  tratarEventos(partida.eventos());
  const estado = partida.estado();
  celular.acompanharEstado(estado);
  desenho.desenhar(estado, agora);
  atualizarPlacar(estado.pontos, estado.nivel, estado.linhas);
  requestAnimationFrame(quadro);
}

// Telas (issue #4): o jogo abre no Início. A pausa automática pausa ao perder o foco ou ocultar a aba.
montarTelas({ raiz: elemento('telas'), fluxo });
montarLegendaTeclas(elemento('painel-reserva'));
instalarPausaAutomatica(fluxo, window, document);
requestAnimationFrame(quadro);
