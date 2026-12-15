---
id: logica-classicos-busca
nome: Clássicos: criptoaritmética, quadrado mágico, rainhas e dominó
quando: criptoaritmética; SEND MORE MONEY; cada letra é um dígito; quadrado mágico; soma mágica; n rainhas; oito rainhas; rainhas no tabuleiro; dominó; peças de dominó; cobrir tabuleiro com dominós; cantos opostos
texto: sim
---

## Como abordar

Identifique o clássico e use a propriedade que o resolve, em vez de tentar ao acaso.

## Método

- **Criptoaritmética**: cada letra é um dígito, letras diferentes são dígitos diferentes e a primeira letra de uma palavra não é 0. Comece pelas colunas da esquerda: se a soma de dois números dá um número com um algarismo a mais, essa letra vale 1 (o "vai-um" máximo é 1). Depois teste a coluna das unidades e propague o "vai-um".
- **Quadrado mágico de ordem n** (números de 1 a n²): a soma de cada linha, coluna e diagonal é **n(n² + 1)/2** (3 → 15, 4 → 34, 5 → 65). Na ordem 3, o centro é 5. Não existe de ordem 2.
- **N rainhas**: uma por linha e uma por coluna; confira as diagonais. 8 rainhas: 92 soluções (12 distintas por rotação e reflexão); 2 e 3 rainhas: nenhuma.
- **Dominó**: o jogo duplo-n tem (n+1)(n+2)/2 peças (duplo-seis: 28) e cada número aparece n+2 vezes. Cobrir tabuleiro com peças 1×2 exige número par de casas; **sem dois cantos opostos** é impossível: pinte de xadrez, cada peça cobre uma casa de cada cor e os cantos opostos têm a mesma cor.

O aparelho resolve estes quatro (`shared/logica-busca.mjs`), calcula e confere a resposta. Se o enunciado tem restrição que ele não lê (quadrado com números dados para completar, rainhas com peças já postas), responda pela IA mostrando o raciocínio.
