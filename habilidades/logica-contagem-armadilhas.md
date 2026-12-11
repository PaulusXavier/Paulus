---
id: logica-contagem-armadilhas
nome: Armadilhas de contagem: "mais um", "menos um", páginas, postes e múltiplos
quando: quantos algarismos livro; numerar páginas algarismos; postes a cada metros; cortar tábua em partes; andares escada tempo; posição na fila da frente e de trás; múltiplos entre; divisíveis por ou; mata-mata quantos jogos; barra de chocolate quebras
texto: sim
---

## Como abordar

Quase todo erro aqui é de **±1**. Antes de calcular, diga o que se conta: pontos ou intervalos, páginas ou algarismos, jogos ou participantes.

## Métodos

- Pontos e intervalos: trecho reto com ponto nas duas pontas tem intervalos + 1 pontos; numa ponta só, igual aos intervalos; sem pontas, intervalos − 1. Percurso fechado (pista, praça redonda): pontos = intervalos. O enunciado precisa dizer as pontas; se não diz, mostre as leituras.
- Cortes: para N partes são N − 1 cortes (em linha reta). Tempo = cortes × tempo de um corte. Andares: do 1º ao 5º são 4 lances, não 5.
- Fila: "5º da frente e 8º de trás" conta a pessoa duas vezes: 5 + 8 − 1 = 12.
- Algarismos de um livro: 9 páginas de 1 algarismo, 90 de 2, 900 de 3. Some por faixa. No inverso, gaste os algarismos faixa a faixa; se sobra número que não é múltiplo do tamanho da faixa, o enunciado não fecha.
- Múltiplos de k de a até b: ⌊b/k⌋ − ⌊(a−1)/k⌋. "Entre" pode excluir as pontas: diga a leitura. "Por 3 ou 5": inclusão-exclusão A + B − (A e B), com A e B pelo MMC. "Nem por 2 nem por 3": total − (por 2 ou 3).
- Eliminatória: cada jogo elimina um; com N participantes são N − 1 jogos, qualquer chaveamento. Barra de chocolate m × n: cada quebra aumenta os pedaços em 1, logo m·n − 1 quebras.

O aparelho resolve estes formatos com conta exata (`shared/logica-estrategia.mjs`).
