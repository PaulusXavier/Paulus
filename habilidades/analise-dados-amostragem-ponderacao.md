---
id: analise-dados-amostragem-ponderacao
nome: Amostragem: sorteio, ponderação e pesquisa com plano complexo
quando: amostragem; plano amostral; amostra estratificada; amostragem por conglomerados; ponderação amostral; peso amostral; efeito de desenho; amostra aleatória simples; sorteio de amostra; amostra por conveniência; bola de neve
texto: sim
---
- Papel: escolher como selecionar pessoas e como analisar. Quem entra na amostra decide o que se pode concluir.
- Probabilística (cada pessoa tem chance conhecida de entrar): aleatória simples (sorteio da lista), sistemática (a cada k-ésimo da lista), estratificada (sorteio dentro de grupos, como bairros ou faixas etárias, garantindo representação) e por conglomerados (sorteia setores ou equipamentos e depois pessoas; mais barata, menos precisa). Permite generalizar com margem de erro.
- Não probabilística: conveniência, intencional, cotas, bola de neve (cadeia de indicações, útil para populações de difícil acesso). Não permite margem de erro nem generalização estatística; descreva quem ficou de fora.
- Lista de sorteio: depende da cobertura do cadastro (CadÚnico, prontuários). Quem não está na lista nunca é sorteado.
- Não resposta: taxa de resposta baixa (< 60%) e diferente entre grupos enviesa. Registre quem recusou e por quê, insista e compare respondentes e não respondentes em variáveis conhecidas.
- Ponderação: se grupos foram sorteados com probabilidades diferentes ou responderam diferente, cada caso recebe um peso (inverso da probabilidade de seleção; pós-estratificação ajusta aos totais conhecidos do território). Sem peso, as estimativas ficam enviesadas.
- Plano complexo (estratos + conglomerados + pesos, como PNAD e Censo): os erros-padrão calculados como se fosse amostra simples ficam errados; use o plano no programa. R: pacote `survey` (`svydesign`, `svymean`), `srvyr`. Python: `statsmodels` (pesos simples) ou `samplics`.
- Efeito de desenho: multiplique o tamanho de amostra de conglomerados por 1,5 a 2.
- Pequenas populações: se a população é de 200 pessoas, a correção de população finita reduz bastante o n; se a população é pequena demais, faça censo (todos).
- Tamanho da amostra: no Paulus, "tamanho da amostra com margem de erro 5% e população 1200".
