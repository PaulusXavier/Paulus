---
doc: logica-guia-apoio
titulo: Lógica: guia de apoio ao raciocínio (não é norma)
norma: Síntese própria de lógica elementar (proposicional e categórica) para o Paulus explicar com as próprias palavras e indicar o que o aparelho resolve sozinho. Não reproduz nenhum texto. Não é norma.
ano: 2026
tipo: apoio
revisao: pendente
---

<!--
Material de estudo. O motor shared/logica.mjs resolve no aparelho o que está descrito aqui; os roteiros práticos ficam em habilidades/logica-*.md.
-->

## O que é lógica aqui

Estudo da forma do raciocínio: quando uma conclusão decorre das premissas. Foco em dois sistemas: proposicional (frases inteiras ligadas por não, e, ou, se...então, se e somente se) e categórica (todo, nenhum, algum).

## Proposições e conectivos

Proposição é frase que pode ser verdadeira ou falsa. Conectivos: negação, conjunção, disjunção inclusiva e exclusiva, condicional, bicondicional. A condicional só é falsa com antecedente verdadeiro e consequente falso. A tabela-verdade lista todas as combinações de valores.

## Tautologia, contradição e contingência

Tautologia é sempre verdadeira; contradição, sempre falsa; contingência depende dos valores. Duas fórmulas são equivalentes quando têm a mesma tabela.

## Leis úteis

De Morgan; negação da condicional; contrapositiva equivale à condicional; recíproca e inversa não equivalem; dupla negação; distributividade; absorção.

## Argumento e validade

Argumento tem premissas e conclusão. É válido quando não existe situação com premissas verdadeiras e conclusão falsa. Um contraexemplo derruba o argumento. Formas válidas: modus ponens, modus tollens, silogismo hipotético, silogismo disjuntivo, dilema construtivo. Falácias formais: afirmar o consequente, negar o antecedente.

## Silogismo categórico

Quatro tipos de frase (A, E, I, O), três termos, modo e figura. Regras clássicas: termo médio distribuído, nada de duas premissas negativas ou duas particulares, termo distribuído na conclusão distribuído na premissa. Pela lógica moderna, conclusão particular de premissas universais exige que o grupo não seja vazio.

## Negar frases com quantificador

Negação de "todo A é B" é "nem todo A é B"; de "nenhum A é B", "algum A é B"; de "algum A é B", "nenhum A é B"; de "algum A não é B", "todo A é B".

## Puzzles de verdade e mentira

Cavaleiro só diz verdade, patife só mente. Enumere quem é quem e confira cada fala; pode haver uma solução, nenhuma ou várias.

## Condição necessária e suficiente

"A é condição suficiente para B" é A → B. "A é condição necessária para B" é B → A. Necessária e suficiente é A ↔ B. "A somente se B" é A → B. "A, a menos que B" é ¬B → A. Trocar necessária por suficiente é erro frequente.

## Consistência de afirmações

Um conjunto de afirmações é consistente quando existe ao menos uma situação em que todas são verdadeiras. Se não existe, é inconsistente; de um conjunto inconsistente decorre qualquer conclusão, o que não serve de prova.

## Conjuntos e inclusão-exclusão

n(A ∪ B) = n(A) + n(B) − n(A ∩ B). Para três conjuntos: soma dos três, menos as interseções duas a duas, mais a interseção dos três. Total = união + elementos fora de todos.

## Probabilidade condicional de Bayes

Com prevalência, sensibilidade e especificidade, o valor preditivo positivo é VP ÷ (VP + FP). Com condição rara, a maior parte dos positivos é falso positivo (falácia da taxa-base). É conta, não diagnóstico.

## Falácias informais

Ad hominem, espantalho, falsa dicotomia, apelo à autoridade, apelo à popularidade, ladeira escorregadia, petição de princípio, falsa causa, generalização apressada. Dependem do conteúdo; não se conferem por tabela-verdade.

## Quantificadores e lógica de predicados

∀x (P(x) → Q(x)) é "todo P é Q"; ∃x (P(x) ∧ Q(x)) é "algum P é Q". Negações: ¬∀x φ ≡ ∃x ¬φ e ¬∃x φ ≡ ∀x ¬φ. A ordem dos quantificadores muda o sentido: ∀x ∃y R(x,y) não implica ∃y ∀x R(x,y). Um contramodelo (domínio e interpretação de predicados/relações/constantes) prova invalidade. Busca finita sem contramodelo não prova validade geral, salvo se houver resultado de completude aplicável ao fragmento exato e às convenções (domínio, igualdade, símbolos, constantes e limites) explicitadas; não extrapolar o teto do programa para lógica de primeira ordem geral.

## Problemas de ordenação

Cada frase vira uma relação "A antes de B" numa única dimensão (altura, idade, chegada...). Testam-se todas as ordens possíveis: uma só serve (ordem única), várias (faltam dados) ou nenhuma (dados contraditórios, há ciclo).

## Dedução passo a passo

