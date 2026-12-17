import test from 'node:test';
import assert from 'node:assert/strict';
import { ntcPedido, ntcResposta } from '../shared/noticias.mjs';
import { buscarNoticias } from '../worker/noticias.mjs';

test('reconhece o pedido de notícias', () => {
  assert.deepEqual(ntcPedido('Principais notícias do dia'), { regiao: 'brasil' });
  assert.deepEqual(ntcPedido('quais são as principais notícias de hoje em Roraima?'), { regiao: 'roraima' });
  assert.equal(ntcPedido('como escrever notícias do dia para o mural do CRAS'), null);
});
test('lê o RSS e passa à próxima fonte quando uma falha', async () => {
  let n = 0;
  const d = await buscarNoticias('brasil', async () => {
    if (n++ === 0) throw new Error('fora');
    return { ok: true, text: async () => '<rss><item><title><![CDATA[Manchete A]]></title><link>https://exemplo.org/a</link><pubDate>Wed, 16 Dec 2026 12:00:00 GMT</pubDate></item></rss>' };
  });
  assert.equal(d.fonte, 'g1');
  assert.match(ntcResposta(d), /\[Manchete A\]\(https:\/\/exemplo\.org\/a\)/);
});
