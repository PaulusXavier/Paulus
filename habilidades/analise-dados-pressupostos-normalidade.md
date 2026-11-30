---
id: analise-dados-pressupostos-normalidade
nome: Pressupostos: normalidade, variâncias e quando trocar de teste
quando: pressupostos do teste; normalidade dos dados; teste de normalidade; shapiro wilk; homogeneidade de variâncias; levene; os dados não são normais; transformação de dados; transformar variável log; quando usar teste não paramétrico; assimetria curtose
texto: sim
---
- Papel: ajudar a decidir se o teste escolhido serve, sem ritual. O teste t e a ANOVA supõem que o resíduo (e não a variável bruta) seja aproximadamente normal, variâncias parecidas entre grupos e observações independentes.
- Normalidade: com n acima de ~30 por grupo o teste t e a ANOVA aguentam desvios moderados (teorema do limite central). Shapiro-Wilk com amostra grande reprova desvios irrelevantes, e com amostra pequena não detecta nada: olhe também histograma, gráfico Q-Q, assimetria (|2| é alerta) e curtose (|7|).
- Variâncias: Levene (p < ,05 indica diferença). Com grupos de tamanhos diferentes, use Welch (t) ou Welch/Games-Howell (ANOVA); é seguro usar Welch sempre.
- Independência é o pressuposto que não se corrige depois: mesma família, mesmo serviço, mesma pessoa medida várias vezes violam; use modelos para medidas repetidas ou multinível.
- Se não atende: (1) conferir outliers e erro de digitação; (2) transformar (log ou raiz para dados com cauda longa à direita, como renda, tempo de espera e nº de atendimentos); (3) teste de postos: Mann-Whitney (2 grupos), Kruskal-Wallis (3 ou mais), Wilcoxon (pareado), Spearman/Kendall (correlação); (4) bootstrap ou permutação.
- Teste de postos não é "teste de mediana": compara a tendência de um grupo ter valores maiores. Perde pouco poder quando os dados são normais e ganha muito quando não são.
- Escala com 4 a 5 pontos (Likert) e item único é ordinal: prefira postos ou modelos ordinais. Escore somado de vários itens costuma ser tratado como contínuo.
- No Paulus: "descritivas e normalidade de x", "Mann-Whitney de x por grupo", "Kruskal-Wallis".
- Relate o que verificou e por que escolheu o teste.
