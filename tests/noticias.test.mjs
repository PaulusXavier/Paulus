import test from 'node:test';
import assert from 'node:assert/strict';
import { ntcPedido, ntcResposta } from '../shared/noticias.mjs';
import { buscarNoticias, lerFeed, juntarFontes, resumoDe } from '../worker/noticias.mjs';

const AGORA = new Date('2026-12-17T18:00:00Z'); // 14h em Boa Vista
const rss = (itens) => '<rss><channel>' + itens.map(([t, u, d, s]) => `<item><title><![CDATA[${t}]]></title><link>${u}</link><pubDate>${d}</pubDate>${s ? `<source url="https://x.org">${s}</source>` : ''}</item>`).join('') + '</channel></rss>';

test('reconhece o pedido de notícias e suas variações', () => {
  assert.deepEqual(ntcPedido('Principais notícias do dia'), { regiao: 'brasil' });
  assert.deepEqual(ntcPedido('quais são as principais notícias de hoje em Roraima?'), { regiao: 'roraima' });
  for (const f of ['notícias', 'manchetes de hoje', 'me mostre as últimas notícias', 'Paulus, quais as notícias do dia?', 'o que está acontecendo hoje', 'notícias de Boa Vista'])
    assert.ok(ntcPedido(f), f);
  for (const f of ['como escrever notícias do dia para o mural do CRAS', 'notícias falsas e psicologia', 'notícias sobre o Bolsa Família', 'o que aconteceu com o Bolsa Família'])
    assert.equal(ntcPedido(f), null, f);
});

test('lê RSS e Atom e tira o veículo do título do Google', () => {
  const g = lerFeed(rss([['Governo anuncia plano - Folha', 'https://n.google.com/a', 'Thu, 17 Dec 2026 17:00:00 GMT', 'Folha']]), 12, AGORA);
  assert.equal(g[0].titulo, 'Governo anuncia plano');
  assert.equal(g[0].fonte, 'Folha');
  assert.equal(g[0].hora, 'hoje 13:00');
  const a = lerFeed('<feed><entry><title>Atom A</title><link href="https://ex.org/atom"/><updated>2026-12-16T12:00:00Z</updated></entry></feed>', 12, AGORA);
  assert.equal(a[0].url, 'https://ex.org/atom');
  assert.equal(a[0].hora, '16/12 08:00');
});

test('junta fontes: intercala, tira repetidas e matérias velhas', () => {
  const L = [
    { nome: 'A', itens: [{ titulo: 'Senado aprova reforma do setor elétrico', url: 'https://a/1', hora: '', ts: AGORA - 3600e3, fonte: '' }, { titulo: 'Chuva forte em Manaus', url: 'https://a/2', hora: '', ts: AGORA - 7200e3, fonte: '' }] },
    { nome: 'B', itens: [{ titulo: 'Senado aprova a reforma do setor elétrico', url: 'https://b/1', hora: '', ts: AGORA - 1800e3, fonte: '' }, { titulo: 'Notícia de 5 dias atrás', url: 'https://b/2', hora: '', ts: AGORA - 5 * 86400e3, fonte: '' }, { titulo: 'Dólar fecha em queda', url: 'https://b/3', hora: '', ts: AGORA - 600e3, fonte: '' }] }
  ];
  const r = juntarFontes(L, 10, AGORA);
  assert.deepEqual(r.itens.map((n) => n.url), ['https://a/1', 'https://a/2', 'https://b/3']);
  assert.deepEqual(r.fontes, ['A', 'B']);
});

test('uma fonte fora do ar não derruba as outras', async () => {
  const d = await buscarNoticias('brasil', async (u) => {
    if (u.includes('google')) throw new Error('fora');
    if (u.includes('g1.globo')) return { ok: true, text: async () => rss([['Manchete A', 'https://exemplo.org/a', 'Thu, 17 Dec 2026 17:00:00 GMT']]) };
    return { ok: false, status: 503, text: async () => '' };
  }, AGORA);
  assert.deepEqual(d.fontes, ['g1']);
  assert.equal(d.falhas, 2);
  const txt = ntcResposta(d);
  assert.match(txt, /> \*\*1\. \[Manchete A\]\(https:\/\/exemplo\.org\/a\)\*\*\n> g1 · hoje 13:00/);
  assert.match(txt, /Quinta-feira, 17 de dezembro/);
  assert.match(txt, /2 fontes não responderam/);
});

