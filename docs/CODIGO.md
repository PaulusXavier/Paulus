# O Paulus lê o próprio código (v0.62.0)

> Uso individual, sem fins comerciais (veja USO-INDIVIDUAL.md).

O Paulus tem um **mapa do próprio repositório** para se entender e apontar o que melhorar. Ele **lê e sugere**; não altera código, não roda testes e não vê o que mudou depois do último build. Quem aplica a mudança é o Paulo, com o Claude.

## Peças
- `shared/mapa-codigo.mjs`: funções puras (sem IA, rede ou disco). `analisarModulo`, `montarMapa`, `lerModulosDoBuild`, `achadosDeSaude`, `buscarNoMapa`, `mapaComoTexto`, `compactarMapa`.
- `scripts/mapa-codigo.mjs`: lê `shared/`, `worker/`, `client/`, `console/`, `scripts/`, `tests/` e `sw.js`, gera `knowledge/mapa-codigo.json` (não vai para o Git) e imprime o autoexame.
- `worker/index.mjs` importa o JSON e o passa em `autoconhecimento.mapaCodigo`; `fichaComoTexto` (shared/autoconhecimento.mjs) o inclui no bloco `<voce>` quando a pergunta é sobre o código ("o que falta melhorar no seu código?", "onde fica o cálculo de rotas?").
- Habilidades `habilidades/programacao-*.md` (8 roteiros): autoexame, depurar erro, testes com node:test, revisão, refatoração, Cloudflare Workers, PWA/service worker, git.

## Comandos
- `npm run mapa`: gera o JSON e mostra o autoexame.
- `npm run mapa:verificar`: só o autoexame; sai com código 1 se houver "erro".
- `npm test` e `npm run build` já geram o mapa antes; o `[build]` do `wrangler.toml` também.

## O que o autoexame aponta
- **erro**: módulo da lista MODULOS (scripts/build.mjs) que não existe, ou módulo que o navegador importa mas falta na lista (o `dist/paulus.v1.js` quebraria).
- **aviso**: módulo antes de quem importa na lista MODULOS; ciclos de importação; módulos órfãos; `shared/` e `worker/` sem teste direto nem indireto.
- **sugestão**: arquivos com mais de 900 linhas; marcações TODO/FIXME.

Limites: ele vê imports, exports e o comentário de abertura, não o que cada função faz; teste que só lê o arquivo conta quando o nome do arquivo aparece no teste.
