/**
 * As quatro telas do Cascata, por cima do jogo: Início, Como jogar, Pausa e Fim de jogo.
 *
 * Só desenha e reage a cliques. Quem decide a tela é o `Fluxo` (src/fluxo.ts); quem guarda os
 * recordes é src/recordes.ts. A cada troca, `document.body.dataset.tela` recebe o nome da tela
 * (os botões de toque e o layout usam isso).
 */
import type { Fluxo, Tela } from '../fluxo';
import {
  apelidoValido,
  gravarRecordes,
  inserirRecorde,
  lerRecordes,
  normalizarApelido,
  posicaoNosRecordes,
  type Armazenamento,
  type Recorde,
} from '../recordes';
import { DemoCascata } from './demo-cascata';
import './telas.css';

const CHAVE_APELIDO = 'cascata.apelido';

export interface OpcoesTelas {
  /** O contêiner das telas (`<div id="telas">`). */
  raiz: HTMLElement;
  fluxo: Fluxo;
  /** Onde ficam os recordes. Padrão: `localStorage` (ou nada, se o navegador bloquear). */
  armazenamento?: Armazenamento | null;
  /** Relógio usado para datar os recordes. */
  agora?: () => number;
}

export interface Telas {
  destruir(): void;
}

/** `localStorage` pode lançar erro só de ser acessado (Safari privado, cookies bloqueados). */
export function armazenamentoDoNavegador(): Armazenamento | null {
  try {
    const ls = window.localStorage;
    return ls ?? null;
  } catch {
    return null;
  }
}

