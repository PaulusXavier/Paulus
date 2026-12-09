---
id: programacao-worker-cloudflare
nome: Programação: Cloudflare Workers
quando: cloudflare worker; worker da cloudflare; wrangler deploy; erro no worker; limite do worker; worker ia cloudflare
---
- Estrutura do projeto: `wrangler.toml` aponta `main` para `worker/index.mjs`; a lógica fica em `worker/handler.mjs`. Publicar: `npx wrangler deploy` (o `[build]` do wrangler.toml gera os JSONs antes).
- O Worker recebe `Request` e devolve `Response`; não há disco, então dados vêm importados (JSON do build) ou de bindings (`env.AI`, Durable Objects, variáveis).
- Plano gratuito: limite de tamanho do pacote (cerca de 3 MB compactado) e de tempo de CPU por requisição. Para economizar: não importe JSON pesado sem necessidade, use bases compactas e evite laço sobre a base inteira a cada pergunta.
- Variáveis em `[vars]` do wrangler.toml; segredo com `npx wrangler secret put NOME`, nunca no código nem no Git.
- Depurar: `npx wrangler dev` (local) e `npx wrangler tail` (log ao vivo). Erro 1101 é exceção não tratada: envolva em try/catch e devolva JSON de erro claro.
- CORS: responda ao `OPTIONS` e só libere as origens do próprio Paulus.
- Antes de publicar: `npm test` e `npm run build`.
