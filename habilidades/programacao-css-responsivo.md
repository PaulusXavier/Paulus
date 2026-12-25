---
id: programacao-css-responsivo
nome: Programação: CSS para celular e computador
quando: css responsivo; flexbox; css grid; tela quebrada no celular; modo escuro css
---
- Comece pela tela pequena e amplie com `@media (min-width: 700px)`.
- Uma direção: `display:flex; gap:8px; flex-wrap:wrap`. Grade: `grid-template-columns: repeat(auto-fit, minmax(220px, 1fr))`.
- `*{box-sizing:border-box}` e `img{max-width:100%}`.
- Rolagem de lado: procure largura fixa; tabela vai em um bloco com `overflow-x:auto`; em item flex, `min-width:0`.
- Cores em variáveis (`--fundo`) e troca em `@media (prefers-color-scheme: dark)`.
- Estilo ignorado: no inspetor, veja qual regra venceu (especificidade e ordem).
