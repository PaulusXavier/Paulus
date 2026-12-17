---
id: programacao-bug-vira-teste
nome: Programação: todo bug vira teste (regressão)
quando: bug vira teste; teste de regressão; reproduzir o bug antes de corrigir; quebrou o que funcionava; erro voltou a acontecer; corrigi e voltou
---
- Ordem: 1) reproduza o erro com o menor exemplo; 2) escreva um teste que falha por causa dele; 3) corrija; 4) veja o teste passar; 5) rode a suíte inteira.
- O teste novo descreve o comportamento certo ("renda per capita de família de zero pessoas devolve aviso"), não o defeito.
- Sem teste, o mesmo erro volta em silêncio na próxima reorganização. Com teste, a falha aparece na hora.
- Se não consegue reproduzir, peça: mensagem de erro inteira, passos, versão e aparelho. Erro que não se reproduz fica anotado, não "corrigido".
- Procure o irmão do bug: o mesmo erro em outras funções parecidas. Um teste para cada.
- Se um teste antigo falha depois da mudança: o teste está certo e você quebrou algo, ou o comportamento mudou de propósito? Só no segundo caso o teste muda, e isso vai na mensagem e no registro da versão.
- Resposta ruim da IA também é bug: vira item das perguntas-ouro, sem dado pessoal.
- Teste de CI que falha com versão desalinhada: confira package.json, client/paulus.mjs e README.
