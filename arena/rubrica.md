# Rubrica — Cascata

> **CONGELADA em 2026-12-19.** O usuário aprovou com as palavras "aprovo a rubrica".
> A integridade é conferida por `arena/rubrica.sha256`. Editar este arquivo é adulteração.

Fontes das origens:
- [`arena/projeto.md`](projeto.md): as decisões `Dn`.
- As decisões da rodada de revisão da rubrica (`R1` a `R7`, conversa de 2026-12-18), listadas
  no fim deste arquivo.

Cada critério cita a decisão e o trecho de onde saiu. O vocabulário segue
[`CONTEXT.md`](../CONTEXT.md).

## Como se julga

- **`F*` — funcionalidade:** gate binário. Qualquer `F*` que falhe reprova a submissão.
- **`Q*` — qualidade:** nota de 0 a 10. Cada `Q*` precisa de **8 ou mais**.
- A submissão é julgada no SHA de `arena/dev` informado, numa cópia limpa, com os comandos
  de "Como rodar" da submissão.
- Interface avaliada em viewport de computador (1280×800, teclado) e de celular em pé
  (390×844, toque).
- **Números fixos (R1):** pontos, velocidade e tempos são exatamente os desta rubrica. Os
  ajustes de equilíbrio previstos em D17 ficam para depois da Arena.

---

## Funcionalidades (gates)

### F1 — Build, testes e execução local
`npm ci`, `npm test` (todos os testes passam) e `npm run build` (sem erro) funcionam numa
cópia limpa. `npm run preview` serve o jogo jogável sob o caminho `/cascata/`.
*Origem:* D8 — "TypeScript + Vite + Canvas 2D… Testes da lógica com Vitest"; D9 —
"Endereço: `https://jota-12-svg.github.io/cascata/`".

### F2 — Publicação automática
Existe um workflow do GitHub Actions que, a cada push na `main`, faz o build e publica no
GitHub Pages, e o Pages do repositório está configurado com a fonte "GitHub Actions". (O
endereço no ar é conferido pelo Maestro depois do merge, na fase 5.)
*Origem:* D9 — "GitHub Pages, publicado automaticamente pelo GitHub Actions a cada merge na
`main`".

### F3 — Lógica testável sem navegador
A lógica do jogo roda sem navegador, por um módulo documentado no README que permite:
- criar uma partida a partir de um poço inicial, informando de que peça veio cada bloco;
- definir a sequência de peças (ou uma semente);
- aplicar cada comando do jogador;
- avançar o tempo;
- ler o estado completo: poço com origem dos blocos, peça em jogo, próximas, reserva,
  pontos, nível, linhas, elos da última corrente e fim de jogo.

A forma da interface fica a critério do time. O Scorer usa o que estiver documentado.
*Origem:* R5 — "Exigir que a lógica rode sem navegador por um módulo documentado no README,
com a forma escolhida pelo time"; D8 — "A lógica do jogo (poço, peças, cascata, pontos) fica em código puro,
separado do desenho, e é testável sem navegador"; D16 — "cada bloco do poço lembra de que
peça veio".

### F4 — Poço, peças e sorteio
- O poço tem 10 colunas e 20 linhas visíveis.
- Existem as 7 formas de 4 blocos.
- A peça nova surge no topo, centralizada (largura ímpar arredonda para a esquerda).
- Sorteio em rodadas: a partir da primeira peça da partida, cada bloco de 7 peças
  consecutivas contém as 7 formas, uma vez cada. A reserva não altera a sequência.

*Origem:* D18 — "10 colunas e 20 linhas visíveis… as 7 formas possíveis de 4 blocos…
embaralhadas em rodadas (cada rodada contém as 7)… surge centralizada no topo".

### F5 — Mover, girar e empurrão na parede
- A peça move para a esquerda e para a direita e gira nos dois sentidos.
- Nunca atravessa parede, fundo ou bloco.
- Empurrão na parede: quando a rotação no lugar colide, a peça gira assim mesmo se existir
  uma posição livre deslocada até 2 colunas para os lados ou 1 linha para cima. Só falha se
  nenhuma servir.
- Vale encostado na parede esquerda, na direita e em blocos, inclusive para a forma reta.

