import test from 'node:test';
import assert from 'node:assert/strict';
import '../console/artigos.js';
import { docPreparar } from '../shared/documento.mjs';
const A = globalThis.PaulusArtigos;

test('artigos: entende o pedido e o assunto', () => {
  assert.deepEqual(A.interpretar('buscar artigos sobre ansiedade em adolescentes'), { assunto: 'ansiedade em adolescentes', scielo: false });
  assert.deepEqual(A.interpretar('procure artigos científicos de violência doméstica no SciELO'), { assunto: 'violência doméstica', scielo: true });
  assert.deepEqual(A.interpretar('pesquisar luto infantil no scielo'), { assunto: 'luto infantil', scielo: true });
  assert.deepEqual(A.interpretar('/artigos CRAS e PAIF'), { assunto: 'CRAS e PAIF', scielo: false });
});

test('artigos: não toma o lugar de perguntas sobre artigos de lei', () => {
  for (const t of ['o que diz o artigo 5 da LOAS?', 'buscar artigo 23 do ECA', 'quais artigos da LOAS falam de benefício', 'abrir scielo', 'como escrever um artigo científico']) assert.equal(A.interpretar(t), null, t);
});

const json = (j) => ({ ok: true, json: async () => j });
const cr = (itens) => json({ message: { items: itens } });
const item = (doi, titulo, extra = {}) => ({ DOI: doi, title: [titulo], author: [{ given: 'Ana Maria', family: 'Silva' }], 'container-title': ['Revista'], issued: { 'date-parts': [[2024]] }, ...extra });
const vazio = (u) => u.includes('crossref') ? cr([]) : u.includes('ebi.ac.uk') ? json({ resultList: { result: [] } }) : json({ results: [] });
const agora = new Date('2026-06-01');

test('artigos: lê os filtros da frase e tira do assunto', () => {
  assert.deepEqual(A.interpretar('quero artigos sobre luto infantil dos últimos 5 anos em português', agora), { assunto: 'luto infantil', scielo: false, filtros: { de: 2021, idioma: 'pt' } });
  assert.deepEqual(A.interpretar('buscar artigos científicos sobre ansiedade de 2018 a 2022, só revisões', agora).filtros, { de: 2018, ate: 2022, revisao: true });
  assert.deepEqual(A.interpretar('/artigos autismo com pdf grátis mais citados', agora), { assunto: 'autismo', scielo: false, filtros: { aberto: true, ordem: 'citados' } });
  assert.deepEqual(A.interpretar('me traga artigos sobre CRAS desde 2020 no SciELO', agora), { assunto: 'CRAS', scielo: true, filtros: { de: 2020 } });
});

test('artigos: traduz só quando entende o assunto inteiro', () => {
  assert.equal(A.emIngles('violência doméstica contra crianças'), '');
  assert.equal(A.emIngles('violência doméstica e saúde mental'), 'domestic violence mental health');
  assert.equal(A.emIngles('CRAS e vulnerabilidade social'), 'CRAS social vulnerability');
  assert.equal(A.emIngles('saúde mental de garimpeiros'), '');
  assert.equal(A.emIngles('luto infantil'), 'child grief');
});

test('artigos: endereço de cada base leva os filtros', () => {
  const o = { scielo: true, filtros: { de: 2020, idioma: 'pt', aberto: true }, chave: 'k1' };
  assert.match(A.endereco('crossref', 'a b', o), /query\.bibliographic=a%20b&filter=type:journal-article,prefix:10\.1590,from-pub-date:2020&rows=30$/);
  assert.match(decodeURIComponent(A.endereco('europepmc', 'luto na infância', o)), /\(luto AND infância\) AND PUB_YEAR:\[2020 TO 2100\] AND LANG:por AND OPEN_ACCESS:y/);
  assert.match(decodeURIComponent(A.endereco('doaj', 'luto', o, 1)), /\(luto\) AND bibjson\.year:\[2020 TO 2100\]\?pageSize=30&page=2$/);
  assert.match(A.endereco('openalex', 'luto', o), /publication_year:2020-2100,language:pt,is_oa:true.*api_key=k1$/);
});