const HTML = /* html */ `
<section class="tela tela-inicio cascata-painel" data-tela="inicio" aria-labelledby="titulo-inicio" hidden>
  <h1 id="titulo-inicio" class="cascata-titulo">Cascata</h1>
  <p class="tela-lema">Encaixe as peças, complete linhas e faça o que sobrar despencar em cascata.</p>
  <div class="tela-acoes">
    <button type="button" class="cascata-botao primario" data-acao="jogar">Jogar</button>
    <button type="button" class="cascata-botao" data-acao="como-jogar">Como jogar</button>
  </div>
  <p class="tela-convite" data-convite hidden>Primeira vez? Veja o <strong>Como jogar</strong>: leva 1 minuto.</p>
  <div class="tela-recordes" data-recordes></div>
  <p class="tela-dica so-teclado">Enter começa a partida.</p>
</section>

<section class="tela tela-como-jogar cascata-painel" data-tela="como-jogar" aria-labelledby="titulo-como-jogar" hidden>
  <h2 id="titulo-como-jogar">Como jogar</h2>
  <div class="como-demo">
    <canvas class="como-demo-poco" data-demo aria-hidden="true"></canvas>
    <p class="como-demo-legenda" data-legenda aria-live="polite"></p>
  </div>
  <div class="como-texto">
    <section>
      <h3>O objetivo</h3>
      <p>As peças caem no <strong>poço</strong>. Mova e gire cada uma para encaixar. Quando uma linha
      fica completa, ela some e vale pontos. A partida acaba quando uma peça nova não cabe no topo.</p>
    </section>
    <section>
      <h3>A cascata</h3>
      <p>Depois que uma linha some, os pedaços de peça que ficaram sem apoio <strong>despencam</strong>
      até encostar no fundo ou em outro bloco. Os blocos de uma mesma peça caem juntos; os de peças
      diferentes nunca se prendem.</p>
    </section>
    <section>
      <h3>A corrente</h3>
      <p>Se a cascata completar outra linha, ela também some: é o próximo <strong>elo</strong> da corrente.
      O 1º elo vale ×1, o 2º vale <strong>×2</strong>, o 3º vale <strong>×3</strong>, e assim por diante.
      Prepare quedas que provoquem novas linhas!</p>
    </section>
    <section>
      <h3>Ajudas</h3>
      <ul>
        <li><strong>Sombra:</strong> mostra onde a peça vai cair.</li>
        <li><strong>Próximas:</strong> as 3 peças que vêm a seguir.</li>
        <li><strong>Reserva:</strong> guarda a peça para depois e troca pela guardada (uma vez por peça).</li>
        <li><strong>Nível:</strong> sobe a cada 10 linhas. As peças caem mais rápido e os pontos valem mais.</li>
      </ul>
    </section>
    <section class="como-computador">
      <h3>No computador</h3>
      <table class="como-teclas">
        <tbody>
          <tr><td><kbd>←</kbd> <kbd>→</kbd></td><td>mover</td></tr>
          <tr><td><kbd>↑</kbd> ou <kbd>X</kbd></td><td>girar no sentido horário</td></tr>
          <tr><td><kbd>Z</kbd></td><td>girar no sentido anti-horário</td></tr>
          <tr><td><kbd>↓</kbd></td><td>acelerar a descida</td></tr>
          <tr><td><kbd>Espaço</kbd></td><td>queda instantânea</td></tr>
          <tr><td><kbd>C</kbd> ou <kbd>Shift</kbd></td><td>guardar na reserva</td></tr>
          <tr><td><kbd>P</kbd> ou <kbd>Esc</kbd></td><td>pausar e continuar</td></tr>
          <tr><td><kbd>M</kbd></td><td>ligar e desligar o som</td></tr>
        </tbody>
      </table>
    </section>
    <section class="como-celular">
      <h3>No celular</h3>
      <p>Jogue com o celular em pé e use os botões embaixo do poço: <strong>Esquerda</strong> e
      <strong>Direita</strong> movem, <strong>Girar</strong> gira, <strong>Acelerar</strong> faz descer
      mais rápido, <strong>Queda</strong> faz a queda instantânea e <strong>Guardar</strong> usa a
      reserva. O botão de pausa fica no alto, ao lado do som.</p>
    </section>
    <section>
      <h3>Pontos</h3>
      <p>Linhas que somem juntas valem mais: 1 linha = 100, 2 = 250, 3 = 450, 4 = 700, vezes o nível
      e vezes o elo. Acelerar dá 1 ponto por linha descida, e a queda instantânea dá 2.</p>
    </section>
  </div>
  <div class="tela-acoes">
    <button type="button" class="cascata-botao primario" data-acao="jogar" data-so-fora-da-partida>Jogar</button>
    <button type="button" class="cascata-botao" data-acao="voltar">Voltar</button>
  </div>
</section>

<section class="tela tela-pausa cascata-painel" data-tela="pausa" aria-labelledby="titulo-pausa" hidden>
  <h2 id="titulo-pausa">Pausado</h2>
  <p class="tela-aviso" data-motivo-foco hidden>O jogo pausou sozinho porque a janela saiu de foco.</p>
  <div class="tela-acoes">
    <button type="button" class="cascata-botao primario" data-acao="continuar">Continuar</button>
    <button type="button" class="cascata-botao" data-acao="como-jogar">Como jogar</button>
    <button type="button" class="cascata-botao" data-acao="inicio">Sair para o início</button>
  </div>
  <p class="tela-dica so-teclado"><kbd>P</kbd> ou <kbd>Esc</kbd> também continuam.</p>
</section>

<section class="tela tela-fim cascata-painel" data-tela="fim" aria-labelledby="titulo-fim" hidden>
  <h2 id="titulo-fim">Fim de jogo</h2>
  <p class="fim-pontos"><span>Pontos</span> <strong data-pontos>0</strong></p>
  <p class="fim-detalhe" data-detalhe></p>
  <form class="fim-recorde" data-form-recorde novalidate hidden>
    <p class="fim-novo">Novo recorde! <span data-posicao></span></p>
    <label class="fim-campo">
      <span>Seu apelido (até 3 letras)</span>
      <input name="apelido" type="text" maxlength="3" autocomplete="off" autocapitalize="characters"
        spellcheck="false" enterkeyhint="done" aria-describedby="erro-apelido" />
    </label>
    <button type="submit" class="cascata-botao primario">Salvar</button>
    <p id="erro-apelido" class="fim-erro" data-erro aria-live="polite"></p>
  </form>
  <p class="fim-salvo" data-salvo hidden>Recorde salvo!</p>
  <div class="tela-recordes" data-recordes></div>
  <div class="tela-acoes">
    <button type="button" class="cascata-botao primario" data-acao="jogar">Jogar de novo</button>
    <button type="button" class="cascata-botao" data-acao="inicio">Início</button>
  </div>
</section>
`;