*Origem:* D10 — "empurrão na parede (girar encostado na parede desloca a peça em vez de
travar a rotação)"; D19 — "↑ ou X gira no sentido horário, Z gira no anti-horário".

### F6 — Queda, velocidade e assentar
- Gravidade: no nível 1 a peça desce 1 linha por segundo, e o intervalo do nível *k* é
  `max(0,05 s, 1 s × 0,85^(k−1))`. A mudança de nível vale na hora.
- Queda acelerada (↓) dá +1 ponto por linha descida. Queda instantânea (Espaço) dá +2 por
  linha e assenta na hora. Esses pontos não são multiplicados pelo nível.
- Assentar: a peça encostada assenta depois de 0,5 s sem cair. Cada movimento ou rotação
  bem-sucedido reinicia a contagem, no máximo 15 vezes por peça. Depois disso a contagem não
  reinicia mais.

*Origem:* D17 — "no nível 1 a peça desce 1 linha por segundo. Cada nível encurta esse tempo
em 15%, até um mínimo de 0,05 s… Queda acelerada: +1 por linha descida. Queda instantânea:
+2 por linha… assenta depois de 0,5 s parada… no máximo 15 vezes por peça".

### F7 — Limpeza, pontos e nível
- Todas as linhas completas num mesmo instante somem juntas, numa **limpeza**.
- A limpeza vale `base(linhas) × nível × elo`. A base é 1 = 100, 2 = 250, 3 = 450 e 4 = 700.
  Com 5 ou mais linhas, a base é `700 + 250 × (linhas − 4)` (5 = 950, 6 = 1200…).
- Nível = 1 + ⌊linhas limpas ÷ 10⌋, e as linhas das correntes contam.
- Numa corrente, todos os elos usam o nível do momento em que a peça assentou. O nível
  novo só vale depois que a corrente termina.

*Origem:* D17 — "1 linha = 100, 2 = 250, 3 = 450, 4 = 700, multiplicado pelo nível… sobe a
cada 10 linhas limpas (as das correntes contam)"; R2 — "700 + 250 por linha a partir da 5ª";
R3 — "o nível do momento em que a peça assentou vale para a corrente inteira, e sobe ao fim
dela".

### F8 — Cascata e corrente (a regra própria)
- Depois de cada limpeza, todo **fragmento** sem apoio cai. Fragmento é o conjunto de
  blocos encostados lado a lado (não na diagonal) que vieram da mesma peça.
- Um fragmento tem apoio se algum bloco dele está no fundo ou sobre um bloco de fragmento
  com apoio.
- A queda é simulada em passos de 1 linha: a cada passo, todos os fragmentos sem apoio
  descem juntos, até nenhum ficar sem apoio.
- Só então as linhas completas são verificadas. Se houver, acontece nova limpeza (o
  próximo **elo**) e nova cascata, até não sobrar linha completa.
- O elo *n* multiplica a sua limpeza por *n*. A limpeza da própria peça é o elo 1.
- Fragmentos de peças diferentes nunca se prendem. Um "telhado" apoiado em uma ponta fica
  e o vão embaixo dele permanece. Uma peça partida pela limpeza vira fragmentos
  independentes.
- A próxima peça só surge quando a corrente termina.
- O julgamento usa o resultado lógico (posições, elos e pontos). A animação na tela pode ser
  mais rápida ou mais suave, desde que termine no mesmo estado.

*Origem:* R4 — "Todos os fragmentos sem apoio descem juntos, uma linha por passo… Só depois o
jogo verifica se há linha completa"; D4 — "os fragmentos que ficaram sem apoio despencam… Se essa queda completar
novas linhas, elas também somem e contam como elos seguintes da corrente"; D16 (inteiro);
D17 — "o elo *n* multiplica por *n*… Esta regra é fixa"; D18 — "A próxima peça só surge
depois que a cascata e a corrente terminam".

### F9 — Sombra, próximas e reserva
- A **sombra** mostra exatamente onde a peça em jogo assentaria numa queda instantânea.
- As **3 próximas** aparecem na ordem real em que vão entrar.
- **Reserva:**
  - na primeira vez, guarda a peça em jogo e puxa a próxima;
  - depois disso, troca a peça em jogo pela guardada, que entra no topo;
  - pode ser usada uma vez por peça, e volta a valer quando uma peça assenta.