test('artigos: lê as quatro bases', async () => {
  const ler = async (base, j) => (await A.pedir('x', base, async () => json(j)))[0];
  const c = await ler('crossref', { message: { items: [item('10.1590/ABC', 'Um <i>título</i> &amp; tal', { abstract: '<jats:title>Abstract</jats:title><jats:p>Texto &#233;.</jats:p>', 'is-referenced-by-count': 4 }), { title: ['sem doi'] }] } });
  assert.deepEqual([c.titulo, c.doi, c.url, c.resumo, c.citacoes], ['Um título & tal', '10.1590/abc', 'https://doi.org/10.1590/abc', 'Texto é.', 4]);
  const e = await ler('europepmc', { resultList: { result: [{ id: '1', source: 'MED', title: 'T.', pubYear: '2023', isOpenAccess: 'Y', language: 'por', authorString: 'Silva AM, Souza J.', fullTextUrlList: { fullTextUrl: [{ availabilityCode: 'OA', documentStyle: 'pdf', url: 'https://x.org/a.pdf' }] } }] } });
  assert.deepEqual([e.titulo, e.pdf, e.idioma, e.autores, e.url], ['T', 'https://x.org/a.pdf', 'pt', 'AM Silva; J Souza', 'https://europepmc.org/article/MED/1']);
  const d = await ler('doaj', { results: [{ bibjson: { title: 'T', year: '2022', author: [{ name: 'João Souza Filho' }], identifier: [{ type: 'doi', id: '10.1/x' }], link: [{ type: 'fulltext', url: 'javascript:alert(1)' }] } }] });
  assert.deepEqual([d.pessoas[0].sobrenome, d.texto, d.pdf, d.aberto], ['Souza Filho', '', '', true]);
  const o = await ler('openalex', { results: [{ doi: 'https://doi.org/10.1/y', title: 'T', is_retracted: true, abstract_inverted_index: { mundo: [1], 'olá': [0] } }] });
  assert.deepEqual([o.doi, o.resumo, o.retratado], ['10.1/y', 'olá mundo', true]);
});

test('artigos: junta repetidos, ordena por aderência e põe retratado no fim', async () => {
  const r = await A.buscar('luto infantil', {}, async (u) => {
    if (u.includes('crossref')) return cr([item('10.1/fora', 'Economia do café'), item('10.1/b', 'Luto infantil na escola'), item('10.1/r', 'Retracted: luto infantil'), item('10.1/c', 'O luto infantil e a família')]);
    if (u.includes('doaj')) return json({ results: [{ bibjson: { title: 'Luto infantil na escola', year: '2024', abstract: 'Resumo longo.', identifier: [{ type: 'doi', id: '10.1/B' }] } }] });
    return vazio(u);
  });
  assert.equal(r.itens[0].doi, '10.1/b');
  assert.deepEqual(r.itens[0].bases, ['crossref', 'doaj']);
  assert.equal(r.itens[0].resumo, 'Resumo longo.');
  assert.equal(r.itens.filter((a) => a.doi === '10.1/b').length, 1);
  assert.ok(!r.itens.some((a) => a.doi === '10.1/fora'));
  assert.equal(r.itens.at(-1).doi, '10.1/r');
});

test('artigos: base fora do ar não derruba as outras; todas fora é erro', async () => {
  const r = await A.buscar('x y', {}, async (u) => u.includes('crossref') ? cr([item('10.1/a', 'x y')]) : { ok: false, status: 429 });
  assert.deepEqual([r.ok, r.falhas, r.itens.length], [['crossref'], ['europepmc', 'doaj'], 1]);
  await assert.rejects(A.buscar('x', {}, async () => { throw new Error('sem rede'); }));
});

test('artigos: consulta em inglês, OpenAlex só com chave e filtros conferidos no aparelho', async () => {
  const pedidos = [];
  const f = async (u) => { pedidos.push(u); return u.includes('crossref') ? cr([item('10.1590/a', 'Luto em adultos', { language: 'pt' }), item('10.9/b', 'Grief in adults', { language: 'en' })]) : vazio(u); };
  const r = await A.buscar('luto', { scielo: true }, f);
  assert.equal(r.ingles, 'grief');
  assert.ok(pedidos.some((u) => u.includes('query.bibliographic=grief')));
  assert.ok(!pedidos.some((u) => u.includes('openalex')));
  assert.deepEqual(r.itens.map((a) => a.doi), ['10.1590/a']);
  pedidos.length = 0;
  const p = await A.buscar('luto', { filtros: { idioma: 'pt' }, chave: 'k' }, f);
  assert.equal(p.ingles, '');
  assert.ok(pedidos.some((u) => u.includes('openalex')));
  assert.deepEqual(p.itens.map((a) => a.doi), ['10.1590/a']);
});

