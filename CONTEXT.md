# Cascata

Jogo casual de quebra-cabeça em que peças caem num poço e linhas completas somem. A regra
própria é a cascata: o que fica solto depois de uma limpeza despenca e pode encadear novas
limpezas.

## Language

### O poço e o que há nele

**Poço**:
A área retangular de células onde as peças caem e se acumulam.
_Avoid_: tabuleiro, grade, campo, matriz

**Peça**:
Conjunto de blocos que cai como uma unidade e que o jogador move e gira até ela assentar.
_Avoid_: tetrominó (nome técnico, não usar na interface), bloco (é a parte, não o todo)

**Bloco**:
Uma única célula ocupada do poço; peças são feitas de blocos e, ao assentar, viram blocos do poço que lembram de que peça vieram.
_Avoid_: quadrado, célula (célula é a posição, ocupada ou não)

**Fragmento**:
Conjunto de blocos encostados (lado a lado, não na diagonal) que vieram da mesma peça; é a unidade que cai na cascata.
_Avoid_: grupo, pedaço, resto de peça

**Linha**:
Fileira horizontal do poço; quando todas as suas células estão ocupadas ela está completa e some.
_Avoid_: fileira, row

### O que acontece numa jogada

**Assentar**:
O momento em que a peça em jogo deixa de ser controlável e seus blocos passam a fazer parte do poço.
_Avoid_: travar, fixar, lock

**Limpeza**:
O sumiço simultâneo de todas as linhas completas num mesmo instante.
_Avoid_: line clear, eliminação

**Cascata**:
A queda, depois de uma limpeza, de cada fragmento que ficou sem apoio, até encostar no fundo ou em outro bloco.
_Avoid_: gravidade, desmoronamento

**Corrente**:
Sequência de limpezas encadeadas a partir de uma única peça assentada: a limpeza da própria peça e as que as cascatas provocam em seguida.
_Avoid_: combo (reservado, se um dia existir, para limpezas em peças consecutivas)

**Elo**:
Cada limpeza dentro de uma corrente, numerada a partir de 1 (a limpeza da própria peça); o elo *n* multiplica os pontos por *n*.
_Avoid_: nível da corrente, passo

### Auxílios ao jogador

**Sombra**:
A projeção, no fundo do poço, de onde a peça em jogo assentaria se caísse direto.
_Avoid_: fantasma, ghost

**Reserva**:
O espaço onde o jogador guarda uma peça para usar depois, trocando-a pela peça em jogo.
_Avoid_: hold, bolso

**Próximas**:
A fila visível das três peças que virão depois da peça em jogo.
_Avoid_: preview, fila

**Nível**:
O estágio da partida que define a velocidade de queda e multiplica os pontos; sobe a cada 10 linhas limpas.
_Avoid_: fase, estágio
