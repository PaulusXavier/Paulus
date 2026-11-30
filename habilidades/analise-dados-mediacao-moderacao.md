---
id: analise-dados-mediacao-moderacao
nome: Mediação e moderação
quando: mediação; moderação; efeito indireto; efeito de interação; variável mediadora; variável moderadora; efeito condicional; process macro; por que e para quem funciona; interação entre variáveis na regressão
texto: sim
---
- Papel: distinguir as duas perguntas e orientar o cálculo.
- Mediação responde "por que/como": X influencia M, que influencia Y (X → M → Y). Efeito indireto = a × b (a: X→M; b: M→Y ajustado por X). Efeito direto (c'): o que sobra de X em Y. Efeito total = direto + indireto.
- Passos: (1) regressão de M em X (caminho a); (2) regressão de Y em X e M (caminhos b e c'); (3) testar a × b por bootstrap (5.000 reamostras) e ver se o IC 95% exclui o zero. O teste de Sobel é ultrapassado; o método de passos causais (Baron e Kenny) também.
- Mediação supõe ordem temporal e ausência de confundidores entre M e Y; com dados transversais, o resultado é compatível com o modelo, não prova o mecanismo.
- Moderação responde "para quem/quando": o efeito de X em Y muda conforme W. Modelo: Y ~ X + W + X×W. O que interessa é o coeficiente da interação; se ele é relevante, descreva o efeito de X em níveis de W (média ± 1 DP, ou por grupo) com gráfico de inclinações simples.
- Cuidados: centre X e W (média zero) antes de multiplicar; não dicotomize variável contínua; preditor categórico com 3 ou mais níveis exige mais termos; o teste de interação tem pouco poder, então precisa de amostra grande.
- Python: `statsmodels` (`smf.ols('y ~ x*w', df)`), pacote `pingouin` (`mediation_analysis`). R: `lavaan` (modelos de mediação), pacote `mediation`, `interactions::interact_plot`. Macro PROCESS (SPSS/SAS/R) modelos 4 e 1.
- No Paulus: a regressão com termo de interação pode ser montada criando a coluna x×w na planilha ("regressão de y em função de x, w e xw"); mediação e bootstrap: entregue o código.
