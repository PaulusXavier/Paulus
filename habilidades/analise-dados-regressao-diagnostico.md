---
id: analise-dados-regressao-diagnostico
nome: Regressão: diagnóstico, colinearidade e modelos em blocos
quando: diagnóstico da regressão; resíduos da regressão; multicolinearidade; vif; heterocedasticidade; pontos influentes; distância de cook; regressão hierárquica; regressão por blocos; delta r2; regressão linear múltipla pressupostos
texto: sim
---
- Papel: checar se a regressão linear merece confiança e ler o modelo em blocos.
- Pressupostos (olhe os resíduos, não a variável): linearidade (gráfico resíduo × previsto sem curva), variância constante (sem "funil"), resíduos aproximadamente normais (Q-Q), independência (sem agrupamentos nem medidas repetidas) e ausência de colinearidade e de casos muito influentes.
- Colinearidade: VIF acima de 5 (alerta) ou 10 (grave), ou correlação entre preditores acima de ~0,8. Efeito: coeficientes instáveis e erros-padrão enormes. Soluções: tirar um dos preditores, combinar em escore, centrar variáveis antes de criar interação.
- Heterocedasticidade: erros-padrão robustos (HC3), transformação logarítmica da resposta ou mínimos quadrados ponderados. Python: `sm.OLS(y,X).fit(cov_type='HC3')`. R: `sandwich::vcovHC`.
- Casos influentes: distância de Cook > 4/n, resíduos padronizados > |3|, alavancagem alta. Veja o que são antes de mexer; compare o modelo com e sem eles.
- Amostra: ao menos 10 a 20 casos por preditor; com amostra pequena, poucos preditores.
- Regressão hierárquica: entra um bloco por vez, na ordem da teoria (controles primeiro, variável de interesse por último). Mostre R², ΔR² e o F de mudança de cada passo; o ΔR² diz o que o bloco acrescenta, e o β do modelo final, o efeito de cada variável ajustado pelas demais. Preditor categórico entra como 0/1 (referência definida).
- β padronizado compara preditores na mesma escala; B está na unidade original e é o que se interpreta na prática.
- Regressão não prova causa; fale em associação ajustada.
- No Paulus: "regressão de y em função de a e b" (traz VIF) e "regressão hierárquica de y: bloco 1 a; bloco 2 b e c".
