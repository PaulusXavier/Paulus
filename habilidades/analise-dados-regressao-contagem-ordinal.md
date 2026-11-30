---
id: analise-dados-regressao-contagem-ordinal
nome: Regressão para contagem, ordinal e multinomial
quando: regressão de poisson; binomial negativa; contagem de atendimentos; regressão ordinal; regressão multinomial; razão de taxas; superdispersão; zero inflacionado; desfecho com mais de duas categorias; desfecho em escala likert
texto: sim
---
- Papel: escolher o modelo pelo tipo do desfecho. Linear serve para número contínuo; para os demais, o modelo errado dá conclusões erradas.
- Contagem (nº de atendimentos, faltas, ocorrências): Poisson, que supõe média igual à variância. Em dados reais, quase sempre há superdispersão (variância maior): use binomial negativa ou erros robustos. Se há muitos zeros além do esperado, modelos com excesso de zeros (zero-inflated).
- Exposição diferente (população ou tempo de acompanhamento diferentes entre territórios): inclua um deslocamento ("offset") com o log da população ou do tempo. O resultado é razão de taxas: exp(coeficiente) = quantas vezes a taxa é maior.
- Python: `smf.glm('casos ~ x', data=df, family=sm.families.NegativeBinomial(), offset=np.log(df.pop)).fit()`. R: `MASS::glm.nb(casos ~ x + offset(log(pop)), data=df)`.
- Ordinal (escala de 3 a 7 categorias com ordem, como "nunca/às vezes/sempre"): regressão logística ordinal (odds proporcionais); confira a suposição de que o efeito é igual em todos os cortes. R: `MASS::polr`. Python: `statsmodels.miscmodels.ordinal_model.OrderedModel`.
- Nominal (3 ou mais categorias sem ordem, como tipo de encaminhamento): logística multinomial, com uma categoria de referência; cada coeficiente compara uma categoria à referência. R: `nnet::multinom`. Python: `sm.MNLogit`.
- Binário (sim/não): logística; exp(B) é a razão de chances. No Paulus: "regressão logística de y em função de a e b". Os modelos de contagem, ordinal e multinomial ainda não rodam no aparelho: entregue o código.
- Eventos por preditor: ao menos ~10 no menor grupo do desfecho; dado de família real não entra no chat, só no computador do serviço.
