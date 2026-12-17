---
id: programacao-compatibilidade-dados
nome: Programação: mudar o código sem quebrar dados já guardados
quando: dados guardados no localstorage; formato antigo dos dados; migrar dados guardados; versão do formato de dados; esquema do firebase mudou; perdi as notas depois da atualização
---
- O que a pessoa já guardou (notas, agenda, rotas salvas, preferências) não pode se perder quando o código muda. Pense nisso antes de renomear ou remover qualquer campo.
- Regras: ao ler, aceite o formato antigo e preencha o que falta com valor padrão; guarde um número de versão do formato junto dos dados; só escreva no formato novo depois de migrar com sucesso.
- Migração em passos pequenos: da versão 1 para a 2, da 2 para a 3, cada uma com teste usando um exemplo real (sem dado pessoal) do formato antigo.
- Nunca apague o dado antigo antes de confirmar o novo; se a migração falhar, mantenha o antigo e avise.
- `localStorage` e armazenamento do navegador podem ser limpos pelo aparelho: o que não pode ser perdido precisa de cópia exportável (arquivo) ou de sincronização.
- Firebase: mudar a estrutura do banco afeta todos os aparelhos ao mesmo tempo, inclusive os que ainda têm o app antigo em cache; escreva de forma compatível por um tempo.
- Teste: carregue um dado no formato antigo e confira que o app abre e que nada sumiu.
