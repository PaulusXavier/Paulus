---
id: logica-formalizar-linguagem
nome: Passar frases do português para a lógica: "a menos que", "somente se", "nem...nem"
quando: a menos que lógica; somente se lógica; nem p nem q; condição necessária lógica; ou exclusivo; formalizar frase em lógica; traduzir para linguagem simbólica; se e somente se frase; negação de frase composta
texto: sim
---

## Como abordar

Troque as frases simples por letras (p, q, r), mantendo o sentido de cada uma, e só então ligue com os conectivos. Diga a legenda: "p: chove; q: a rua molha".

## Tradução dos conectivos do dia a dia

- "p **e** q", "p **mas** q", "p **embora** q": p ∧ q.
- "p **ou** q": em geral inclusivo (p ∨ q). Só use ⊕ quando o enunciado disser "ou um ou outro, mas não os dois".
- "**Se** p, **então** q" e "q **se** p": p → q. "p **somente se** q": p → q (e não o contrário). "p **se e somente se** q": p ↔ q.
- "p é condição **suficiente** para q": p → q. "p é condição **necessária** para q": q → p.
- "**A menos que** p, q": ¬p → q, equivalente a p ∨ q. "q **a não ser que** p": o mesmo.
- "**Nem** p **nem** q": ¬p ∧ ¬q (equivale a ¬(p ∨ q)). "Não é verdade que p e q": ¬(p ∧ q) = ¬p ∨ ¬q.
- "Todo A é B" e "algum A é B" pedem quantificadores: ∀x(A(x) → B(x)) e ∃x(A(x) ∧ B(x)).

## Cuidados

- Negue a frase inteira com De Morgan, não só uma parte: ¬(p ∨ q) = ¬p ∧ ¬q.
- A negação de "se p então q" é "p e não q".
- O "se" do dia a dia às vezes quer dizer "se e somente se"; pergunte quando mudar o resultado.
- Confira a tradução por tabela-verdade em um caso concreto.
