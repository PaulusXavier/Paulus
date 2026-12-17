# O Paulus lê o próprio código (v0.62.0)

> Uso individual, sem fins comerciais (veja USO-INDIVIDUAL.md).

O Paulus tem um **mapa do próprio repositório** para se entender e apontar o que melhorar. Ele **lê e sugere**; não altera código, não roda testes e não vê o que mudou depois do último build. Quem aplica a mudança é o Paulo, com o Claude.

## Peças
- `shared/mapa-codigo.mjs`: funções puras (sem IA, rede ou disco). `analisarModulo`, `montarMapa`, `lerModulosDoBuild`, `achadosDeSaude`, `buscarNoMapa`, `mapaComoTexto`, `compactarMapa`.
- `scripts/mapa-codigo.mjs`: lê `shared/`, `worker/`, `client/`, `console/`, `scripts/`, `tests/` e `sw.js`, gera `knowledge/mapa-codigo.json` (não vai para o Git) e imprime o autoexame.
- `worker/index.mjs` importa o JSON e o passa em `autoconhecimento.mapaCodigo`; `fichaComoTexto` (shared/autoconhecimento.mjs) o inclui no bloco `<voce>` quando a pergunta é sobre o código ("o que falta melhorar no seu código?", "onde fica o cálculo de rotas?").
- Habilidades `habilidades/programacao-*.md` (31 roteiros). Os 8 de base: autoexame, depurar erro, testes com node:test, revisão, refatoração, Cloudflare Workers, PWA/service worker, git. Os 23 de automelhoria (v0.93.0): ciclo, medir, perguntas-ouro, mudança pequena, prompt, busca, escrever habilidades, desempenho, registro de erros, segurança, bug vira teste, pedido para o Claude, prioridade e dívida, JavaScript, assíncrono e rede, compatibilidade de dados, aprender com o uso, versão e registro, acessibilidade, conferir a mudança, algoritmos, testes avançados e privacidade.
- Guia de apoio `knowledge/documentos/programacao-automelhoria-guia-apoio.md` (33 seções de até 700 caracteres): o conceito por trás dos roteiros. O Paulus sugere; o Paulo aplica, com o Claude.

## Comandos
- `npm run mapa`: gera o JSON e mostra o autoexame.
- `npm run mapa:verificar`: só o autoexame; sai com código 1 se houver "erro".
- `npm test` e `npm run build` já geram o mapa antes; o `[build]` do `wrangler.toml` também.

## O que o autoexame aponta
Cada achado tem **peso de 0 a 100** (quanto vale resolver primeiro; é julgamento, não medida), um tipo e um **pedido pronto** para colar no Claude. `achadosDeSaude(mapa)` devolve do maior peso ao menor; `proximosPassos(mapa, n)` numera os n primeiros.

| Tipo | O que mede | Peso |
|---|---|---|
| bundle | módulo de MODULOS que não existe, ou importado pelo navegador e ausente da lista (quebra `dist/paulus.v1.js`) | 100 (erro) |
| seguranca | `eval` / `new Function` | 80 |
| versao | versão diferente entre package.json, client/paulus.mjs e README | 60 |
| ciclo | ciclos de importação | 55+ |
| teste | módulos de shared/ e worker/ que nenhum teste alcança (importando ou citando o arquivo) | 50 |
| funcao | funções com mais de 120 linhas | 45 |
| duplicacao | blocos de 6+ linhas iguais em arquivos diferentes (fora de tests/) | 40 |
| grande | arquivos com mais de 900 linhas | 30-40 |
| erro-silencioso | `catch` vazio, sem comentário | 30 |
| orfao | módulo que ninguém importa, testa nem carrega | 30 |
| habilidades / log / acoplamento / ordem | gatilho repetido entre roteiros; `console.log` em shared/worker; 25+ imports; ordem em MODULOS | 20-25 |
| export-sem-uso, legibilidade, docs, pendencia | exports que ninguém cita; linhas com mais de 300 caracteres; módulo sem comentário de abertura ou README com número velho; TODO/FIXME | 10-20 |

## O que o autoexame NÃO vê
Lógica errada, regra de norma desatualizada, desempenho real, funções anônimas (só `function nome(`) e o que mudou depois do último build. Ele lê estrutura, tamanho, duplicação, testes e riscos no texto; para o resto é preciso rodar `npm test` e revisar.

Limites: ele vê imports, exports e o comentário de abertura, não o que cada função faz; teste que só lê o arquivo conta quando o nome do arquivo aparece no teste. Os achados do repositório atual podem ser conferidos com `npm run mapa`.
