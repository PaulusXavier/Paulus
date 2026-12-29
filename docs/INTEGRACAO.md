# Ligar o Paulus a um app

> **Uso individual, sem fins comerciais.** O Paulus é um projeto pessoal de Paulo Xavier e **só ele o usa**. Não é um serviço oferecido ao público nem vendido; o repositório é público apenas por conveniência de publicação. Veja [USO-INDIVIDUAL.md](../USO-INDIVIDUAL.md).

O módulo não tem tela. Ele devolve um **resultado** (`r.tipo`) e o app decide como mostrar, normalmente no painel do mascote que já existe.

## 1. Argo SUAS (já tem IA própria)
O Worker novo aceita o formato do Argo atual, então a primeira etapa é só trocar o endereço:

1. Publique o Worker do Paulus ([DEPLOY.md](DEPLOY.md)).
2. Em `js/app.js` do Argo, troque `ARGO_IA.url` pelo endereço do novo Worker.
3. Confirme que o endereço termina em `.workers.dev` (senão, acrescente ao `connect-src` do CSP no `index.html`).

Ganho imediato: o Argo passa a responder norma **com citação** (documento e artigo). O resto do Argo (diretório, glossário, socorro) continua como está.

**Feito (etapa 2):** o Argo carrega uma cópia de `paulus.v1.js` e de `conhecimento.json` (em `js/` e `assets/`, sem depender do GitHub Pages) e usa `Paulus.perguntar` só para a ida à IA. O diretório, o glossário, o socorro e a memória da conversa continuam no `ArgoCerebro`, que decide primeiro e só chama o Paulus para o que sobrou. A função `argoStreamIA` (em `js/app.js`) chama:

```js
Paulus.perguntar(texto, {
  semAcoes: true,            // "abrir/buscar" o Argo já tratou antes
  fichas: payload.contexto,  // fichas do diretório, escolhidas pelo Argo
  historico: payload.historico, // conversa do Argo (inclui respostas do diretório)
  sinal, onToken, onFontes
});
```
`semAcoes`, `fichas` e `historico` por chamada existem para apps que já têm o próprio cérebro. Se `paulus.v1.js` não carregar, o Argo volta ao transporte antigo do `ArgoCerebro`. Quando o Paulus muda: `npm run build` aqui e copie `dist/paulus.v1.js` e `dist/conhecimento-geral.json` (como `assets/conhecimento.json`) para o Argo. Não use o `conhecimento.json` inteiro em app de celular.

**Desde a v0.2.0:**
- O Argo repassa o `panorama` (totais reais do diretório por grupo) que o `ArgoCerebro` já montava. Sem ele, "quantos CAPS existem?" chegava à IA só com fichas soltas e ela contava errado. Qualquer app com diretório pode mandar `panorama: 'texto com os totais'` (até 3000 caracteres) em `perguntar`.
- `Paulus.consultarNormas(texto, { historico })` consulta **só** a base de normas, no aparelho, sem IA e sem rede. Devolve `{ tipo: 'norma', texto, fontes, avisos }` ou `null`. O Argo a usa quando não há IA (offline ou desligada) e nenhuma resposta pronta serve (`argoAskNormasOffline`, em `js/app.js`). Se devolver `null`, o app mostra a resposta de reserva de sempre.
- O motivo das falhas do Worker não se perde mais. Limite por minuto (HTTP 429) volta como `{ tipo: 'erro', limite: true, texto }` (a norma offline não resolve; é só esperar). Cota do dia esgotada (502) ainda entrega a norma da base, ou, se não houver, `sem_resposta` com `motivo`.

**Desde a v0.3.0 (interação com o mascote):**
- A IA termina respostas explicativas com `SUGESTÕES: a | b | c`. O Paulus tira esse rótulo do texto (inclusive durante o streaming, em `onToken`) e devolve `r.sugestoes` (até 3 perguntas curtas) para o app mostrar como botões.
- No Worker, o prompt agora define a persona (primeira pessoa, sem "Olá/Claro!", honesta quando o dado não consta) e o bloco do Argo diz que a IA aparece como o mascote.
- No Argo, o mascote usa isso para: botões de continuação, lista de fontes que abre e fecha, humor que acompanha o que foi dito ("não consta" → carinha de dúvida; telefone fora do diretório → preocupado), fases no cabeçalho ("procurando no diretório…", "consultando as normas…", "escrevendo…"), cabeça que inclina enquanto você digita e assente enquanto ele escreve, 👍 com coração e 👎 com opções de "explicar de outro jeito"/"mais curto", e "↻ Tentar de novo" quando a IA falha. Para outros apps: copie as mesmas ideias de `mountAssistant` em `argo-mascot.js`.
- Depois de mudar o prompt, publique o Worker de novo (`npm run deploy:worker`); sem isso a IA não envia as sugestões (o app continua funcionando, só sem os botões).

**Desde a v0.4.0 (a IA propõe ações como botões):**
- Quando o app informa o que sabe abrir ou fazer, a IA pode terminar a resposta com uma linha `AÇÕES NO APP: id1 | id2` (antes de `SUGESTÕES:`). O Paulus tira essa linha do texto (inclusive durante o streaming) e devolve `r.acoes`: até 2 itens `{ id, rotulo, confirmar, executar }`, só com ids que o app mandou. **A IA não executa nada**: o app mostra botões e quem toca é a pessoa.
- Duas formas de informar as ações: as registradas com `Paulus.registrarAcao({ id, titulo, rotulos, descricao?, executar, confirmar? })` ou, para apps com cérebro próprio (como o Argo, que usa `semAcoes: true`), a lista por chamada em `Paulus.perguntar(texto, { acoes: [{ id, rotulo, descricao?, confirmar?, executar? }] })`. Só id, nome e descrição vão ao Worker; `executar` fica no aparelho. Sem ações, nada muda (o prompt nem fala do assunto).
- No botão: `if (a.confirmar) pedirConfirmacao(a.executar); else a.executar();`. Ação que apaga ou altera dado deve ter `confirmar: true`, como sempre.
- O Worker repete a limpeza da lista (id `[a-z0-9_-]`, rótulo sem marcação, até 20 itens) e **não envia a lista em pergunta sobre suicídio**. A rotulagem é "AÇÕES NO APP:" (e não "Ações:") para não confundir com um título comum da resposta.
- Exemplo no Argo (`argoStreamIA`, em `js/app.js`): passar `acoes: [{ id: 'mapa', rotulo: 'Mapa de unidades', executar: () => argoAssistantGoTo('mapa') }, ...]` e desenhar `r.acoes` ao lado das sugestões no painel do mascote. **Publique o Worker de novo** (`npm run deploy:worker`) e copie o novo `dist/paulus.v1.js`.

