---
id: analise-dados-cluster-agrupamento
nome: Análise de cluster: agrupar casos em perfis
quando: análise de cluster; cluster; k-médias; agrupamento hierárquico; agrupar casos em perfis; perfis de famílias; dendrograma; silhueta; análise de perfis; tipologia
texto: sim
---
- Papel: ajudar a formar e ler perfis (tipologias) de casos parecidos, como famílias, usuários ou territórios, sem tratar o resultado como verdade.
- Preparo: escolha poucas variáveis com sentido teórico; padronize (z) quando as unidades diferem (renda × idade); trate outliers e ausentes; evite variáveis muito correlacionadas (pesam em dobro). Variáveis categóricas pedem outra distância (Gower) ou métodos próprios (k-modas, classes latentes).
- k-médias: o analista define k; o algoritmo minimiza a distância dentro dos grupos. Rode várias inicializações. Bom para amostras grandes e grupos redondos.
- Hierárquico (Ward): faz um dendrograma, útil para ver o número de grupos em amostras de até alguns milhares; o corte é uma decisão sua.
- Quantos grupos: cotovelo da soma de quadrados, silhueta média (> 0,5 razoável, > 0,7 forte, < 0,25 sem estrutura clara) e, principalmente, o sentido para o serviço: cada grupo precisa ser descritível, com tamanho suficiente (evite grupos com poucos casos) e útil para decidir ação.
- Validação: repita com outro método ou metade da amostra e veja se os perfis se repetem; compare os grupos em variáveis que não entraram no agrupamento.
- Não faça teste de hipótese com as mesmas variáveis do agrupamento (o p é circular); use F e η² só para ver o que mais separa.
- Cuidado ético: perfil é descrição de grupo, não rótulo de pessoa; não use para negar atendimento nem para prever "risco" sem validação.
- Perfis de classes latentes (LCA, perfis latentes) dão probabilidades de pertencimento e critérios de ajuste (BIC); R: `poLCA`, `tidyLPA`.
- Python: `KMeans`, `AgglomerativeClustering`, `silhouette_score` (sklearn). R: `kmeans`, `hclust`, `cluster::silhouette`.
- No Paulus: "cluster de idade, renda e escore em 3 grupos" (k-médias, com silhueta), no aparelho.
