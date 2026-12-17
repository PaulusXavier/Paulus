---
id: programacao-medir-antes-melhorar
nome: Programação: medir antes de melhorar
quando: medir antes de melhorar; linha de base do código; como saber se melhorou; métrica de qualidade do código; indicador do código; antes e depois da mudança
---
- Melhoria sem número de antes é opinião. Primeiro anote a linha de base, depois mude, depois meça igual.
- Medidas baratas deste projeto: quantidade de testes e quantos passam (`npm test`); achados e pesos do autoexame (`npm run mapa`); linhas por arquivo e funções com mais de 120 linhas; módulos sem teste; gatilhos repetidos entre roteiros; taxa de acerto nas perguntas-ouro; tamanho do pacote do Worker; tamanho do prompt por tipo de pergunta (gasto de cota).
- Meça o que importa para o objetivo: se o objetivo é resposta melhor, meça acerto; se é app mais leve, meça tempo e memória; se é código mais fácil de mudar, meça tamanho, ciclos e testes.
- Cuidado com a medida que vira meta: arquivo "dividido" só para baixar a contagem de linhas, ou teste escrito só para cobrir linha, melhora o número e não o código (lei de Goodhart).
- Meça mais de uma vez quando houver variação (tempo, rede): use a mediana, não o melhor valor.
- Registre antes e depois na mensagem da mudança: "testes 2131 → 2150; achados do autoexame 7 → 5".
- Número que eu não tenho (tempo real no celular, uso real) eu não invento: peço que o Paulo meça e me diga.
