---
id: programacao-json-csv
nome: Programação: ler e gravar JSON e CSV
quando: json parse erro; ler csv no javascript; unexpected token json; exportar csv; csv com acento quebrado
---
- JSON usa aspas duplas e não aceita vírgula sobrando nem comentário.
- `Unexpected token <`: veio uma página HTML (endereço errado ou erro 404) no lugar do JSON; confira `resposta.ok`.
- CSV brasileiro costuma usar `;` e vírgula decimal.
- Campo com separador, aspas ou quebra de linha vai entre aspas; aspas internas se duplicam. `split(',')` não basta.
- Acento quebrado: leia como UTF-8 ou `windows-1252`; para o Excel, grave UTF-8 com BOM.
- NIS e CPF são texto, para não perder zero à esquerda.
