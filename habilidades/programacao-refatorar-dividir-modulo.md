---
id: programacao-refatorar-dividir-modulo
nome: Programação: refatorar e dividir um arquivo grande
quando: refatorar código; dividir arquivo grande; dividir módulo; arquivo com muitas linhas; ciclo de importação; remover código duplicado
---
- Refatorar é mudar a forma sem mudar o comportamento: primeiro garanta testes que passam; sem teste, escreva um antes.
- Divisão de arquivo grande: agrupe as funções por assunto, mova cada grupo para um arquivo novo, e deixe o arquivo antigo reexportando (`export { a, b } from './novo.mjs'`) para ninguém quebrar. Rode os testes depois de CADA movimento.
- Neste projeto, o navegador usa um pacote único montado por `scripts/build.mjs`: todo módulo novo de `shared/` usado por ele precisa entrar na lista MODULOS, antes de quem o usa, e imports em UMA linha, com `export function/const`.
- Ciclo (A importa B e B importa A): ache o que cada um usa do outro e mova isso para um terceiro módulo que ninguém mais importa de volta.
- Duplicação: só junte trechos que mudam pelo mesmo motivo; dois trechos parecidos por acaso devem continuar separados.
- Um passo por vez, um commit por passo, mensagem dizendo o que moveu. `npm run mapa:verificar` confere ciclos e a lista MODULOS.
