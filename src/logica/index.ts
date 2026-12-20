/**
 * Módulo de lógica do Cascata (rubrica F3): tudo o que é preciso para jogar uma partida sem
 * navegador. É a mesma lógica que o jogo na tela usa. Ver a seção "Módulo de lógica" do README.
 */
export { criarPartida, intervaloGravidade, Partida } from './partida';
export type { Comando, EstadoPartida, Evento, Fase, OpcoesPartida, PecaNoEstado } from './partida';

export {
  basePontos,
  cascata,
  encontrarFragmentos,
  fragmentosSemApoio,
  linhasCompletas,
  nivelPorLinhas,
  pontosDaLimpeza,
  resolverCorrente,
  TEMPOS_CORRENTE_TELA,
} from './cascata';
export type {
  DescricaoPasso,
  Elo,
  EstadoCorrente,
  Fragmento,
  PassoCorrente,
  ResultadoCorrente,
  TemposCorrente,
} from './cascata';

export { pocoDeTexto, pocoParaTexto, pocoVazio } from './poco';
export type { PocoInicial } from './poco';

export { COLUNAS, FORMAS, LINHAS } from './tipos';
export type { Bloco, Celula, Forma, Poco, Posicao } from './tipos';