**Desde a v0.5.0 (o Paulus aprende com o uso, só no aparelho):**
- Nada muda para quem não ligar os botões: a memória começa vazia e o Paulus se comporta como antes. Ela é **ligada por padrão** (`memoria: false` no `init` desliga). Fica no `localStorage` do navegador; **o Worker continua sem gravar nada**.
- **Estilo.** O app avisa quando a pessoa reage a uma resposta: `Paulus.avaliar(r, sinal)`, com `r` = o resultado de `perguntar()` (ele já traz `pergunta` e `docs`) e `sinal` = `'bom'` (👍), `'ruim'` (👎), `'mais_curto'`, `'mais_detalhe'`, `'outro_jeito'` (explicar de outro jeito) ou `'copiou'` (botão Copiar). Depois de uns dois sinais iguais o Paulus passa a responder curto/detalhado/com exemplos. O efeito esmaece sozinho (meia-vida de 60 dias).
  - Os apps que já têm 👍/👎 e "mais curto"/"explicar de outro jeito" (Argo, Anona) só precisam chamar `Paulus.avaliar` no mesmo clique. Para apps com cérebro próprio: `Paulus.avaliar({ pergunta, texto, fontes }, sinal)`.
- **Temas.** Os documentos que mais aparecem nas suas perguntas ganham um empurrãozinho (até 30%) na ordem da busca e orientam os exemplos. Só reordenam o que a busca já aceitaria.
- **Sugestões.** `Paulus.sugestoesPessoais(3)` devolve as perguntas que a pessoa repete (neste app) e as telas que mais abre, completadas com as sugestões padrão da pele. Use no lugar de `Paulus.skin().sugestoes`.
- **Apelidos de tela.** Quando `perguntar('abrir xyz')` não acha a tela, o resultado (`tipo: 'acao_desconhecida'`) traz `opcoesAcoes: [{ id, rotulo }]` e `aprender(id)`. Mostre as opções como botões ("era esta?") e chame `r.aprender(id)` no toque: da próxima vez "abrir xyz" já abre a tela certa (ações com `confirmar` continuam pedindo confirmação). Para contar o uso dos botões do próprio app: `Paulus.memoria.registrarUsoAcao(id)`.
- **Respostas aprovadas.** 👍 guarda a resposta (até 30, validade de 6 meses). Se a IA ou a internet falharem numa pergunta parecida, o Paulus mostra essa resposta **antes** do trecho de norma, no formato de sempre (`tipo: 'ia'`) com `deMemoria: true` e o aviso "Resposta que você aprovou em dd/mm/aaaa... confira a norma". Respostas vindas da memória não podem ser re-aprovadas (não renovam a validade).
- **Controle da pessoa** (recomendo uma tela "O que o Paulus aprendeu sobre mim"): `Paulus.memoria.resumo()` (`{ ativa, linhas:[texto em português], vazia }`), `.ligar(false|true)`, `.esquecer()` ou `.esquecer('estilo'|'temas'|'perguntas'|'apelidos'|'aprovadas'|'acoes')`, `.exportar()` / `.importar(json)` (cópia de segurança ou levar para outro aparelho).
- **Várias pessoas no mesmo navegador:** passe `perfil` no `init` (id opaco da conta, como um hash do uid; nunca e-mail nem nome). Sem `perfil`, a memória é do navegador. A memória é por **origem**: apps no mesmo domínio (ex.: `paulusxavier.github.io`) compartilham estilo e temas; sugestões, telas e respostas aprovadas ficam separadas por app.
- `Paulus.limpar()` ("Nova conversa"/trancar o app) **não** apaga a memória: é o que ela aprendeu, não a conversa. Em computador compartilhado, chame `Paulus.memoria.esquecer()` ao sair da conta (ou use `perfil`).
- **Worker:** o pedido ganhou o campo opcional `preferencias: { tamanho, exemplos, temas }`. O Worker só aceita `tamanho` de uma lista fechada e `temas` que sejam ids de documentos da própria base (o título vem da base). Em pergunta técnica sobre suicídio as preferências são ignoradas. **Publique o Worker de novo** (`npm run deploy:worker`) e copie o novo `dist/paulus.v1.js`; sem republicar, o app aprende e usa tudo no aparelho, só a IA não adapta o estilo.

**Desde a v0.7.0 (a IA lê o cartão inteiro da ficha e a base do app):**
- Antes, só o começo de cada ficha (120 a 240 caracteres) chegava à IA, e o Worker cortava o "Sobre" em 240. Agora o app escolhe os **trechos do cartão que combinam com a pergunta** (requisitos, documentos, valores, passo a passo) e manda em `fichas[].descricao`; o Worker aceita até 1800 caracteres por ficha, com teto de 9500 no conjunto (as últimas fichas perdem o excesso primeiro). `MAX_CORPO` subiu para 64000.
- Campo novo `baseApp: [{ titulo, texto, origem }]` (até 4) em `Paulus.perguntar(texto, { baseApp })`: verbetes conferidos do app (glossário, base do psicólogo), valores de referência e calendários. Vai para o prompt em `<base_do_app>`, com a base legal entre parênteses; é descartado em tema de suicídio. No Argo é montado por `ArgoCerebro.baseApp(texto)`.
- No Argo, quando a pergunta é de requisito/documento/valor/como solicitar de um serviço que o diretório identifica pelo nome, o mascote responde na hora com os trechos da ficha (`plan.kind === 'ficha'`), com "Aprofundar com a IA" a um toque.
- **Publique o Worker de novo** (`npm run deploy:worker`) e copie `dist/paulus.v1.js` para o Argo. Sem republicar, o Worker antigo continua cortando o "Sobre" em 240 caracteres e ignora `baseApp`.

