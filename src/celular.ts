/**
 * Celular e som (issue #5): um ponto de entrada para o main ligar, de uma vez, o layout
 * responsivo, os botões de toque, os botões de pausar e de mudo, a tecla M e o som.
 *
 * Uso no main.ts:
 *   const celular = instalarCelular({ fluxo, aplicar: (c) => { if (fluxo.jogando) partida.aplicar(c); } });
 *   // a cada quadro em 'jogando':  celular.atualizar(dt)
 *   // ao tratar os eventos da partida:  celular.tratarEventos(eventos)
 *   // a cada quadro, depois de ler o estado:  celular.acompanharEstado(estado)
 */
import { Toque } from './entrada/toque';
import type { Fluxo } from './fluxo';
import { instalarLayout } from './layout';
import type { Comando, Evento } from './logica/partida';
import { criarBotaoMudo, instalarDestravamento, instalarTeclaMudo } from './som/controles';
import { Som, type EstadoParaSom } from './som/som';

export interface OpcoesCelular {
  fluxo: Fluxo;
  /** Aplica um comando à partida (o main confere se o jogo está rodando). */
  aplicar: (comando: Comando) => void;
  doc?: Document;
}

export interface Celular {
  som: Som;
  toque: Toque | null;
  /** Repetição dos botões segurados; chamar a cada quadro em 'jogando'. */
  atualizar(ms: number): void;
  /** Toca os efeitos dos eventos da partida. */
  tratarEventos(eventos: readonly Evento[]): void;
  /** Toca cada elo da corrente no instante em que ele aparece na tela. */
  acompanharEstado(estado: EstadoParaSom): void;
}

const ICONE_PAUSAR =
  '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path fill="currentColor" d="M6 5h4v14H6zM14 5h4v14h-4z"/></svg>';
const ICONE_CONTINUAR =
  '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path fill="currentColor" d="M7 4.5v15L19.5 12z"/></svg>';

function criarBotaoPausa(fluxo: Fluxo, doc: Document): HTMLButtonElement {
  const botao = doc.createElement('button');
  botao.type = 'button';
  botao.id = 'botao-pausa';
  botao.className = 'cascata-botao botao-acao';
  const mostrar = () => {
    const pausado = fluxo.tela === 'pausa';
    botao.innerHTML = pausado ? ICONE_CONTINUAR : ICONE_PAUSAR;
    botao.setAttribute('aria-label', pausado ? 'Continuar' : 'Pausar');
    botao.title = pausado ? 'Continuar (P)' : 'Pausar (P)';
  };
  mostrar();
  fluxo.aoMudar(mostrar);
  // Sem foco pelo mouse: o Espaço é a queda instantânea, não pode reapertar este botão.
  botao.addEventListener('mousedown', (e) => e.preventDefault());
  // Age no toque, sem esperar o dedo sair (como os botões de jogo).
  botao.addEventListener('pointerdown', (e) => {
    if (e.button > 0) return;
    e.preventDefault();
    fluxo.alternarPausa();
  });
  // Teclado (Tab + Enter) gera só o click, sem pointerdown.
  botao.addEventListener('click', (e) => {
    if (e.detail === 0) fluxo.alternarPausa();
    botao.blur();
  });
  return botao;
}

export function instalarCelular({ fluxo, aplicar, doc = document }: OpcoesCelular): Celular {
  const som = new Som();
  const janela = doc.defaultView ?? window;
  instalarDestravamento(som, janela);
  instalarTeclaMudo(som, janela);

  // A tela atual fica no body, para o CSS mostrar os botões de jogo só durante a partida.
  doc.body.dataset.tela = fluxo.tela;

  const app = doc.getElementById('app');
  const jogo = doc.getElementById('jogo');
  const controles = doc.getElementById('controles');

  let acoes: HTMLElement | null = null;
  if (jogo) {
    acoes = doc.createElement('div');
    acoes.id = 'acoes';
    acoes.append(criarBotaoPausa(fluxo, doc), criarBotaoMudo(som, doc));
    jogo.appendChild(acoes);
  }

  const toque = controles ? new Toque(controles, aplicar) : null;
  if (app && jogo) instalarLayout(app, jogo, controles, doc.getElementById('painel-info'), acoes);

  fluxo.aoMudar((tela) => {
    doc.body.dataset.tela = tela;
    toque?.soltarTudo();
  });
  janela.addEventListener('blur', () => toque?.soltarTudo());

  return {
    som,
    toque,
    atualizar: (ms) => toque?.atualizar(ms),
    tratarEventos: (eventos) => som.tratarEventos(eventos),
    acompanharEstado: (estado) => som.acompanharEstado(estado),
  };
}
