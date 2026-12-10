---
id: logica-pensamento-computacional
nome: Pensamento algorítmico, busca e verificação de soluções
quando: algoritmo; pseudocódigo; fluxograma; como organizar uma busca; busca exaustiva; backtracking; invariantes; estrutura de dados; algoritmo de resolução
texto: sim
---

- Algoritmo é procedimento finito e preciso que transforma entradas em saídas sob passos definidos. Declare entrada, saída, pré-condições, pós-condições e o que conta como solução.
- Decomponha: dados → representação → subproblemas → plano → execução → verificação. Lista guarda sequência; conjunto elimina duplicatas; fila explora por níveis; pilha permite retorno; grafo representa relações/rotas.
- Pseudocódigo deve ser inequívoco: atribuições, condições (se/senão), repetições (para/enquanto), funções e critério de parada. Verifique que todo laço termina e que cada caso está coberto.
- Busca exaustiva enumera o universo finito inteiro; justifique que a enumeração não omite nem repete estados relevantes. Um resultado por busca parcial não autoriza conclusão de inexistência ou unicidade.
- Backtracking constrói candidato passo a passo, rejeita prefixos que já violam restrições e retorna à decisão anterior. A poda é correta apenas se qualquer extensão daquele prefixo continuar impossível.
- Invariante: propriedade que deve valer antes/depois de cada iteração. Para provar correção de laço, mostre inicialização, preservação e que ao terminar o invariante junto da condição de saída implica a pós-condição.
- Teste casos pequenos, limites, vazios, duplicados e inválidos. Testes acham bugs, não provam correção geral.
- Distinguir correção de eficiência. Para uma lista de n itens, uma comparação simples pode custar O(n); comparar todos os pares pode custar O(n²). Use notação como estimativa assintótica, sem confundir com tempo exato de execução.
- Em grafo não ponderado, busca em largura minimiza quantidade de arestas; pesos/custos exigem outro método. Em enigmas, registre restrições e hipóteses; verifique toda regra e declare se a busca não foi exaustiva.
- Heurística orienta tentativa, não garante completude. Paulus resolve apenas padrões programados: não alegue ter executado busca, lido arquivo ou verificado unicidade sem fazê-lo.
