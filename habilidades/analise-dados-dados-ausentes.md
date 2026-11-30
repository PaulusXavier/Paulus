---
id: analise-dados-dados-ausentes
nome: Dados ausentes: padrão, mecanismo e o que fazer
quando: dados ausentes; dados faltantes; valores faltantes; missing; imputação de dados; imputação múltipla; casos incompletos; mcar mar mnar; exclusão listwise; preencher dados vazios com a média; questionário com itens sem resposta
texto: sim
---
- Papel: decidir o que fazer com células vazias sem enviesar. Primeiro diga quantos faltam, em quais variáveis e em quantos casos (nulo não é zero).
- Mecanismos: MCAR (ausência ao acaso; excluir não enviesa, só perde poder), MAR (depende de outras variáveis observadas, como idade ou território; corrigível por imputação ou modelos) e MNAR (depende do próprio valor ausente, como renda alta que se recusa a informar; não há correção simples, só análise de sensibilidade).
- Pistas: compare quem tem e quem não tem o dado nas outras variáveis. Se diferem, não é ao acaso. O teste de Little (MCAR) existe no R (`naniar::mcar_test`), mas não prova MAR.
- Opções: (1) exclusão listwise: aceitável com poucos ausentes (até ~5%) e sem padrão; (2) usar todos os dados disponíveis em cada par (pairwise), com N diferente por análise; (3) imputação múltipla (Python: `sklearn.impute.IterativeImputer` ou `statsmodels.imputation.mice`; R: pacote `mice`): cria vários bancos, analisa cada um e combina pelas regras de Rubin; (4) modelos que lidam com ausência (máxima verossimilhança, modelos mistos).
- Evite: trocar pela média (encolhe a variância e infla a significância), preencher com zero e copiar o valor anterior sem justificar.
- Escala por itens: se faltam poucos itens, a média dos itens respondidos é aceita quando a escala permite (ex.: até 20% de itens ausentes); siga o manual do instrumento.
- Registro: relate % ausente por variável, o método e uma análise de sensibilidade (com e sem imputar).
- No Paulus: "padrão dos dados ausentes" mostra contagens, padrões e pistas do mecanismo, no aparelho.
