---
id: programacao-testes-avancados
nome: Programação: testes além do básico (propriedades, mutação, cobertura)
quando: teste de propriedades; teste de mutação; cobertura de testes; fuzz teste entradas aleatórias; testar com mock; teste de caracterização
---
- Teste de caracterização: antes de refatorar código sem teste, escreva testes que registram o que ele faz hoje (mesmo o estranho). Eles mostram o que não pode mudar sem querer.
- Teste de propriedades: em vez de um exemplo, afirme uma regra para muitas entradas geradas: "ordenar duas vezes dá o mesmo que ordenar uma", "dividir e juntar devolve o original", "o total das partes é igual ao total". Sem biblioteca: um laço com entradas geradas por uma semente fixa, para o teste ser repetível.
- Fuzz: jogue entradas estranhas (vazio, texto enorme, emoji, acento, `null`, número negativo) e confira que a função não quebra e devolve aviso claro.
- Teste de mutação (ideia): mude o código de propósito (troque `>` por `>=`, apague uma linha) e veja se algum teste falha; se nenhum falha, o teste não protege essa parte. Fazer à mão em pontos críticos já ajuda.
- Cobertura: mostra que a linha rodou, não que foi bem verificada. Cobertura alta com `assert` fraco engana. No projeto, o autoexame aponta módulos que nenhum teste alcança.
- Mock e dublê: troque rede, relógio e sorteio por versões falsas passadas como argumento; teste o comportamento, não a chamada interna.
- Teste lento ou que depende da ordem é teste que ninguém roda: mantenha rápido e independente.