*Origem:* D10 — "sombra, 3 próximas peças, reserva (guardar a peça atual e trocar pela
guardada, uma vez por peça)".

### F10 — Fim de jogo
- A partida acaba quando a peça nova não cabe onde surge.
- A tela de fim mostra os pontos da partida e os recordes.

*Origem:* D18 — "Fim de jogo quando ela não cabe onde surge"; D14 — "fim de jogo com os
recordes".

### F11 — Teclado
Todas as teclas funcionam como descrito:

| Tecla | Ação |
|---|---|
| ←/→ | mover |
| ↑ ou X | girar no sentido horário |
| Z | girar no sentido anti-horário |
| ↓ | acelerar |
| Espaço | queda instantânea |
| C ou Shift | guardar |
| P ou Esc | pausar e continuar |
| M | mudo |

Segurar ← ou → repete o movimento.
*Origem:* D19 — teclado.

### F12 — Botões no celular
- No viewport de celular em pé há botões na tela para mover para a esquerda e para a direita,
  girar (horário), acelerar, queda instantânea, guardar e pausar.
- Cada botão executa a ação ao toque, e dá para jogar uma partida inteira sem teclado.

*Origem:* D3 — "no celular com toque (botões na tela)"; D19 — celular; D20 — "No celular o
jogo roda em pé".

### F13 — As quatro telas
- **Início:** mostra o nome **Cascata** e leva ao jogo e ao "Como jogar".
- **Como jogar:** explica os controles e mostra, numa animação curta, uma cascata
  provocando uma corrente.
- **Pausa:** o jogo congela (nada cai, o tempo não corre) e dá para continuar.
- **Fim de jogo:** conforme F10.

*Origem:* D14 — "Início… Como jogar, que explica a cascata com uma animação curta. É
obrigatória… Pausa… Fim de jogo".

### F14 — Pausa automática
Quando a aba ou a janela perde o foco durante uma partida, o jogo entra em pausa sozinho, e
não volta sozinho.
*Origem:* D20 — "O jogo pausa sozinho quando a aba perde o foco".

### F15 — Recordes
- Guardam os 5 melhores, com apelido de 1 a 3 letras.
- Uma pontuação só entra se superar a 5ª. Em empate, a mais antiga fica na frente.
- Os recordes continuam lá depois de recarregar a página.

*Origem:* D12 — "os 5 melhores, salvos no navegador, com apelido de até 3 letras"; D20 —
"Recordes e a escolha de mudo ficam salvos no navegador".

### F16 — Som
- Há efeitos sonoros gerados por código para mover, girar, assentar e limpar linha, e um
  som de corrente que fica mais agudo a cada elo.
- O mudo, pela tecla M e por botão na tela, silencia tudo e continua valendo depois de
  recarregar.
- Não há música nem arquivo de áudio de terceiros.

*Origem:* D13 — "efeitos sonoros próprios, gerados por código… um som que sobe a cada elo da
corrente. Há botão de mudo. Sem música"; D20.

### F17 — Português
Todo texto visível da interface está em português.
*Origem:* D2 — "Interface em português".

### F18 — Identidade própria
- O nome **Cascata** aparece no título da página e na tela de início.
- Nenhum texto, nome de arquivo publicado ou recurso visual remete a Tetris ou Tetriz.
- As cores das 7 formas não reproduzem o esquema tradicional do gênero: reta ciano, quadrado
  amarelo, T roxo, S verde, Z vermelho, J azul e L laranja, todas juntas.
- A paleta segue o tema de água e cachoeira, em tons azul-turquesa.

*Origem:* D7 — "Cascata, com tema de água e cachoeira: tons azul-turquesa"; restrição
permanente — "nada do Tetris… nem a paleta oficial das peças".

### F19 — Formas distinguíveis sem cor
Cada forma de peça tem um desenho próprio (padrão ou textura) além da cor. As 7 continuam
distinguíveis com a tela em tons de cinza.
*Origem:* D20 — "Cada forma de peça tem um desenho próprio além da cor".

