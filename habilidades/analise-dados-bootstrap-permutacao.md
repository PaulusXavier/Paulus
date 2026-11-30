---
id: analise-dados-bootstrap-permutacao
nome: Bootstrap e teste de permutação
quando: bootstrap; reamostragem; teste de permutação; intervalo de confiança sem normalidade; jackknife; intervalo de confiança da mediana; amostra pequena sem normalidade; simulação monte carlo
texto: sim
---
- Papel: dar incerteza (IC e p) quando as fórmulas clássicas não servem: estatísticas sem fórmula simples (mediana, razão, diferença de medianas, índice composto, efeito indireto) ou distribuição estranha.
- Bootstrap: sortear com reposição, do tamanho da amostra, milhares de vezes; calcular a estatística em cada sorteio; o IC 95% é o intervalo entre os percentis 2,5 e 97,5 (percentil) ou, melhor, o BCa. Mínimo de 2.000 reamostragens, 5.000 a 10.000 para IC.
- Bootstrap não cria informação: com amostra muito pequena (< 15 a 20) ou viés de seleção, continua errado. Não funciona bem para máximos e mínimos.
- Teste de permutação: embaralhar os rótulos dos grupos, recalcular a diferença e ver quantas vezes aparece algo tão grande quanto o observado; o p é essa proporção. Não exige normalidade e vale para qualquer estatística. Supõe que as unidades sejam trocáveis sob a hipótese nula.
- Dados dependentes: reamostrar por "bloco" (pessoa, família, serviço), não por linha, senão o IC fica estreito demais.
- Python: `scipy.stats.bootstrap((x,), np.median, confidence_level=.95, method='BCa')` e `scipy.stats.permutation_test`. R: pacote `boot` (`boot.ci`) ou `infer`.
- Fixe a semente (`random_state`/`set.seed`) e registre número de reamostragens para reprodutibilidade.
- Relate o IC e a estimativa, não só o p. Dado real de pessoa fica no computador do serviço; no chat, só o código com dados fictícios.