Provar é encadear regras de inferência, cada uma justificando uma linha: modus ponens, modus tollens, silogismo hipotético e disjuntivo, dilema construtivo, simplificação, conjunção, adição, De Morgan e contraposição. Duas técnicas abrem hipótese: a prova condicional (supõe A, chega a B, conclui A → B) e a redução ao absurdo (supõe a negação, chega a uma contradição). A hipótese só vale dentro do seu bloco. Só se prova o que é válido; se há contraexemplo, não há prova. O aparelho confere cada linha por tabela-verdade.

## Valores lógicos a partir de premissas

Dado que certas fórmulas são verdadeiras ou falsas, descobre-se o valor das proposições listando as situações compatíveis. Uma condicional falsa fixa antecedente V e consequente F; uma conjunção verdadeira fixa os dois V; uma disjunção falsa fixa os dois F. O que as situações compatíveis não decidem é indeterminado. Dados incompatíveis indicam engano no enunciado.

## Sequências lógicas

Para achar o próximo termo: diferenças (PA, polinômio), razões (PG), soma dos anteriores (Fibonacci), sequências conhecidas (quadrados, cubos, triangulares, primos, fatoriais), "×k + c", intercaladas e operações alternadas. Toda sequência finita admite infinitas continuações; a regra mais simples é uma escolha, e vale avisar quando outra regra também encaixa com resultado diferente.

## Dedução passo a passo

Provar é encadear regras: modus ponens, modus tollens, silogismos, dilema, simplificação, conjunção, adição, De Morgan, contraposição. Para uma condicional, a prova condicional (supor o antecedente); para o resto, a redução ao absurdo (supor o contrário). O aparelho monta a prova linha por linha e confere cada linha por tabela-verdade; argumento inválido recebe contraexemplo, não prova.

## Valores lógicos e "o que se conclui"

Dados como "p → q é falsa" e "r ∨ q é verdadeira" restringem as situações possíveis. Um valor só está decidido quando é igual em todas elas; senão é indeterminado. Se nenhuma situação satisfaz os dados, eles se contradizem.

## Sequências lógicas

Diferenças constantes: PA; razões constantes: PG; segunda diferença constante: polinômio de grau 2; soma dos anteriores: Fibonacci; padrões intercalados ou com operações alternadas. A regra mais simples que reproduz os termos é uma escolha: sempre existem outras continuações possíveis.

## Limites

O aparelho lê frases simples. Frase sobre indivíduo ("Sócrates é homem"), tempo ou quantidade exata não são lidas; a lógica de predicados é lida só com predicados escritos como P(x), sem igualdade nem funções. Afirmações com todo/nenhum/sempre/nunca não entram na checagem de consistência. Frases escritas diferentes viram proposições diferentes; confira a legenda.

## Problemas clássicos de raciocínio quantitativo

Casa dos pombos: para garantir repetição em k categorias, k+1 itens bastam. Monty Hall depende de o apresentador conhecer o prêmio e abrir deliberadamente uma porta perdedora. Dias da semana são calculados módulo 7 a partir da referência informada. Em relógios, ponteiro dos minutos move 6° por minuto e o das horas 0,5° por minuto. O teste de Wason procura cartões que poderiam refutar uma regra condicional. Para apertos de mão, conte pares C(n,2); para diagonais de polígono, use n(n−3)/2. Esses métodos são apoio didático, não substituem a leitura integral do enunciado.

## Como avaliar uma demonstração

Declare premissas, conclusão, definições, domínio e regras. Em uma derivação, cada linha decorre de premissa ou de linhas anteriores por regra identificada; hipóteses temporárias têm escopo e precisam ser descarregadas conforme o método. Prova direta encadeia consequências; prova condicional supõe o antecedente para obter o consequente; prova por casos exige casos exaustivos; contraposição prova ¬q→¬p para estabelecer p→q na lógica clássica; redução ao absurdo supõe a negação e deriva contradição segundo regras clássicas. Prova por contraexemplo refuta uma afirmação universal; contramodelo refuta validade de argumento. Testar exemplos é útil, mas não prova uma afirmação geral.

Indução matemática requer base e passo P(n)→P(n+1), sobre domínio especificado; indução forte supõe os casos anteriores necessários. Busca exaustiva só estabelece solução, inexistência ou unicidade se o universo for finito, a enumeração completa e a verificação correta. Distinguir Γ⊨C (consequência semântica em todas as interpretações relevantes) de Γ⊢C (derivação no sistema formal especificado); não alegar equivalência sem um teorema aplicável.

## Semântica de predicados e relações

Antes de formalizar, declarar domínio, predicados, aridade de relações, constantes e significado. ∀x φ vale para todos os elementos; ∃x φ exige ao menos um. Quantificadores ligam variáveis apenas em seu escopo; variáveis livres exigem atribuição. Negar troca ∀↔∃ e nega a matriz: ¬∀xφ ≡ ∃x¬φ; ¬∃xφ ≡ ∀x¬φ. “Todo A é B” não afirma que existam A; sua negação é “há A que não é B”.

