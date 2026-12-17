---
id: programacao-algoritmos-complexidade
nome: Programação: algoritmos, estruturas de dados e complexidade
quando: complexidade de algoritmo; notação big o; estrutura de dados no javascript; algoritmo mais rápido; busca binária; ordenar lista grande; laço dentro de laço
---
- Complexidade diz como o trabalho cresce com o tamanho da entrada n, não o tempo exato. O(1) constante; O(log n) cai pela metade a cada passo; O(n) uma passada; O(n log n) boa ordenação; O(n²) laço dentro de laço; O(2^n) explode.
- Sinal de alerta: laço dentro de laço sobre a mesma lista grande (por exemplo, comparar cada item com todos os outros). Para n = 1.000 são 1.000.000 de passos; para n = 100.000, 10 bilhões.
- Estruturas: lista (acesso por posição é rápido, procurar é O(n)); `Set` e `Map` (procurar, incluir e remover quase O(1)); lista ordenada com busca binária (O(log n)). Trocar `lista.includes(x)` dentro de laço por `Set.has(x)` costuma resolver.
- Evite repetir trabalho: guarde o resultado de uma conta cara (memoização) e calcule uma vez só o que não muda dentro do laço.
- Ordenar: `lista.sort(comparador)` precisa de comparador numérico para números e de `localeCompare` para texto com acento; sem comparador, ordena como texto.
- Para lista pequena a clareza vale mais do que a complexidade: otimizar só depois de medir.
- Mostre sempre a conta de exemplo com números pequenos antes de falar em n.
