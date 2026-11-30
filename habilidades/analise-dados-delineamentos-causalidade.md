---
id: analise-dados-delineamentos-causalidade
nome: Avaliar efeito de programa: causalidade e delineamentos
quando: avaliar efeito de um programa; causalidade; confundimento; grupo de comparação; delineamento quase experimental; diferença em diferenças grupo controle; diferença em diferenças tendências paralelas; escore de propensão; regressão descontínua; série temporal interrompida; antes e depois sem grupo controle
texto: sim
---
- Papel: ajudar a responder "o programa funcionou?" sem concluir causa onde só há associação. Antes e depois sem comparação não basta: regressão à média, maturação (as crianças crescem), eventos externos (pagamento do benefício, sazonalidade) e seleção de quem entra explicam muita mudança.
- Hierarquia da força: experimento aleatorizado (sorteio) > quase-experimento com grupo de comparação > série temporal interrompida > antes e depois simples > comparação transversal.
- Diferença em diferenças: compara a mudança do grupo atendido com a mudança de um grupo parecido não atendido; supõe que, sem o programa, as tendências seriam paralelas (confira com vários pontos antes). Modelo: Y ~ grupo + tempo + grupo×tempo; o coeficiente da interação é o efeito.
- Série temporal interrompida: muitos pontos antes e depois de uma data de início; testa mudança de nível e de inclinação. Exige ≥ 8 a 12 pontos de cada lado e controle de sazonalidade.
- Pareamento e escore de propensão: comparar atendidos com não atendidos de mesmo perfil (idade, renda, território). Só ajusta o que foi medido; confundidor não medido continua.
- Regressão descontínua: quando a entrada depende de um corte (renda per capita até meio salário): compara quem ficou logo abaixo e logo acima.
- Seleção: quem procura o serviço difere de quem não procura; descreva isso. Lista de espera pode servir de comparação.
- Vocabulário honesto: "associado a", "compatível com", e não "causou". Registre limites e explicações alternativas.
- Para a equipe: "dos 80 acompanhados, 60% saíram da situação X; entre 90 parecidos não acompanhados, 35%".
- Código sob demanda (Python `statsmodels`, R `fixest`, `MatchIt`), rodado no computador do serviço.