Ordem de quantificadores importa: ∀x∃y R(x,y) permite testemunha y diferente para cada x; ∃y∀x R(x,y) exige testemunha comum. Relações podem ser reflexivas (R(x,x)), simétricas (Rxy→Ryx), antissimétricas ((Rxy∧Ryx)→x=y) e transitivas (Rxy∧Ryz→Rxz). Distinguir propriedade formal de relação de afirmação factual sobre pessoas ou objetos. Convenções tradicionais de existência em silogística não devem ser misturadas com semântica moderna sem aviso.

## Argumentos informais e pensamento crítico

Reconstruir conclusão, premissas explícitas e implícitas, evidências e alternativas. Separar descrição, explicação, argumento e recomendação; avaliar clareza, relevância, suficiência, confiabilidade de fontes, representatividade da amostra, pressupostos, contraexemplos e incerteza. Validade diz respeito à forma; solidez exige também premissas verdadeiras. Indução graduada e abdução explicativa não são provas dedutivas.

Falácias informais são diagnósticos de padrões, não rótulos que provam falsidade ou má-fé. Ad hominem pode não responder à razão, embora conflito de interesse importe para credibilidade; testemunho especialista pode ser evidência pertinente, não falácia automática. Além de espantalho, falsa dicotomia, petição de princípio, falsa causa e generalização apressada, considerar equivocação, composição/divisão, analogia fraca, apelo à ignorância, tu quoque, desvio de assunto, pergunta carregada, cherry-picking e custo afundado. Explicar o elo defeituoso e responder com respeito.

## Probabilidade, indução e causalidade

P(A|B)=P(A∩B)/P(B), se P(B)>0; em geral P(A|B) não é P(B|A). Independência não é exclusão mútua. Bayes: P(H|E)=P(E|H)P(H)/P(E); declarar taxa-base, população e taxas condicionais. Frequências naturais podem tornar o denominador visível. Risco absoluto, risco relativo e diferença entre riscos são medidas distintas; relatar período, denominador e incerteza.

Generalização indutiva depende de amostragem, tamanho, representatividade, medida e população-alvo; grande amostra enviesada continua enviesada. Associação não estabelece causa. Considerar causa comum/confundidor, causalidade reversa, seleção, acaso, temporalidade, mecanismo e comparação/contrafactual. Ensaios aleatorizados podem fortalecer inferência causal sob condições, mas têm limites de execução e validade externa; estudos observacionais podem contribuir sem remover automaticamente confundimento. Não inferir causalidade de sequência temporal nem tratar plausibilidade de mecanismo como prova.

## Pensamento algorítmico e prova de soluções

Um algoritmo é um procedimento finito e preciso com entradas, saída e critério de término. Declarar pré-condições e pós-condições; decompor a tarefa, escolher representação e verificar casos-limite. Busca exaustiva exige universo coberto. Backtracking tenta decisões passo a passo, rejeitando ramo apenas quando uma restrição demonstra que nenhuma extensão pode funcionar. Poda heurística pode perder solução; declarar a limitação.

Um invariante de laço deve valer na inicialização, ser preservado a cada passo e, junto da condição de saída, implicar a pós-condição. Testes detectam erros, mas não provam correção geral. Correção e eficiência são questões distintas; O(n), O(n²) são ordens assintóticas, não tempos exatos. Em grafos, vértices são objetos/estados e arestas relações/transições; busca em largura encontra menor número de passos em grafo não ponderado, não necessariamente menor custo quando há pesos.

## Outros sistemas lógicos e limites de escopo

Lógica clássica proposicional usa V/F. Lógica modal acrescenta necessidade □ e possibilidade ◇ relativas a uma relação/modelo de acessibilidade; lógica temporal trata operadores sobre sequências de estados; epistêmica representa conhecimento/crença; deôntica, obrigação/permissão; multivalorada admite valores além de V/F; fuzzy modela graus de pertinência/verdade, que não são a mesma coisa que probabilidade; paraconsistente pode evitar explosão em presença de contradição, segundo regras específicas. Resultados dependem do sistema formal escolhido. Não afirmar que o resolvedor local calcula esses sistemas sem implementação e testes próprios.

## Protocolo de resposta e limites do Paulus

Roteiro recomendado: (1) repetir o que a pergunta pede; (2) listar fatos/dados, definições, hipóteses, premissas e domínio; (3) formalizar e mostrar legenda; (4) escolher método; (5) justificar cada passo relevante; (6) verificar casos-limite, contraexemplo e pressupostos; (7) distinguir resultado exato, aproximação, conjectura e indeterminação; (8) declarar o que falta. O parser de português é aproximado: frases diferentes podem virar letras distintas; ambiguidade de “ou”, negação, referência, quantificadores e causalidade deve ser resolvida antes do cálculo. O aparelho só deve alegar enumeração/prova nos fragmentos efetivamente implementados, dentro dos limites e testes documentados.
