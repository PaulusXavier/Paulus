# Avisos com o app fechado (Web Push)

Sem isto, a agenda só avisa com o Paulus aberto ou em segundo plano. Com isto, o **Worker** manda o aviso na hora certa, mesmo com o app fechado e o celular bloqueado.

## Como funciona (e o que o servidor vê)

1. No app, em **Agenda → Avisos → "Avisar mesmo com o app fechado"**, o navegador cria uma assinatura de push e o app a registra no Worker.
2. O app entrega ao Worker a lista dos próximos 14 dias: **hora**, um **código (hash)** e um **bloco cifrado**. A chave que cifra o bloco (AES-256-GCM) é criada no aparelho e fica no IndexedDB dele; **nunca sai do aparelho**.
3. Um **Durable Object** (um por usuário, SQLite) acorda por alarme na hora de cada aviso e o envia ao serviço de push do navegador (Google, Mozilla, Apple ou Microsoft), com a assinatura VAPID do Worker e criptografia RFC 8291.
4. O `sw.js` do aparelho decifra o bloco e mostra a notificação (com **Concluir** e **+10 min**; lembretes do chat têm **+10 min** e **+1 h**).

O Worker e o armazenamento dele veem só: a hora do aviso, o código e um bloco ilegível. **O texto das anotações não é visto.** "Esconder o texto na tela bloqueada" continua valendo (o texto escondido é o que vai cifrado).

## Ligar (uma vez)

```
node scripts/gerar-vapid.mjs
```

1. Copie `VAPID_PUBLICA` e `VAPID_CONTATO` para o `[vars]` do `wrangler.toml` (descomente as linhas).
2. `npx wrangler secret put VAPID_PRIVADA` e cole a linha JSON que o script mostrou. **Não** grave a chave privada no Git.
3. `npx wrangler deploy`. A primeira publicação aplica a migração do Durable Object (`push-v1`); nada precisa ser criado no painel.
4. No celular/computador: abra o Paulus **instalado** (no Android: menu ⋮ → "Instalar app"), permita as notificações e ligue **Avisar mesmo com o app fechado**. Use **Testar com o app fechado**: feche o app e o aviso chega em 10 s.

Exige o **login do Paulus ligado** (senha ou Firebase): o Worker usa a conta para separar os avisos de cada pessoa. Sem VAPID configurado, o recurso fica desligado e o resto do Worker não muda.

## Resumo da manhã (v0.66.0)

Agenda → Avisos → **Resumo do dia, às** (sugestão: 07:00). Ao ligar "Avisar mesmo com o app fechado" pela primeira vez, o Paulus já liga o resumo às 07:00 (mude o horário ou desligue ali mesmo). O aviso traz, nesta ordem: feriado/MDS do dia, as anotações de hoje, anotações atrasadas, próximos dias, **🏠 parcela do apartamento** (até 10 dias antes), **💸 contas** que vencem em até 7 dias, **⚠ contas em atraso** e o **tempo** do dia (máxima, mínima, chance de chuva).

- **Todos os dias, não só hoje:** o app agenda o resumo (e o "Resumo de amanhã", se ligado) para cada um dos próximos 14 dias. Antes só o de hoje era agendado, então com o app fechado por um dia o das 7h seguintes não chegava.
- **O que vai ao servidor:** só a hora e um bloco cifrado, como nos outros avisos. As contas e a parcela vêm dos painéis Despesas e Apartamento *no último momento em que o app sincronizou*: pagou uma conta em outro aparelho? Abra o Paulus uma vez para o próximo resumo refletir isso.
- **O tempo é buscado na hora da entrega:** o bloco cifrado leva só a posição (arredondada, ~1 km) e o dia; o service worker pergunta ao Open-Meteo quando o aviso chega (até 4 s). Sem rede, usa a frase salva (só hoje e amanhã, previsão com até 36 h); sem nenhuma, o aviso sai sem a linha do tempo. A posição vem de **Tempo** (botão ao lado do relógio); sem ela, Boa Vista.
- **"Esconder o texto na tela bloqueada"** esconde tudo: sai só "Seu resumo do dia está pronto" e a posição nem é enviada.
- **"No resumo do dia, incluir contas, parcela do apartamento e tempo"** (Avisos) desliga as três linhas e deixa só a agenda.
- **Limite de tamanho:** o Worker descarta em silêncio bloco acima de 2000 caracteres cifrados. O corpo do aviso é encurtado para caber (`pushAjusta`), com "…" no fim.
- Código: `console/hoje.js` (`extrasManha`, `linhasManha`, `climaLinha`), `console/agenda.js` (`dailyText(dia)`, `pushItens`), `sw.js` (`climaAoVivo`). Testes: `tests/resumo-manha.test.mjs`.

## Cota e limites

- Durable Objects com SQLite e alarmes funcionam no plano gratuito (limites diários generosos para uso individual).
- Até 5 aparelhos por usuário, 300 avisos por aparelho, 15 dias à frente, bloco de até 2000 caracteres.
- Aviso que não pôde ser entregue é tentado 3 vezes; passadas 6 h, é descartado. Assinatura que o navegador encerrou (404/410) é apagada.
- Só serviços de push conhecidos são aceitos como destino (`fcm.googleapis.com`, `*.push.services.mozilla.com`, `*.push.apple.com`, `*.notify.windows.com`).

## O que ainda depende do aparelho

- Os resumos (do dia e de amanhã) usam o que está marcado **na última vez que o app sincronizou**. Anotações mudadas em outro aparelho entram quando o Paulus abrir de novo.
- No Android, deixe a bateria do app em **Sem restrições** (Configurações → Apps → Paulus → Bateria) e não "force a parada" do app: isso cancela o push.
- No iPhone/iPad, o push só funciona com o Paulus **adicionado à Tela de Início** (iOS 16.4+).
- Se o navegador trocar a assinatura, o app a renova na próxima abertura.
- Com o Paulus visível na tela, quem avisa é o próprio app (o sistema não repete).

## Trocar as chaves

Gere outro par e repita os passos. As assinaturas antigas deixam de valer: ligue de novo no app.
