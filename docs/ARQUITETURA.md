# Arquitetura

> **Uso individual, sem fins comerciais.** O Paulus é um projeto pessoal de Paulo Xavier e **só ele o usa**. Não é um serviço oferecido ao público nem vendido; o repositório é público apenas por conveniência de publicação. Veja [USO-INDIVIDUAL.md](../USO-INDIVIDUAL.md).

```
app (navegador)                            Worker (Cloudflare)             Workers AI
 ├─ paulus.v1.js  ──── só pergunta filtrada, ─────▶ filtra de novo,  ─────▶ modelo
 │    ├ filtro de dados pessoais            histórico curto e                (gratuito)
 │    ├ socorro (telefones, offline)        fichas PÚBLICAS
 │    ├ ações e buscas do app (local)       ◀──── texto em streaming + fontes
 │    └ base de normas (offline)            busca as normas na PRÓPRIA base
 └─ mascote (rosto)                         não grava nada
```

## Ordem de cada pergunta (`client/paulus.mjs`)
1. Pedido de socorro → telefones de emergência na hora, sem rede (vem antes do filtro).
2. Dado pessoal na pergunta → bloqueia; nada sai do aparelho.
3. "abrir ..." → ação registrada pelo app (pede confirmação se mexe em dados).
4. "buscar ..." → busca registrada pelo app, executada no aparelho; o resultado não vai para a IA.
4b. Pedido de rota (v0.12.0) → `shared/rota.mjs` ordena, mede e monta o link no aparelho (`tipo: 'rota'`), sem IA; `{ semRota: true }` desliga.
5. Base de normas offline.
6. IA (Worker), em streaming.
7. Se a IA falhar ou estiver offline → trecho da norma ou "não encontrei".
Com **imagem anexada** (`opcoes.imagem`), os atalhos locais (PDF, conta, idioma, rota, ações, busca) são pulados: a pergunta vai à IA, e o Worker lê a foto antes (`worker/visao.mjs`; veja DOCUMENTOS.md). Falha na leitura vira erro claro, nunca trecho de norma.
Os passos 3 e 4 são pulados com `{ semAcoes: true }` (apps que já tratam isso, como o Argo).
Apps com fluxo próprio, que só querem a norma quando não há IA, usam `Paulus.consultarNormas(texto)` (só o passo 5).

## Memória (v0.5.0, `client/memoria.mjs`)
O Paulus aprende com o uso **no aparelho**; nada é gravado no Worker. Onde a memória entra em cada pergunta:
- **Antes da busca:** `preferencias()` dá um fator de 1,0 a 1,3 aos documentos mais consultados (`buscar({ preferir })`; só reordena).
- **"abrir ...":** apelidos ensinados valem antes dos rótulos do app (e não pulam a confirmação).
- **Passo da IA:** vai junto o objeto `preferencias` (códigos fechados + ids de documentos). O Worker valida, escreve um bloco "PREFERÊNCIAS DESTA PESSOA" no prompt (só estilo) e ignora em tema de suicídio.
- **Depois da resposta:** `aprenderPergunta` (contagem + temas, com peso pequeno); o app chama `Paulus.avaliar(r, sinal)` quando a pessoa reage (👍/👎/mais curto/...).
- **Se a IA falhar:** resposta aprovada que combina (`deMemoria: true`) → trecho de norma → "não encontrei".
- **Lacunas ("o que escrever a seguir"):** pergunta que termina em `sem_resposta` ou 👎 anota só o **assunto** (até 5 palavras soltas, em ordem alfabética, já existentes no vocabulário da base: `lacunaAssunto` em `client/paulus.mjs`). O console mostra a fila em `/lacunas` e aceita `/faltou <assunto>`.
Tudo envelhece (meia-vida), tem limite de tamanho e é reconstruído pelo `memSanear` ao ler/importar. Detalhes de privacidade em [SEGURANCA](SEGURANCA.md).

## Pedido dinâmico (v0.6.0, `shared/pedido.mjs`)
Antes de buscar e de chamar a IA, o Paulus **lê o tipo do pedido por regra** (sem gastar cota de IA), no navegador e no Worker:

