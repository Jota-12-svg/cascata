import { describe, expect, it } from 'vitest';
import { Fluxo, instalarPausaAutomatica, type Tela } from '../src/fluxo';

function registrar(fluxo: Fluxo): Tela[] {
  const telas: Tela[] = [];
  fluxo.aoMudar((t) => telas.push(t));
  return telas;
}

describe('fluxo entre as telas', () => {
  it('começa no Início, sem partida', () => {
    const fluxo = new Fluxo();
    expect(fluxo.tela).toBe('inicio');
    expect(fluxo.jogando).toBe(false);
    expect(fluxo.partidaEmAndamento).toBe(false);
  });

  it('Início → Como jogar → volta ao Início', () => {
    const fluxo = new Fluxo();
    fluxo.abrirComoJogar();
    expect(fluxo.tela).toBe('como-jogar');
    fluxo.fecharComoJogar();
    expect(fluxo.tela).toBe('inicio');
  });

  it('nova partida avisa quem cria a partida antes de começar a jogar', () => {
    const fluxo = new Fluxo();
    const ordem: string[] = [];
    fluxo.aoNovaPartida(() => ordem.push(`nova (tela ${fluxo.tela})`));
    fluxo.aoMudar((t) => ordem.push(t));
    fluxo.novaPartida();
    expect(ordem).toEqual(['nova (tela inicio)', 'jogando']);
    expect(fluxo.jogando).toBe(true);
    expect(fluxo.partidaEmAndamento).toBe(true);
  });

  it('P/Esc alterna: pausa e continua', () => {
    const fluxo = new Fluxo();
    fluxo.novaPartida();
    fluxo.alternarPausa();
    expect(fluxo.tela).toBe('pausa');
    expect(fluxo.jogando).toBe(false);
    expect(fluxo.motivoPausa).toBe('jogador');
    fluxo.alternarPausa();
    expect(fluxo.tela).toBe('jogando');
    expect(fluxo.motivoPausa).toBe(null);
  });

  it('pausar fora da partida não faz nada', () => {
    const fluxo = new Fluxo();
    fluxo.pausar();
    fluxo.alternarPausa();
    expect(fluxo.tela).toBe('inicio');
  });

  it('Como jogar aberto da pausa volta para a pausa, com a partida ainda congelada', () => {
    const fluxo = new Fluxo();
    fluxo.novaPartida();
    fluxo.pausar();
    fluxo.abrirComoJogar();
    expect(fluxo.tela).toBe('como-jogar');
    expect(fluxo.jogando).toBe(false);
    fluxo.alternarPausa(); // Esc no Como jogar = voltar
    expect(fluxo.tela).toBe('pausa');
    expect(fluxo.jogando).toBe(false);
  });

  it('não dá para abrir o Como jogar no meio da partida sem pausar', () => {
    const fluxo = new Fluxo();
    fluxo.novaPartida();
    fluxo.abrirComoJogar();
    expect(fluxo.tela).toBe('jogando');
  });

  it('fim de jogo guarda o resultado e ignora chamadas repetidas', () => {
    const fluxo = new Fluxo();
    const telas = registrar(fluxo);
    fluxo.novaPartida();
    fluxo.terminarPartida({ pontos: 1234, nivel: 2, linhas: 12 });
    fluxo.terminarPartida({ pontos: 9999, nivel: 9, linhas: 99 });
    expect(fluxo.tela).toBe('fim');
    expect(fluxo.resultado).toEqual({ pontos: 1234, nivel: 2, linhas: 12 });
    expect(fluxo.partidaEmAndamento).toBe(false);
    expect(telas).toEqual(['jogando', 'fim']);
  });

  it('fim de jogo só vale com a partida rodando', () => {
    const fluxo = new Fluxo();
    fluxo.terminarPartida({ pontos: 1, nivel: 1, linhas: 0 });
    expect(fluxo.tela).toBe('inicio');
  });

  it('do fim dá para jogar de novo ou voltar ao Início', () => {
    const fluxo = new Fluxo();
    fluxo.novaPartida();
    fluxo.terminarPartida({ pontos: 10, nivel: 1, linhas: 0 });
    fluxo.novaPartida();
    expect(fluxo.tela).toBe('jogando');
    expect(fluxo.resultado).toBe(null);
    fluxo.pausar();
    fluxo.irParaInicio();
    expect(fluxo.tela).toBe('inicio');
    expect(fluxo.partidaEmAndamento).toBe(false);
  });

  it('parar de ouvir funciona', () => {
    const fluxo = new Fluxo();
    const telas: Tela[] = [];
    const parar = fluxo.aoMudar((t) => telas.push(t));
    fluxo.abrirComoJogar();
    parar();
    fluxo.fecharComoJogar();
    expect(telas).toEqual(['como-jogar']);
  });
});

describe('pausa automática', () => {
  function ambiente() {
    const janela = new EventTarget();
    const documento = Object.assign(new EventTarget(), { visibilityState: 'visible' });
    return { janela, documento };
  }

  it('janela perde o foco durante a partida: pausa, e não volta sozinha', () => {
    const fluxo = new Fluxo();
    const { janela, documento } = ambiente();
    instalarPausaAutomatica(fluxo, janela, documento);
    fluxo.novaPartida();
    janela.dispatchEvent(new Event('blur'));
    expect(fluxo.tela).toBe('pausa');
    expect(fluxo.motivoPausa).toBe('foco');
    janela.dispatchEvent(new Event('focus'));
    documento.dispatchEvent(new Event('visibilitychange'));
    expect(fluxo.tela).toBe('pausa');
  });

  it('aba oculta durante a partida: pausa', () => {
    const fluxo = new Fluxo();
    const { janela, documento } = ambiente();
    instalarPausaAutomatica(fluxo, janela, documento);
    fluxo.novaPartida();
    documento.visibilityState = 'hidden';
    documento.dispatchEvent(new Event('visibilitychange'));
    expect(fluxo.tela).toBe('pausa');
  });

  it('fora da partida, perder o foco não muda a tela', () => {
    const fluxo = new Fluxo();
    const { janela, documento } = ambiente();
    instalarPausaAutomatica(fluxo, janela, documento);
    janela.dispatchEvent(new Event('blur'));
    expect(fluxo.tela).toBe('inicio');
    fluxo.novaPartida();
    fluxo.terminarPartida({ pontos: 5, nivel: 1, linhas: 0 });
    janela.dispatchEvent(new Event('blur'));
    expect(fluxo.tela).toBe('fim');
  });

  it('desligar remove os ouvintes', () => {
    const fluxo = new Fluxo();
    const { janela, documento } = ambiente();
    const desligar = instalarPausaAutomatica(fluxo, janela, documento);
    desligar();
    fluxo.novaPartida();
    janela.dispatchEvent(new Event('blur'));
    expect(fluxo.tela).toBe('jogando');
  });
});
