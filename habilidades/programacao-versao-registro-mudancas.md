---
id: programacao-versao-registro-mudancas
nome: Programação: versão, registro de mudanças e mensagem de commit
quando: subir a versão; número de versão; versão desalinhada; registro de mudanças; changelog; mensagem de commit; versionamento semântico
---
- Padrão do projeto: versão `0.N.P`. Funcionalidade nova sobe o do meio (0.92.0 vira 0.93.0); só correção sobe o último (0.92.0 vira 0.92.1).
- A mesma versão precisa estar em `package.json`, `client/paulus.mjs` (campo `versao`) e no README ("Versão atual"). O autoexame acusa quando divergem e há teste que falha no CI.
- Junto com a versão, atualize os números do README que mudaram (testes, documentos da base, habilidades) e o texto em `docs/` da funcionalidade.
- Registro de mudanças: uma linha por mudança que a pessoa percebe, dizendo o que mudou e por quê, e uma linha para mudança que altera comportamento antigo.
- Mensagem de commit: verbo no presente, curta, com o motivo: "Adiciona régua ao mapa 3D para medir distâncias". Evite "ajustes" e "correções" sem dizer quais.
- Cache do navegador: o service worker leva a versão no nome do cache; sem subir a versão, o aparelho pode ficar com o arquivo antigo.
- Antes de entregar: `npm test` e `npm run mapa:verificar`.