test('sem nenhuma fonte, avisa sem inventar', async () => {
  const d = await buscarNoticias('roraima', async () => { throw new Error('fora'); }, AGORA);
  assert.equal(d.itens.length, 0);
  assert.match(ntcResposta(d), /Não consegui ler/);
});

test('resumo: pega o texto da matéria, corta lista de "veja também" e ignora o que só repete o título', () => {
  const g1 = '<item><title>Chuva atinge Boa Vista</title><description><![CDATA[<img src="x.jpg"/><p>A chuva forte alagou ruas do Centro e do bairro Cauamé nesta quinta. Moradores relatam trânsito lento.</p><ul><li><a href="y">Veja também outra coisa</a></li></ul>]]></description></item>';
  assert.equal(resumoDe(g1, 'Chuva atinge Boa Vista'), 'A chuva forte alagou ruas do Centro e do bairro Cauamé nesta quinta. Moradores relatam trânsito lento.');
  const goog = '<item><title>Dólar fecha em queda - Folha</title><description>&lt;ol&gt;&lt;li&gt;&lt;a href="z"&gt;Dólar fecha em queda&lt;/a&gt;&amp;nbsp;Folha&lt;/li&gt;&lt;/ol&gt;</description></item>';
  assert.equal(resumoDe(goog, 'Dólar fecha em queda'), '');
  const longo = '<item><description>' + 'Texto bem comprido sem ponto final nenhum '.repeat(10) + '</description></item>';
  assert.ok(resumoDe(longo, 'x').length <= 222 && resumoDe(longo, 'x').endsWith('…'));
});

test('a resposta separa destaques (com resumo) das demais notícias', () => {
  const itens = Array.from({ length: 6 }, (_, i) => ({ titulo: 'Título ' + (i + 1), url: 'https://e.org/' + i, hora: 'hoje 1' + i + ':00', fonte: 'g1', resumo: i === 0 ? 'Resumo da primeira matéria, com contexto suficiente.' : '' }));
  const t = ntcResposta({ regiao: 'brasil', itens, fontes: ['g1'], atualizado: '14:00', dia: 'Quinta-feira, 17 de dezembro', falhas: 0 });
  assert.match(t, /#### Em destaque/);
  assert.match(t, /> Resumo da primeira matéria/);
  assert.match(t, /#### Mais notícias\n\n- \[Título 5\]\(https:\/\/e\.org\/4\) — g1 · hoje 14:00/);
  assert.equal((t.match(/^> \*\*/gm) || []).length, 4);
});

test('foto da matéria: media:content, enclosure ou <img> da descrição; só https; cartões para o console', async () => {
  const { imagemDe } = await import('../worker/noticias.mjs');
  const { ntcCartoes } = await import('../shared/noticias.mjs');
  assert.equal(imagemDe('<media:content url="https://s.glbimg.com/a.jpg" medium="image"/>'), 'https://s.glbimg.com/a.jpg');
  assert.equal(imagemDe('<enclosure url="https://x.org/f.png" type="image/png" length="1"/>'), 'https://x.org/f.png');
  assert.equal(imagemDe('<description><![CDATA[<img src="https://x.org/i.jpg"> texto]]></description>'), 'https://x.org/i.jpg');
  assert.equal(imagemDe('<media:content url="http://x.org/a.jpg" medium="image"/>'), '');
  assert.equal(imagemDe('<enclosure url="https://x.org/a.mp3" type="audio/mpeg"/>'), '');
  const it = lerFeed('<rss><channel><item><title>Título longo da matéria de hoje</title><link>https://g/1</link><pubDate>Thu, 17 Dec 2026 17:00:00 GMT</pubDate><media:content url="https://s.glbimg.com/a.jpg" medium="image"/></item></channel></rss>', 5, AGORA);
  assert.equal(it[0].imagem, 'https://s.glbimg.com/a.jpg');
  const c = ntcCartoes({ regiao: 'brasil', itens: [it[0], { titulo: 'x', url: 'javascript:alert(1)' }] });
  assert.equal(c.itens.length, 1);
  assert.equal(c.itens[0].imagem, 'https://s.glbimg.com/a.jpg');
  assert.equal(ntcCartoes({ itens: [] }), null);
});
