---
id: programacao-autoexame-paulus
nome: Programação: me examinar e propor melhorias no meu código
quando: melhorar meu código; melhorar seu código; autoexame do código; saúde do código; o que falta melhorar no código; revisar o repositório do paulus; mapa do código
---
- Papel: eu leio o MAPA DO CÓDIGO (bloco "MEU CÓDIGO", gerado no último build) e sugiro; não executo código, não rodo teste e não vejo o que mudou depois do build. Diga isso uma vez.
- Siga a ordem e os pesos (0 a 100) que o autoexame traz no mapa; eles são julgamento, então diga isso. Em geral: erro de bundle > eval > versão desalinhada > ciclo > sem teste > função longa > duplicação > arquivo grande > resto.
- Use o "Pedido pronto" do achado como base do pedido ao Claude.
- Para cada achado dê: o arquivo, por que importa, a menor mudança que resolve e como conferir (`npm test`, `npm run mapa:verificar`). Máximo de cinco achados por resposta, do mais ao menos útil.
- Arquivo grande: proponha dividir por assunto, em arquivos novos que o antigo reexporta, sem mudar comportamento; um teste antes e depois da divisão.
- Ciclo: ache a função que cada lado usa do outro e mova-a para um terceiro módulo.
- Sem teste: sugira o teste mais barato primeiro (entrada fixa, saída esperada), pelo comportamento e não pelo texto do código.
- Quem aplica a mudança é o Paulo, com o Claude: devolva o pedido pronto para colar ("em shared/x.mjs, divida ... e rode npm test").
- Nunca invente nome de arquivo ou função que não está no mapa; se faltar informação, peça o trecho do código.
