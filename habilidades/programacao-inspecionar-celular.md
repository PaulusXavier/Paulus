---
id: programacao-inspecionar-celular
nome: Programação: ver o console no celular e tablet
quando: console no celular; inspecionar no android; depurar no tablet; devtools no celular; tela branca no celular
---
- Android com cabo: ative a depuração USB e abra `chrome://inspect` no Chrome do computador.
- Sem computador: registre `window.addEventListener('error', ...)` e `'unhandledrejection'` e mostre a mensagem na tela.
- Tela branca: em geral é erro de sintaxe, arquivo que não carregou ou cache antigo.
- Teste em aba anônima para separar cache de erro real.
- Anote aparelho, navegador, versão do app e o passo que causa a falha, sem dado pessoal.
