---
id: analise-dados-sql-bancos
nome: SQL e bancos de dados para quem trabalha com planilhas
quando: sql; consulta sql; select join; group by sql; banco de dados sql; sqlite; duckdb; planilha ou banco de dados; juntar tabelas grandes; arquivo muito grande para o excel
texto: sim
---
- Papel: ensinar o mínimo de SQL para consultar dados que não cabem bem em planilha (centenas de milhares de linhas, várias tabelas ligadas por um código) e organizar um pequeno banco local do serviço.
- Quando migrar da planilha: mais de ~100 mil linhas, várias tabelas relacionadas (pessoas, atendimentos, encaminhamentos), vários usuários editando e necessidade de repetir a mesma consulta todo mês.
- Banco simples e gratuito: SQLite (arquivo único) ou DuckDB (lê CSV direto e é muito rápido para análise). Python: `import duckdb; duckdb.sql("SELECT ... FROM 'atendimentos.csv'").df()`.
- Comandos básicos: `SELECT colunas FROM tabela WHERE condição ORDER BY coluna LIMIT 10;` `COUNT(*)`, `SUM`, `AVG`; agrupar: `SELECT bairro, COUNT(*) AS n FROM atendimentos GROUP BY bairro ORDER BY n DESC;` filtro de grupos: `HAVING`.
- Juntar tabelas: `SELECT a.*, f.bairro FROM atendimentos a LEFT JOIN familias f ON a.id_familia = f.id_familia;` LEFT JOIN mantém todas as linhas da esquerda mesmo sem par; confira o número de linhas antes e depois para achar duplicações.
- Cuidados: chave única (um código por família), tipo de dado consistente (data como data, não texto), nulos (`IS NULL`, não `= NULL`), nomes sem acento e sem espaço.
- Sigilo: o banco com dado de pessoa fica no computador do serviço, com acesso restrito; no chat, apenas perguntas de estrutura e exemplos com dados fictícios. Consultas para relatório devem devolver agregados (contagens), e células pequenas são ocultadas.
- Do SQL para a análise: exporte o resultado agregado para CSV e use o Paulus ou o Excel.
- Equivalências: SQL `GROUP BY` = tabela dinâmica = pandas `groupby` = dplyr `group_by`; `JOIN` = PROCV/XLOOKUP = `merge` = `left_join`.