test('artigos: página seguinte acrescenta sem mexer na ordem do que já saiu', async () => {
  const f = async (u) => u.includes('crossref') ? cr([u.includes('offset=30') ? item('10.1/2', 'zzz dois', { 'is-referenced-by-count': 900 }) : item('10.1/1', 'zzz um')]) : vazio(u);
  const um = await A.buscar('zzz', {}, f);
  const dois = await A.buscar('zzz', {}, f, um);
  assert.deepEqual(dois.itens.map((a) => a.doi), ['10.1/1', '10.1/2']);
});

test('artigos: referência APA e arquivo RIS', async () => {
  const [a] = await A.pedir('x', 'crossref', async () => cr([item('10.1/a', 'Título', { author: [{ given: 'Ana Maria', family: 'Silva' }, { given: 'João', family: 'Souza' }], volume: '3', issue: '2', page: '10-20' })]));
  assert.equal(A.apa(a), 'Silva, A. M., & Souza, J. (2024). Título. Revista, 3(2), 10–20. https://doi.org/10.1/a');
  assert.match(A.ris([a]), /^TY {2}- JOUR\r\nTI {2}- Título\r\nAU {2}- Silva, Ana Maria\r\n[\s\S]*SP {2}- 10\r\nEP {2}- 20\r\nDO {2}- 10\.1\/a[\s\S]*ER {2}- \r\n$/);
});

test('artigos: monta os resumos para a síntese e confere os códigos citados', async () => {
  const resumo = 'Estudo qualitativo sobre o luto na infância. '.repeat(40);
  const itens = await A.pedir('x', 'crossref', async () => cr([item('10.1/a', 'Um', { abstract: resumo }), item('10.1/b', 'Retracted: dois', { abstract: resumo }), item('10.1/c', 'Sem resumo'), item('10.1/d', 'Quatro', { abstract: resumo })]));
  const d = A.dossie(itens);
  assert.deepEqual(d.usados.map((u) => [u.codigo, u.artigo.doi]), [['A1', '10.1/a'], ['A2', '10.1/d']]);
  const trechos = docPreparar(d.documento, A.perguntaSintese('luto')).trechos.join('\n');
  assert.ok(trechos.includes('[A1] Silva (2024). Um.') && trechos.includes('[A2] Silva (2024). Quatro.'));
  assert.ok(d.documento.texto.split('\n\n').every((b) => b.length <= 880));
  assert.deepEqual(A.conferirCodigos('Há consenso [A1]. Já outro [A7].', d.usados), { certos: ['A1'], falsos: ['A7'] });
  assert.ok(A.perguntaSintese('x'.repeat(200)).length <= 1200);
});

test('artigos: síntese no aparelho só copia frases dos resumos', async () => {
  const um = 'O objetivo foi analisar o luto na infância. Foram feitas entrevistas com 5.2 famílias, segundo Silva et al. em estudo local. Conclui-se que o apoio escolar protege a criança enlutada. São necessárias novas pesquisas sobre o tema.';
  const dois = 'Trata-se de revisão integrativa sobre crianças enlutadas. Os resultados indicam que o apoio escolar reduz o sofrimento. A produção ainda é pequena no país.';
  const itens = await A.pedir('x', 'crossref', async () => cr([item('10.1/a', 'Um', { abstract: um }), item('10.1/b', 'Dois', { abstract: dois }), item('10.1/c', 'Sem resumo')]));
  const s = A.sinteseLocal(itens, 'luto infantil');
  assert.deepEqual(s.achados.map((a) => a.frase), ['Conclui-se que o apoio escolar protege a criança enlutada.', 'Os resultados indicam que o apoio escolar reduz o sofrimento.']);
  for (const a of [...s.achados, ...s.lacunas]) assert.ok((um + dois).includes(a.frase), a.frase);
  assert.deepEqual(s.temas[0], { tema: 'apoio escolar', codigos: ['A1', 'A2'] });
  assert.deepEqual(s.lacunas.map((l) => l.codigo), ['A1']);
  assert.deepEqual(s.metodos.map((m) => [m.nome, m.codigos]), [['revisão da literatura ou meta-análise', ['A2']], ['abordagem qualitativa', ['A1']]]);
  assert.ok(A.secoesLocais(s).length === 4);
});

