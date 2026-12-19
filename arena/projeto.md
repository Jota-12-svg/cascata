# Projeto: Cascata

Fechado em 2026-12-18 na fase 1 da Arena (grilling de destino e fronteira, três rodadas,
21 decisões). Todas as recomendações foram aceitas pelo usuário ("pode seguir com todas as
suas recomendações" / "segue as recomendações").

**Fonte de requisitos:** esta conversa de design, sem outro documento. Cada decisão abaixo tem
um código `Dn` (igual ao número da pergunta `Qn` da conversa). A rubrica cita esses códigos
como origem. Vocabulário do domínio: [`CONTEXT.md`](../CONTEXT.md).

## Destino

**Cascata** é um jogo casual de blocos caindo, em português, que roda no navegador do
computador (teclado) e do celular (botões, em pé). Fica publicado em
`https://jota-12-svg.github.io/cascata/` a partir do repositório público
`Jota-12-svg/cascata`. Tem um único modo (Clássico, infinito) e uma regra própria: a
**cascata**. Depois de uma limpeza, os fragmentos de peça sem apoio despencam e podem
encadear **correntes**, com multiplicador ×*n*.

## Objetivo, público e onde roda

- **D1 Objetivo:** diversão. Um jogo completo e bem acabado para o usuário, amigos e família,
  aberto por um link, sem loja. O acabamento conta (tem peso de portfólio).
- **D2 Público e idioma:** casual, gente que nunca leu manual de jogo do gênero. Interface
  **em português**. O padrão é entender na primeira partida.
- **D3 Plataforma:** navegador, no computador com teclado e no celular com toque (botões na
  tela). Nada para instalar.

## Identidade

- **D4 Regra própria (Cascata):** quando uma limpeza acontece, os fragmentos que ficaram
  sem apoio despencam até encostar no fundo ou em outro bloco. Se essa queda completar novas
  linhas, elas também somem e contam como elos seguintes da **corrente**, com multiplicador de
  pontos. A estratégia é preparar reações em cadeia.
- **D7 Nome e tema:** **Cascata**, com tema de água e cachoeira: tons azul-turquesa, blocos
  como pedras molhadas e a cascata visível como água escorrendo.
- **Restrição permanente:** nada do Tetris. Nem nome, nem logo, nem a paleta oficial das
  peças, nem música, nem visual característico. O jogo usa mecânicas do gênero com
  identidade própria.

## Repositório, stack e publicação

- **D5 Repositório:** `Jota-12-svg/cascata` no GitHub, **público**.
- **D8 Stack:** TypeScript + Vite + Canvas 2D, sem framework de jogo. Testes da lógica com
  Vitest. A lógica do jogo (poço, peças, cascata, pontos) fica em código puro, separado do
  desenho, e é testável sem navegador.
- **D9 Publicação:** GitHub Pages, publicado automaticamente pelo GitHub Actions a cada merge na
  `main`. Endereço: `https://jota-12-svg.github.io/cascata/`.

## Regras do jogo

- **D16 O que cai na cascata (fragmentos de peça):** cada bloco do poço lembra de que peça
  veio. Na cascata, a unidade que cai é o **fragmento**: os blocos encostados (lado a lado,
  não na diagonal) que vieram da mesma peça. O fragmento cai junto, sem se prender às peças
  vizinhas. Fica parado se **qualquer** bloco dele estiver apoiado (no fundo ou em bloco que
  não esteja caindo). Se uma limpeza partiu uma peça em pedaços separados, cada pedaço vira um
  fragmento próprio. Exemplo de referência: um "telhado" de 3 blocos da mesma peça, apoiado só
  na ponta esquerda e com um vão sob a ponta direita, **fica** e o vão permanece. Sem nenhum
  apoio, ele cai inteiro.
- **D17 Pontos e velocidade:**
  - Limpeza (linhas que somem juntas): 1 linha = 100, 2 = 250, 3 = 450, 4 = 700, multiplicado
    pelo nível.
  - Corrente: o elo *n* multiplica por *n*. A limpeza da própria peça é o elo 1 (×1), a
    primeira limpeza por cascata é o elo 2 (×2), e assim por diante. **Esta regra é fixa.**
  - Queda acelerada: +1 por linha descida. Queda instantânea: +2 por linha.
  - Nível: começa em 1 e sobe a cada 10 linhas limpas (as das correntes contam).
  - Velocidade: no nível 1 a peça desce 1 linha por segundo. Cada nível encurta esse tempo
    em 15%, até um mínimo de 0,05 s.
  - Assentar: a peça encostada assenta depois de 0,5 s parada. Mover ou girar reinicia a
    contagem, no máximo 15 vezes por peça.
  - O time pode ajustar o equilíbrio (valores, curva de velocidade, tempos), menos a regra da
    corrente (elo *n* = ×*n*).
- **D18 Poço e peças:**
  - O poço tem 10 colunas e 20 linhas visíveis.
  - As peças são as 7 formas possíveis de 4 blocos, com cores e texturas do tema Cascata,
    sem a paleta tradicional do gênero.
  - Sorteio justo: as 7 formas saem embaralhadas em rodadas (cada rodada contém as 7).
  - A peça nova surge centralizada no topo. Fim de jogo quando ela não cabe onde surge.
  - A próxima peça só surge depois que a cascata e a corrente terminam.

## Controles

- **D10 Auxílios:** queda instantânea, **sombra**, **3 próximas peças**, **reserva** (guardar
  a peça atual e trocar pela guardada, uma vez por peça) e empurrão na parede (girar encostado
  na parede desloca a peça em vez de travar a rotação). No celular, **botões grandes na tela**.
- **D19 Teclas e botões:**
  - Teclado: ←/→ move, ↑ ou X gira no sentido horário, Z gira no anti-horário, ↓ acelera,
    Espaço faz a queda instantânea, C ou Shift guarda a peça, P ou Esc pausa, M liga e
    desliga o som.
  - Celular: botões para mover para a esquerda e para a direita, girar (horário), acelerar,
    queda instantânea, guardar e pausar. A rotação anti-horária fica só no teclado.

## Modos, telas, recordes e som

- **D11 Modos:** só o **Clássico**, uma partida infinita em que a velocidade sobe por nível.
- **D12 Recordes:** os **5 melhores**, salvos no navegador, com apelido de até 3 letras.
- **D13 Som:** efeitos sonoros próprios, gerados por código: mover, girar, assentar, limpar
  linha e um som que sobe a cada elo da corrente. Há botão de mudo. Sem música.
- **D14 Telas:** quatro.
  1. Início.
  2. **Como jogar**, que explica a cascata com uma animação curta. É obrigatória.
  3. Pausa.
  4. Fim de jogo, com os recordes.
- **D15 Vocabulário:** a área de jogo se chama **poço** (glossário em `CONTEXT.md`).

## Qualidade da experiência

- **D20:**
  - No celular o jogo roda **em pé**.
  - Cada forma de peça tem um desenho próprio além da cor (acessibilidade para quem não
    distingue cores).
  - O jogo **pausa sozinho** quando a aba perde o foco.
  - Recordes e a escolha de mudo ficam salvos no navegador.
  - Navegadores atendidos: Chrome, Edge e Firefox atuais, e Safari do iPhone.
  - Desempenho fluido num celular comum.

## Fora de escopo (D21)

- Multijogador (local ou online), ranking online, contas e login.
- Outros modos (Desafio de 2 minutos, modo Corrente com poços prontos).
- Música.
- App de loja (iOS/Android), app de desktop, instalação como app e modo offline.
- Anúncios, monetização, estatísticas de uso.
- Gestos de toque (só botões), controle de videogame, trocar teclas.
- Outros idiomas além do português.
