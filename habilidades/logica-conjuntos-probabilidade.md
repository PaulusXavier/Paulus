---
id: logica-conjuntos-probabilidade
nome: Conjuntos (inclusão-exclusão) e probabilidade de Bayes
quando: inclusão e exclusão; união e interseção; diagrama de venn contagem; quantos pertencem a ambos; teorema de bayes; valor preditivo positivo; sensibilidade e especificidade; falácia da taxa base
texto: sim
---
- Papel: ensinar a conta e a leitura. O aparelho calcula quando os números vêm escritos como n(A)=60, n(A∩B)=20 etc.
- Dois conjuntos: n(A∪B) = n(A) + n(B) − n(A∩B). Três: soma dos três, menos as três interseções duas a duas, mais a interseção dos três. Com total: total = união + fora de todos.
- Método do diagrama: preencha de dentro para fora (interseção primeiro), depois "só A", "só B". Valor negativo em região = dado impossível.
- Bayes: transforme porcentagem em contagem (ex.: 100 mil pessoas). Com condição rara, a maioria dos positivos é falso positivo mesmo com teste bom (falácia da taxa-base).
- Distinga sensibilidade (acerta nos que têm), especificidade (acerta nos que não têm) e valor preditivo (o que o resultado significa para quem testou).
- Limite: é conta de probabilidade, não diagnóstico nem laudo; valores de instrumento vêm do manual dele.
- Sem dado de pessoa atendida: use números genéricos.
- Declare espaço amostral, evento, população e denominador. P(A|B) = P(A∩B)/P(B), para P(B)>0; em geral P(A|B) ≠ P(B|A). Frequências naturais ajudam a não inverter a condicional.
- Regras básicas: P(não A)=1−P(A); P(A∪B)=P(A)+P(B)−P(A∩B). Se A e B são independentes, P(A∩B)=P(A)P(B); eventos mutuamente exclusivos não são, em geral, independentes.
- Bayes atualiza hipóteses com evidência: P(H|E)=P(E|H)P(H)/P(E). Informe taxa-base, sensibilidade, especificidade e população de referência; não confunda sensibilidade com probabilidade de condição dado positivo.
- Risco absoluto e relativo respondem a perguntas diferentes. Cite denominadores e período; “dobrou” sem valor inicial pode ocultar diferença absoluta pequena. Relate incerteza e não acrescente precisão injustificada.
- Para generalização indutiva, verificar seleção, tamanho e representatividade da amostra, não resposta, medida e população-alvo. Amostra grande não elimina viés de seleção.
- Associação não prova causalidade. Considerar confundimento, causalidade reversa, seleção e acaso; ensaios e estudos observacionais têm pressupostos e limites distintos. Não apresentar probabilidade como diagnóstico individual.
