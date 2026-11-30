---
id: analise-dados-qualidade-reprodutibilidade
nome: Qualidade dos dados e análise reproduzível
quando: qualidade dos dados; dicionário de dados; análise reproduzível; reprodutibilidade; documentar a análise; registro das etapas; versionamento de planilhas; checagem de dados; auditoria de dados; consistência de dados; conferir antes de analisar
texto: sim
---
- Papel: garantir que o número que sai no relatório é confiável e que outra pessoa (ou você, em seis meses) consegue refazê-lo.
- Dimensões da qualidade: completude (quanto falta), validade (valor dentro do permitido: idade entre 0 e 120, datas coerentes), consistência (mesma pessoa com o mesmo dado em tabelas diferentes; data de nascimento antes da data do atendimento), unicidade (duplicados), atualidade (ano do dado) e precisão.
- Rotina de checagem antes de analisar: contar linhas e colunas; conferir tipos; tabelas de frequência de cada variável categórica (variações "Bv", "Boa Vista", "boa vista"); mínimo e máximo das numéricas; duplicados por chave; ausentes por variável; reconciliar totais com um número conhecido (total do RMA, total do mês).
- Dicionário de dados: uma tabela com nome da variável, descrição, tipo, valores possíveis, código de ausente, unidade, fonte e data. É a primeira coisa que o próximo analista vai procurar.
- Dados brutos intocáveis: nunca edite a planilha original; salve cópia e faça as limpezas por script ou por passos registrados, numa aba "Registro". Nome de arquivo com data (`atendimentos_2026-11.csv`), não "final2".
- Reprodutibilidade: um script (Python/R) que parte do dado bruto e gera as tabelas e gráficos do relatório, com a semente fixada em sorteios, versões dos pacotes anotadas e comentários sobre as decisões (por que removeu 3 casos). Notebooks Jupyter ou Quarto/R Markdown juntam código, resultado e texto.
- Versionamento: Git para código; para planilhas, pastas datadas e quem alterou o quê.
- Relatório: diga a fonte, o período, o filtro, a definição dos indicadores e as exclusões. O limite do dado faz parte do resultado.
- Segundo par de olhos: peça a uma colega que refaça uma conta ou confira um total antes de divulgar.
