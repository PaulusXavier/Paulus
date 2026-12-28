# Paulus

Copiloto de IA compartilhado pelos apps de **Paulo Xavier** (Argo SUAS, Anona, Toth, Umbrella, Grafia e Verbus). Em cada app ele aparece com o rosto do mascote daquele app, e também tem um **console próprio** (PWA) com agenda, gráficos, Central de PDF, mapas e ferramentas do dia a dia.

> **USO INDIVIDUAL, SEM FINS COMERCIAIS.** O Paulus é um projeto pessoal e **só Paulo Xavier o usa**: não é serviço oferecido ao público, não é vendido, não tem clientes nem outros usuários. O repositório é público apenas por conveniência de publicação (GitHub Pages e Worker). Sem licença de uso por terceiros (`UNLICENSED`). Detalhes em [USO-INDIVIDUAL.md](USO-INDIVIDUAL.md).

**Versão atual:** 0.138.0 · **Testes:** 2622 · **Base de normas:** 134 documentos · **Habilidades:** 941 roteiros · **Dependências a instalar:** nenhuma (Node 20+)

## Sumário

1. [O que faz](#o-que-faz)
2. [Como funciona](#como-funciona)
3. [Começar](#começar)
4. [Usar em um app](#usar-em-um-app)
5. [Estrutura do repositório](#estrutura-do-repositório)
6. [Configuração e publicação](#configuração-e-publicação)
7. [Quando a cota da IA acaba](#quando-a-cota-da-ia-acaba)
8. [Documentação](#documentação)
9. [Estado atual e pendências](#estado-atual-e-pendências)

## O que faz

O princípio é **fazer no aparelho tudo o que dá para fazer sem IA** (poupa a cota gratuita e protege os dados) e chamar a IA só para o que precisa dela. O detalhe de cada recurso, por área, está em [docs/FUNCIONALIDADES.md](docs/FUNCIONALIDADES.md).

| Área | O que o Paulus faz | Roda |
|---|---|---|
| **SUAS e psicologia** | Responde dúvidas do SUAS citando a norma (artigo e documento); sabe fazer tarefas do trabalho (registro, relatório, ofício, PAF, visita, grupo, discussão de caso) por meio de 794 roteiros: CRAS, PAIF/PAF, RAPS, Bolsa Família e condicionalidades, psicometria, psicodiagnóstico, psicopatologia, psicologia social, SUS | Base + IA |
| **Conversa** | Entende o tipo de pedido, continua o assunto, raciocina antes de responder em perguntas de análise, aprende o estilo com o uso (só no aparelho) | Aparelho + IA |
| **Cálculo, lógica e matemática** | Aritmética exata, estatística e testes (com conferência contra scipy/statsmodels), tabela-verdade, validade de argumento, questões de vestibular/ITA | Aparelho |
| **Tabelas e gráficos** | Anexe CSV/TSV/XLSX/ODS: tabela dinâmica, consulta de dados, central de gráficos com dezenas de tipos, mapas de Boa Vista e Roraima, **estilo SPSS** (P-P, resíduos, dendrograma, Kaplan-Meier, Cook, testes de normalidade...) | Aparelho |
| **Mini-apps** | "Crie um app de checklist / contador / sorteio / cronômetro / presença / ficha / renda per capita": gera um `.html` único que funciona offline, sem IA | Aparelho |
| **PDF e imagens** | Central de PDF que busca e agrupa as 69 ferramentas (carimbo, livreto, unir com índice, limpar digitalização, juntar, dividir, girar, numerar, marca d'água, tarjar, OCR em português, PDF↔Word, comprimir com tamanho-alvo, remover senha, formulários...); leitura de foto/print pela IA de visão, com botão de câmera no console | Aparelho (+ visão) |
| **Mapas e rotas** | Traça rota entre unidades, mapa com paradas, geografia (coordenadas, distância, bairro), mapas 3D (Sistema Solar, Roraima) | Aparelho |
| **Idiomas e escrita** | Entende e responde em espanhol e inglês, aulas básicas de idioma, corretor ortográfico com dicionário pt-BR, desenhos vetoriais (SVG), QR Code | Aparelho (+ IA) |
| **Meu dia a dia (console)** | Agenda com avisos (inclusive com o app fechado), anotações e compras, despesas, apartamento, clima, música, vídeos, abertura de 120+ sites por nome | Aparelho + Firebase |
| **Boa Vista no aparelho** | Responde **antes da IA**, sem rede e sem cota: telefone, horário, endereço e serviços de unidades (fichas do diretório), perfil de bairro (equipamentos, CRAS/CREAS, Conselho Tutelar, Distrito Policial, CAPS/UBS que listam o bairro), avenidas, pontes, rios, igarapés e praças com os bairros por onde passam, e a cidade (história, geografia, população, economia, transporte, diagnóstico). Soma o que o app anfitrião passa (`pontos`, `lugares`, `bairros`, `ruas`, `fichas`). Na dúvida devolve nada e a pergunta segue para a IA. `perguntar(t, { semBoaVista: true })` ou `init({ boaVistaLocal: false })` desligam | Aparelho |
| **Segurança** | Filtro de dados pessoais, pseudônimo para nome e CPF, detector de socorro (telefones de emergência sem rede, vem antes de tudo) | Aparelho |

**O que não faz:** não guarda dado de família, não lê planilha nem registro dos apps e não decide caso individual.

## Como funciona

```
app (navegador)                            Worker (Cloudflare)             Workers AI
 ├─ paulus.v1.js  ──── só pergunta filtrada, ─────▶ filtra de novo,  ─────▶ modelo
 │    ├ filtro de dados pessoais            histórico curto e                (gratuito)
 │    ├ socorro (telefones, offline)        fichas PÚBLICAS
 │    ├ ações e buscas do app (local)       ◀──── texto em streaming + fontes
 │    └ base de normas (offline)            busca as normas na PRÓPRIA base
 └─ mascote (rosto)                         não grava nada
```

Ordem de cada pergunta (`client/paulus.mjs`): **1.** pedido de socorro, **2.** dado pessoal (bloqueia), **3.** "abrir ...", **4.** "buscar ...", **5.** respostas locais (conta, rota, PDF, gráfico, idioma...), **6.** base de normas offline, **7.** IA no Worker em streaming, **8.** se a IA falhar, trecho da norma ou "não encontrei". Veja [docs/ARQUITETURA.md](docs/ARQUITETURA.md).

Apps ligados: **Argo SUAS, Umbrella, Anona, Toth, Grafia e Verbus** (passo a passo em [docs/INTEGRACAO.md](docs/INTEGRACAO.md); a seção do Verbus é a 1f, e a 1g é o roteiro para revisar os textos de `worker/apps.mjs` quando um app mudar). O módulo é sem tela: o chat de cada app é o painel do mascote.

## Começar

```bash
npm test                    # roda todos os testes (gera a base e as habilidades antes)
npm run build:conhecimento  # knowledge/documentos/*.md -> conhecimento.json
npm run build:habilidades   # habilidades/*.md -> habilidades.json
npm run build               # gera dist/ (paulus.v1.js, conhecimento.json, versao.json...)
npm run deploy:worker       # npx wrangler deploy
```

Não há dependências para instalar; precisa de Node 20 ou mais novo (o CI usa o 22). A suíte completa leva alguns minutos.

Outros comandos úteis: `npm run ingerir` (lote de PDFs para a base), `npm run conferir` (conferir um documento com o original), `npm run inspecionar` (ver o que há em um PDF) e `npm run montar:mapa-roraima`.

## Usar em um app

```html
<script src="https://SEU-USUARIO.github.io/paulus/paulus.v1.js"></script>
<script>
  Paulus.init({
    app: 'anona',
    endpoint: 'https://paulus-ia.SEU-NOME.workers.dev',
    conhecimentoUrl: 'https://SEU-USUARIO.github.io/paulus/conhecimento.json',
    fichas: (texto, aba) => []   // só dados PÚBLICOS (ex.: diretório de unidades)
  });
  Paulus.registrarAcao({ id: 'calendario', rotulos: ['calendário', 'calendario pbf'], executar: () => abrirAba('calendario') });
  Paulus.perguntar('quem gere o Cadastro Único no município?', { onToken: (t, tudo) => mostrar(tudo) })
    .then(r => mostrarResultado(r));
  // no 👍/👎/"mais curto": Paulus.avaliar(r, 'bom' | 'ruim' | 'mais_curto' | 'mais_detalhe' | 'outro_jeito' | 'copiou')
  // sugestões do mascote: Paulus.sugestoesPessoais(3)
  // r.tipo: ia | norma | busca | acao | calculo | crise | bloqueio | sem_resposta | erro
</script>
```

Para incluir um app novo, veja a seção 4 de [docs/INTEGRACAO.md](docs/INTEGRACAO.md) (e a seção 5, "O que NUNCA fazer").

## Estrutura do repositório

| Pasta / arquivo | O que tem |
|---|---|
| `client/` | Módulo do navegador (`paulus.mjs`), as "peles" de cada app (`skins.mjs`) e a memória que aprende com o uso (`memoria.mjs`) |
| `console/` | O console web (PWA): `index.html`, `console.js` e os painéis (agenda, gráficos, Central de PDF, mapa e rotas, notas, despesas, apartamento, clima, música, vídeos, login, ortografia...) |
| `worker/` | O Worker da Cloudflare: `index.mjs` e `handler.mjs` (rotas e lógica), `prompt.mjs`, `apps.mjs` (um bloco por app), `interpretar`, `planejar`, `raciocinar`, `visao`, `voz`, `cota`, `push`, `firebase`, `auth`, investigação durável |
| `shared/` | ~100 módulos usados no navegador **e** no Worker: filtro de dados pessoais (`pii`, `pseudonimo`), socorro (`crise`, `suicidio`), busca nas normas, cálculo, lógica, estatística (`est-*`), gráficos (`grafico-*`), PDF (`pdf-*`), geografia e rotas, idiomas |
| `knowledge/` | Base de normas: `documentos/*.md` (128) → `conhecimento.json`; só `catalogo.json` é versionado. `entrada/` recebe PDFs novos |
| `habilidades/` | 933 roteiros de trabalho (`prefixo-assunto.md`) que o Paulus carrega quando o pedido combina |
| `modelos/` | Modelos 3D didáticos prontos (Sistema Solar, mapa de Roraima), arquivos `.html` únicos |
| `vendor/` | Bibliotecas incluídas: pdf-lib, pdf.js, jsPDF, JSZip, xlsx-js-style, Leaflet, three.js, tesseract.js (com idioma `por`), dicionário Hunspell pt-BR |
| `voz-servidor/` | Servidor opcional de voz própria (XTTS-v2), que roda no seu computador |
| `scripts/` | `build*.mjs`, `ingerir`, `importar-*`, `conferir`, `inspecionar`, geradores de mapa, criação de usuário e chaves VAPID, testes de ponta a ponta |
| `tests/` | ~170 arquivos de teste (`npm test`), sem dependências |
| `docs/` | Documentação (índice abaixo) |
| `.github/` | `workflows/pages.yml` (testes, site e Worker) e `app-workflows/` (sincronização com os apps) |
| `assets/`, `icon-*.png`, `manifest.webmanifest`, `sw.js` | Dados, ícones e service worker do PWA |
| `wrangler.toml` | Configuração do Worker (comentada) |

## Configuração e publicação

- **Site:** GitHub Pages. O workflow `pages.yml` roda a cada push na `main` e toda segunda de manhã: instala o Poppler, roda os testes, gera `dist/` e publica.
- **Worker:** `npx wrangler deploy` (ou o workflow, se `CLOUDFLARE_API_TOKEN` e `CLOUDFLARE_ACCOUNT_ID` existirem). Passo a passo, com e sem terminal, em [docs/DEPLOY.md](docs/DEPLOY.md).
- **Variáveis** (todas comentadas no `wrangler.toml`): `ALLOWED_ORIGINS`, `FIREBASE_PROJECT_ID`/`FIREBASE_EMAILS`/`FIREBASE_DOMINIOS` (login), `MODELO`, `MODELO_RESERVA`, `RACIOCINIO`, `REVISAO_RACIOCINIO`, `CONSULTA_DIRETA`, `RESPOSTA_LOCAL`, `CORRECAO`, `VISAO`, `COTA_NEURONS`, `COTA_HISTORICO`, `IA_EXTERNA*`, `VAPID_PUBLICA`/`VAPID_CONTATO`.
- **Segredos** (`npx wrangler secret put ...`): `VOZ_URL`, `VOZ_TOKEN`, `COTA_CF_CONTA`, `COTA_CF_TOKEN`, `IA_EXTERNA_CHAVE`, `VAPID_PRIVADA`.
- **Bindings:** Workers AI (`AI`), Workflow `INVESTIGACAO` (pesquisa em segundo plano) e Durable Object `PUSH` (avisos com o app fechado).
- **Rotas do Worker:** pergunta (streaming), `/login`, `/sessao`, `/pesquisa`, `/investigacao`, `/voz`, `/voz-ia`, `/cota`.

## Quando a cota da IA acaba

O Workers AI gratuito tem franquia diária (10.000 neurons, renova às 00:00 UTC). Quando acaba:

- **Sem configuração:** o app responde com **frases da base** que respondem ao tipo da pergunta (valor, prazo, documentos, direito, definição), cada uma com fonte, e diz a que horas a cota renova. Tudo que não usa IA continua igual (socorro, cálculo, gráficos, PDF, mapas, idiomas).
- **Com `IA_EXTERNA_URL`, `IA_EXTERNA_MODELO` e `IA_EXTERNA_CHAVE`:** o Worker usa uma **IA de reserva de outro provedor** (API compatível com a OpenAI). Foto, PDF escaneado, documento anexado e conversa sobre suicídio ou autolesão nunca vão ao provedor externo. Veja [docs/DEPLOY.md](docs/DEPLOY.md) e [docs/SEGURANCA.md](docs/SEGURANCA.md).
- O console mostra o consumo no botão de medidor (ou `/cota`).

## Documentação

| Tema | Documentos |
|---|---|
| **Visão geral** | [FUNCIONALIDADES](docs/FUNCIONALIDADES.md) (detalhe por área) · [NOVIDADES](docs/NOVIDADES.md) (pendências e histórico por versão) · [ARQUITETURA](docs/ARQUITETURA.md) · [SEGURANCA](docs/SEGURANCA.md) · [USO-INDIVIDUAL](USO-INDIVIDUAL.md) |
| **Publicar e ligar** | [DEPLOY](docs/DEPLOY.md) · [INTEGRACAO](docs/INTEGRACAO.md) · [PUSH](docs/PUSH.md) · [voz-servidor](voz-servidor/README.md) |
| **Conhecimento e habilidades** | [CONHECIMENTO](docs/CONHECIMENTO.md) · [ALIMENTAR-PELO-CLAUDE](docs/ALIMENTAR-PELO-CLAUDE.md) · [HABILIDADES](docs/HABILIDADES.md) · [DSM](docs/DSM.md) · [bolsa-familia-2026](docs/bolsa-familia-2026.md) · [cadunico-mds](docs/cadunico-mds.md) |
| **Documentos, tabelas e relatórios** | [DOCUMENTOS](docs/DOCUMENTOS.md) · [RELATORIOS-LOCAIS](docs/RELATORIOS-LOCAIS.md) · [CADASTRO-CAS](docs/CADASTRO-CAS.md) |
| **Mapas e modelos** | [MODELOS](docs/MODELOS.md) · [ROTAS-FIREBASE](docs/ROTAS-FIREBASE.md) |
| **Meu dia a dia (console)** | [CLIMA](docs/CLIMA.md) · [DESPESAS](docs/DESPESAS.md) · [APARTAMENTO](docs/APARTAMENTO.md) · [NOTAS](docs/NOTAS.md) · [MUSICA](docs/MUSICA.md) · [VIDEOS](docs/VIDEOS.md) · [PESQUISA-LEMBRETES](docs/PESQUISA-LEMBRETES.md) · [ESTADO](docs/ESTADO.md) |

## Estado atual e pendências

O estado da base de normas, as pendências conhecidas e o histórico de recursos por versão ficam em **[docs/NOVIDADES.md](docs/NOVIDADES.md)**. O resumo:

- **Base de normas:** veja `knowledge/catalogo.json`. A maioria dos documentos ainda aguarda conferência com o original (`npm run conferir -- <documento>`); a resposta mostra, em cada fonte, se ela foi conferida.
- **Textos por app:** os de `worker/apps.mjs` (Toth, Umbrella, Anona, Grafia, Verbus) foram escritos a partir do código e do README dos apps. **Revise quando os apps mudarem** (roteiro em [INTEGRACAO 1g](docs/INTEGRACAO.md); `tests/apps-textos.test.mjs` trava a coerência entre apps, mascotes e documentação).
- **Limites por recurso:** estão no fim de cada bloco de [docs/FUNCIONALIDADES.md](docs/FUNCIONALIDADES.md).
- **Segurança:** a revisão de dez/2026 está em [docs/SEGURANCA.md](docs/SEGURANCA.md).
- **Ferramentas do Argo:** o Paulus conhece a aba Ferramentas do Argo SUAS (16 ferramentas de uso diário); o detalhe está em [docs/NOVIDADES.md](docs/NOVIDADES.md).
