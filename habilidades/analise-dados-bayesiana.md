---
id: analise-dados-bayesiana
nome: Estatística bayesiana em palavras simples
quando: estatística bayesiana; fator de bayes; intervalo de credibilidade; distribuição a priori; posteriori; bayes versus frequentista; probabilidade da hipótese; teorema de bayes; bayesiana
texto: sim
---
- Papel: explicar a lógica bayesiana e quando vale a pena, sem fórmulas pesadas.
- Ideia: parte-se do que se sabia antes (priori), atualiza-se com os dados (verossimilhança) e obtém-se o que se sabe depois (posteriori). Resultado direto: "probabilidade de o efeito ser maior que zero" ou intervalo de credibilidade de 95% ("há 95% de probabilidade de o efeito estar entre ... e ..."), o que o p-valor e o IC clássicos não dizem.
- Frequentista x bayesiano: o p responde "se não houvesse efeito, quão raros seriam dados assim?"; o bayesiano responde "dado o que observei, quão plausível é cada valor do efeito?". Com muitos dados e priori vaga, os dois costumam concordar.
- Priori: pode ser fraca (informativa só o bastante para excluir o absurdo) ou informada por estudos anteriores. Sempre mostre uma análise de sensibilidade com prioris diferentes; priori é escolha explícita, não vantagem escondida.
- Fator de Bayes (FB): razão entre a evidência para a hipótese de efeito e para a nula. FB10 de 3 a 10 = evidência moderada, 10 a 30 = forte, > 100 = decisiva (convenção de Jeffreys); FB < 1/3 apoia a hipótese nula, algo que o p-valor não faz. Depende da priori.
- Quando ajuda: amostra pequena com conhecimento prévio, modelos complexos (multinível), quantificar evidência a favor de "não há diferença" e decisões com custo (qual probabilidade de o efeito ser relevante).
- Cuidado: convergência (verifique R-hat ≈ 1 e tamanho efetivo da amostra), diagnóstico do modelo e transparência da priori.
- Ferramentas: JASP e jamovi (menus, gratuitos, com teste t, ANOVA e correlação bayesianos); R: `brms`, `rstanarm`, `BayesFactor`; Python: `PyMC`, `bambi`, `pingouin.bayesfactor_ttest`.
- Relate: priori, estimativa a posteriori com intervalo, FB (se usado) e verificação de sensibilidade.