**Desde a v0.11.0 (pedidos sobre a própria resposta, apps com cérebro próprio):** "continue", "tem certeza?" e "de onde tirou isso?" só funcionam com as palavras da pessoa e com a resposta anterior no `historico`. Um app que **reescreve a pergunta antes de chamar o Paulus** (o Argo faz isso com `ArgoCerebro.interpretar`) os transformaria em assunto novo e a IA repetiria a resposta. Por isso o Paulus expõe `Paulus.pedido.sobreResposta(texto, historico)` (devolve `'continuar' | 'contestacao' | 'porque' | ''`; o histórico aceita `papel: 'paulus'`, `'argo'` ou `'assistente'`). No app: (1) se devolver algo, **não reescreva** a pergunta e vá direto a `Paulus.perguntar`; (2) monte `fichas`, `panorama` e `baseApp` a partir da **pergunta anterior** (o pedido em si não tem assunto), mandando em `perguntar` a mensagem como a pessoa escreveu; (3) não deixe o pedido virar o "assunto" firmado da conversa. No Argo isso está em `pedidoSobre`/`seguimento`/`assuntoAnterior` (`js/argo-cerebro.js`) e é testado por `npm run test:seguimento`. Em computador compartilhado, "Apagar dados salvos neste dispositivo" do Argo agora também chama `Paulus.memoria.esquecer()`.

**Desde a v0.12.0 (rotas no Argo):** o Argo carrega a v0.12.0 e chama `Paulus.rota.responder` **antes** de qualquer outro caminho (`argoRotaAsk`, em `js/app.js`), com:
- `pontos`: as 11 unidades de CRAS/CREAS com coordenada conferida (`UNITS_CRAS_CREAS`) + os equipamentos do diretório que o mapa já localizou neste aparelho (cache de geocodificação). Coordenada **aproximada** fica de fora: pino errado vira rota errada. Só unidades públicas.
- `aparelho`: a posição só existe se a pessoa já ligou o "perto de mim" no app ("saindo daqui"). O Paulus nunca pede o GPS.
- `cidade: 'Boa Vista, RR'`.
O Argo só assume o pedido quando há **duas paradas ou mais** (ou recusa de endereço de residência); "como chegar ao CRAS X" com uma unidade só continua com o cartão do diretório (telefone, horário, botão de mapa). Em `argoAssistantAskHybrid`, o pedido de rota **não passa pela reescrita da pergunta** (a reescrita perderia paradas). O mascote mostra o texto, o botão "Abrir a rota no app de mapas" (abre com `noopener`) e o esquema em SVG num bloco que abre e fecha (lido como XML, sem script nem atributo de evento: `safeSvg` em `js/argo-mascot.js`). Teste: `npm run test:rota` no Argo.

**Ainda não feito:** `Paulus.registrarAcao`/`registrarBusca` no Argo (o `ArgoCerebro` já cobre abas e buscas).

## 1b. Umbrella (PAF/PAIF do CRAS)

**Feito.** O Umbrella carrega uma cópia local de `paulus.v1.js` e de `conhecimento.json` (pacote *geral*),
como o Argo. A ligação inteira está em `paulus-umbrella.js` (no Umbrella): o clique no mascote abre um painel
de conversa, e o `app.js` só tem dois ganchos (`paulusAbrir` no clique do mascote e `paulusEncerrar` ao sair da conta).

- **Sem dados de família.** O Umbrella guarda PAFs, mas a integração não lê `state.pafs`, anexos nem Firestore,
  não passa `fichas` e **não registra buscas sobre os PAFs** (de propósito: seria ligar o Paulus a dados de família).
- **Ações registradas** (mesmas funções dos botões do topo): `registros`, `prioridades`, `graficos`, `configuracoes` e
  `novo-paf` (com `confirmar: true`, porque `newPAF()` salva um PAF em branco na hora).
- **Pergunta com dado pessoal:** o Paulus bloqueia antes de qualquer rede e o painel oculta a mensagem na tela.
- **Fim de sessão** (sair, inatividade, conta desativada): `Paulus.limpar()` e o painel é removido.
- **CSP** (`index.html`): `connect-src` ganhou `https://*.workers.dev`. `script-src` não muda (cópia local).
- **Service worker** (`sw.js`): guarda `paulus.v1.js`, `paulus-umbrella.js` e `conhecimento.json` para uso offline.
- O texto de `worker/apps.mjs` para o Umbrella foi escrito a partir do README e do código do app; revise quando o app mudar
  (abas, seções do PAF, regras como o botão "Família desistiu"). **Depois de mudar, publique o Worker de novo.**
- **Já tem** 👍/👎/"Mais curto"/Copiar (`Paulus.avaliar`) e "↻ Tentar de novo".
- **v0.15 no Umbrella:** o painel passa `arquivos` (clipe 📎) para a edição de PDF no aparelho e trata `r.tipo === 'pdf'` (botões Baixar e
  "Editar este resultado") e `'rota'` (link `https` com `noopener`; o SVG vai numa `<img>` com `data:` URI, nunca em `innerHTML`). `cidade`
  é `Boa Vista, RR`; `pontos` vem de `PONTOS_UNIDADES` (vazio até alguém conferir coordenadas de unidades públicas: sem ele, a rota sai só
  com o link por nome e avisa que não estimou km nem tempo). O botão "O que aprendi" usa `Paulus.memoria.resumo/ligar/exportar/esquecer`.
  Os arquivos escolhidos ficam só em memória e são descartados em `encerrar()`. **Não** usa `Paulus.visitas` (ordem de visitas), que
  trabalha com endereço de família, nem `fichas`/`baseApp` com dado de PAF.
- A base local do Umbrella é o pacote *geral* mais os documentos que só existem lá (`scripts/mesclar-conhecimento.mjs` no Umbrella).

