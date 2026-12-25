# Pesquisa pública e lembretes no Paulus

## Pesquisa em segundo plano

No console, use `/pesquisar pergunta`. O Worker cria uma investigação durável (`POST /investigacao`), e o console consulta `GET /investigacao/{id}` até o término. O identificador fica no `localStorage` deste aparelho para que uma recarga possa retomar o acompanhamento. A resposta mostra as fontes usadas e o estado da verificação. Links não encontrados nas fontes lidas são removidos da síntese; citações entre aspas não encontradas são marcadas. Essa conferência é mecânica e não valida a qualidade lógica ou a veracidade da fonte.

O Worker busca a pergunta como foi escrita e mais até três consultas curtas, no DuckDuckGo e no Bing (DuckDuckGo Lite e Wikipédia de reserva), lê até 6 páginas (8 se várias falharem) e responde citando as fontes por número. Sites oficiais têm prioridade. Se a cota da Cloudflare acabar, a redação passa à IA externa (`IA_EXTERNA_*`, quando configurada; nunca em tema de suicídio ou autolesão) ou mostra os trechos das fontes. PDFs ainda não são lidos pela investigação.

### Tavily (opcional)

Buscador extra com cota gratuita mensal, útil se o DuckDuckGo e o Bing recusarem o Worker. Crie a chave em app.tavily.com e rode `npx wrangler secret put BUSCA_TAVILY_CHAVE`. Só o texto da pesquisa é enviado (já filtrado de dado pessoal).

A investigação exige o Workflow `INVESTIGACAO` configurado no Worker. A pergunta passa pelo filtro de dados pessoais antes de qualquer busca. Não inclua informações identificáveis de pessoas atendidas.

## Lembretes

Os comandos `me lembre de X amanhã às 15h`, `meus lembretes`, `cancelar lembrete X`, `silenciar lembretes` e `ativar lembretes` são processados no aparelho. O agendamento fica no `localStorage`; o aviso dispara apenas com o Paulus aberto. Notificações do sistema são opcionais e dependem da permissão do navegador. Não use lembretes para dados sensíveis.

## Apagar e desfazer

As anotações apagadas podem ser restauradas pelo botão Desfazer enquanto o recibo local estiver válido (até 10 minutos). A memória local exige confirmação explícita antes de ser apagada. Desfazer uma anotação grava novamente no Firestore com o mesmo identificador.
