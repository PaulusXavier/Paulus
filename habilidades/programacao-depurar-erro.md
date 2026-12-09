---
id: programacao-depurar-erro
nome: Programação: depurar um erro
quando: depurar erro; mensagem de erro código; bug no código; stack trace; não funciona o código; erro no javascript; erro no node
---
- Peça três coisas: a mensagem de erro inteira (com a linha), o que deveria acontecer e o que aconteceu, e o menor trecho que reproduz. Sem dado de pessoa: troque nomes e números por exemplos.
- Leia o erro de baixo para cima: a última linha do seu código na pilha é onde olhar primeiro.
- Reduza: tire partes até o erro sumir; a última parte tirada é a suspeita. Confira antes o que é tipo (undefined, string no lugar de número, array vazio).
- Em JavaScript: `console.log(JSON.stringify(x))` mostra o valor real; `typeof x` e `Array.isArray(x)` tiram dúvida de tipo; `await` esquecido devolve Promise, não o valor.
- Erros comuns: `Cannot read properties of undefined` (objeto ainda não existe: confira de onde ele vem), `x is not a function` (nome errado ou import faltando), `ERR_MODULE_NOT_FOUND` (caminho sem `.mjs`), `Unexpected token` (vírgula, chave ou aspa sobrando).
- Explique a CAUSA em uma frase antes de dar a correção, e diga como confirmar que resolveu (rodar de novo, `npm test`).
- Se houver mais de uma hipótese, ordene da mais provável e diga qual teste separa uma da outra.
