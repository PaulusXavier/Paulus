---
id: programacao-escrever-habilidade-gatilhos
nome: Programação: escrever uma habilidade nova e acertar os gatilhos
quando: escrever habilidade nova; criar roteiro novo; gatilho de habilidade; habilidade não dispara; gatilho repetido entre roteiros; ensinar habilidade ao paulus
---
- Habilidade é um arquivo `habilidades/` com o id no nome, como `exemplo.md` (o nome do arquivo é o id) com `id`, `nome`, `quando` e linhas "- " com o roteiro. Teto de 2.200 caracteres: ele entra no prompt e gasta cota.
- Gatilho: todas as palavras do gatilho precisam aparecer na pergunta (formas como plural e conjugação são reduzidas à raiz). Separe gatilhos com ";".
- Bom gatilho tem de duas a quatro palavras específicas do assunto. Uma palavra solta comum ("melhorar", "erro") dispara em pergunta que não tem a ver; gatilho longo demais nunca dispara.
- Entram no máximo dois roteiros por pergunta, os de gatilho mais específico. Gatilho igual em dois roteiros disputa a vaga: o autoexame avisa ("gatilho repetido").
- Teste sempre dos dois lados: perguntas que devem chamar o roteiro e perguntas parecidas que não devem. Ponha no teste.
- Escreva o roteiro como ordens curtas para a IA: o que perguntar, o que responder, o que nunca fazer. Sem número de lei, telefone ou endereço dentro; sem dado pessoal; sem marcação tipo tag, que quebra o prompt.
- Depois de criar: `npm run build:habilidades`, `npm test`, e atualize a contagem no README.
