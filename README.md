# Cascata

Jogo casual de blocos caindo, em português, para o navegador do computador (teclado) e do
celular em pé (botões na tela). Peças caem no **poço**; linhas completas somem. A regra
própria é a **cascata**: depois de uma limpeza, o que ficou solto despenca e pode completar
novas linhas, encadeando uma **corrente** em que o elo *n* multiplica os pontos por *n*.

No ar em: <https://jota-12-svg.github.io/cascata/>

## Como rodar

Requer Node 22.12 ou mais novo (o Vitest 5 pede `^22.12 || ^24 || >=26`).

```bash
npm ci            # instala as dependências exatas do package-lock.json
npm run dev       # servidor de desenvolvimento (abre em http://localhost:5173/cascata/)
npm test          # testes da lógica (Vitest)
npm run build     # build de produção em dist/
npm run preview   # serve o build em http://localhost:4173/cascata/
```

## Como jogar

| Tecla | Ação |
|---|---|
| ← / → | mover (segure para repetir) |
| ↑ ou X | girar no sentido horário |
| Z | girar no sentido anti-horário |
| ↓ | acelerar a queda |
| Espaço | queda instantânea |
| C ou Shift | guardar a peça na reserva |
| P ou Esc | pausar e continuar |
| M | ligar e desligar o som |

No celular, botões na tela fazem as mesmas ações (menos o giro anti-horário).

## Módulo de lógica (sem navegador)

Toda a regra do jogo fica em `src/logica/`, em TypeScript puro, sem DOM. A entrada do módulo
é `src/logica/index.ts`. O jogo no navegador, os testes e quem quiser jogar pela lógica usam
a mesma interface.

### Rodar no Node

```bash
npm ci
npm run logica      # gera dist-logica/index.js a partir de src/logica/index.ts
node exemplo.mjs
```

`exemplo.mjs`, na raiz do repositório:

```js
import { criarPartida, pocoParaTexto } from './dist-logica/index.js';

const partida = criarPartida({
  sequencia: ['I', 'O'], // a reta sai primeiro, depois o quadrado
  // O fundo do poço em texto: letras iguais são blocos da mesma peça.
  poco: [
    'x.........', // linha 17: o bloco x, apoiado na linha 18
    'rrr....rrr', // linha 18: falta o miolo (colunas 3 a 6)
    '.sssssssss', // linha 19: falta a coluna 0
  ],
});

// A reta surge deitada nas colunas 3 a 6, cai direto e completa a linha 18 (elo 1).
// O x perde o apoio, desce pelo vão e completa a linha 19 (elo 2, que vale ×2).
partida.aplicar('quedaInstantanea');

const estado = partida.estado();
console.log(estado.ultimaCorrente);
// [ { numero: 1, linhas: 1, pontos: 100 }, { numero: 2, linhas: 1, pontos: 200 } ]
console.log(estado.pontos); // 336 = 100 + 200 + 36 da queda instantânea (18 linhas × 2)
console.log(estado.linhas, estado.nivel, estado.fase, estado.peca.forma); // 2 1 caindo O
console.log(pocoParaTexto(estado.poco).slice(-3)); // [ '..........', '..........', '..........' ]
console.log(partida.eventos().map((e) => e.tipo).join(' '));
// surgiu quedaInstantanea assentou limpeza queda queda limpeza correnteTerminou surgiu
```

Nos testes (Vitest, ambiente node), importe direto do código: `import { criarPartida } from
'../src/logica';`.

### Criar a partida

`criarPartida(opcoes)` (o mesmo que `new Partida(opcoes)`). Todas as opções são opcionais:

| Opção | O quê |
|---|---|
| `semente` | número; a mesma semente repete a mesma sequência de peças |
| `sequencia` | formas que saem primeiro, nesta ordem (`['T', 'O', 'I']`); depois delas, o sorteio segue em rodadas de 7 |
| `poco` | poço inicial: linhas de texto (abaixo) ou a matriz 20 × 10 de `{ forma, peca } \| null` |
| `msPorPassoCorrente` | duração de cada passo da corrente: `0` (padrão: resolve tudo no ato de assentar), um número em ms para todos os passos, ou `{ limpeza, queda }` (o jogo usa `TEMPOS_CORRENTE_TELA`, 350 e 80 ms) |

- **Formas:** `'I' | 'O' | 'T' | 'S' | 'Z' | 'J' | 'L'` (identificadores internos, nunca
  aparecem na tela).
- **Poço:** `poco[linha][coluna]`, 20 linhas × 10 colunas, linha 0 no topo. Cada célula é
  `null` ou `{ forma, peca }`, em que `peca` é o id da peça de onde o bloco veio. As peças
  novas recebem ids maiores que todos os do poço inicial.
- **Poço em texto:** cada string é uma linha de até 10 caracteres; `.` ou espaço é vazio e
  qualquer outro caractere é um bloco. Caracteres iguais formam a mesma peça. Uma letra de
  forma em maiúscula (`I O T S Z J L`) dá essa forma ao bloco; as outras recebem uma forma
  fixa (a forma só muda o desenho, nunca a regra). Com menos de 20 linhas, as linhas dadas
  ficam no fundo. `pocoParaTexto(poco)` faz o caminho de volta (cada bloco vira a letra da
  sua forma).

