import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { flmPedido, flmResposta, flmChave, flmFiltrar, flmCartoes } from '../shared/cinema.mjs';
import { lerSuperK, lerAraujo, lerSessoesIngresso, buscarCinemas, textosDaPagina } from '../worker/cinema.mjs';

const AGORA = new Date('2026-12-19T19:30:00Z'); // 15h30 em Boa Vista

// Páginas de exemplo no formato que os sites mostram (títulos, classificação, gênero, duração, sessões).
const SUPERK = `<html><body><h3>Filmes em cartaz</h3>
<div><a href="#"><img alt="Pôster do filme DUNA"></a><span>14</span><em>Lançamento</em><h4><a href="https://cinesuperk.com/cartaz/index.php?filme=duna%3A-parte-3">DUNA: PARTE 3</a></h4><p>Ficção Científica • 151 min</p><a class="b" href="https://cinesuperk.com/cartaz/index.php?filme=duna%3A-parte-3">Comprar ingresso</a></div>
<div><span>14</span><em>Lançamento</em><h4><a href="/cartaz/index.php?filme=vingadores%3A-doutor-destino">VINGADORES: DOUTOR DESTINO</a></h4><p>Ação, Aventura • 150 min</p><a href="/cartaz/index.php?filme=vingadores%3A-doutor-destino">Comprar ingresso</a></div>
<div><span>12</span><em>Lançamento</em><h4><a href="/cartaz/index.php?filme=enfeiticadas">ENFEITIÇADAS: BEM-VINDOS A HEXE</a></h4><p>Animação • 109 min</p><a href="/cartaz/index.php?filme=enfeiticadas">Comprar ingresso</a></div>
<h3>Próximos lançamentos</h3>
<div><span>Em breve</span><h4><a href="/em-breve/index.php?filme=jumanji">JUMANJI- MUNDO REAL</a></h4><p>Ação, Aventura • Estreia 07/01 • 90 min</p></div></body></html>`;

const dia = (rotulo, filmes) => filmes.map(([titulo, id, slug, cl, gen, dur, sess]) =>
  `<div><span>${rotulo}</span><a href="https://cinearaujo.com.br/multiplex-patio-roraima/filme/${id}/${slug}">${titulo}</a><ul><li>Assista ao trailer</li><li><a href="https://cinearaujo.com.br/multiplex-patio-roraima/filme/${id}/${slug}">Ver informações</a></li></ul>` +
  `<h2>${titulo}</h2><a href="https://cinearaujo.com.br/multiplex-patio-roraima/filme/${id}/${slug}">${titulo}</a>${cl ? `<span>${cl}</span>` : ''}<p><strong>Gênero:</strong> ${gen}</p>${dur ? `<p>Duração: ${dur}</p>` : ''}<p>Distribuição: X</p>` +
  `<div>sala 2</div><div>DUB</div>${sess}</div>`).join('');
const exp = (h) => `<span>expirado ${h}</span>`;
const comprar = (h) => `<a href="https://checkout.ingresso.com/?sessionId=1">comprar ${h}</a>`;
const ARAUJO = `<html><body><nav><a href="#pre">Pré-Venda</a></nav><p>Hoje 19 Dez Amanhã 20 Dez</p>` +
  dia('', [['Vingadores: Doutor Destino', 15049, 'vingadores-doutor-destino', '14', 'Aventura e Ação', '2h 45min', exp('11:30') + comprar('18:10') + comprar('21:30') + '<span>Esgotado 22:00</span>']]) +
  dia('Estreia', [['Duna - Parte Três', 16894, 'duna-parte-tres', '14', 'Ficção-científica, Aventura e Ação', '2h 20min', exp('13:40') + exp('17:00')]]) +
  dia('', [['Os Farofeiros 3', 16672, 'os-farofeiros-3', '12', 'Comédia', '1h 43min', exp('11:30')]]) +
  // outro dia: o Vingadores repete
  dia('', [['Vingadores: Doutor Destino', 15049, 'vingadores-doutor-destino', '14', 'Aventura e Ação', '2h 45min', comprar('12:30')]]) +
  dia('', [['Galinha Pintadinha - O Filme', 16929, 'galinha-pintadinha-o-filme', 'L', 'Animação', '1h 23min', comprar('12:10')]]) +
  '<h3>Pré-Venda</h3>' +
  dia('', [['BTS World Tour ´Arirang´ in Jakarta Live Viewing', 17824, 'bts-world-tour', 'A12', 'Show', '3h 15min', '<span>Esgotado 13:00</span>']]) +
  dia('', [['Nosso Lar 3: Vida Eterna', 16860, 'nosso-lar-3-vida-eterna', '', 'Drama', '', comprar('20:45')]]) +
  dia('', [['Nosso Lar 3: Vida Eterna', 16860, 'nosso-lar-3-vida-eterna', '', 'Drama', '', comprar('20:45')]]) +
  `<footer><a href="#">Pré-Venda</a></footer></body></html>`;
