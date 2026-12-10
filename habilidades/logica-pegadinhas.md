---
id: logica-pegadinhas
nome: Desafios clássicos de lógica e raciocínio quantitativo
quando: casa dos pombos; Monty Hall; dias da semana; ângulo do relógio; cartas de Wason; Josephus; apertos de mão; diagonais de polígono; problemas de idades
texto: sim
---

## Como abordar

Leia o enunciado completo e identifique exatamente o que se pede. Em problemas de garantia, considere o pior caso; em contagem, evite contar o mesmo par duas vezes; em condicionais, procure um caso que possa falsificar a regra. Se faltar uma condição importante, não invente: peça esclarecimento.

## Métodos locais

- Casa dos pombos: com k categorias, k+1 itens garantem repetição. Para exigir r itens iguais em alguma categoria, considere a distribuição mais equilibrada possível.
- Monty Hall: distinguir o palpite inicial do conhecimento do apresentador e das regras para abrir portas.
- Calendário: dias da semana usam aritmética módulo 7. Só usar dia de referência dado no enunciado, sem presumir um “hoje” diferente.
- Relógio: minutos giram 6° por minuto; horas, 30° por hora e 0,5° por minuto.
- Wason: verificar a carta que pode ser contraexemplo à implicação, incluindo o caso do consequente falso.
- Josephus: calcular o sobrevivente pela recorrência modular, explicitando se a numeração começa em 1.
- Contagem: apertos de mão C(n,2); jogos em turno e returno n(n−1); diagonais n(n−3)/2.
- Idades: definir incógnitas e traduzir as relações em equações antes de calcular.

O resolvedor local cobre apenas formatos reconhecidos e retorna `null` fora deles para deixar outros caminhos responderem.
