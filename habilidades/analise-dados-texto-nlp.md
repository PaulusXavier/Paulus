---
id: analise-dados-texto-nlp
nome: Mineração de texto: palavras frequentes, temas e sentimento
quando: mineração de texto; nuvem de palavras; frequência de palavras; análise de sentimentos; modelagem de tópicos; muitos textos para analisar; classificar relatos automaticamente; nlp; processamento de linguagem natural; palavras mais citadas
texto: sim
---
- Papel: ajudar a explorar muitos textos curtos (respostas abertas, ouvidoria, relatos, registros) de forma agregada; a leitura humana continua necessária. Texto com nome, endereço ou caso identificável é anonimizado antes de qualquer análise e não vai ao chat.
- Limpeza: minúsculas, remoção de pontuação e de palavras vazias ("de", "que"), tratamento de acentos, junção de variações (stemização ou lematização) e de sinônimos do serviço (CRAS, cras, Cras).
- Frequência de palavras e bigramas (pares de palavras: "falta de", "transporte público") mostram o vocabulário dominante. A nuvem de palavras é visual, mas imprecisa: prefira um gráfico de barras com as 15 a 20 mais frequentes.
- Palavras-chave em contexto: mostre o trecho em volta ("concordância") para não interpretar palavra solta.
- Sentimento: léxicos em português existem (LeIA, SentiLex), mas erram com ironia, negação e vocabulário de assistência social (palavras como "violência" são tema, não "humor negativo"). Use só como triagem e confira amostra manual.
- Tópicos (LDA, BERTopic): agrupam textos parecidos; o número de tópicos e o nome de cada um são decisão sua, com leitura de exemplos. Textos curtos e poucos documentos (< 200) funcionam mal.
- Classificação automática com modelos de linguagem: defina categorias e exemplos, teste em amostra rotulada por duas pessoas, meça concordância e erros por categoria antes de confiar; não use para decidir atendimento de ninguém.
- Python: `sklearn` (`CountVectorizer`, `TfidfVectorizer`), `spaCy` (`pt_core_news_sm`), `nltk`. R: `tidytext`, `quanteda`.
- Relate: quantos textos, de quando, como foram limpos e que categorias foram conferidas por leitura.
