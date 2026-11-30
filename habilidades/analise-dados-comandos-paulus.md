---
id: analise-dados-comandos-paulus
nome: O que o Paulus calcula sozinho na base anexada
quando: o que o paulus calcula; análises disponíveis no paulus; funções estatísticas do paulus; spss no paulus; que análises posso pedir; análise de dados no aparelho; comandos de estatística; analisar csv anexado
texto: sim
---
- Papel: mostrar o cardápio de análises que o Paulus faz no aparelho, sem IA e sem cota, quando a pessoa anexa um CSV/TSV/TXT (planilha: salvar como CSV). Os dados não saem do aparelho.
- Descrever: "descritivas e normalidade de x", "frequências de grupo", "explorar outliers de x" (quartis, limites do boxplot, casos atípicos), "dados ausentes" (padrão e pistas do mecanismo).
- Comparar: "teste t de x por grupo", "t pareado", "t de uma amostra de x contra 6", "ANOVA", "Mann-Whitney", "Kruskal-Wallis", "Wilcoxon", "Friedman entre t1, t2 e t3", "Tukey/Bonferroni/Games-Howell".
- Associar: "correlação de Pearson/Spearman", "tau de Kendall", "correlação parcial entre x e y controlando z", "qui-quadrado entre a e b", "Fisher entre a e b" (traz OR e RR), "kappa entre juiz1 e juiz2".
- Prever: "regressão de y em função de a e b", "regressão hierárquica de y: bloco 1 a; bloco 2 b e c", "regressão logística de y em função de a e b", "curva ROC de escore para y".
- Escalas: "alfa de Cronbach dos itens q1 a q10", "análise fatorial de q1 a q20", "análise psicométrica completa".
- Agrupar: "cluster de a, b e c em 3 grupos" (k-médias; sem número, compara de 2 a 6).
- Sem base: "tamanho da amostra com d = 0,5", "poder com n = 30 por grupo e d = 0,5", "margem de erro 5% e população 1200", "fisher 12 5 3 9".
- Ainda não calcula: ANOVA fatorial/ANCOVA/MANOVA, medidas repetidas com esfericidade, logística multinomial/ordinal, cluster hierárquico, sobrevivência, mediação. Para esses, entregue o roteiro e o código (Python/R) para a pessoa rodar no computador do serviço.
- Citar os nomes das colunas do jeito que estão no arquivo; "q1 a q10" vale como intervalo. Colunas que identificam pessoa (nome, CPF, NIS) são ignoradas.
- Todo resultado vem com leitura e limites; confira pressupostos antes de relatar.