export function montarTelas({
  raiz,
  fluxo,
  armazenamento = armazenamentoDoNavegador(),
  agora = Date.now,
}: OpcoesTelas): Telas {
  raiz.innerHTML = HTML;
  raiz.classList.add('telas');

  const secoes = new Map<Tela, HTMLElement>();
  raiz.querySelectorAll<HTMLElement>('section.tela').forEach((s) => secoes.set(s.dataset.tela as Tela, s));
  const em = <T extends HTMLElement>(tela: Tela, seletor: string): T =>
    secoes.get(tela)!.querySelector<T>(seletor)!;

  const demo = new DemoCascata(em<HTMLCanvasElement>('como-jogar', '[data-demo]'), em('como-jogar', '[data-legenda]'));

  const form = em<HTMLFormElement>('fim', '[data-form-recorde]');
  const campo = form.querySelector<HTMLInputElement>('input[name="apelido"]')!;
  const erro = em('fim', '[data-erro]');
  const salvo = em('fim', '[data-salvo]');

  /** Recorde da partida que acabou, esperando o apelido. */
  let pendente: { pontos: number; quando: number } | null = null;
  let destaque: Recorde | null = null;
  let vindoDaPartida = false;

  function lerApelido(): string {
    try {
      return normalizarApelido(armazenamento?.getItem(CHAVE_APELIDO) ?? '');
    } catch {
      return '';
    }
  }

  function salvarPendente(): boolean {
    if (!pendente) return true;
    const apelido = normalizarApelido(campo.value);
    if (!apelidoValido(apelido)) {
      erro.textContent = 'Digite de 1 a 3 letras.';
      return false;
    }
    const novo: Recorde = { apelido, pontos: pendente.pontos, quando: pendente.quando };
    const lista = inserirRecorde(lerRecordes(armazenamento), novo);
    gravarRecordes(armazenamento, lista);
    try {
      armazenamento?.setItem(CHAVE_APELIDO, apelido);
    } catch {
      /* sem armazenamento: segue sem lembrar o apelido */
    }
    pendente = null;
    destaque = lista.includes(novo) ? novo : null;
    form.hidden = true;
    salvo.hidden = false;
    desenharRecordes('fim');
    return true;
  }

  /** Ao sair da tela de fim sem clicar em Salvar, guarda o recorde se o apelido for válido. */
  function sairDoFim(): void {
    if (pendente && apelidoValido(normalizarApelido(campo.value))) salvarPendente();
    pendente = null;
  }

  function desenharRecordes(tela: Tela): void {
    const alvo = em(tela, '[data-recordes]');
    const lista = lerRecordes(armazenamento);
    alvo.replaceChildren();
    // Primeiro recorde da vida esperando o apelido: o aviso "Novo recorde!" já diz tudo.
    if (tela === 'fim' && pendente && lista.length === 0) return;
    const titulo = document.createElement('h3');
    titulo.textContent = 'Recordes';
    alvo.append(titulo);
    if (lista.length === 0) {
      const vazio = document.createElement('p');
      vazio.className = 'recordes-vazio';
      vazio.textContent = 'Nenhum recorde ainda. O primeiro pode ser seu!';
      alvo.append(vazio);
      return;
    }
    const tabela = document.createElement('table');
    tabela.className = 'recordes';
    const corpo = document.createElement('tbody');
    lista.forEach((r, i) => {
      const linha = document.createElement('tr');
      if (destaque && r.quando === destaque.quando && r.apelido === destaque.apelido && r.pontos === destaque.pontos) {
        linha.className = 'recorde-novo';
      }
      const pos = document.createElement('td');
      pos.textContent = `${i + 1}º`;
      const nome = document.createElement('td');
      nome.textContent = r.apelido;
      const pts = document.createElement('td');
      pts.textContent = formatarPontos(r.pontos);
      linha.append(pos, nome, pts);
      corpo.append(linha);
    });
    tabela.append(corpo);
    alvo.append(tabela);
  }

  function prepararFim(): void {
    const resultado = fluxo.resultado ?? { pontos: 0, nivel: 1, linhas: 0 };
    em('fim', '[data-pontos]').textContent = formatarPontos(resultado.pontos);
    em('fim', '[data-detalhe]').textContent =
      `Nível ${resultado.nivel} · ${resultado.linhas} ${resultado.linhas === 1 ? 'linha' : 'linhas'}`;
    destaque = null;
    salvo.hidden = true;
    erro.textContent = '';
    const posicao = posicaoNosRecordes(lerRecordes(armazenamento), resultado.pontos);
    pendente = posicao >= 0 ? { pontos: resultado.pontos, quando: agora() } : null;
    form.hidden = !pendente;
    if (pendente) {
      em('fim', '[data-posicao]').textContent = `Você ficou em ${posicao + 1}º lugar.`;
      campo.value = lerApelido();
    }
    desenharRecordes('fim');
  }

  function mostrar(tela: Tela, anterior: Tela | null): void {
    document.body.dataset.tela = tela;
    raiz.dataset.tela = tela;
    raiz.hidden = tela === 'jogando';
    for (const [nome, secao] of secoes) secao.hidden = nome !== tela;

    if (anterior === 'fim' && tela !== 'fim') sairDoFim();
    if (tela === 'como-jogar') demo.iniciar();
    else demo.parar();

    if (tela === 'jogando') {
      // Um botão das telas com foco poderia ser "clicado" pelo Espaço no meio da partida.
      const ativo = document.activeElement;
      if (ativo instanceof HTMLElement && raiz.contains(ativo)) ativo.blur();
      return;
    }

    if (tela === 'inicio') {
      desenharRecordes('inicio');
      em('inicio', '[data-convite]').hidden = lerRecordes(armazenamento).length > 0 || lerApelido() !== '';
      em<HTMLButtonElement>('inicio', '[data-acao="jogar"]').focus({ preventScroll: true });
    } else if (tela === 'como-jogar') {
      vindoDaPartida = anterior === 'pausa';
      em('como-jogar', '[data-so-fora-da-partida]').hidden = vindoDaPartida;
      secoes.get('como-jogar')!.scrollTop = 0;
    } else if (tela === 'pausa') {
      em('pausa', '[data-motivo-foco]').hidden = fluxo.motivoPausa !== 'foco';
    } else if (tela === 'fim') {
      prepararFim();
      // Sem foco em botão: quem ainda está apertando Espaço não pode recomeçar sem querer.
      if (pendente) campo.focus({ preventScroll: true });
      else secoes.get('fim')!.focus({ preventScroll: true });
    }
  }

  function aoClicar(e: MouseEvent): void {
    const botao = (e.target as Element | null)?.closest<HTMLElement>('[data-acao]');
    if (!botao || !raiz.contains(botao)) return;
    executar(botao.dataset.acao ?? '');
  }

  function executar(acao: string): void {
    switch (acao) {
      case 'jogar':
        fluxo.novaPartida();
        break;
      case 'como-jogar':
        fluxo.abrirComoJogar();
        break;
      case 'voltar':
        fluxo.fecharComoJogar();
        break;
      case 'continuar':
        fluxo.continuar();
        break;
      case 'inicio':
        fluxo.irParaInicio();
        break;
    }
  }

  /** Enter faz a ação principal da tela (quando o foco não está num botão ou campo). */
  function aoTeclar(e: KeyboardEvent): void {
    if (e.key !== 'Enter' || e.repeat || e.isComposing) return;
    const alvo = e.target as HTMLElement | null;
    if (alvo && alvo.closest('button, input, textarea, select, a')) return;
    const tela = fluxo.tela;
    if (tela === 'inicio' || tela === 'fim') executar('jogar');
    else if (tela === 'pausa') executar('continuar');
    else return;
    e.preventDefault();
  }

  function aoEnviar(e: SubmitEvent): void {
    e.preventDefault();
    salvarPendente();
  }

  function aoDigitar(e: Event): void {
    if ((e as InputEvent).isComposing) return;
    const limpo = normalizarApelido(campo.value);
    if (campo.value !== limpo) campo.value = limpo;
    erro.textContent = '';
  }

  raiz.addEventListener('click', aoClicar);
  form.addEventListener('submit', aoEnviar);
  campo.addEventListener('input', aoDigitar);
  document.addEventListener('keydown', aoTeclar);
  secoes.get('fim')!.tabIndex = -1;
  secoes.get('como-jogar')!.tabIndex = -1;
  const pararDeOuvir = fluxo.aoMudar((tela, anterior) => mostrar(tela, anterior));
  mostrar(fluxo.tela, null);

  return {
    destruir() {
      pararDeOuvir();
      demo.parar();
      raiz.removeEventListener('click', aoClicar);
      form.removeEventListener('submit', aoEnviar);
      campo.removeEventListener('input', aoDigitar);
      document.removeEventListener('keydown', aoTeclar);
      raiz.replaceChildren();
    },
  };
}

function formatarPontos(pontos: number): string {
  return Math.floor(pontos).toLocaleString('pt-BR');
}
