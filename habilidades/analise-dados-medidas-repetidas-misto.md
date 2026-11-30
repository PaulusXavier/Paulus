---
id: analise-dados-medidas-repetidas-misto
nome: Medidas repetidas, modelos mistos e dados longitudinais
quando: medidas repetidas; modelo misto; modelos mistos; efeitos aleatórios; dados longitudinais; acompanhamento ao longo do tempo; antes e depois com vários momentos; anova de medidas repetidas; esfericidade; equações de estimação generalizadas; dados aninhados; multinível
texto: sim
---
- Papel: escolher a análise quando a mesma pessoa (ou família, ou serviço) aparece várias vezes. Linhas do mesmo indivíduo não são independentes; tratar como independentes infla a significância.
- Dois momentos: teste t pareado (ou Wilcoxon). Três ou mais momentos sem ausência: ANOVA de medidas repetidas (supõe esfericidade; se Mauchly reprova, use Greenhouse-Geisser) ou Friedman (postos). No Paulus: "Friedman entre t1, t2 e t3"; para pares, "t pareado" ou "Wilcoxon" com correção de Bonferroni.
- Com dados faltando, tempos diferentes entre pessoas ou grupos aninhados (famílias em CRAS, alunos em turmas): modelo misto (multinível), que aceita linhas faltantes e estima a variação entre indivíduos (intercepto aleatório) e a variação do ritmo de mudança (inclinação aleatória).
- Forma longa: uma linha por pessoa e momento (id, tempo, escore). Para modelos mistos, converta de largo para longo (`pd.melt`, `pivot_longer`).
- Python: `smf.mixedlm('escore ~ tempo*grupo', df, groups=df['id']).fit()`. R: `lme4::lmer(escore ~ tempo*grupo + (1|id), data=df)` (com `lmerTest` para o p). Alternativa para desfechos binários ou contagem: GEE (`statsmodels GEE`, `geepack`).
- ICC (correlação intraclasse): proporção da variância entre grupos; alto (> 0,05 a 0,10) exige modelo multinível.
- Efeito do tempo: interprete a interação tempo × grupo para saber se um grupo mudou mais que o outro. Sem grupo de comparação, "melhorou" pode ser regressão à média, maturação ou outro serviço: veja o roteiro de causalidade.
- Medidas em dados longitudinais pedem seguimento contínuo; defina de antemão o que é perda e relate-a.
