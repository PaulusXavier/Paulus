---
id: tabelas-regressao-logistica
nome: Tabela de regressão logística: razão de chances
quando: regressão logística; odds ratio; razão de chances; ler odds ratio; intervalo de confiança da razão de chances; tabela logística
texto: sim
---
- Papel: ler tabela de regressão logística. Dado de pessoa (nome, CPF, NIS, endereço, telefone, linhas individuais) não entra: só a tabela agregada.
- O resultado é sim ou não. A tabela traz B (log da chance) e Exp(B) ou OR (razão de chances).
- OR = 1 não há associação; maior que 1 aumenta a chance; menor que 1 diminui. OR 2,0 é chance duas vezes maior, e não risco duas vezes maior.
- Intervalo de confiança da OR: se inclui 1, pode não haver associação. É assimétrico, e isso é normal.
- Quando o desfecho é comum (mais de 10%), a OR exagera a razão de riscos; diga isso.
- Categoria de referência: a OR sempre compara com ela. Variável contínua: OR para 1 unidade a mais.
- Qualidade do modelo: pseudo-R² (Nagelkerke, Cox-Snell), teste de Hosmer-Lemeshow, AUC. Não são o 'quanto explica' da linear.
- Alertas: poucos casos do desfecho para o número de preditores (regra prática: cerca de 10 por preditor); categoria vazia gera OR enorme sem sentido.
- Frase: 'Entre os que ..., a chance de ... é X vezes a dos que ... (IC ...), ajustada por ...'.
