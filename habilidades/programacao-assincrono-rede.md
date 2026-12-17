---
id: programacao-assincrono-rede
nome: Programação: código assíncrono e falhas de rede
quando: fetch com tempo limite; erro de rede no código; promise sem await; async await erro; abortcontroller; sem internet no app; tentar de novo na rede
---
- Rede falha: tempo estoura, o servidor devolve erro, o aparelho está sem sinal. Todo `fetch` precisa de tempo limite, de checagem de `resposta.ok` e de mensagem clara para a pessoa.
- Tempo limite: `const c = new AbortController(); const t = setTimeout(() => c.abort(), 8000); await fetch(url, { signal: c.signal }); clearTimeout(t);`.
- `async` devolve Promise. `await` esquecido entrega a Promise em vez do valor, e erro sem `await` dentro de `try` escapa do `catch`.
- Várias chamadas independentes: `Promise.all` (falha se uma falhar) ou `Promise.allSettled` (devolve o resultado de cada uma).
- Tentar de novo: poucas vezes, com espera crescente, e só para erro que pode passar (rede, 503); nunca repita o que não é seguro repetir.
- Caminho sem rede: quando der, o app deve funcionar com o que há no aparelho e dizer o que ficou de fora.
- Testar sem rede de verdade: passe uma função falsa no lugar do `fetch` (injeção) e simule sucesso, erro e demora.
- Não envie dado pessoal para fora sem necessidade; o texto buscado em serviço externo também é dado que sai do aparelho.