| Tipo | Exemplo | O que muda |
|---|---|---|
| `saudacao` | "oi", "obrigado" | prompt mínimo (~700 caracteres em vez de ~17 mil), modelo pequeno (o grande é a reserva), nenhuma norma, até 160 tokens |
| `refinamento` | "mais curto", "deixe mais formal", "de outro jeito" | a IA **reescreve a última resposta** (que vai inteira, até 3000 caracteres), a busca usa o assunto anterior (não as palavras do ajuste), até 3 trechos, até 1200 tokens, sem botões de ação; a habilidade do turno anterior continua (ofício segue ofício) |
| `seguimento` | "e para adolescente?", "e o horário?" | a busca e as habilidades herdam o assunto, inclusive em cadeia ("e para idoso?" depois de "e para adolescente?") |
| `consulta` | telefone, endereço, horário, "quantos" (com fichas) | temperatura 0,2: sem criatividade em dado de diretório |
| `normal` | o resto | como antes (900 tokens, temperatura 0,4); pergunta com muitas ideias busca um trecho a mais |

Pergunta curta com termo próprio do SUAS ("como funciona o BPC?") **não** é seguimento: se sustenta sozinha. Em tema de suicídio nada disso muda o protocolo (sem roteiro, sem ajuste de estilo).

O prompt também é montado por partes: sem fichas nem panorama (Toth, Grafia, Umbrella) entra a versão curta das regras de unidade, com o mesmo rigor ("NUNCA invente endereço, telefone...").
Se o modelo principal devolver texto vazio, o reserva tenta antes de dar erro.

### Conferência de citações (`shared/verificacao.mjs`)
O Worker informa quais artigos e leis estavam nos trechos que a IA leu (`citaveis: { a: [...], l: [...], v: [...] }`, evento SSE ou campo do JSON; `v` são os valores em R$ que estavam nas normas, fichas, base do app, panorama ou na própria conversa). O navegador compara com o que a resposta citou; citação (artigo, lei ou valor em R$) fora da lista vira **aviso** ("A IA citou art. 99, que não aparece nas normas consultadas. Confira..."). O texto não é alterado. Artigos já vistos nas respostas anteriores da conversa não avisam de novo. Worker antigo (sem `citaveis`): o navegador usa só as fontes que vieram.

### Memória
Cumprimento, ajuste e seguimento **não** entram nas "perguntas frequentes" nem nos temas aprendidos (antes, "oi" virava sugestão do mascote).

## Conversa inteira (v0.8.0, `shared/conversa.mjs`)
Antes, só as 6 últimas mensagens (3 trocas) iam para a IA: o que foi dito antes disso (bairro da família, unidade em foco, assunto) sumia e o mascote voltava a pedir o dado. Agora, por regra e sem gastar cota:

| Peça | O que faz |
|---|---|
| Janela maior | as últimas **10 mensagens** (5 trocas) vão inteiras; a janela começa sempre numa pergunta da pessoa |
| `<conversa_anterior>` | as perguntas mais antigas viram um resumo (até 12, 160 caracteres cada, sem dado pessoal, sem cumprimento) |
| `estado` (opcional, vem do app) | `{ unidade, bairro, municipio, assunto, intencao }`: o que a conversa já firmou. O Worker valida de novo (campos fechados, curtos, sem dado pessoal) e escreve o bloco `<estado_da_conversa>` |
| Esclarecimento por regra | `deveEsclarecer`: o modelo só pode perguntar de volta se o dado falta na mensagem, no estado e na conversa, e só para `territorio`, `ubs_psicologo` e `diretorio`. Conceito, norma, CID, contagem e "outro" respondem com a premissa dita em voz alta. Não repete a pergunta que acabou de fazer |
| Prompt | "Responda primeiro, pergunte depois": entrega o que dá para afirmar e, no fim, uma linha com o que mudaria a resposta |

| Resposta que só perguntou | `soPerguntou(texto)`: se a IA devolve só uma pergunta de esclarecimento e a conversa já está em andamento, o app repete **uma vez** com `semPerguntar: true`; o Worker acrescenta o bloco "RESPONDA SEM PERGUNTAR" (premissa dita em voz alta, uma linha no fim com o que mudaria). Falhou ou perguntou de novo: vale a primeira. Não vale em tema de suicídio |
| Validade do estado (Argo) | o que foi firmado envelhece: unidade, bairro e município valem 12 turnos sem serem reafirmados, o assunto 8 e a intenção 4 |

A interpretação (`modo: "interpretar"`) recebe o mesmo estado e a mesma conversa, e devolve também `unidade`. O app guarda o que ela descobriu (`bairro`, `unidade`) para os próximos turnos. Apps sem estado estruturado (Toth, Grafia...) ganham a janela maior e o resumo das perguntas antigas sem fazer nada. API para os apps: `Paulus.perguntar(texto, { estado })` e `Paulus.conversa.*`.