## 1c. Anona (condicionalidades do Bolsa Família)

**Feito.** Mesma estrutura do Umbrella: cópia local de `paulus.v1.js` e de `conhecimento.json` (pacote *geral*, `dist/conhecimento-geral.json` renomeado) e a ligação inteira em `paulus-anona.js` (no Anona).

- **Painel:** abre ao tocar no mascote, só com a conta logada (sem login o mascote segue dando dicas). `anona-mascot.js` ganhou `AnonaMascot.aoClicar(fn)`; se `fn` devolver `true`, a dica aleatória não aparece.
- **Sem dados de família.** O Anona guarda notas e planilhas, mas a integração não lê `notes`, planilhas, PDFs nem Firestore, não passa `fichas` e **não registra buscas** (de propósito). Pergunta com NIS, CPF, nome ou endereço é bloqueada antes de qualquer rede e a mensagem é ocultada na tela.
- **Ações registradas** (só rolam a página até o cartão; nada que altere dado): `calendario`, `nis`, `sicon`, `destaques`, `territorio`, `exportar`, `sacar`, `devolucao`, `participar`, `condicionalidades`, `cadunico`, `cronograma`, `recurso`, `motivos`. O app é uma página única; a ação procura o `<h2>` pelo título. Se mudar o título de um cartão, ajuste `registrarAcoes()` em `paulus-anona.js`.
- **Fim de sessão:** o `index.html` dispara o evento `anona:auth` em `runAuthUI`; ao sair da conta, `Paulus.limpar()` e o painel é removido.
- **Endereço do Worker:** constante `ENDPOINT` no topo de `paulus-anona.js` (o mesmo do Argo). Já aponta para `https://paulus-ia.paulo-ae18.workers.dev`; com a constante vazia, a IA fica desligada e só a base de normas offline responde.
- **Worker:** o `ALLOWED_ORIGINS` precisa conter o domínio do Anona (`https://paulusxavier.github.io` já serve, se o Anona estiver nele). O texto de `worker/apps.mjs` foi reescrito a partir do README e do código do Anona. **Publique o Worker de novo** (`npm run deploy:worker`).
- **Service worker** (`sw.js`, v23): guarda `paulus.v1.js`, `paulus-anona.js` e `conhecimento.json` para uso offline. O Anona não tem CSP, então nada a acrescentar.
- O painel tem Copiar, 👍/👎 (só no aparelho; 👎 oferece "explicar de outro jeito" e "mais curto") e "↻ Tentar de novo" quando a IA falha.

## 1d. Toth (Diário de Campo)

**Feito.** Mesma estrutura do Anona: cópia local de `paulus.v1.js` e de `conhecimento.json` (pacote *geral*, `dist/conhecimento-geral.json` renomeado) e a ligação inteira em `paulus-toth.js` (no Toth).

- **Painel:** abre ao tocar no mascote, só com a conta logada (sem login o mascote segue dando dicas). `toth-mascot.js` ganhou `TothMascot.aoClicar(fn)`; se `fn` devolver `true`, a dica aleatória não aparece.
- **Sem dados de caso.** O diário guarda relatos de atendimento, mas a integração não lê `registros`, o formulário, a busca, nem o Firestore, não passa `fichas` e **não registra buscas** (de propósito). Pergunta com nome, documento, telefone ou endereço é bloqueada antes de qualquer rede e a mensagem é ocultada na tela.
- **Ações registradas** (só navegação): as seis abas (`aba-todos`, `aba-atendimento`, `aba-visita`, `aba-visitatecnica`, `aba-grupo`, `aba-pendente`), `novo-registro` (só abre o formulário, não salva) e `exportar-json/csv/word/pdf` (com `confirmar: true`, porque baixam os relatos). Importar backup, excluir e sair **não** são ações do Paulus.
- **Fim de sessão:** o `app.js` dispara o evento `toth:auth` em `onAuthStateChanged` (e guarda `window.__tothLogado`); ao sair da conta, `Paulus.limpar()` e o painel é removido.
- **Endereço do Worker:** constante `ENDPOINT` no topo de `paulus-toth.js` (o mesmo do Argo e do Anona). O `ALLOWED_ORIGINS` já serve se o Toth estiver em `https://paulusxavier.github.io`.
- **Service worker** (`sw.js`, v32): guarda `paulus.v1.js`, `paulus-toth.js` e `conhecimento.json` para uso offline. O Toth não tem CSP, então nada a acrescentar.
- O painel tem Copiar, "Mais curto", sugestões, fontes que abrem e fecham, telefones de emergência em caso de crise e "↻ Tentar de novo" quando a IA falha. Falta 👍/👎 (o Anona tem).
- O texto de `worker/apps.mjs` para o Toth foi reescrito a partir do código do app. **Publique o Worker de novo** (`npm run deploy:worker`); sem isso a IA ainda usa o texto antigo (só o nome do app).
- Quando o Paulus mudar: `npm run build` aqui e copie `dist/paulus.v1.js` e `dist/conhecimento-geral.json` (como `conhecimento.json`) para o Toth.

## 1e. Grafia (bloco de notas)

**Feito.** Mesma estrutura do Toth: cópia local de `paulus.v1.js` e de `conhecimento.json` (pacote *geral*, `dist/conhecimento-geral.json` renomeado) e a ligação inteira em `paulus-grafia.js` (no Grafia).

