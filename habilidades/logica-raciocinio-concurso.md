---
id: logica-raciocinio-concurso
nome: Raciocínio lógico de concurso (contagem, probabilidade, taxas, idades)
quando: anagramas; permutação; combinação; comissões; arranjo; senhas; probabilidade com dado, moeda e urna; torneiras e trabalho em conjunto; regra de três composta; trem e ponte; velocidade média; dobra a cada dia; MMC de encontros; idades; tijolo; taco e bola; quadrados em tabuleiro; divisores; resto de potência; dia da semana
texto: sim
---

## Como abordar

Separe dado, pedido e **restrições** ("sempre juntos", "pelo menos", "sem repetição", "com reposição"). Se o enunciado não diz se a ordem importa ou se há reposição, diga a leitura adotada ou peça o dado.

## Métodos

- Ordem importa: arranjo A(n,k) = n!/(n−k)! (pódio, cargos). Não importa: combinação C(n,k) (comissão, dupla). Todos em fila: n!. Mesa redonda: (n−1)!.
- Anagramas: n!/(a!·b!…) com letras repetidas; "começa com X": fixe X. Par sempre junto: bloco × ordens internas.
- "Pelo menos um": 1 − P(nenhum). Números de k algarismos: o primeiro não é 0 (9 opções).
- Probabilidade = favoráveis ÷ possíveis (casos igualmente prováveis). Sem reposição o denominador cai; com reposição as retiradas são independentes.
- Trabalho em conjunto: some as taxas 1/t; quem esvazia entra negativo; tempo = 1 ÷ soma. Regra de três composta: ache a taxa de uma unidade e escale.
- Trem e ponte: distância = trem + ponte; km/h ÷ 3,6 = m/s. Velocidade média de ida e volta: 2·v₁·v₂/(v₁+v₂), não a média simples.
- "Dobra a cada dia": a metade foi um período antes do fim, não na metade do tempo. Encontros periódicos: MMC.
- Idades: nomeie a menor, escreva as equações e confira. "1 kg mais meio tijolo" = 2 kg. Taco 1 real mais caro que a bola, juntos 1,10: bola = 0,05.
- Grade n×n: quadrados 1² + … + n²; retângulos C(n+1,2)². Divisores: (expoente + 1) de cada primo. Resto de potência: restos em ciclo; reduza o expoente.
- Calendário: ache "hoje" pela afirmação ("ontem foi domingo" → hoje é segunda) e só então desloque, módulo 7.

O aparelho resolve os formatos claros (`shared/logica-raciocinio.mjs`, `logica-pegadinhas.mjs`) com conta exata; com restrição que ele não lê, siga estes métodos e mostre a conferência.