const INGRESSO_VAZIO = '[]';

test('pedido: reconhece "filmes em cartaz" e variações; deixa o resto para a IA', () => {
  for (const f of ['filmes em cartaz', 'quais filmes estão em cartaz hoje?', 'o que está passando no cinema', 'me traga os filmes em cartaz em Boa Vista', 'Paulus, cinema hoje', 'filmes em cartaz'])
    assert.ok(flmPedido(f), f);
  for (const f of ['sessão de grupo no CRAS', 'programação do CRAS', 'filme sobre psicologia', 'como escrever um roteiro de filme', 'recomende um filme de terror', 'qual o horário do CRAS hoje'])
    assert.equal(flmPedido(f), null, f);
});

test('chave: o mesmo filme com grafias diferentes entre os cinemas', () => {
  assert.equal(flmChave('DUNA: PARTE 3'), flmChave('Duna - Parte Três'));
  assert.notEqual(flmChave('Nosso Lar 3'), flmChave('Nosso Lar 2'));
});

test('Cine Super K: título, classificação, gênero e duração; ignora "em breve" e o botão repetido', () => {
  const r = lerSuperK(SUPERK);
  assert.equal(r.status, 'ok');
  assert.deepEqual(r.filmes.map((f) => f.titulo), ['DUNA: PARTE 3', 'VINGADORES: DOUTOR DESTINO', 'ENFEITIÇADAS: BEM-VINDOS A HEXE']);
  assert.equal(r.filmes[0].classificacao, '14');
  assert.equal(r.filmes[0].generos, 'Ficção Científica');
  assert.equal(r.filmes[0].duracao, '2h 31min');
  assert.equal(r.filmes[2].duracao, '1h 49min');
  assert.equal(r.filmes[1].url, 'https://cinesuperk.com/cartaz/index.php?filme=vingadores%3A-doutor-destino');
});

test('Cine Araújo: filmes, estreia, pré-venda e só as sessões de hoje que ainda não passaram', () => {
  const r = lerAraujo(ARAUJO);
  assert.equal(r.status, 'ok');
  const por = Object.fromEntries(r.filmes.map((f) => [f.titulo, f]));
  assert.deepEqual(Object.keys(por), ['Vingadores: Doutor Destino', 'Duna - Parte Três', 'Os Farofeiros 3', 'Galinha Pintadinha - O Filme', 'BTS World Tour ´Arirang´ in Jakarta Live Viewing', 'Nosso Lar 3: Vida Eterna']);
  const v = por['Vingadores: Doutor Destino'];
  assert.equal(v.classificacao, '14'); assert.equal(v.generos, 'Aventura e Ação'); assert.equal(v.duracao, '2h 45min');
  assert.deepEqual(v.sessoes.map((s) => ({ hora: s.hora, esgotado: s.esgotado })), [{ hora: '18:10', esgotado: false }, { hora: '21:30', esgotado: false }, { hora: '22:00', esgotado: true }]);
  assert.equal(por['Duna - Parte Três'].estreia, true);
  assert.equal(por['Duna - Parte Três'].sessoesHoje, 0);                 // só sessões já passadas hoje
  assert.equal(por['Os Farofeiros 3'].estreia, false);
  assert.equal(por['Galinha Pintadinha - O Filme'].classificacao, 'L');
  assert.equal(por['Galinha Pintadinha - O Filme'].sessoesHoje, null);    // não passa hoje: não mostra sessão de outro dia como se fosse de hoje
  assert.equal(por['Galinha Pintadinha - O Filme'].preVenda, false);
  assert.equal(por['BTS World Tour ´Arirang´ in Jakarta Live Viewing'].preVenda, true);
  assert.equal(por['Nosso Lar 3: Vida Eterna'].preVenda, true);
  assert.equal(por['Nosso Lar 3: Vida Eterna'].classificacao, '');
  assert.equal(r.filmes.filter((f) => /Nosso Lar/.test(f.titulo)).length, 1);   // repetido por dia: entra uma vez
  assert.equal(v.url, 'https://cinearaujo.com.br/multiplex-patio-roraima/filme/15049/vingadores-doutor-destino');
});

