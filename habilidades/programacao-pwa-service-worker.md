---
id: programacao-pwa-service-worker
nome: Programação: PWA e service worker
quando: service worker; pwa offline; cache do navegador não atualiza; manifest webmanifest; instalar app no celular código
---
- PWA = página + `manifest.webmanifest` (nome, ícones, `start_url`) + service worker que guarda arquivos em cache para abrir sem internet.
- Estratégias: cache primeiro para arquivos que quase não mudam (ícones, bibliotecas); rede primeiro com cache de reserva para o que muda (páginas, JSON de dados).
- Atualização: o navegador só troca o service worker se o arquivo `sw.js` mudar byte a byte; por isso o nome do cache leva uma versão (neste projeto o build troca a linha `var V = '...'`). Cache velho se apaga no evento `activate`.
- Aparelho preso na versão antiga: feche todas as abas do app, ou em DevTools > Application > Service Workers use "Update" e "Unregister"; depois recarregue com Ctrl+Shift+R.
- Só funciona em HTTPS (ou localhost). Armazenamento (localStorage, IndexedDB) é por origem e pode ser limpo pelo navegador: não guarde ali o que não pode ser perdido.
- Teste em modo avião antes de dizer que funciona offline.
