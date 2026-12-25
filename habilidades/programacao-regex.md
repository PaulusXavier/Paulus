---
id: programacao-regex
nome: Programação: expressões regulares
quando: regex; expressão regular; extrair números de um texto; validar formato de data; procurar padrão no texto
---
- Peças: `\d` dígito, `\s` espaço, `.` qualquer, `+` um ou mais, `*` zero ou mais, `?` opcional, `{2}` duas vezes, `^` início, `$` fim.
- Data DD/MM/AAAA: `^(\d{2})/(\d{2})/(\d{4})$`; confira depois se a data existe.
- Todas as ocorrências: `texto.match(/\d+/g)`; trocar: `replace(/\s+/g, ' ')`.
- Texto do usuário dentro de regex precisa de escape.
- `\b` falha perto de letra acentuada: normalize o texto antes.
- Teste casos que devem e que não devem casar.
