---
id: programacao-github-actions-pages
nome: Programação: publicar com GitHub Pages e Actions
quando: github actions falhou; github pages não atualiza; erro no workflow; deploy do app; publicar o site
---
- No log, abra o passo vermelho e leia a primeira mensagem de erro, não a última linha.
- Reproduza no computador o mesmo comando (`npm test`, `npm run build`).
- Passa em casa e falha lá: maiúsculas no nome do arquivo, arquivo não commitado, versão do Node ou fuso UTC.
- Site antigo depois do deploy: troque a versão do cache no `sw.js` e reabra o app.
- Caminho em Pages começa com o nome do repositório: prefira caminhos relativos.
- Segredos ficam em Settings, Secrets; nunca no arquivo do workflow.
