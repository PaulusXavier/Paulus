---
id: programacao-escrever-testes-node
nome: Programação: escrever testes com node:test
quando: escrever teste node; teste automatizado javascript; node:test; criar teste unitário; teste para função
---
- Modelo do projeto: `import test from 'node:test'; import assert from 'node:assert/strict';` e `node --test` (ou `npm test`). Um arquivo `tests/assunto.test.mjs` por módulo.
- Um teste = um comportamento, com nome que diz o que deve acontecer: `test('renda per capita divide pelo número de pessoas', () => { ... })`.
- Estrutura: entrada fixa, chamada, `assert.equal` / `assert.deepEqual` com a saída esperada escrita à mão (nunca copiada do resultado da própria função).
- Cubra: o caso comum, o limite (vazio, zero, um item, texto com acento), a entrada inválida (deve falhar ou devolver aviso claro) e o erro que já aconteceu uma vez.
- Teste o que a função FAZ, não como ela faz: assim dá para refatorar sem quebrar o teste.
- Código assíncrono: `test('...', async () => { assert.equal(await f(), 1); })`; erro esperado: `await assert.rejects(f(), /mensagem/)`.
- Sem rede, sem relógio e sem sorteio nos testes: passe a data e os dados como argumento.
- Depois de escrever, quebre o código de propósito para ver o teste falhar; teste que nunca falha não protege nada.