---

## Qualidade (nota 0–10, mínimo 8 em cada)

### Q1 — Robustez
Nada quebra nem deixa o estado inconsistente nestes casos:
- partida longa;
- comandos rápidos e simultâneos;
- pausar ou trocar de aba no meio de uma cascata;
- redimensionar ou girar a tela;
- recarregar a página;
- dados de recorde corrompidos no navegador.

Sem erros no console.
*Origem:* D1 — "Um jogo completo e bem acabado"; D20.

### Q2 — Clareza para o público casual
- Quem nunca jogou entende o que fazer na primeira partida, sem ajuda.
- O "Como jogar" deixa claros a cascata e a corrente.
- Durante o jogo, o elo e o multiplicador de cada corrente ficam visíveis no momento em que
  acontecem.

*Origem:* D2 — "casual, gente que nunca leu manual de jogo do gênero… entender na primeira
partida"; D14.

### Q3 — Sensação de jogo
- Os comandos respondem sem atraso perceptível.
- A cascata é animada de forma legível: dá para ver o que caiu e por quê.
- Som e visual reforçam cada elo.

*Origem:* D1 — "O acabamento conta"; D4 — "A estratégia é preparar reações em cadeia";
D13.

### Q4 — Visual e tema
- O tema Cascata é coerente e bem acabado.
- O layout é legível e sem cortes no computador e no celular em pé.
- Poço, próximas, reserva, pontos, nível e botões cabem na tela sem rolagem.

*Origem:* D7; D3; D20 — "No celular o jogo roda em pé".

### Q5 — Desempenho
- O jogo é fluido no viewport de celular com a CPU limitada a 4× mais lenta (emulação do
  Chrome).
- A referência para nota 8 é média de 55 fps ou mais durante uma corrente com cascata, sem
  travadas visíveis.

*Origem:* D20 — "Desempenho fluido num celular comum"; R7 — "celular emulado no Chrome com a
CPU 4× mais lenta, e a nota 8 exige média de 55 fps ou mais durante uma corrente".

### Q6 — Compatibilidade
- O jogo funciona por completo no Chrome, no Edge e no Firefox atuais, e o Scorer verifica
  isso.
- Para o Safari do iPhone, o Scorer pede ao usuário, por meio do Maestro, um checklist
  manual de até 5 minutos, e o resultado entra na nota.

*Origem:* D20 — "Navegadores atendidos: Chrome, Edge e Firefox atuais, e Safari do iPhone";
R6 — "o Scorer pede pelo Maestro um checklist manual de 5 minutos para você seguir no seu
iPhone".

### Q7 — Código e testes
- A lógica está separada do desenho.
- Os testes Vitest cobrem as regras: cascata, corrente, pontos, rotação com empurrão, sorteio
  e reserva.
- O código é legível.
- O README explica como rodar, como jogar e como usar o módulo de lógica (F3).

*Origem:* D8 — "lógica do jogo… fica em código puro, separado do desenho, e é testável sem
navegador"; D1 — "tem peso de portfólio".

---

## Decisões da revisão da rubrica (conversa de 2026-12-18)

Aceitas pelo usuário com "segue as recomendações":

- **R1:** os números de pontos, velocidade e tempos de D17 ficam congelados nesta rubrica. O
  ajuste de equilíbrio fica para depois da Arena.
- **R2:** uma limpeza de 5 ou mais linhas tem base `700 + 250 × (linhas − 4)`.
- **R3:** o nível do momento em que a peça assentou vale para a corrente inteira e sobe ao
  fim dela.
- **R4:** a cascata é simulada em passos de 1 linha, com todos os fragmentos sem apoio
  descendo juntos. As linhas completas só são verificadas quando nada mais cai.
- **R5:** a lógica é exercitável sem navegador, por um módulo documentado no README. A forma
  do módulo é escolha do time.
- **R6:** o Safari do iPhone é verificado por um checklist manual do usuário, pedido pelo
  Scorer por meio do Maestro.
- **R7:** desempenho medido no celular emulado do Chrome com a CPU 4× mais lenta. A nota 8
  exige média de 55 fps ou mais durante uma corrente.
