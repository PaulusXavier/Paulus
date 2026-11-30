---
id: analise-dados-redes-sociais
nome: Análise de redes: pessoas, famílias e serviços
quando: análise de redes; análise de rede social; sociograma; ecomapa análise de rede; centralidade; densidade da rede; análise da rede de serviços; grafo; nós e arestas
texto: sim
---
- Papel: usar redes para enxergar vínculos (quem se relaciona com quem), não só atributos. Serve para rede de apoio da família, rede de serviços de um território, articulação intersetorial e fluxos de encaminhamento.
- Elementos: nós (pessoas, serviços), arestas (relações: encaminha, conhece, apoia), direção (quem encaminha a quem), peso (frequência). Dados em lista de arestas: origem, destino, peso.
- Medidas: grau (nº de ligações), densidade (proporção das ligações possíveis que existem), centralidade de intermediação (quem faz ponte entre grupos), proximidade, componentes (ilhas desconectadas), reciprocidade e coesão.
- Leitura: um serviço com muitas ligações é referência, mas também gargalo; quem faz ponte, se sai, desconecta a rede; nós isolados são pessoas ou serviços sem articulação. Rede de uma família: apoio emocional, material e informacional costumam estar em pessoas diferentes.
- Ecomapa e genograma são redes qualitativas do atendimento: registre símbolo, tipo de vínculo (forte, frágil, conflituoso) e data. A análise formal só entra com dados sistemáticos.
- Cuidados: a rede observada depende de quem foi perguntado e de como; relações ausentes no dado não são ausentes na vida. Dados de pessoa e de vínculo são sensíveis (LGPD): agregue e anonimize em relatórios.
- Visualização: poucos nós por figura (< 50); posicione por afinidade (layout de força), cor por tipo de serviço, tamanho por centralidade.
- Python: `networkx` (`degree_centrality`, `betweenness_centrality`, `density`) e `pyvis`. R: `igraph`, `tidygraph` e `ggraph`. Ferramenta gratuita: Gephi.
- Entregue código com dados fictícios; os dados reais ficam no computador do serviço.
