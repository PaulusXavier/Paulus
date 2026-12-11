---
id: logica-jogos-estrategia
nome: Jogos de estratégia: palitos, subtração e Nim
quando: jogo de palitos; estratégia vencedora; quem pega o último vence; quem começa ganha; jogo de nim; pilhas de pedras; posição perdedora; jogo de subtração; tirar de 1 a 3
texto: sim
---

## Como abordar

Defina o jogo: quantos itens, quanto cada jogador pode tirar, e **quem pega o último**: vence (jogo normal) ou perde (misère). Isso muda a resposta.

## Método

- Procure as **posições perdedoras**: aquelas em que quem vai jogar perde, jogando o adversário bem. O fim do jogo é perdedor no jogo normal (0 itens: quem deveria jogar já perdeu).
- Uma posição é vencedora se algum movimento leva a uma perdedora; é perdedora se todos os movimentos levam a vencedoras.
- Pilha única, tirar de 1 a K, quem pega o último vence: perdedoras são os **múltiplos de K+1**. Se o total não é múltiplo, o primeiro tira o resto e depois **completa K+1** a cada resposta do outro. Se é múltiplo, quem começa perde (se o outro jogar certo).
- Se quem pega o último **perde**: perdedoras são as que deixam resto 1 na divisão por K+1.
- **Nim** (várias pilhas, tira-se de uma só): faça o XOR (soma binária sem vai-um) dos tamanhos. XOR ≠ 0: o primeiro vence; ache a pilha em que (tamanho XOR total) é menor que o tamanho e reduza-a a esse valor. XOR = 0: o primeiro perde.
- Nim "quem pega o último perde" (misère): joga-se como o normal até restarem só pilhas de 1; aí inverte-se. O aparelho não resolve este caso.

O aparelho resolve subtração e Nim normal (`shared/logica-estrategia.mjs`). Com outras regras (tirar só números primos, duas pilhas com troca), monte a tabela de posições de 0 até N e mostre-a.
