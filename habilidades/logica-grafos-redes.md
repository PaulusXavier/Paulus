---
id: logica-grafos-redes
nome: Grafos, graus e caminho de Euler (pontes, apertos de mão, amizades)
quando: teoria dos grafos; grafo conexo; vértices e arestas; grau do vértice; caminho de euler; pontes de königsberg; lema do aperto de mãos; cada pessoa tem amigos; desenhar sem levantar o lápis
texto: sim
---

## Como abordar

Troque o problema por um grafo: pessoas, cidades ou regiões viram **vértices**; amizades, estradas ou pontes viram **arestas**. O **grau** de um vértice é o número de arestas que chegam a ele.

## Resultados que resolvem a maioria

- **Lema do aperto de mãos:** a soma dos graus é o dobro do número de arestas, portanto **sempre par**. Logo, o número de vértices de grau ímpar é par. "7 pessoas, cada uma com 3 amigos" dá soma 21: impossível.
- Cada vértice só liga aos outros: o grau máximo é N − 1 (grafo simples).
- **Euler** (grafo conexo): dá para percorrer todas as arestas **sem repetir** se há 0 vértices de grau ímpar (e volta ao começo) ou exatamente 2 (começa num, termina no outro). Com 4 ou mais ímpares, não. É por isso que as pontes de Königsberg (graus 5, 3, 3, 3) não têm passeio.
- "Desenhar sem levantar o lápis" é o mesmo problema.
- Árvore com N vértices tem N − 1 arestas. Grafo completo com N vértices tem N(N − 1)/2.

## Cuidado

Euler pressupõe grafo conexo; se há partes soltas, trate cada parte. Mostre sempre a soma dos graus, a contagem de ímpares e a conclusão. O aparelho faz isso (`shared/logica-estrategia.mjs`).
