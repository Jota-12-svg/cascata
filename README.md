# Cascata

Jogo casual de blocos caindo, em português, para o navegador do computador (teclado) e do
celular em pé (botões na tela). Peças caem no **poço**; linhas completas somem. A regra
própria é a **cascata**: depois de uma limpeza, o que ficou solto despenca e pode completar
novas linhas, encadeando uma **corrente** em que o elo *n* multiplica os pontos por *n*.

No ar em: <https://jota-12-svg.github.io/cascata/>

## Como rodar

Requer Node 20 ou mais novo.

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

Toda a regra do jogo fica em `src/logica/`, em TypeScript puro, sem DOM. O jogo no navegador
e os testes usam a mesma interface:

```ts
import { criarPartida } from './src/logica/partida';

const partida = criarPartida({
  sequencia: ['T', 'O', 'I'],          // peças que saem primeiro (ou: semente: 42)
  poco: ['aaaa..bbbb', 'cccc..dddd'],  // poço inicial; caracteres iguais = mesma peça
});

partida.aplicar('esquerda');           // comandos do jogador
partida.avancar(1000);                 // avança o tempo em ms
const estado = partida.estado();       // poço com a origem de cada bloco, peça, próximas…
```

- **Formas:** `'I' | 'O' | 'T' | 'S' | 'Z' | 'J' | 'L'` (identificadores internos).
- **Poço:** `estado.poco[linha][coluna]`, 20 linhas × 10 colunas, linha 0 no topo. Cada
  célula é `null` ou `{ forma, peca }`, em que `peca` é o id da peça de onde o bloco veio.
- **Poço inicial em texto:** cada string é uma linha (até 10 caracteres); `.` é vazio e
  qualquer outro caractere é um bloco. Caracteres iguais formam a mesma peça. Com menos de
  20 linhas, as linhas dadas ficam no fundo. Também aceita a matriz 20×10 de `{ forma, peca }`.
- **Comandos:** `'esquerda' | 'direita' | 'girarHorario' | 'girarAntiHorario' | 'acelerar' |
  'quedaInstantanea' | 'guardar'`. `aplicar` devolve `true` se o comando teve efeito.
- **Estado:** `poco`, `peca` (com `celulas`), `sombra`, `proximas` (3), `reserva`,
  `podeGuardar`, `pontos`, `nivel`, `linhas`, `ultimaCorrente` (os elos da última peça
  assentada: `{ numero, linhas, pontos }`), `fase` (`'caindo' | 'corrente' | 'fim'`) e `fim`.
- **Corrente:** por padrão (`msPorPassoCorrente: 0`) a corrente inteira se resolve no
  instante em que a peça assenta. O jogo na tela usa um tempo por passo para animar.
- **Eventos:** `partida.eventos()` esvazia e devolve a fila de eventos (`surgiu`, `moveu`,
  `girou`, `assentou`, `limpeza`, `queda`, `correnteTerminou`, `fim`).

## Estrutura

| Pasta | O quê |
|---|---|
| `src/logica/` | regras puras: poço, formas, sorteio, partida, cascata |
| `src/desenho/` | desenho no Canvas 2D e tema visual |
| `src/entrada/` | teclado e botões de toque |
| `src/som/` | efeitos sonoros gerados por código e mudo |
| `src/telas/`, `src/fluxo.ts`, `src/recordes.ts` | telas, pausa e recordes |
| `src/main.ts` | laço do navegador que liga tudo |
| `tests/` | testes Vitest |

## Publicação

O workflow `.github/workflows/pages.yml` testa e gera o build a cada push. Na `main`, ele
publica no GitHub Pages (fonte "GitHub Actions"), sob o caminho `/cascata/`.