- **Painel:** abre ao tocar no mascote do topo (caderninho), só com a conta logada. O painel usa o mesmo desenho do mascote do app (clonado do `<template id="mascot-template">`).
- **Sem dados de nota.** A integração não lê `allNotes`, o modal de nota, o campo de busca nem o Firestore, não passa `fichas` e **não registra buscas** (de propósito). Pergunta com nome, documento, telefone ou endereço é bloqueada antes de qualquer rede e a mensagem é ocultada na tela.
- **Ações registradas** (só navegação, nada salva ou apaga): `nova-nota` (clica em "+ Nova nota"; abre a nota em branco) e `buscar-notas` (foca o campo de busca).
- **Fim de sessão:** o `app.js` dispara o evento `grafia:auth` em `onAuthStateChanged` (e guarda `window.__grafiaLogado`); ao sair da conta, `Paulus.limpar()` e o painel é removido.
- **Endereço do Worker:** constante `ENDPOINT` no topo de `paulus-grafia.js` (o mesmo dos outros apps). O `ALLOWED_ORIGINS` já serve se o Grafia estiver em `https://paulusxavier.github.io`.
- **CSP** (`index.html`): `connect-src` ganhou `https://*.workers.dev`. `script-src` não muda (cópia local).
- **Estados do mascote:** o `<svg class="mascot">` tem `data-estado` (`repouso`, `pensando`, `escrevendo`, `atento`, `duvida`, `ouvindo`, `dormindo`), trocado por `estado()` em `paulus-grafia.js`. Mapeamento: fase "pensando…" → `pensando`; "escrevendo…" → `escrevendo`; `r.tipo` `crise`/`bloqueio` → `atento`; `sem_resposta`/`erro` → `duvida`; digitando no campo → `ouvindo`; sem internet → `dormindo`. As animações ficam em `style.css` e respeitam `prefers-reduced-motion`. O mascote só muda de aparência: não lê nota, título nem busca.
- **Service worker** (`service-worker.js`, v21): guarda `paulus.v1.js`, `paulus-grafia.js` e `conhecimento.json` para uso offline.
- O painel tem Copiar, "Mais curto", sugestões, fontes que abrem e fecham, telefones de emergência em caso de crise, Parar e "↻ Tentar de novo". Falta 👍/👎.
- O texto de `worker/apps.mjs` para o Grafia foi escrito a partir do código e do README do app. **Publique o Worker de novo** (`npm run deploy:worker`); sem isso o Worker rejeita `app: 'grafia'` (app desconhecido).
- Quando o Paulus mudar: `npm run build` aqui e copie `dist/paulus.v1.js` e `dist/conhecimento-geral.json` (como `conhecimento.json`) para o Grafia.

## 1f. Verbus (editor de texto)

**Feito.** O Verbus carrega uma cópia local de `dist/paulus.v1.js` (como `js/paulus.v1.js`) e de `conhecimento.json` (pacote *geral*). O Paulus é o copiloto do editor, com mascote próprio (`js/paulus-mascote.js`, uma folha com rosto e caneta) e painel (`js/paulus-verbus.js`): conversa, botões rápidos, comandos `/` e ações no editor (guias, ferramentas, documentos novos e modelos). "Aplicar ABNT" pede confirmação. O núcleo só é carregado quando o painel é aberto. O mascote muda de aparência pelos estados `data-estado` e mostra dicas fixas, sem ler o documento.

- **Usar o trecho selecionado.** Botão em Revisão > Paulus (`js/trecho.js` no Verbus): resume, corrige ou formaliza só o texto marcado. Três travas: só por botão, só o marcado (até 3000 caracteres) e bloqueio com nome ou número de documento. A janela marca o que muda e aplica só as palavras alteradas (preserva a formatação). Bairros de Boa Vista passam no filtro (os que são nome de gente, só depois de "bairro"). A regra fica em `shared/trecho.mjs`; `node scripts/gerar-trecho-verbus.mjs` gera `dist/trecho-regras.js` (copiar para `js/` do Verbus) e a rota `/trecho` confere de novo, sem histórico e sem serviço externo de reserva. Usa a sessão do console salva no mesmo navegador ("Manter conectado neste aparelho"). **Publique o Worker** (`npm run deploy:worker`). O filtro é por padrões: confira o texto antes de enviar.
- **Sem dados de documento.** O chat do Paulus **não lê** o texto, as tabelas nem os arquivos abertos no Verbus, não passa `fichas` e **não registra buscas**. Pergunta com nome, documento, telefone ou endereço é bloqueada antes de qualquer rede.
- **O que o Paulus sabe do app** vem só do texto de `worker/apps.mjs` (abas Arquivo, Página Inicial, Inserir, Layout, Referências ABNT, Correspondências, Revisão e Desenvolvedor). Se o Verbus ganhar ou perder recurso, ajuste esse texto e **publique o Worker de novo** (`npm run deploy:worker`).
- **Corretor:** o dicionário de português do Verbus também está no Paulus (`shared/ortografia.mjs`; `dist/ortografia.js`).
- **Endereço do Worker:** constante `ENDPOINT` no topo do arquivo de ligação (o mesmo dos outros apps). O `ALLOWED_ORIGINS` já serve se o Verbus estiver em `https://paulusxavier.github.io`.
- **Service worker:** guarda `paulus.v1.js`, o arquivo de ligação e `conhecimento.json` para uso offline.
- Quando o Paulus mudar: `npm run build` aqui e copie `dist/paulus.v1.js` e `dist/conhecimento-geral.json` (como `conhecimento.json`) para o Verbus.

## 1g. Revisar os textos dos apps (quando um app mudar)

O que o Paulus diz de cada app vem só de `worker/apps.mjs` (um bloco por app, mais a visão do conjunto em `ECOSSISTEMA`) e do mascote em `client/skins.mjs`. Nada disso se atualiza sozinho: se o app ganha ou perde um botão, o Paulus passa a explicar errado. Roteiro, por app:

1. **Abra o app publicado** (endereço da tabela) e percorra as abas e botões. Compare com a lista "O QUE O APP TEM" do bloco dele em `worker/apps.mjs`: o que sumiu sai, o que é novo entra, e rótulo de botão tem de ser **igual ao da tela**.
2. **Confira limites** que o texto cita (por exemplo, a Grafia: até 5 anexos por nota, 500 KB cada; o Toth: tipos de registro e status; o Verbus: formatos de exportação) e a regra de privacidade ("você NÃO tem acesso a...").
3. **Confira a linha do app em `ECOSSISTEMA`** (endereço, para que serve, "Indique para...") e a saudação do mascote em `client/skins.mjs`.
4. **Rode `npm test`** (o teste `tests/apps-textos.test.mjs` pega app sem mascote, sem linha no conjunto, sem a regra de privacidade ou sem seção neste documento) e **publique o Worker** (`npm run deploy:worker`).

