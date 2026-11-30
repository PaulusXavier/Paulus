---
id: analise-dados-calculo-amostra
nome: Calcular amostra e poder: fórmulas e comandos no Paulus
quando: calcular tamanho de amostra para comparar proporções; tamanho de amostra para correlação; poder com n por grupo; quantos participantes preciso; calcular poder do teste; amostra para teste t; amostra para anova; fórmula do tamanho da amostra
texto: sim
---
- Papel: calcular n e poder com os números que a pessoa informa, mostrando as suposições. O Paulus calcula no aparelho, sem IA: "tamanho da amostra para teste t com d = 0,5 poder 80%", "tamanho de amostra para correlação r = 0,3", "tamanho de amostra comparar proporções p1 = 0,5 e p2 = 0,3", "poder com n = 30 por grupo e d = 0,5", "margem de erro 5% e população 1200".
- Ingredientes: alfa (0,05), poder (0,80), tamanho do efeito (o menor que valeria detectar) e tipo de teste (bilateral por padrão). Efeito pequeno exige amostra grande; dobrar o efeito divide o n por quatro.
- Duas médias (n por grupo): ≈ 2·(z₁₋α/₂ + z₁₋β)² ÷ d². Com d = 0,5: 64 por grupo; d = 0,8: 26; d = 0,2: 394.
- Correlação: n ≈ [(z₁₋α/₂ + z₁₋β) ÷ atanh(r)]² + 3. Com r = 0,3: 85; r = 0,5: 30.
- Proporção (margem de erro e): n = z²·p(1−p) ÷ e²; com p = 0,5, 95% e e = 5 p.p.: 385; com população finita N, divida por 1 + (n−1)/N.
- Duas proporções: usa p1, p2 e a média; 50% contra 30% dá cerca de 93 por grupo.
- ANOVA e delineamentos complexos (medidas repetidas, regressão com muitos preditores, modelos mistos): use G*Power, `statsmodels.stats.power` (Python) ou `pwr` (R); o cálculo do Paulus é por aproximação normal e pode errar por 1 ou 2 casos.
- Some perdas (10 a 20%) e, em conglomerados, o efeito de desenho. Registre as suposições e a fonte do tamanho de efeito (estudo piloto, literatura), não "efeito médio" por hábito.
- Amostra pequena que já foi coletada: em vez de poder pós-teste, relate o IC 95% e o tamanho do efeito.
