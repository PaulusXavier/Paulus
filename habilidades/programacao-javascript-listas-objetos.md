---
id: programacao-javascript-listas-objetos
nome: JavaScript: listas e objetos
quando: map filter reduce javascript; array em javascript; ordenar lista javascript; agrupar dados javascript; percorrer objeto javascript
---
- `lista.map(f)` transforma; `filter(f)` escolhe; `find(f)` acha o primeiro; `some`/`every` respondem sim ou não.
- `reduce` acumula: `v.reduce((s, x) => s + x, 0)`.
- `sort` altera a própria lista: use `[...v].sort((a, b) => a - b)`. Texto com acento: `a.localeCompare(b, 'pt-BR')`.
- Agrupar: `for (const x of v) (g[x.bairro] ??= []).push(x);`
- Objeto: `Object.keys`, `Object.values`, `Object.entries`. Sem repetidos: `[...new Set(v)]`. Busca rápida por chave: `Map`.
- `?.` evita erro em valor ausente; `??` dá o padrão só para `null` e `undefined` (mantém o zero).