### Comandos e tempo

- `aplicar(comando)`, com `'esquerda' | 'direita' | 'girarHorario' | 'girarAntiHorario' |
  'acelerar' | 'quedaInstantanea' | 'guardar'`. Devolve `true` se o comando teve efeito.
  Durante a corrente e depois do fim, nenhum comando age.
- `avancar(ms)` faz o tempo correr: a gravidade (intervalo de `max(50, 1000 × 0,85^(nível − 1))`
  ms por linha), o assentar (0,5 s encostada sem cair) e os passos da corrente. A pausa do
  jogo é simplesmente não chamar `avancar`.

### Estado

`estado()` devolve o estado completo, em objetos novos:

| Campo | O quê |
|---|---|
| `poco` | o poço, com a origem de cada bloco; durante a corrente, o poço de antes do passo atual |
| `peca` | a peça em jogo (`forma`, `rotacao`, `linha`, `coluna`, `id` e `celulas` no poço), ou `null` |
| `sombra` | as células onde a peça assentaria numa queda instantânea, ou `null` |
| `proximas` | as 3 próximas formas, na ordem em que vão entrar |
| `reserva`, `podeGuardar` | a forma guardada (ou `null`) e se a reserva ainda pode ser usada nesta peça |
| `pontos`, `nivel`, `linhas` | placar; `linhas` conta as linhas limpas, inclusive as das correntes |
| `ultimaCorrente` | os elos da corrente da última peça assentada, `[{ numero, linhas, pontos }]`; vazio se ela não limpou nada |
| `corrente` | na fase `'corrente'`, o passo em andamento: `{ elo, multiplicador, passo, progresso (0 a 1), indice, total }`; fora dela, `null` |
| `fase`, `fim` | `'caindo' \| 'corrente' \| 'fim'`, e `fim` verdadeiro quando a peça nova não coube |

`eventos()` esvazia e devolve a fila de eventos: `surgiu { forma }`, `moveu { direcao }`,
`girou { sentido }`, `guardou { forma }`, `quedaInstantanea { linhas }`, `assentou { celulas }`,
`limpeza { elo, multiplicador, linhas, linhasLimpas, pontos }`, `queda { elo, caindo }`,
`correnteTerminou { elos }` e `fim { pontos }`.

### A regra da cascata

Ao assentar, a peça vira blocos do poço com o seu id, e a lógica resolve a **corrente**:

1. **Limpeza:** todas as linhas completas somem juntas. As células ficam vazias e nada desce
   ainda. A limpeza da própria peça é o elo 1.
2. **Cascata:** um **fragmento** é um conjunto de blocos encostados lado a lado (não na
   diagonal) que vieram da mesma peça. Ele tem apoio se algum bloco dele está no fundo ou
   logo acima de um bloco de fragmento com apoio. A cada passo, todos os fragmentos sem apoio
   descem 1 linha juntos, até nenhum ficar sem apoio. Fragmentos de peças diferentes nunca se
   prendem, e uma peça partida pela limpeza vira fragmentos independentes.
3. **Próximo elo:** só quando nada mais cai as linhas completas são verificadas. Se houver
   alguma, acontece nova limpeza (o elo seguinte) e nova cascata, até não sobrar linha completa.
4. **Pontos:** cada limpeza vale `base × nível × elo`, com base 100, 250, 450 e 700 para 1 a 4
   linhas e `700 + 250 × (linhas − 4)` a partir de 5. Todos os elos usam o nível de quando a
   peça assentou; o nível novo (`1 + ⌊linhas ÷ 10⌋`) só vale depois da corrente.
5. A próxima peça só surge quando a corrente termina.

`resolverCorrente(poco, nivel)` aplica os passos 1 a 4 a qualquer poço, sem partida, e
devolve `{ passos, pocoFinal, elos, pontos, linhas }`. Cada passo traz o poço de depois dele;
o passo de queda traz também as células que desceram (`caindo`).

## Estrutura

| Pasta | O quê |
|---|---|
| `src/logica/` | regras puras: poço, formas, sorteio, partida, cascata |
| `src/desenho/` | desenho no Canvas 2D e tema visual |
| `src/entrada/` | teclado e botões de toque |
| `src/celular.ts`, `src/layout.ts`, `src/layout.css` | botões na tela, layout responsivo e ligação do som |
| `src/som/` | efeitos sonoros gerados por código e mudo |
| `src/telas/`, `src/fluxo.ts`, `src/recordes.ts` | telas, pausa e recordes |
| `src/main.ts` | laço do navegador que liga tudo |
| `tests/` | testes Vitest |

## Publicação

O workflow `.github/workflows/pages.yml` testa e gera o build a cada push. Na `main`, ele
publica no GitHub Pages (fonte "GitHub Actions"), sob o caminho `/cascata/`.