test('Cine Araújo: página de um dia só não afirma sessões de "hoje"', () => {
  const um = dia('', [['Filme X', 1, 'filme-x', '10', 'Drama', '1h 30min', comprar('20:00')]]);
  const r = lerAraujo('<html><body>' + um + '</body></html>');
  assert.equal(r.filmes[0].sessoesHoje, null);
  assert.deepEqual(r.filmes[0].sessoes, []);
});

// recorte de uma resposta real da API do Ingresso (cinema de São Paulo, capturada em 29/11/2026)
const SESSOES = JSON.parse(readFileSync(new URL('./fixture-ingresso-sessoes.json', import.meta.url), 'utf8'));
const ing = (u, dias = SESSOES) => ({ ok: true, status: 200, text: async () => JSON.stringify(
  u.endsWith('/states') ? [{ uf: 'RR', cities: [{ id: '9', urlKey: 'boa-vista' }] }] : u.includes('/theaters/') ? { items: [{ id: '77', urlKey: 'cine-yanomax' }] } : dias) });

test('Cine Yanomax pela API do Ingresso: pôster, classificação, versão e sessões que ainda não passaram', async () => {
  const pedidos = [];
  const d = await buscarCinemas(async (u) => { pedidos.push(u); if (!u.includes('api-content')) throw new Error('fora'); return ing(u); }, new Date('2026-11-29T21:00:00-03:00'));
  assert.ok(pedidos.includes('https://api-content.ingresso.com/v0/sessions/city/9/theater/77/partnership/home'));
  const y = d.cinemas[2];
  assert.equal(y.status, 'ok');
  assert.match(y.filmes[0].imagem, /^https:\/\//); assert.match(y.filmes[0].url, /^https:\/\/www\.ingresso\.com\/filme\//);
  assert.equal(y.filmes[0].classificacao, '16');
  const agora = new Date('2026-11-29T21:00:00-03:00');
  for (const s of y.filmes.flatMap((f) => f.sessoes)) assert.ok(s.hora > '19:59', s.hora);
  assert.ok(y.filmes.some((f) => f.amanha.length));
  assert.ok(lerSessoesIngresso(SESSOES, agora).filmes.some((f) => f.sessoesHoje === 0 || f.sessoes.length));
  assert.equal(lerSessoesIngresso([], agora).status, 'sem_sessoes');
  assert.ok(flmCartoes(d).cinemas.some((c) => c.nome === 'Cine Yanomax'));
});

test('API do Ingresso bloqueada: o cinema aparece como falhou, com o motivo', async () => {
  const d = await buscarCinemas(async () => ({ ok: false, status: 403, text: async () => '' }), AGORA);
  assert.match(d.cinemas[2].motivo, /HTTP 403/);
});

test('só aceita links https; script e comentário não viram texto', () => {
  const t = textosDaPagina('<script>var a="x"</script><!-- c --><a href="javascript:alert(1)">mau</a>', () => true);
  assert.ok(!t.some((x) => /var a/.test(x.t)));
  const r = lerSuperK('<h4><a href="javascript:alert(1)">/cartaz/index.php?filme=</a></h4>');
  assert.equal(r.filmes.length, 0);
});

test('buscarCinemas: um site fora do ar não derruba os outros; endereços são fixos', async () => {
  const pedidos = [];
  const d = await buscarCinemas(async (u) => {
    pedidos.push(u);
    if (u.includes('cinearaujo')) throw new Error('fora');
    if (u.includes('api-content')) return ing(u, []);
    const corpo = SUPERK;
    return { ok: true, status: 200, text: async () => corpo };
  }, AGORA);
  assert.deepEqual(pedidos.sort(), ['https://cinesuperk.com/', 'https://cinearaujo.com.br/multiplex-patio-roraima/programacao', 'https://cinearaujo.com.br/multiplex-patio-roraima/programacao', 'https://api-content.ingresso.com/v0/states', 'https://api-content.ingresso.com/v0/theaters/city/9/partnership/home', 'https://api-content.ingresso.com/v0/sessions/city/9/theater/77/partnership/home'].sort());
  assert.deepEqual(d.cinemas.map((c) => c.status), ['ok', 'falhou', 'sem_sessoes']);
  assert.equal(d.atualizado, '15:30');
  assert.match(d.dia, /sábado, 19 de dezembro/i);
});

test('resposta: por cinema, filmes repetidos juntos, sessões de hoje e links; falha vira link', async () => {
  const d = await buscarCinemas(async (u) => u.includes('api-content') ? ing(u, []) : ({ ok: true, status: 200, text: async () => (u.includes('cinesuperk') ? SUPERK : u.includes('cinearaujo') ? ARAUJO : INGRESSO_VAZIO) }), AGORA);
  const txt = flmResposta(d);
  assert.match(txt, /### Filmes em cartaz em Boa Vista/);
  assert.match(txt, /5 filmes em cartaz/);                                   // Duna, Vingadores, Enfeitiçadas, Farofeiros 3, Galinha Pintadinha
  assert.match(txt, /em mais de um cinema: Duna: Parte 3, Vingadores: Doutor Destino/);
  assert.match(txt, /\[Duna: Parte 3\]\(https:\/\/cinesuperk\.com/);          // título em caixa alta vira Título
  assert.match(txt, /Hoje: 18:10, 21:30, 22:00 \(esgotado\)/);
  assert.match(txt, /Sem mais sessões hoje/);
  assert.match(txt, /Em pré-venda:[\s\S]*Nosso Lar 3: Vida Eterna/);
  assert.match(txt, /Sem sessões publicadas neste site agora/);
  assert.doesNotMatch(txt, /\bundefined\b|\[object/);
  const ruim = flmResposta({ cinemas: [{ nome: 'A', url: 'https://a.example/', status: 'falhou', filmes: [] }] });
  assert.match(ruim, /Não consegui ler os filmes/); assert.match(ruim, /\[A\]\(https:\/\/a\.example\/\)/);
});

// ---- integração: o arquivo do navegador (dist/paulus.v1.js) e a rota /cinema do Worker ----
import vm from 'node:vm';
import { juntar } from '../scripts/build.mjs';
import { criarManipulador } from '../worker/handler.mjs';
import { APPS } from '../worker/apps.mjs';
import { montarBase } from '../scripts/build-knowledge.mjs';

const ORIGEM = 'https://paulusxavier.github.io';
const ENDPOINT = 'https://paulus-ia.exemplo.workers.dev';
const carregar = (fetchFalso) => { const sb = { self: {}, fetch: fetchFalso, TextDecoder, AbortController, setTimeout, clearTimeout, navigator: { onLine: true } }; vm.runInNewContext(juntar(), sb); return sb.self.Paulus; };
const DADOS = { dia: 'Sábado, 19 de dezembro', atualizado: '15:30', cinemas: [{ id: 'superk', nome: 'Cine Super K', url: 'https://cinesuperk.com/', status: 'ok', filmes: [{ titulo: 'DUNA: PARTE 3', url: 'https://cinesuperk.com/cartaz/index.php?filme=duna', classificacao: '14', generos: 'Ficção Científica', duracao: '2h 31min' }] }] };

test('chat: "filmes em cartaz" vai ao Worker em /cinema, sem IA e sem mandar o texto da pessoa', async () => {
  const chamadas = [];
  const P = carregar(async (url, init) => { chamadas.push({ url, corpo: String(init.body) }); return { ok: true, status: 200, json: async () => DADOS }; });
  P.init({ app: 'argo', endpoint: ENDPOINT, minIntervaloMs: 0 });
  const r = await P.perguntar('quais filmes estão em cartaz hoje?');
  assert.equal(r.tipo, 'busca');
  assert.match(r.texto, /Filmes em cartaz em Boa Vista/);
  assert.match(r.texto, /Duna: Parte 3/);
  assert.equal(chamadas.length, 1);
  assert.equal(chamadas[0].url, ENDPOINT + '/cinema');
  assert.deepEqual(JSON.parse(chamadas[0].corpo), { fonte: 'cinemas' });
});

test('chat: Worker fora do ar vira mensagem de erro, não quebra', async () => {
  const P = carregar(async () => { throw new Error('sem rede'); });
  P.init({ app: 'argo', endpoint: ENDPOINT, minIntervaloMs: 0 });
  const r = await P.perguntar('filmes em cartaz');
  assert.equal(r.tipo, 'erro');
  assert.match(r.texto, /Não consegui buscar os filmes/);
});

test('Worker: rota /cinema lê os sites de endereço fixo e devolve o JSON', async () => {
  const antes = globalThis.fetch, vistos = [];
  globalThis.fetch = async (u) => { vistos.push(String(u)); if (String(u).includes('api-content')) return ing(String(u), []); return { ok: true, status: 200, text: async () => (String(u).includes('cinesuperk') ? SUPERK : INGRESSO_VAZIO) }; };
  try {
    const manipular = criarManipulador({ base: montarBase(), apps: APPS });
    const resp = await manipular(new Request(ENDPOINT + '/cinema', { method: 'POST', headers: { Origin: ORIGEM, 'CF-Connecting-IP': '8.8.4.4', 'Content-Type': 'application/json' }, body: '{"fonte":"cinemas"}' }), { ALLOWED_ORIGINS: ORIGEM });
    assert.equal(resp.status, 200);
    const d = await resp.json();
    assert.equal(d.cinemas.length, 3);
    assert.equal(d.cinemas[0].filmes.length, 3);
    assert.ok(vistos.every((u) => /^https:\/\/(cinesuperk\.com|cinearaujo\.com\.br|api-content\.ingresso\.com)\//.test(u)), vistos.join(','));
  } finally { globalThis.fetch = antes; }
});

test('pôster: cada imagem vai para o filme mais perto; ignora logo, svg e http', async () => {
  const { postersDe } = await import('../worker/cinema.mjs');
  const html = `<img src="/img/logo.png"><div><a href="/cartaz/index.php?filme=duna"><img alt="Duna: Parte 3" data-src="https://cdn.exemplo.com/posters/duna.jpg"></a><a href="/cartaz/index.php?filme=duna">DUNA</a></div><div><img src="http://inseguro.com/a.jpg"><a href="/cartaz/index.php?filme=outro">OUTRO</a></div>`;
  const r = postersDe(html, [{ url: 'https://cinesuperk.com/cartaz/index.php?filme=duna', titulo: 'DUNA' }, { url: 'https://cinesuperk.com/cartaz/index.php?filme=outro', titulo: 'OUTRO' }], 'https://cinesuperk.com/');
  assert.deepEqual(r, ['https://cdn.exemplo.com/posters/duna.jpg', '']);
  assert.deepEqual(postersDe('', [{ url: 'https://x.com/a', titulo: '' }], ''), ['']);
});

test('cartões: um por filme, junta cinemas, estreia primeiro, pré-venda por último, só https', async () => {
  const { flmCartoes } = await import('../shared/cinema.mjs');
  const d = await buscarCinemas(async (u) => u.includes('api-content') ? ing(u, []) : ({ ok: true, status: 200, text: async () => (u.includes('cinesuperk') ? SUPERK.replace('<img alt="Pôster do filme DUNA">', '<img alt="DUNA: PARTE 3" src="/posters/duna.jpg">') : u.includes('cinearaujo') ? ARAUJO : INGRESSO_VAZIO) }), AGORA);
  const c = flmCartoes(d);
  assert.ok(c && c.filmes.length >= 5);
  assert.equal(c.atualizado, '15:30');
  const duna = c.filmes.find((f) => /^Duna/.test(f.titulo));
  assert.equal(duna.cinemas.length, 2);
  assert.equal(duna.imagem, 'https://cinesuperk.com/posters/duna.jpg');
  assert.ok(c.filmes.findIndex((f) => f.preVenda) > c.filmes.findIndex((f) => !f.preVenda));
  assert.ok(c.filmes.every((f) => /^https:\/\//.test(f.url) && (!f.imagem || /^https:\/\//.test(f.imagem))));
  const ving = c.filmes.find((f) => /^Vingadores/.test(f.titulo));
  assert.ok(ving.cinemas.some((x) => x.sessoes.includes('22:00 (esgotado)')));
  assert.equal(flmCartoes({ cinemas: [{ nome: 'x', status: 'falhou', filmes: [] }] }), null);
});

test('filtros de filmes: cinema, gênero, livre e horário', () => {
  for (const q of ['o que tá passando no cinema?', 'tem algum filme bom pra assistir hoje?']) assert.ok(flmPedido(q), q);
  assert.deepEqual(flmPedido('filmes infantis no cine araujo depois das 18h').filtro, { cinema: 'araujo', livre: true, apos: '18:00' });
  const d = { cinemas: [{ id: 'araujo', nome: 'A', url: 'https://a.br/', status: 'ok', filmes: [
    { titulo: 'Um', classificacao: 'L', generos: 'Animação', sessoes: [{ hora: '15:00' }, { hora: '19:00' }] },
    { titulo: 'Dois', classificacao: '16', generos: 'Terror', sessoes: [{ hora: '14:00' }] }] }] };
  const r = flmFiltrar(d, { apos: '18:00' });
  assert.deepEqual(r.cinemas[0].filmes.map((f) => [f.titulo, f.sessoes.length]), [['Um', 1]]);
  assert.match(flmResposta(flmFiltrar(d, { genero: 'comédia' })), /Não achei filme/);
});

test('Araújo como o site publica: versão, sessões de amanhã, Horror e busca pelo nome', () => {
  const filme = (id, nome, genero, sess) => `<a href="/multiplex-patio-roraima/filme/${id}/x">${nome}</a><span>14</span><p>Gênero: ${genero}</p><p>Duração: 1h 40min</p>${sess}`;
  const s = (v, ...h) => `<p>sala 1</p><p>${v}</p>` + h.map((x) => `<a href="https://c.example/">${x}</a>`).join('');
  const html = filme(1, 'Alfa', 'Horror', s('DUB', 'expirado 11:00', 'comprar 21:00') + s('LEG', 'comprar 22:00')) + filme(2, 'Beta', 'Comédia', s('NAC', 'comprar 15:00'))
    + filme(1, 'Alfa', 'Horror', s('DUB', 'comprar 13:00'));
  const lido = lerAraujo(html);
  assert.deepEqual(lido.filmes[0].sessoes.map((x) => [x.hora, x.versoes[0]]), [['21:00', 'dub'], ['22:00', 'leg']]);
  assert.deepEqual(lido.filmes[0].amanha.map((x) => x.hora), ['13:00']);
  const d = { cinemas: [{ id: 'araujo', nome: 'A', url: 'https://a.br/', status: 'ok', filmes: lido.filmes }] };
  const horas = (filtro) => flmFiltrar(d, filtro).cinemas[0].filmes.map((f) => f.titulo + ' ' + f.sessoes.map((x) => x.hora).join(','));
  assert.deepEqual(horas({ genero: 'terror' }), ['Alfa 21:00,22:00']);
  assert.deepEqual(horas({ versao: 'leg' }), ['Alfa 22:00']);
  assert.deepEqual(horas({ dia: 'amanha' }), ['Alfa 13:00']);
  assert.deepEqual(horas({ titulo: 'beta' }), ['Beta 15:00']);
  assert.match(flmResposta(flmFiltrar(d, { dia: 'amanha' })), /Amanhã: 13:00/);
  assert.equal(flmPedido('que horas passa o filme Duna?').filtro.titulo, 'duna');
  assert.deepEqual(flmPedido('tem Duna no cinema amanhã?').filtro, { titulo: 'duna', dia: 'amanha' });
  for (const q of ['que horas passa o ônibus?', 'recomende um filme de terror', 'filme sobre psicologia']) assert.equal(flmPedido(q), null, q);
});
