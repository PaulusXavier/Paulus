---
id: analise-dados-concordancia-avaliadores
nome: Concordância entre avaliadores: kappa, ICC e Bland-Altman
quando: concordância entre avaliadores; confiabilidade entre juízes; kappa ponderado; icc; coeficiente de correlação intraclasse; bland altman; confiabilidade interavaliadores; teste e reteste; concordância entre duas medidas; acordo entre profissionais
texto: sim
---
- Papel: escolher o índice de concordância certo para o tipo de dado. Correlação não é concordância: dois avaliadores podem se correlacionar perfeitamente e um sempre dar 2 pontos a mais.
- Categorias nominais (sim/não; tipo de encaminhamento): kappa de Cohen (2 avaliadores) ou kappa de Fleiss (3 ou mais). Leitura: < 0 pior que o acaso; 0,01–0,20 leve; 0,21–0,40 razoável; 0,41–0,60 moderada; 0,61–0,80 substancial; 0,81–1 quase perfeita. O kappa cai com categorias muito desiguais (prevalência), mesmo com alta concordância observada: informe também a % de concordância. No Paulus: "kappa entre juiz1 e juiz2" (traz McNemar).
- Categorias ordenadas (graus de risco 1 a 4): kappa ponderado (peso quadrático), que pune mais a discordância maior.
- Medidas numéricas (escore, tempo): coeficiente de correlação intraclasse (ICC). Escolha o tipo: ICC(2,1) para avaliadores sorteados de um grupo e generalização a outros, ICC(3,1) para avaliadores fixos, e a versão "concordância absoluta" (não só consistência). Referência: < 0,5 pobre; 0,5–0,75 moderado; 0,75–0,9 bom; > 0,9 excelente (Koo e Li), sempre com IC 95%.
- Bland-Altman (dois métodos ou dois avaliadores, medida contínua): gráfico da diferença contra a média, com viés médio e limites de concordância (média ± 1,96 DP da diferença); mostra se a discordância cresce com o valor.
- Teste e reteste (estabilidade): ICC e a mudança mínima detectável (MDC = 1,96 × √2 × SEM); intervalo entre aplicações que não permita memória nem mudança real.
- Desenho: avaliadores independentes e cegos às respostas um do outro, material suficiente (ao menos 30 a 50 casos) e casos que cubram todo o espectro.
- Python: `sklearn.metrics.cohen_kappa_score(weights='quadratic')`, `pingouin.intraclass_corr`. R: `irr`, `psych::ICC`.
- Discordâncias merecem discussão de casos e revisão do manual de critérios.
