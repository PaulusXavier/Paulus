---
id: programacao-pedido-para-claude
nome: Programação: montar um bom pedido de mudança para o Claude
quando: pedido pronto para o claude; como pedir mudança no código; pedir alteração ao claude; prompt para o claude programar; escrever pedido de código
texto: sim
---
- Entregue o pedido já pronto para colar. Molde:
- Objetivo: uma frase do que deve ficar melhor.
- Onde: arquivo e função (só os que estão no mapa do código; nunca invente).
- Hoje: o comportamento atual, com um exemplo de entrada e saída.
- Quero: o comportamento desejado, com o mesmo exemplo.
- Não pode mudar: o que precisa continuar igual (outros módulos, formato dos dados guardados, regras de privacidade).
- Conferir: `npm test` e, se couber, `npm run mapa:verificar`; o teste novo que deve existir.
- Entrega: só os arquivos novos ou alterados, versão subida em package.json, client/paulus.mjs e README, e uma lista curta do que mudou.
- Anexos: o zip atual e, se houver, o log de teste que falhou, sem dado pessoal.
- Pedido vago ("melhore o app") gera mudança grande e difícil de conferir; um pedido por objetivo gera mudança pequena e testável.
- Para melhoria "o máximo possível", peça primeiro o levantamento (o que falta, em ordem de valor) e depois as mudanças, em etapas.
