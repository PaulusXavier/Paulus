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

∀x (P(x) → Q(x)) é "todo P é Q"; ∃x (P(x) ∧ Q(x)) é "algum P é Q". Negações: ¬∀x φ ≡ ∃x ¬φ e ¬∃x φ ≡ ∀x ¬φ. A ordem dos quantificadores muda o sentido: ∀x ∃y R(x,y) não implica ∃y ∀x R(x,y). Um contramodelo (domínio, interpretação dos predicados e das constantes) prova que um argumento é inválido. Não existe método que decida todos os casos; com predicados de um só argumento e sem igualdade basta examinar modelos com até 2^k elementos (k predicados).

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
