---
id: programacao-javascript-boas-praticas
nome: Programação: boas práticas de JavaScript para código seguro de mudar
quando: boas práticas de javascript; código limpo javascript; função pura javascript; tratar null e undefined; módulo es import export; nomes de função
---
- Módulos ES: `import` e `export`, arquivo com um assunto e comentário de abertura. `const` por padrão; `let` só se muda; sem `var`.
- Função pura: mesma entrada, mesma saída, sem rede, disco, relógio ou sorteio. Passe data e dados como argumento. É a mais fácil de testar e de melhorar. A pasta `shared/` segue isso.
- Não mude o objeto recebido: devolva uma cópia (`{ ...obj }`, `[...lista]`, `structuredClone`).
- Trate o vazio: `null`, `undefined`, lista vazia, texto vazio, número zero e texto com acento. Use `===`.
- Texto e número: normalizar acento com `normalize('NFD')`; `Number()` e `parseFloat` devolvem `NaN` quando não entendem: confira com `Number.isFinite`.
- Datas: fuso horário muda o dia; use data em UTC ou texto AAAA-MM-DD e teste o limite do mês.
- Função curta com nome que diz o que faz; mais de uns 40 linhas ou três `if` aninhados pede divisão.
- Comentário explica o porquê, não o quê.
- Erro: `throw new Error('mensagem que ajuda')`, e `catch` que faz algo ou diz por que ignora.
