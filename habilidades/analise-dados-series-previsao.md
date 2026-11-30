---
id: analise-dados-series-previsao
nome: Séries temporais: tendência, previsão e quebra
quando: previsão de atendimentos; previsão de demanda; forecast; arima; média móvel; suavização exponencial; projetar demanda; tendência e sazonalidade; decomposição da série; ponto de mudança; prever atendimentos do próximo mês
texto: sim
---
- Papel: ir além de ler a série: separar tendência, sazonalidade e ruído, projetar e detectar mudanças. Sempre diga o período e o intervalo de incerteza.
- Antes: dados em intervalos regulares (um valor por mês), sem lacunas, com a mesma definição ao longo do tempo (mudança de sistema ou de regra quebra a série). Pelo menos 2 ciclos completos (24 meses) para estimar sazonalidade anual.
- Decomposição: tendência (direção de longo prazo), sazonalidade (padrão repetido, como mais pedidos em janeiro e menos em dezembro) e resíduo. Python: `statsmodels.tsa.seasonal.STL`. R: `stl()`.
- Suavizar: média móvel de 3 a 12 meses tira ruído sem projetar. Suavização exponencial de Holt-Winters projeta com tendência e sazonalidade; ARIMA e ETS são os modelos clássicos (R: pacote `forecast`/`fable`; Python: `statsmodels`, `pmdarima`).
- Previsão ingênua para comparar: "o mesmo mês do ano passado". Um modelo que não bate essa referência não vale o trabalho.
- Avaliar: separe os últimos meses como teste e meça o erro (MAE, MAPE); não avalie nos mesmos dados em que ajustou.
- Incerteza: a faixa de previsão alarga com o horizonte; dê o valor com o intervalo, e prefira projeções de 3 a 6 meses.
- Eventos: pandemia, mudanças legais, valores de benefício e reforma de equipamento causam quebras; marque-as no gráfico e modele-as à parte ou analise antes e depois.
- Ponto de mudança: ver se o nível mudou numa data (Python `ruptures`, R `changepoint`); com data conhecida, use série temporal interrompida (roteiro de causalidade).
- Correlação entre duas séries com tendência é enganosa (ambas sobem com o tempo): compare as variações ou use modelos próprios.
- Para a gestão: "esperamos 180 a 230 atendimentos em março; a semana do pagamento concentra um quarto do mês".
