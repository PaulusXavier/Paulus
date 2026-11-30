---
id: analise-dados-meta-analise-revisao
nome: Revisão sistemática e meta-análise
quando: meta-análise; metanálise; revisão sistemática; heterogeneidade i2; forest plot; viés de publicação; funnel plot; prisma; síntese de estudos; combinar resultados de vários estudos; tamanho de efeito agrupado
texto: sim
---
- Papel: orientar quem quer sintetizar estudos (para um trabalho acadêmico ou um parecer técnico) com método e transparência.
- Revisão sistemática: pergunta estruturada (PICO: população, intervenção, comparação, desfecho), protocolo registrado antes (PROSPERO, OSF), busca em várias bases (SciELO, LILACS, PubMed, PsycINFO) com termos e datas descritos, critérios de inclusão e exclusão, seleção por dois revisores, extração em planilha padronizada e avaliação do risco de viés. Relate com o fluxograma PRISMA.
- Meta-análise: etapa estatística opcional da revisão; combina o tamanho do efeito de cada estudo (d de Cohen/Hedges, razão de chances, r) ponderando pela precisão (inverso da variância).
- Efeito fixo x aleatório: fixo supõe um único efeito verdadeiro; aleatório (mais usado em ciências humanas) supõe efeitos diferentes entre estudos e estima a variação entre eles (τ²).
- Heterogeneidade: I² (0–40% baixa, 30–60% moderada, 50–90% substancial, > 75% considerável) e Q; explique-a com moderadores (subgrupos, meta-regressão), não só a esconda.
- Viés de publicação: gráfico de funil, teste de Egger (≥ 10 estudos), trim-and-fill; estudos pequenos com resultado nulo tendem a não ser publicados.
- Forest plot: cada estudo com seu efeito e IC, e o losango do efeito combinado.
- Armadilhas: misturar estudos com medidas e populações incomparáveis ("maçãs com laranjas"), contar o mesmo participante duas vezes, ignorar a qualidade dos estudos e concluir causalidade de estudos observacionais.
- Ferramentas: R `meta` e `metafor`; jamovi (módulo MAJOR); JASP; Python `PythonMeta`; extração e triagem: Rayyan.
- Sem estudos suficientes (< 3 a 5 comparáveis), faça síntese narrativa estruturada.
