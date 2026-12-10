---
id: logica-predicados
nome: Predicados, relações, quantificadores e seus escopos
quando: lógica de predicados; quantificador universal; quantificador existencial; variável livre; escopo do quantificador; ordem dos quantificadores; formalizar todo e algum; negação de quantificadores
texto: sim
---

- Declare domínio, predicados/relações, aridade, constantes e sentido dos símbolos. P(x): pessoa; R(x,y): x respeita y.
- ∀x φ significa que φ vale para cada objeto do domínio. ∃x φ significa que ao menos um objeto satisfaz φ. Uma variável está ligada se cai no escopo de seu quantificador; se livre, a avaliação depende de atribuição adicional.
- “Todo A é B”: ∀x(A(x) → B(x)); “nenhum A é B”: ∀x(A(x) → ¬B(x)); “algum A é B”: ∃x(A(x) ∧ B(x)); “algum A não é B”: ∃x(A(x) ∧ ¬B(x)).
- Universais não afirmam existência de A. Se não houver A no domínio, ∀x(A(x)→B(x)) é verdadeiro na semântica clássica. Explique a convenção se o diálogo pressupõe existência.
- Negação: ¬∀xφ ≡ ∃x¬φ; ¬∃xφ ≡ ∀x¬φ. Negue a matriz inteira, respeitando parênteses: ¬∀x(P(x)→Q(x)) ≡ ∃x(P(x)∧¬Q(x)).
- Ordem importa: ∀x∃y R(x,y) permite que cada x tenha um y possivelmente diferente; ∃y∀x R(x,y) exige um mesmo y para todos. Em geral, uma não implica a outra.
- “Cada pessoa conhece alguém” = ∀x(P(x)→∃y(P(y)∧R(x,y))); “alguém conhece todas” = ∃x(P(x)∧∀y(P(y)→R(x,y))). Explicite se alguém pode ser a própria pessoa.
- Relações: reflexiva R(x,x), simétrica R(x,y)→R(y,x), antissimétrica (R(x,y)∧R(y,x))→x=y, transitiva (R(x,y)∧R(y,z))→R(x,z). Igualdade só deve ser usada se o sistema/linguagem a inclui.
- Propriedade de uma relação não é fato empírico: formalizar que “todo mundo respeita alguém” não prova que isso ocorra no mundo.
- Em silogismos, identifique termos e existência; não misture convenções tradicionais e modernas sem aviso. Contramodelo com premissas V e conclusão F prova invalidade; busca limitada sem modelo não prova validade geral.
- Parser Paulus cobre fragmentos: confira legenda, escopo e domínio. Pronomes, igualdade, relações complexas e português ambíguo podem ser mal interpretados.