| App | Endereço publicado | Onde mais conferir |
|---|---|---|
| Argo SUAS | paulusxavier.github.io/Projeto-Argo-SUAS | `habilidades/ferramentas-argo-*` (aba Ferramentas) |
| Umbrella | paulusxavier.github.io/Projeto-Umbrela-PAIF | `habilidades/paf-*` |
| Anona | paulusxavier.github.io/Anona | `habilidades/anona-*` (32 roteiros) e `anona-guia-apoio` |
| Toth | paulusxavier.github.io/Toth | tela chama-se "Caderno de Campo" |
| Grafia | paulusxavier.github.io/Grafia | |
| Verbus | paulusxavier.github.io/Verbus | ações e modelos em `js/paulus-verbus.js` |

**Estado da última revisão (20/12/2026):** os textos de Argo, Umbrella, Grafia e Verbus foram comparados com os zips enviados nesta data e atualizados em `worker/apps.mjs` (Argo: prazos e alertas, ferramentas, corretor e tarefas com o Paulus; Umbrella: histórico de evolução, anotações, atalhos, armazenamento e a diferença entre desistência e exclusão; Grafia: filtros, modelos, foto, corretor e compartilhar; Verbus: salvar no mesmo arquivo, modelos prontos, ofício e memorando, referências e modos de exibição). Anona e Toth não mudaram de forma que exigisse ajuste. **Falta publicar o Worker** (`npm run deploy:worker`). O `paulus-verbus.js` e o mascote do Verbus foram criados em 29/12/2026.

## 2. Outros apps

```html
<script src="https://SEU-USUARIO.github.io/paulus/paulus.v1.js"></script>
```
CSP: acrescente `https://SEU-USUARIO.github.io` ao `script-src` e o endereço do Worker e do `conhecimento.json` ao `connect-src`.

```js
Paulus.init({
  app: 'anona',                                   // mesmo identificador de worker/apps.mjs
  endpoint: 'https://paulus-ia.SEU-NOME.workers.dev',
  conhecimentoUrl: 'https://SEU-USUARIO.github.io/paulus/conhecimento.json'
  // fichas: só dados PÚBLICOS. Se o app não tem diretório público, omita.
});

// O que o Paulus pode fazer neste app (só existe o que você registrar)
Paulus.registrarAcao({ id: 'calendario', rotulos: ['calendário', 'calendario pbf'], executar: () => abrirAba('calendario') });
Paulus.registrarAcao({ id: 'limpar', rotulos: ['apagar notas'], confirmar: true, executar: () => apagarNotas() });
Paulus.registrarBusca({ id: 'ferramentas', rotulos: ['ferramenta'], buscar: q => ferramentas.filter(f => f.nome.toLowerCase().includes(q)).map(f => ({ titulo: f.nome })) });
```

### Comandos "/" e botões rápidos
Depois do `Paulus.init`, ligue à caixa de texto do app (os dois `div` são seus, vazios):
```js
Paulus.comandos.montar({ caixa: campoDeTexto, botoes: divBotoes, menu: divMenu, enviar: enviar });
```
Os comandos de cada app ficam em `client/comandos.mjs`. O visual vem do seu CSS, na classe `.paulus-cmd`.

## 3. Mostrar o resultado (com segurança)
```js
async function enviar(texto) {
  const bolha = novaBolhaDoPaulus();
  const r = await Paulus.perguntar(texto, {
    aba: abaAtual(),
    onToken: (pedaco, tudo) => { bolha.textContent = tudo; }   // textContent, nunca innerHTML
  });
  if (r.tipo !== 'ia') bolha.textContent = r.texto;
  if (r.tipo === 'crise') mostrarTelefones(r.telefones);          // [{numero, nome}]
  if (r.tipo === 'busca') mostrarLista(r.itens);
  if (r.tipo === 'acao' && r.pedeConfirmacao) pedirConfirmacao(() => r.confirmar());
  if (r.fontes && r.fontes.length) mostrarFontes(r.fontes);       // documento, norma, referencia
  (r.avisos || []).forEach(mostrarAviso);                          // "Resposta gerada por IA..."
}
```
Tipos de `r.tipo`: `ia`, `norma`, `busca`, `acao`, `acao_desconhecida`, `rota` (veja "Rotas" abaixo), `pdf` (veja "PDF" abaixo; `r.texto`, `r.arquivos`, `r.precisaArquivo`), `matematica` (sem IA, cota esgotada ou sem internet: equação, sistema, matriz, complexos, derivada, trigonometria resolvidos no aparelho com passos, ou o roteiro de fórmulas do assunto; `r.resolvida`, `r.parcial`, `r.texto`), `calculo` (conta feita no aparelho; `r.texto` é texto simples, `r.itens` traz `{ expressao, valor, texto }`; `perguntar(t, { semCalculo: true })` desliga), `crise`, `bloqueio`, `sem_resposta`, `erro`. Em `erro`, `r.limite === true` indica limite de perguntas (basta esperar); em `sem_resposta`, `r.motivo` traz o que o Worker informou, se informou.

Ao trancar o app ou tocar em "Nova conversa", chame `Paulus.limpar()`.

