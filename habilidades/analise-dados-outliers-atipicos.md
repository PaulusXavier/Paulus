---
id: analise-dados-outliers-atipicos
nome: Valores atípicos (outliers): achar, entender e decidir
quando: outlier; outliers; valor atípico; valores atípicos; valor extremo; valores discrepantes; boxplot; diagrama de caixa; limpar dados extremos; winsorizar; explorar dados; erro de digitação em número
texto: sim
---
- Papel: tratar valor fora do padrão como pergunta, não como lixo. Antes de qualquer teste, olhe a distribuição.
- Como achar: diagrama de caixa (atípico = além de 1,5 amplitudes interquartis dos quartis; extremo = além de 3), escore z (|z| > 3,29 em amostra grande), gráfico de dispersão (para o par de variáveis) e distância de Mahalanobis (vários eixos).
- Passos: (1) é erro de digitação ou de unidade (350 em vez de 35; renda em reais e em salários), código de "não sabe" (99, 999, 9999) ou data impossível? Corrija na fonte ou marque como ausente. (2) É real, mas de outra população (instituição, família numerosa)? Descreva à parte. (3) É real e pertence ao grupo: mantenha.
- Nunca apague para "melhorar" o resultado. Faça a análise com e sem o caso e relate as duas; se a conclusão muda, diga.
- Alternativas: medidas resistentes (mediana, intervalo interquartil), testes de postos, transformação logarítmica, winsorização (trocar o extremo pelo percentil 5/95, com registro) e regressão robusta.
- Em indicadores de serviço, o "outlier" muitas vezes é a informação: o bairro com taxa 5 vezes maior, a família com 30 atendimentos. Investigue antes de excluir; cuidado com célula pequena e sigilo.
- No Paulus: "explorar outliers de renda" lista quartis, limites e as linhas dos casos fora dos limites, no aparelho.
- Python: `df[col].quantile([.25,.75])`, `scipy.stats.zscore`. R: `boxplot.stats(x)$out`.
