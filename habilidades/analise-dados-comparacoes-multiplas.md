---
id: analise-dados-comparacoes-multiplas
nome: Muitos testes: falso positivo e correção do p
quando: comparações múltiplas; correção de bonferroni; correção de holm; falso positivo; muitos testes ao mesmo tempo; fdr benjamini hochberg; p hacking; fishing; erro tipo i acumulado; correção do valor de p; pesquisa exploratória x confirmatória
texto: sim
---
- Papel: evitar achar "significativo" por acaso. Com 20 testes e alfa 0,05, espera-se 1 falso positivo mesmo sem efeito real; com 100 comparações, cerca de 5.
- Quando corrigir: ao testar várias variáveis, vários subgrupos, vários desfechos ou todos os pares de grupos, e pretender concluir sobre "algum deles". Não precisa corrigir quando há uma hipótese única definida antes de ver os dados.
- Bonferroni: alfa ÷ número de testes (0,05 ÷ 10 = 0,005). Simples e conservador. Holm: mesmo controle, mais poder; ordene os p, compare o menor com alfa/m, o seguinte com alfa/(m−1) e pare no primeiro que falhar.
- Taxa de falsas descobertas (FDR, Benjamini-Hochberg): aceita uma proporção pequena de falsos positivos entre os achados; adequada para exploração com muitas variáveis. Python: `statsmodels.stats.multitest.multipletests(p, method='holm')` (ou 'fdr_bh'). R: `p.adjust(p, method='holm')`.
- Após ANOVA: Tukey (todos os pares, variâncias iguais), Games-Howell (variâncias diferentes), Bonferroni (poucos pares planejados). No Paulus: "Tukey de x por grupo".
- Ética: decidir as hipóteses antes, registrar tudo que foi testado e relatar também o que não deu resultado. Mudar o teste, cortar o grupo ou tirar casos até o p ficar abaixo de 0,05 (p-hacking) invalida a conclusão.
- Análise exploratória é válida, desde que chamada de exploratória: gera hipótese, não confirma. Confirme em outra amostra ou período.
- Relate: quantos testes foram feitos, qual correção, e o tamanho do efeito (não só o p).