## Código compartilhado
`shared/` roda no navegador **e** no Worker, para o filtro e a busca serem idênticos nos dois lados:
- `pii.mjs`: filtro de dados pessoais.
- `pseudonimo.mjs` (v0.34.0): lê nome e CPF **no aparelho** e os troca por marcadores (`PESSOA_1`, `CPF_1`) antes de qualquer envio; a resposta da IA volta com os marcadores e o aparelho os desfaz na tela. O registro de quem é quem fica só na memória da aba (some em `Paulus.limpar()`), nunca em disco nem na rede; as mensagens seguintes e o histórico passam pela mesma troca. O texto trocado passa de novo pelo filtro completo: sobrou telefone, e-mail, endereço, RG/NIS etc., nada é enviado. Sem IA disponível, nada é enviado e o aparelho avisa. Limite: o nome só é trocado se algum padrão o reconhece (gatilho como "paciente/nome/dona", verbo de pessoa, idade, ou nome de 2+ palavras capitalizadas quando a mensagem já tem CPF ou nome reconhecido); um primeiro nome solto, sem nada ao redor, não é reconhecido. `Paulus.init({ pseudonimizar: false })` volta ao bloqueio antigo.
- `crise.mjs`: detector de pedido de socorro e telefones.
- `busca.mjs`: busca BM25 na base de normas.
- `pedido.mjs`: tipo do pedido (cumprimento, ajuste, seguimento, consulta) e parâmetros da IA por situação.
- `conversa.mjs`: janela do histórico, resumo das perguntas antigas, estado da conversa e regra do esclarecimento.
- `verificacao.mjs`: conferência de artigos e leis citados pela IA.
- `rota.mjs`: rota entre unidades (v0.12.0, abaixo).

`scripts/build.mjs` junta `shared/*` + `client/*` em `dist/paulus.v1.js` (um arquivo, sem `import`/`export`). Por isso, nesses arquivos: imports **em uma linha**, `export function/const` (sem `export {}`), e nomes de função que não se repetem entre módulos.

## Protocolo navegador ↔ Worker
Pedido `POST` JSON: `{ app, pergunta, pagina, historico:[{papel,texto}], fichas:[...], stream:true }`.
- `papel`: `usuario`, ou `paulus`/`argo` para as respostas.
- Resposta em streaming (`text/event-stream`): `data: {"fontes":[...]}` (se achou normas), vários `data: {"t":"pedaço"}`, `data: [DONE]`. Em erro no meio: `data: {"erro":"..."}`.
- Sem `stream`: JSON `{ resposta, fontes }`.
- Formato antigo do Argo também funciona: sem `app` (vale `argo`) e `contexto` no lugar de `fichas`.

### Interpretação da pergunta (`modo: "interpretar"`)
Antes de responder, o app pode pedir ao Worker que **só interprete** a pergunta: `{ modo: "interpretar", app, pergunta, historico }` devolve `{ interpretacao: { pergunta, intencao, bairro, esclarecer } | null }`. A IA lê a conversa, completa o que ficou subentendido ("e o horário?" vira "Qual o horário do CRAS Cauamé?"), corrige a digitação e escreve a pergunta na forma que o app sabe consultar com dados reais (`worker/interpretar.mjs`). Ela não responde, não busca e não inventa dado. Socorro e dado pessoal nunca chegam à IA nesse modo (voltam `interpretacao: null`); a reescrita é descartada se trouxer dado pessoal que a pergunta não tinha. Se a IA falhar (502) ou devolver lixo, o app segue com a pergunta original. No Argo, quem usa isso é `ArgoCerebro.interpretar` + `argoAssistantAskHybrid` (`js/app.js`).

### Habilidades
O Worker escolhe até 2 roteiros de `habilidades/` (`shared/habilidades.mjs`) pela pergunta e os coloca no prompt (`worker/prompt.mjs`, bloco HABILIDADES). Ficam fora do prompt quando nada combina e em tema de suicídio. Veja [HABILIDADES.md](HABILIDADES.md).

## Cada app
Um bloco em `worker/apps.mjs` (contexto para a IA) e outro em `client/skins.mjs` (nome do mascote, saudação, sugestões). O Worker rejeita app que não esteja em `apps.mjs`.


## Resiliência do streaming
Se o fluxo do modelo grande falhar ou terminar sem nenhum texto antes de sair qualquer pedaço, o Worker chama o modelo de reserva (sem stream) e envia a resposta no lugar: a pessoa não vê erro. Se o fluxo cair no meio da resposta, o texto parcial não é emendado por outro modelo; o navegador recebe `{"erro":"A resposta foi interrompida."}`.