test('artigos: referência ABNT', async () => {
  const [a] = await A.pedir('x', 'crossref', async () => cr([item('10.1/a', 'Título', { author: [{ given: 'Ana Maria', family: 'Silva' }, { given: 'João', family: 'Souza' }], volume: '3', issue: '2', page: '10-20' })]));
  assert.equal(A.abnt(a, new Date(2026, 11, 23)), 'SILVA, Ana Maria; SOUZA, João. Título. Revista, v. 3, n. 2, p. 10-20, 2024. DOI: 10.1/a. Disponível em: https://doi.org/10.1/a. Acesso em: 23 dez. 2026.');
  a.pessoas = Array(4).fill({ nome: 'A.', sobrenome: 'Lima' });
  assert.ok(A.abnt(a).startsWith('LIMA, A. et al. Título.'));
});

test('artigos: lista salva no aparelho ignora lixo e não quebra sem armazenamento', () => {
  const antes = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  const dados = {};
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: { getItem: (k) => dados[k] ?? null, setItem: (k, v) => { dados[k] = v; } } });
  try {
    const a = { titulo: 'T', doi: '10.1/a', url: 'https://doi.org/10.1/a', pessoas: [] };
    assert.ok(A.alternarSalvo(a));
    assert.equal(A.lerSalvos().length, 1);
    assert.ok(A.alternarSalvo(a));
    assert.equal(A.lerSalvos().length, 0);
    dados['paulus.artigos.salvos'] = JSON.stringify([{ titulo: 'x', url: 'javascript:alert(1)', pessoas: [] }, null]);
    assert.deepEqual(A.lerSalvos(), []);
    Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: { getItem: () => { throw new Error('x'); }, setItem: () => { throw new Error('x'); } } });
    assert.equal(A.alternarSalvo(a), false);
  } finally { if (antes) Object.defineProperty(globalThis, 'localStorage', antes); else delete globalThis.localStorage; }
});

test('artigos: pede a lista salva; expressão exata vem antes', async () => {
  for (const t of ['meus artigos', '/artigos salvos', 'ver meus artigos salvos']) assert.equal(A.interpretar(t).salvos, true, t);
  assert.equal(A.interpretar('meus artigos sobre luto')?.salvos, undefined);
  const r = await A.buscar('saúde mental', { filtros: { idioma: 'pt' } }, async (u) => u.includes('crossref') ? cr([item('10.1/solto', 'Mental: a saúde do trabalhador'), item('10.1/exato', 'A saúde mental no trabalho')]) : vazio(u));
  assert.equal(r.itens[0].doi, '10.1/exato');
});

test('artigos: palavra do assunto não vira filtro', () => {
  for (const s of ['serviços gratuitos de saúde', 'filhos mais novos', 'atendimento em português para imigrantes'])
    assert.deepEqual(A.interpretar('artigos sobre ' + s), { assunto: s, scielo: false }, s);
  assert.deepEqual(A.interpretar('quero artigos recentes sobre luto'), { assunto: 'luto', scielo: false, filtros: { ordem: 'recentes' } });
  assert.deepEqual(A.interpretar('artigos em inglês sobre luto').filtros, { idioma: 'en' });
  assert.deepEqual(A.interpretar('artigos gratuitos sobre luto').filtros, { aberto: true });
  assert.deepEqual(A.interpretar('artigos sobre luto, mais recentes').filtros, { ordem: 'recentes' });
});

test('artigos: entende mais jeitos de pedir, sem capturar lei nem pedido de escrita', () => {
  for (const t of ['me ajuda a achar artigos sobre luto', 'preciso de artigos para meu trabalho sobre luto', 'o que dizem os estudos sobre luto', 'o que a literatura científica diz sobre luto', 'quais artigos falam sobre luto', 'estudos sobre luto', 'artigo sobre luto'])
    assert.equal(A.interpretar(t)?.assunto, 'luto', t);
  for (const t of ['quantos artigos tem a LOAS', 'o que diz o artigo 5 sobre família', 'escreva um artigo sobre luto', 'o que diz a lei sobre luto'])
    assert.equal(A.interpretar(t), null, t);
});

test('artigos: acentos preservados e busca ampliada quando nada tem todas as palavras', async () => {
  assert.match(decodeURIComponent(A.endereco('doaj', 'como a violência afeta crianças', {})), /articles\/violência AND crianças\?/);
  const pedidos = [];
  await A.buscar('luto acolhimento Roraima', { filtros: { idioma: 'pt' } }, async (u) => { pedidos.push(decodeURIComponent(u)); return vazio(u); });
  assert.ok(pedidos.some((u) => u.includes('doaj') && u.includes('(luto OR acolhimento OR roraima)')));
  assert.ok(pedidos.some((u) => u.includes('ebi.ac.uk') && u.includes('(luto OR acolhimento OR roraima)')));
});
