import test from 'node:test';
import assert from 'node:assert/strict';
import { buscarWeb } from '../worker/pesquisa-web.mjs';
const resp = (corpo, tipo, status = 200) => new Response(corpo, { status, headers: { 'content-type': tipo } });
test('DuckDuckGo sem resultado cai no Bing', async () => {
  const fetchFn = async (u) => u.includes('duckduckgo') ? resp('<html></html>', 'text/html')
    : resp('<rss><item><title>CRAS em Boa Vista</title><link>https://exemplo.org/cras</link><description>Lista</description></item></rss>', 'application/rss+xml');
  const r = await buscarWeb('CRAS Boa Vista', { fetchFn });
  assert.equal(r[0].url, 'https://exemplo.org/cras');
});
test('DuckDuckGo e Bing fora: usa a Wikipédia', async () => {
  const fetchFn = async (u) => u.includes('wikipedia') ? resp(JSON.stringify({ query: { search: [{ title: 'Boa Vista', snippet: 'capital' }] } }), 'application/json') : resp('', 'text/html', 403);
  const r = await buscarWeb('Boa Vista', { fetchFn });
  assert.equal(r[0].url, 'https://pt.wikipedia.org/wiki/Boa_Vista');
});