## Cálculo (v0.9.0, shared/calculo.mjs)

Modelo de linguagem erra conta; programa não. Por isso a IA nunca faz aritmética: ela escreve, o programa executa.

**Motor (`shared/calculo.mjs`, navegador e Worker).** Interpretador próprio, sem `eval`: `+ - * / ^`, parênteses, `%` (com a leitura de calculadora: `1200 + 15%` = 1380), comparações (`<= >= ==`, resultado SIM/NÃO), `raiz`, `media`, `min`, `max`, `arred`, `teto`, `piso`, `abs` e `#n` (resultado da conta n). Números no jeito brasileiro (`1.518,50`, `R$ 3.200`, `15,04%`). Sem ruído de ponto flutuante (0,1 + 0,2 = 0,3), arredondamento comercial e limites contra conta gigante ou expoente absurdo. Sem BigInt nem lookbehind (Safari antigo).

**Três caminhos, do mais barato ao mais caro:**

1. *Só a conta* (\"quanto é 15% de 1200?\"): o cliente resolve no aparelho (`respostaDeConta`), `tipo: 'calculo'`, sem rede nem cota.
2. *Conta com mais assunto* (\"calcule a renda per capita 3200 / 4\"): o Worker acha a conta (`contasConfiaveis`) e a IA recebe `<calculos>` já resolvido.
3. *Problema em palavras*: `pareceProblemaDeCalculo` aciona o passo de planejamento (`worker/planejar.mjs`): uma chamada com temperatura 0 em que a IA só escreve linhas `CONTA: rótulo | expressão | unidade` (e `FALTA:` quando falta dado), vendo as mesmas normas, fichas e base do app da resposta. O programa executa e a resposta final recebe `<calculos>`. Se o passo falhar, a resposta sai como antes.

**Contra invenção de número.** Todo número literal da conta precisa constar na pergunta, na conversa ou nas fontes lidas (normas, fichas, base do app); constantes de unidade (12, 100, 365...) são livres. O que sobrar é marcado com ⚠ no `<calculos>` e o prompt obriga a IA a apresentar como suposição. Número por extenso (\"três mil\") libera inteiros novos. Dado que falta vira `FALTA:`, nunca chute.

**Verificador.** Resultados da conta (inteiros e em centavos) e os números que a própria pessoa escreveu entram em `citaveis.v`; sem isso, o aviso \"valor sem fonte\" dispararia em toda resposta calculada.

**Não confundir com conta.** Datas, \"Lei 8.742/1993\", \"art. 20, § 3º\", \"CRAS 14 - 18h\" e faixas como \"10-20\" são mascarados; sem palavra de conta (\"quanto é\", \"calcule\", \"soma\"...) só vira resposta direta se houver operador claro.

**Filtro de dados pessoais.** `1518 - 218 - 164 - 58` somava 12 dígitos e era barrado como documento. Agora cadeia com operador entre espaços passa quando a mensagem tem palavra ou símbolo de conta e cada número tem até 8 dígitos. CPF, NIS e telefone (`95-3623-1234`, `123.456.789-01`) continuam barrados.

**Prompt.** O bloco `CONTAS E RACIOCÍNIO NUMÉRICO` só entra em pergunta quantitativa (poupa cota). O trecho \"Como pensar antes de responder\" ganhou etapas explícitas (fato, regra, aplicação, exceção, conclusão com grau de segurança) e a conferência de unidade, período e critério (per capita ou total). Temperatura 0,2 em pergunta de conta. `MODELO_CALCULO` (opcional) troca o modelo do passo de planejamento.

## Rota (v0.12.0, `shared/rota.mjs`)
Mesma ideia do cálculo: modelo de linguagem inventa km e minuto, então **um programa decide e a IA, se entrar, só explica**.
1. *Leitura* (`lerPedidoDeRota`): regras em português, sem IA. Tira modo, tempo por parada, volta, saída (nome ou "daqui"), fim fixo, paradas do meio e a lista. Pedido fraco ("rota de fuga", "o que é rota de visita?") não vira rota; o pedido forte é o de verbo de traçar, "como chegar" ou "melhor ordem".
2. *Resolução* (`resolverParadas`): cada texto vira uma unidade do diretório do app (`pontos`) por palavras, com apelidos e plural; empate gera a pergunta de qual; nome com "e" no meio é reunido.
3. *Ordem* (`planejarRota`): programação dinâmica sobre subconjuntos, **exata**, até 11 paradas (2^11 × 11 × 11 passos), com saída fixa, fim fixo ou volta. Distância = linha reta (haversine) × 1,3; velocidade média 30 km/h (carro e moto), 12 (bicicleta), 4,5 (a pé).
4. *Saída*: texto com a comparação com a ordem escrita, link do Google Maps (até 9 pontos de passagem), GeoJSON e SVG sem mapa de fundo (nada é baixado; nomes escapados).
5. *Limites de propósito*: estimativa sem trânsito nem horário; sem coordenada não há km (só link por nome, dito claramente); endereço de residência de família é recusado.
O Worker não calcula rota: o prompt só manda a IA não inventar km e ensinar a pedir (`BLOCO_UNIDADES`), e a habilidade `rota-e-deslocamento` cuida do lado de campo (agrupar por território, confirmar horário, dupla, prioridade).

## Código de si (v0.62.0)
O Paulus também tem um mapa do próprio repositório (`shared/mapa-codigo.mjs`, gerado por `npm run mapa`) usado na ficha de si quando a pergunta é sobre o código. Veja [CODIGO.md](CODIGO.md).

## Autoconhecimento (v0.10.0, `shared/autoconhecimento.mjs`)

Antes, o Paulus sabia de si uma linha ("sou uma IA do app"), então improvisava ao falar de si, e improvisar sobre si é a forma mais fácil de prometer o que não faz ("vou pesquisar", "da próxima vez eu lembro"). Agora ele tem duas camadas:

1. **Sempre ligada, curta** (`O QUE VOCÊ É POR DENTRO`, em `worker/prompt.mjs`): por quais vias ele sabe o que sabe (normas, habilidades, o que o app manda), o que ele não faz (navegar, gravar, lembrar entre conversas, ver dados dos apps), que quem calcula é um programa e que sobre si só afirma o que estiver em `<voce>`.
2. **Só quando a pergunta é sobre ele** (`<voce>` + `SOBRE VOCÊ MESMO`): a ficha de si.

Fluxo no Worker (`worker/handler.mjs`):

- `ehPerguntaSobreSi(pergunta)` reconhece, por regras (sem IA), perguntas como "o que você sabe fazer?", "como você funciona?", "de onde vêm suas respostas?", "você guarda minhas conversas?", "você tem a LOAS?". "O que você sabe **sobre o BPC**?" e "você conhece o **artigo 20** da LOAS?" são perguntas do assunto e seguem para a busca de normas. Um seguimento ("e quais normas?") continua sendo sobre ele quando a pergunta-raiz da conversa era sobre ele; pedido de ajuste ("mais curto") só reescreve a resposta anterior.
- Sendo sobre ele: não busca norma, não escolhe habilidade, não calcula e não monta esqueleto de raciocínio (falar de si não pode citar artigo); a temperatura cai para no máximo 0,3. Socorro e filtro de dados pessoais continuam vindo antes de tudo.
- `montarAutoconhecimento({ versao, catalogo, habilidades, apps })` monta a ficha **do repositório**: versão (`package.json`), documentos e trechos por tipo e o que está conferido (`knowledge/catalogo.json`), habilidades por família (`knowledge/habilidades.json`) e apps (`worker/apps.mjs`). O `worker/index.mjs` já passa tudo isso; sem o catálogo, o Worker o refaz a partir da própria base. O nome do modelo que aparece na ficha é o que o Worker usa de fato naquele momento (`MODELO` e `MODELO_RESERVA`).
- `fichaComoTexto(ficha, pergunta)` escolhe o que mostrar: pergunta geral ("o que você sabe?") vira o resumo de tudo; pergunta específica ("quais normas você tem?", "como você funciona?") traz só a parte certa em detalhe. Identidade e **limites** vão sempre: quem fala de si diz também o que não faz. Teto de cerca de 6500 caracteres, e o prompt comum não paga nada por isso.

O que não dá para derivar do código é texto escrito à mão no mesmo arquivo: `COMO_FUNCIONA`, `LIMITES`, `APRENDIZADO`, `CONFIANCA` e `LACUNAS`. **Quando o Paulus mudar de jeito de funcionar** (um passo novo, uma regra nova, um documento que deixou de faltar), revise essas constantes; os testes em `tests/autoconhecimento.test.mjs` garantem que a ficha bate com o catálogo e com as habilidades, mas não sabem se o texto à mão ficou velho.

## Raciocínio (v0.9.1, `worker/raciocinar.mjs`)
Pergunta de **análise** ("posso/devo", elegibilidade, caso pensado junto, "o que fazer", escolha entre caminhos) ganha um passo antes da resposta: a IA monta em silêncio um esqueleto em linhas rotuladas (`FATOS`, `FONTE`, `EXCECAO`, `FALTA`, `CAMINHO`, `SEGURANCA`), lendo as mesmas fontes da resposta (normas, fichas, base do app, roteiros). A resposta final recebe o esqueleto em `<raciocinio>`, com a regra de que ele é rascunho e não fonte: o que não bater com as fontes é descartado, e a resposta diz o grau de segurança.

- **Quando roda:** `pedeAnalise(pergunta, modo)` decide por regra, sem IA. Não roda em saudação, ajuste, consulta de unidade, pergunta curta, pedido de conta resolvido só pelo programa nem em tema de suicídio.
- **Custo:** uma chamada a mais (até 480 tokens, temperatura 0,2) só nessas perguntas. `RACIOCINIO = "desligado"` nas variáveis do Worker pula o passo; `MODELO_RACIOCINIO` troca o modelo do passo.
- **Falha:** se a IA falhar, vier vazia ou fora do formato, a resposta segue como antes.

**Conferências por código (v0.70.0, sem chamada extra à IA)**
- **FATOS sem origem:** número que `FATOS` afirma (idade, quantidade, valor) e que a pessoa, a conversa, as fichas e as fontes não trazem vira `ATENCAO` no rascunho e rebaixa `SEGURANCA` "alta" para "media". Número por extenso conta ("três" = 3); 1, 2 e anos ficam de fora.
- **Sim ou não:** se a pergunta é de sim ou não e `CAMINHO` não abre com sim, não ou depende, o rascunho ganha uma linha `DIRETO` pedindo que a resposta comece assim.
- **Mais espaço para pensar (v0.80.0):** `CAMINHO` passou de 460 para 850 caracteres, `FONTE` para 640, `PENSAR` para 1200 e o esqueleto inteiro para 2700; o passo de raciocínio usa até 1500 tokens e, com esqueleto pronto, a resposta final ganha pelo menos 1300 (quem prefere resposta curta no aparelho continua com o teto menor). Antes, um caso com vários passos era cortado no meio da frase e a resposta perdia o fim da conclusão. O módulo também ganhou quatro regras de pensamento: premissa embutida na pergunta, leituras concorrentes do mesmo relato, teste de falha do caminho (e plano B) e conferência entre as várias perguntas de uma mesma mensagem.
- **Auditoria do esqueleto (v0.80.0, `precisaAuditoria`, `montarMensagensAuditoria`, `lerAuditoria`, `aplicarAuditoria`):** uma chamada a mais, feita por um "revisor" que não escreveu o rascunho. Roda em **dilema ético** e **elegibilidade** (onde um limite ou um sigilo errado decide) e sempre que a conferência por código achou citação ou número sem origem. O revisor confere se `CAMINHO` responde ao que foi perguntado, se cada passo tem apoio nas fontes ou é dito como boa prática, se a exceção e o outro lado foram levados a sério e se há limite ético cruzado. Devolve `VEREDITO: ok | corrigir`, os problemas e só os campos que mudam. A segurança **só desce**; `CAMINHO` curto demais ou com dado de pessoa é recusado; um problema sem correção vira `ATENCAO` no rascunho e tira o "alta". O esqueleto corrigido passa de novo pela conferência de citações e pela calibragem. Falha, demora ou resposta fora do formato: segue o esqueleto original. `REVISAO_RACIOCINIO = "desligado"` pula o passo; `MODELO_RACIOCINIO` também vale para ele (temperatura 0, até 800 tokens).
- **Revisão final do esqueleto (v0.71.0, `revisarRaciocinio`, só código):** depois da conferência e da calibragem, o rascunho ganha linhas curtas quando falta algo que a resposta precisa levar: `LEITURA` (a fonte não cobre e o caminho não admite que é boa prática, não norma), `PERGUNTA` (há dado faltando e a IA não deixou pergunta; sai do próprio `FALTA`, e não com segurança alta), `CONDICIONAL` (há dado faltando e o caminho escolheu um lado sem "se...") e `ATENCAO` (caminho que condiciona benefício a comparecer ao PAIF/grupo, ou que fecha diagnóstico ou laudo). Só acrescenta; nunca muda `CAMINHO`. Testes em `tests/raciocinio.test.mjs`.
- **Gatilhos:** "configura", "caracteriza", "é recomendável", "é adequado", "avalie", "interprete", "justifique", "priorize", "indício de", "suspeita de" e "hipótese" também acionam a análise (definição continua sem).

## Resolução em dois tempos e modelos de raciocínio (v0.95.0, `worker/resolver.mjs`)
Questão de **matemática** (`pedidoDeMatematica`) ou de **lógica** (`pedidoDeLogica`: enigma de quem mente, silogismo, tabela-verdade) deixou de ser resolvida numa única passada dentro da resposta.

- **Dois cadernos independentes**, pedidos ao mesmo tempo: o primeiro pelo caminho direto (modelo `MODELO_RACIOCINIO`), o segundo por um caminho diferente (teste numérico, suposição e teste, contraexemplo) em outro modelo (`MODELO_CONFERENCIA`). Formato em linhas rotuladas: `PEDE`, `DADOS`, `METODO`, `PASSOS`, `CONFERENCIA`, `RESPOSTA`, `CONFIANCA`.
- **O programa compara as respostas** (`concordam`: letra, número, fração, milhar, V/F, texto com negação). Mesma resposta: estado `concordam`. Respostas diferentes (ou não comparáveis): uma **terceira conferência** resolve do zero, aponta o passo errado e escolhe (`ESCOLHA`): estado `maioria`. Se não bate com nenhuma, estado `divergem` e confiança baixa: a resposta diz que não fechou, sem afirmar.
- **A resposta final** (modelo `MODELO`) só redige o caderno conferido, que entra em `<resolucao>` com o `BLOCO_RESOLUCAO` (`worker/prompt.mjs`). Lógica não passa pelo esqueleto de análise do SUAS.
- **Quando não roda:** seguimento e ajuste (não trazem o enunciado), prova com 3 questões ou mais (estouraria a cota), tema de suicídio, cota do dia esgotada, `RESOLUCAO="desligado"`. `CONFERENCIA_RESOLUCAO="desligado"` faz um caderno só. Falha, formato errado ou cota: a resposta segue na passada única de antes.
- **Custo:** 2 a 3 chamadas a mais por questão. Vale acompanhar a cota diária nos primeiros dias.
- **Modelos de raciocínio:** o esqueleto de análise, a auditoria, a resolução e a conferência usam `gpt-oss-120b` e `gpt-oss-20b` por padrão (`wrangler.toml` troca ou volta ao Llama). Eles gastam tokens pensando antes do texto, então o teto sobe conforme o esforço (`low` 1000, `medium` 2000, `high` 5000). Desde a v0.132.0 a **resposta final** também é do `gpt-oss-120b` (`worker/pensamento.mjs`), com o 70B de reserva; desenho e tema de suicídio seguem no 70B. A cadeia de `chamarIA` é: modelo do passo, depois `MODELO` (70B), depois `MODELO_RESERVA`; cada um assume se o anterior falhar ou devolver texto vazio.
- Testes: `tests/resolver.test.mjs`.

**Melhorias da v0.9.2**
- **Mais campos:** além de fato, fonte, exceção, o que falta e caminho, o esqueleto traz `ALTERNATIVA` (o outro caminho razoável e o que ele custa) e `RISCO` (o cuidado ético ou legal que não pode se perder). A resposta final oferece a alternativa em uma frase e traz o cuidado no ponto em que ele pesa. A IA também testa a própria conclusão ("e se o contrário fosse verdade?", "e se a família recusar?") e segue uma ordem de peso das fontes (conversa, lei ou decreto, orientação técnica, leitura profissional).
- **Segunda busca:** quando as normas lidas não cobrem a pergunta, o passo devolve `BUSCA` (2 a 6 palavras-chave, sem dado de pessoa). O Worker busca de novo e junta até 2 trechos novos às normas que a resposta final vai ler, e as fontes mostradas acompanham.
- **Conferência do rascunho:** artigo, lei ou valor em R$ que o rascunho cite e que não esteja nas fontes lidas, na ficha, na base do app nem na conversa vira uma linha `ATENCAO`, e a resposta final é instruída a não usar a citação.
- **Seguimento:** "e se ela recusar?" logo depois de uma pergunta de análise também passa pelo passo (`pedeAnalise(pergunta, modo, historico)`).
- O passo agora pode usar até 560 tokens.

## PDF no aparelho (v0.14.0, `shared/pdf.mjs`)
Mesmo princípio do cálculo e da rota: o que precisa ser exato e pode ter dado de família é feito por programa, no aparelho. `lerPedidoDePdf` divide o pedido em cláusulas (por "e" antes de verbo, vírgula, ponto e vírgula), tira o que está entre aspas (texto e valores nunca são adivinhados) e devolve uma lista de operações; `editarPdf` as aplica com pdf-lib na ordem. Tudo que é desenhado usa o sistema "visual" da página e converte para as coordenadas reais, então número e carimbo ficam certos em página girada. Erro de página inexistente, campo não achado ou imagem ausente **aborta com mensagem** e não devolve arquivo pela metade. O que o programa não faz (tarja, texto existente, compressão, OCR, senha, assinatura digital) é reconhecido e explicado em vez de ir para a IA. A IA conhece o recurso por `worker/prompt.mjs`, pela ficha de si e pela habilidade `pdf-editar-no-aparelho`, mas nunca recebe o arquivo. Testes: `tests/pdf.test.mjs`.

## Revisão de português no aparelho (v0.17.0)
`shared/revisao-texto.mjs`: `revisarTexto(texto)` e `respostaDeRevisao(pergunta)`. O cliente trata "corrija/revise a ortografia e a gramática: ..." antes do filtro de dado pessoal (`tipo: 'revisao'`, `sensivel: true`, fora do histórico). Sem IA e sem rede; só erros objetivos.


## Espanhol (v0.18.0)

- `shared/espanhol-dados.mjs`: glossário PT↔ES, falsos amigos, frases por situação e espanhol da Venezuela (só vocabulário, sem dado de pessoa).
- `shared/espanhol.mjs`: detecção de idioma (`espDetectarIdioma`), idioma da resposta (`espIdiomaDoPedido`), termos em português para a busca (`espParaBusca`), instrução de idioma para a IA (`espInstrucaoParaIA`) e respostas locais sem IA (`espRespostaLocal`).
- `shared/crise.mjs`: `detectarCrise` agora cobre português e espanhol; o cartão vem no idioma da mensagem, com os mesmos números do Brasil. Padrões ambíguos ("me pega") só valem com complemento de agressão.
- `shared/pii.mjs`: padrões de nome, tratamento, cédula/passaporte, telefone, nascimento e endereço em espanhol.
- `worker/handler.mjs` e `worker/prompt.mjs`: a busca de normas e a escolha de roteiros recebem os termos em português; o prompt ganha o bloco `IDIOMA`; o aviso de dado pessoal sai em espanhol.
- `client/paulus.mjs`: respostas locais de vocabulário e frases antes da IA.

## Inglês (v0.19.0)

Mesmo molde do espanhol; o espanhol não mudou.

- `shared/ingles-dados.mjs`: glossário PT↔EN, falsos amigos, frases por situação e inglês/crioulo da Guiana (só vocabulário, sem dado de pessoa). O nome oficial do serviço fica em português.
- `shared/ingles.mjs`: detecção de idioma (`ingDetectarIdioma`), termos em português para a busca (`ingParaBusca`), bloco de instrução para a IA (`ingInstrucaoParaIA`) e respostas locais (`ingRespostaLocal`). Todos os nomes têm prefixo `ing`/`ING_` porque o navegador recebe os módulos num arquivo só (sem conflito de nomes).
- `shared/idioma.mjs`: ponto único que o Worker e o cliente usam (`idiomaDoPedido`, `paraBusca`, `instrucaoDeIdioma`, `avisoPessoalNoIdioma`, `respostaLocalDeIdioma`). Resposta: `pt`, `es` ou `en`; mensagem curta e neutra ("ok") herda o idioma da conversa.
- `shared/crise.mjs`: `detectarCrise` cobre português, espanhol e inglês; os padrões em inglês valem mesmo quando o detector de idioma não tem certeza. Em texto em inglês, o detector do português só vale para emergência de saúde (cartão traduzido). Pergunta técnica e expressões ("die laughing", "hit me with a ball") não disparam.
- `shared/pii.mjs`: nome, tratamento (Mr/Mrs), "I am + nome", passport/ID, phone, nascimento e endereço em inglês.
- `shared/pedido.mjs`: cumprimentos em inglês são saudação.
- `worker/handler.mjs`, `worker/prompt.mjs` e `client/paulus.mjs`: passam a usar `shared/idioma.mjs`. A resposta local do cliente vem com `tipo: 'ingles'` (e `'espanhol'` no espanhol).
- Testes: `tests/ingles.test.mjs`.
