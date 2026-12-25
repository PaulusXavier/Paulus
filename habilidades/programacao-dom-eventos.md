---
id: programacao-dom-eventos
nome: Programação: tela e eventos (DOM)
quando: dom javascript; botão não funciona; addeventlistener; manipular elemento da página; evento de clique
---
- Pegar elemento: `document.querySelector('#salvar')`. Se vier `null`, o id está errado ou o script rodou antes do HTML (use `defer` ou `type="module"`).
- Ouvir: `botao.addEventListener('click', salvar)`; passe a função, sem parênteses.
- Lista criada depois: um ouvinte no pai e `e.target.closest('[data-id]')`.
- Texto do usuário entra com `textContent`, não com `innerHTML`.
- Formulário: `e.preventDefault()` no `submit` para não recarregar.
- Botão sem efeito: veja o console, confira o seletor e ponha um `console.log` na primeira linha da função.
