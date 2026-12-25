---
id: programacao-armazenamento-navegador
nome: Programação: guardar dados no navegador
quando: localstorage; indexeddb; guardar dados no navegador; dados somem ao fechar o app; funcionar offline com dados
---
- `localStorage`: pouco dado, só texto; `JSON.stringify` para gravar, `JSON.parse` para ler, ambos com `try`.
- `IndexedDB`: muito dado, arquivos e listas grandes; é assíncrono.
- Cache do service worker: arquivos do app, não dados de uso.
- O navegador pode apagar os dados (limpeza, pouco espaço): tenha exportação e cópia.
- Grave um número de versão junto e converta o formato antigo ao abrir.
- Não guarde senha nem dado de família sem necessidade.