## PDF (v0.14.0)
O Paulus edita PDF **no aparelho, sem IA e sem enviar o arquivo a servidor**. O app só precisa deixar a pessoa anexar o arquivo e entregar os `File` ao Paulus:
```js
const r = await Paulus.perguntar('remover a página 2 e numerar as páginas', { arquivos: inputArquivos.files });   // File/Blob ou { nome, bytes }
if (r.tipo === 'pdf') {
  mostrar(r.texto);                                   // o que foi feito, ou o erro/limite em português
  r.arquivos.forEach(a => botaoBaixar(a.nome, () => Paulus.pdf.baixar(a)));   // a.bytes (Uint8Array), a.paginas, a.tamanho
  if (r.precisaArquivo) abrirSeletorDeArquivo();      // pediu edição mas não anexou nada
}
```
- **Publicar:** `npm run build` copia `vendor/pdf-lib.min.js` para `dist/pdf-lib.min.js`, ao lado do `paulus.v1.js`. O navegador baixa o pdf-lib **só no primeiro pedido de PDF** (de onde veio o `paulus.v1.js`; mude com `Paulus.init({ pdfLibUrl })`). Se o app tem CSP, libere esse script.
- **File moderno:** navegadores atuais dão a `File`/`Blob` um método `bytes()`; o Paulus só trata `.bytes` como dado quando **não** é função (senão lê com `arrayBuffer()`). Teste de regressão: `tests/pdf-file-bytes.test.mjs`.
- **Privacidade:** o pedido de PDF é tratado **antes** do filtro de dado pessoal (preencher uma ficha exige nome no texto) e nada dele vai ao Worker; no histórico entra só uma marca neutra, e `r.pergunta` vem vazio para a memória do aparelho não aprender o texto. Pergunta comum com dado pessoal continua bloqueada.
- **O que entende** (valores e textos sempre **entre aspas**): juntar; dividir (a cada N páginas, em N partes, na página N); extrair e remover (`2 e 5`, `3 a 6`, `última`, `pares`, `a partir da 4`); girar (direita, esquerda, 180); inverter, mover página, nova ordem; numerar (posição, modelo `Página {n} de {total}`, começando em N); marca d'água; escrever texto (`{data}`, posição, cor, tamanho, negrito); colocar imagem anexada (assinatura, carimbo); `listar os campos`, `preencher o campo "X" com "Y"`, `marcar "X"`, `travar o formulário`; título, autor, assunto; `salvar como "nome"`; informações do arquivo. Pedidos encadeiam ("remova a página 2 e numere as páginas").
- **Limites avisados ao usuário:** não altera texto existente, não remove senha nem faz assinatura digital (tarja real, compressão e OCR são da oficina `pdf-mais`; o OCR do PDF escaneado roda no aparelho com `vendor/tesseract`, até 30 páginas por pedido, e `Paulus.init({ ocrUrl })` muda a pasta dele); juntar, dividir e reordenar podem tirar a edição dos campos de formulário (preencher antes); texto novo usa a fonte Helvetica (alfabeto latino).
- `perguntar(t, { semPdf: true })` desliga. API direta: `Paulus.pdf.ler(texto, { temArquivo })`, `Paulus.pdf.responder(texto, arquivos)`, `Paulus.pdf.editar(operacoes, arquivos)`. Apps com cérebro próprio (Argo) podem chamar `Paulus.pdf.responder` antes do fluxo deles.

## Rotas (v0.12.0)
O Paulus traça rota **no aparelho, sem IA**: ordem das paradas, km e tempo estimados, link do mapa. Para isso o app só precisa dizer onde ficam as unidades:

```js
Paulus.init({
  app: 'argo', endpoint: '...',
  cidade: 'Boa Vista, RR',                       // opcional: entra na busca do mapa quando o link é feito só com nome
  pontos: () => unidades.map(u => ({ nome: u.nome, lat: u.lat, lng: u.lng, apelidos: ['CRAS Sul'] })),   // array ou função; só unidades PÚBLICAS
  aparelho: () => posicaoAtualOuNull()           // opcional: {lat, lng} (ou Promise). O Paulus nunca pede o GPS.
});
const r = await Paulus.perguntar('traçar rota saindo do CRAS Cauamé: UBS Pintolândia, CAPS II e Conselho Tutelar, voltando ao CRAS Cauamé, de moto');
if (r.tipo === 'rota') {
  bolha.textContent = r.texto;                    // textContent, nunca innerHTML
  r.links.forEach(l => botaoDeLink(l.rotulo, l.url));   // "Abrir a rota no app de mapas" (abra com rel="noopener")
  if (r.svg) bolha.insertAdjacentHTML('beforeend', r.svg);   // SVG montado pelo Paulus, nomes já escapados; ou use r.geojson num mapa seu
}
```
- `r.paradas` (nomes na ordem sugerida), `r.km`, `r.minutos` (viagem + tempo nas paradas) e `r.bloqueio` (pedido recusado, por exemplo endereço de residência).
- Sem `pontos`, ou com unidade fora do diretório, o Paulus monta só o link por nome, na ordem escrita, e **diz que não estimou** km nem tempo. Nome que combina com mais de uma unidade ("CRAS") gera a pergunta de qual.
- O que ele entende: "como chegar ao X (saindo do Y)", "rota de X até Y passando por A e B", "melhor ordem para visitar A, B, C e D", "A -> B -> C" (ordem sua), "nessa ordem", "saindo daqui", "voltando ao X", "de moto/carro/bicicleta/a pé", "30 minutos em cada". "Abrir rota de visita" continua sendo uma ação do app, e conversa sobre rota ("o que é rota de visita?", "rota de fuga") segue para a IA.
- `perguntar(t, { semRota: true })` desliga. Apps com cérebro próprio (Argo) chamam `Paulus.rota.responder(texto, { pontos, aparelho, cidade })`, que devolve o mesmo objeto sem `tipo` ou `null` (aí a pergunta segue o fluxo do app).
- Privacidade: o pedido nunca vai para a IA nem para a rede; o link só sai quando a pessoa toca nele. Endereço de residência é recusado de propósito (o Paulus protege as famílias).

## Geografia: coordenadas, endereços, "perto de" e mapa (v0.16.0)
O Paulus responde **no aparelho, sem IA e sem rede** a perguntas de lugar, só com o que o app passou. O que não consta vira "não consta": ele não chuta latitude, CEP nem quilômetro (a IA, quando entra, só copia a coordenada que estiver na ficha, campo `lat`/`lng`).

