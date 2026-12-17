---
id: programacao-observabilidade-erros
nome: Programação: registrar erros sem guardar dados pessoais
quando: registrar erros do app; log de erro no código; telemetria sem dado pessoal; monitorar erros; saber o que deu errado no app; console log esquecido
---
- Para melhorar é preciso saber o que falhou. Mas o Paulus não grava conversa: registre o TIPO do erro, o módulo, a versão, a hora e o tempo gasto; nunca o texto da pergunta, nome, CPF, NIS, telefone ou endereço.
- Registro local, no aparelho, que o Paulo pode ver e exportar, é compatível com a regra de privacidade. Enviar a um servidor externo exige decisão dele e aviso claro.
- Mensagem de erro útil diz: o que se tentava fazer, o que falhou e o que a pessoa pode fazer agora. "Erro" sozinho não ajuda ninguém.
- `catch` vazio esconde o problema: ao menos um comentário dizendo por que é seguro ignorar, ou registre o erro.
- Classifique: erro esperado (rede caiu: avisar e seguir), erro de uso (entrada inválida: orientar), erro de programa (bug: registrar com detalhe).
- `console.log` esquecido em `shared/` ou `worker/` é apontado pelo autoexame; use um registro único e deixe-o desligado por padrão.
- Todo erro de programa que aparecer vira um teste (veja bug vira teste).