```js
Paulus.init({
  app: 'argo', endpoint: '...', cidade: 'Boa Vista, RR',
  pontos: () => unidades,                          // diretório do app, com lat/lng CONFERIDOS (vence qualquer empate)
  lugaresUrl: 'lugares-boa-vista.json',            // mapa de lugares (OpenStreetMap), baixado uma vez e só quando a pergunta é de lugar; ou lugares: objetoOuLista
  bairros: [{ bairro: 'Centro', lat: 2.82, lng: -60.67 }],   // opcional (o lugares.json já traz os bairros)
  ruas: geografia.ruas,                            // opcional: o geografia.json do Anona (centro de RUA, nunca de casa)
  aparelho: () => posicaoAtualOuNull()             // opcional: habilita "perto daqui"
});
const r = await Paulus.perguntar('UBS perto do CRAS Cauamé');
if (r.tipo === 'geo') {   // r.tipoGeo: 'coordenadas' | 'perto' | 'distancia' | 'bairro' | 'conversao' | 'endereco'
  bolha.textContent = r.texto;                      // textContent, nunca innerHTML
  r.links.forEach(l => botaoDeLink(l.rotulo, l.url));
  pinos(r.lugares);                                 // [{ nome, lat, lng, km?, bairro, fonte: 'diretorio'|'mapa'|'bairro'|'rua' }] para o mapa do app
  // r.geojson: FeatureCollection pronta para o seu mapa; r.km / r.kmRuas / r.minutos na distância; r.endereco no padrão
}
```
- **O que entende:** "coordenadas do CAPS II", "onde fica a UBS X" (unidade do diretório segue para a ficha, com endereço e horário; lugar só do mapa é respondido aqui), "UBS perto do CRAS Cauamé num raio de 1 km", "qual a UBS mais próxima do CAPS II", "o que tem perto do Conselho Tutelar", "farmácia perto daqui", "distância entre A e B" / "quantos km de A até B de moto", "em que bairro fica X", "converter 2°49'24.6"N 60°40'32.9"W" (ou só colar a coordenada, decimal, graus ou link do mapa) e "padronizar endereço: av ville roy 1234, centro, boa vista - rr, 69301000". "bairro X" e "rua X" forçam o tipo.
- **Sem chute:** nome que não está no diretório nem no mapa devolve "não encontrei"; nome ambíguo devolve a pergunta de qual; unidade sem coordenada diz isso. Bairro e rua contam pelo **centro** (aproximação); distância é linha reta, e "por ruas" é ×1,3.
- **Privacidade:** conversão de coordenada, endereço digitado e "perto daqui" têm `r.sensivel = true`: rodam antes do filtro de dado pessoal, nada vai a servidor e **não entram no histórico**. Coordenada solta e endereço de residência nunca viram parada de rota.
- **Rotas (mesma versão):** paradas também podem ser lugar do mapa, bairro ou rua; rota com mais de 11 pontos sai em partes no link do mapa; `r.gpx` e `r.kml` (texto) para abrir em outros apps; o esquema SVG ganhou escala e norte.
- **Mapa de lugares:** `node scripts/importar-mapa.mjs overpass.json knowledge/documentos/mapa-boa-vista-osm.md knowledge/geo/lugares-boa-vista.json`; `npm run build` copia o `.json` para `dist/`. É OpenStreetMap (ODbL): incompleto e pode estar desatualizado.
- `perguntar(t, { semGeo: true })` desliga. API direta: `Paulus.geo.responder`, `.coordenadas`, `.formatar`, `.endereco`, `.perto`, `.distanciaKm`, `.links`, `.gpx`, `.kml`. Fichas do Worker passam a levar `Coordenadas:` quando a ficha tem `lat`/`lng` válidos; o prompt proíbe a IA de inventar coordenada, CEP ou distância.

## Ordem de visitas com mapa e IA (v0.15.0)

`Paulus.visitas.ordenar(itens, partida, { geo, vizinhanca })` continua devolvendo `{ itens, ... }`, agora com nome de rua normalizado, ordem natural e, se `geo` (`{ ruas:[{rua,bairro,lat,lng}], bairros:[{bairro,lat,lng}] }`, gerado por `node scripts/montar-geografia.mjs`) for passado, ordem das ruas pela menor distância. `vizinhanca` é o que `Paulus.visitas.aprender(viz, itens, partida)` guardou quando a pessoa ajustou a ordem. Para usar uma IA externa **sem mostrar número de casa**: `Paulus.visitas.ruas(itens, partida)` lista as ruas (com `rotulo` e `quantidade`), o app pergunta à IA só a ordem delas e entrega o resultado a `Paulus.visitas.comSugestao(itens, partida, idsDasRuas, opcoes)`, que valida (descarta ordem inválida ou, havendo coordenadas, mais longa que a do programa) e devolve `origem` (`ia` ou `paulus`) e `motivo`. `Paulus.visitas.explicar(resultado)` dá o texto para a tela. Tudo no aparelho; o módulo não faz rede.

## 4. Incluir um app novo
1. Acrescente o identificador em `worker/apps.mjs` (com o texto de contexto) e em `client/skins.mjs`.
2. Rode `npm test`, publique o Worker de novo e rebuild do cliente (o Pages faz sozinho no push).

## 5. O que NUNCA fazer
- Ligar o Paulus ao Firestore, a planilhas, notas ou formulários.
- Passar dado de família em `fichas`.
- Inserir a resposta com `innerHTML`.
- Registrar ação que apaga ou altera dado sem `confirmar: true`.

## Abrir vários apps e fechar o app (v0.23)
- **Vários de uma vez:** "abrir o Argo e o Anona", "abra argo, anona e toth". O Paulus só executa se **todas** as partes forem rótulos de ações registradas, nenhuma pedir `confirmar` e não sobrar palavra estranha na frase; senão, nada é executado.
- **Fechar:** ação registrada com `fechar: true` responde só a "fechar / feche / encerrar / sair" ("fechar o aplicativo"). "Abrir o aplicativo" nunca dispara. Sem ação de fechar registrada, a frase segue o fluxo normal (cálculo, IA).
- **Limite do navegador:** `window.close()` só fecha o app instalado (PWA) ou abas abertas por script. Em aba comum, o console avisa que o navegador não permite.
- No console, as ações registradas são: abrir Argo, Anona, Toth, Umbrella, Grafia, Verbus e Vita em nova aba; fechar o aplicativo; abrir anotações, voz, modo voz, modo foco; nova conversa; salvar a conversa. Teste: `tests/acoes-abrir-fechar.test.mjs`.
