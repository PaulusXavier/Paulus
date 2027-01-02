import test from 'node:test';
import assert from 'node:assert/strict';
import '../console/leitor-estudo.js';
import '../console/leitor-cerebro.js';
import '../console/artigos.js';

const C = globalThis.PaulusLeitorCerebro, E = globalThis.PaulusLeitorEstudo;
const i = (t, ctx) => C.interpretar(t, ctx);
const aberto = { aberto: true };

test('cérebro do mascote: cortesia, conjugação e erro de digitação', () => {
  assert.deepEqual(i('Você pode abrir o Relatório Anual, por favor?'), { acao: 'abrir', nome: 'o Relatório Anual', tipo: 'livro' });
  assert.equal(i('quero resumr capítulo dois', aberto).alvo.capitulo, '2');
  assert.equal(i('me abre o relatorio').acao, 'abrir');
  assert.equal(i('proxma', aberto).acao, 'proxima');
  assert.equal(i('excluri relatório').tipo, 'nada', 'apagar nunca é adivinhado');
});

test('cérebro do mascote: os comandos de antes continuam valendo', () => {
  assert.equal(i('continuar lendo').tipo, 'continuar');
  assert.deepEqual(i('resumir páginas 3 a 8', aberto).alvo, { paginas: [3, 8] });
  assert.equal(i('resumir e traduzir o artigo apego').portugues, true);
  assert.deepEqual([i('perguntar sobre apego', aberto).tipo, i('perguntar sobre apego', aberto).q], ['consulta', 'apego']);
  assert.equal(i('página 10', aberto).n, 10);
  assert.equal(i('modo noite').t, 'noite');
  assert.equal(i('quanto falta', aberto).tipo, 'falta');
  assert.equal(i('buscar vínculo', aberto).q, 'vínculo');
});

test('cérebro do mascote: perguntas, continuação e opções', () => {
  assert.deepEqual(i('O que é apego seguro?', aberto), { q: 'apego seguro', definir: true, tipo: 'consulta' });
  assert.equal(i('e vínculo?', { aberto: true, ultima: 'consulta' }).q, 'vínculo');
  assert.equal(i('mais', { aberto: true, ultima: 'consulta' }).tipo, 'mais');
  assert.equal(i('o segundo', { opcoes: 3 }).i, 1);
  assert.equal(i('o que devo ler agora?').tipo, 'recomendar');
  assert.equal(i('em quantos dias termino lendo 20 minutos por dia', aberto).min, 20);
  assert.equal(i('do que se trata?', aberto).tipo, 'assunto');
  assert.equal(i('banana').tipo, 'nada');
});

test('cérebro do mascote: vários passos, sem partir o que é um pedido só', () => {
  assert.deepEqual(C.passos('abrir relatório e depois resumir o capítulo 2'), ['abrir relatório', 'resumir o capítulo 2']);
  assert.equal(C.passos('abrir Crime e Castigo').length, 1);
  assert.equal(C.passos('resumir e traduzir o artigo').length, 1);
  assert.equal(C.passos('o que é apego e depois marcar').length, 1);
});

const livros = [
  { id: 'a', titulo: 'Teoria do Apego', autor: 'Bowlby', arquivo: 'apego.pdf', adicionado: 1, aberto: 100, prog: 0.85, estado: 'lendo' },
  { id: 'b', titulo: 'Relatório Anual do CRAS', arquivo: 'rel.pdf', adicionado: 3 },
  { id: 'c', titulo: 'Crime e Castigo', arquivo: 'cc.epub', adicionado: 2, estado: 'concluido', aberto: 50 }
];

test('cérebro do mascote: acha o arquivo por aproximação e por descrição', () => {
  assert.equal(C.acharLivros(livros, 'bowlby').livros[0].id, 'a');
  const t = C.acharLivros(livros, 'relatorio anaul');
  assert.equal(t.livros[0].id, 'b');
  assert.equal(t.certeza, false);
  assert.equal(C.acharLivros(livros, 'o último que adicionei').livros[0].id, 'b');
  assert.equal(C.acharLivros(livros, 'o que parei').livros[0].id, 'a');
  assert.equal(C.acharLivros(livros, 'astronomia').livros.length, 0);
});

test('cérebro do mascote: recomenda com o motivo e não sugere o concluído', () => {
  const r = C.recomendar(livros, 200);
  assert.equal(r[0].b.id, 'a');
  assert.match(r[0].porque, /85%/);
  assert.ok(r.every((x) => x.b.id !== 'c'));
});

test('cérebro do mascote: responde com trecho, página e o que não achou', () => {
  const u = [
    { i: 0, blocos: [{ t: 'O apego seguro é um vínculo estável entre a criança e quem cuida dela desde cedo.' }] },
    { i: 1, blocos: [{ t: 'A separação prolongada afeta o desenvolvimento. O vínculo pode ser reconstruído com cuidado constante.' }] }
  ];
  const r = C.consultar(E, u, 'vinculo na separação');
  assert.equal(r.achados[0].u, 1);
  const d = C.consultar(E, u, 'apego seguro');
  assert.equal(d.definicao.u, 0);
  const x = C.consultar(E, u, 'apgeo e astronomia');
  assert.equal(x.corrigidos[0][0], 'apgeo');
  assert.deepEqual(x.ausentes, ['astronomia']);
  assert.match(C.explicar(x), /Não apareceu: astronomia/);
});

const texto = [
  { i: 0, blocos: [{ t: 'O apego seguro é um vínculo estável entre a criança e quem cuida dela desde cedo na família.' }, { t: 'O cuidado constante da família sustenta o vínculo e protege o desenvolvimento ao longo da infância.' }] },
  { i: 1, blocos: [{ t: 'A separação prolongada afeta o desenvolvimento da criança e enfraquece o vínculo com o cuidado recebido.' }, { t: 'As famílias relataram que a escuta da equipe melhorou a convivência durante o acompanhamento no território.' }] }
];

test('cérebro do mascote: entende comparar, contar, resumo rápido e revisão', () => {
  assert.deepEqual(i('qual a diferença entre apego seguro e separação?', aberto), { a: 'apego seguro', b: 'separação', tipo: 'comparar' });
  assert.deepEqual([i('quantas vezes aparece vínculo', aberto).tipo, i('quantas vezes aparece vínculo', aberto).q], ['contar', 'vínculo']);
  assert.equal(i('quantas vezes a palavra cuidado aparece?', aberto).q, 'cuidado');
  assert.equal(i('em que páginas fala de separação', aberto).q, 'separação');
  assert.equal(i('resumo rápido', aberto).tipo, 'rapido');
  assert.equal(i('me teste', aberto).tipo, 'revisar');
});

test('cérebro do mascote: conta, compara e usa palavra parecida avisando', () => {
  const n = C.contar(E, texto, 'vínculo');
  assert.equal(n.total, 3);
  assert.deepEqual(n.onde.map((o) => o.u), [0, 1]);
  assert.equal(C.contar(E, texto, 'astronomia').total, 0);
  const j = C.comparar(E, texto, 'vínculo', 'cuidado');
  assert.ok(j.trechos.length >= 2 && /juntos/.test(j.texto));
  const s = C.comparar(E, texto, 'separação', 'escuta');
  assert.match(s.texto, /Não há frase que junte/);
  assert.equal(s.trechos.length, 2);
  const p = C.consultar(E, texto, 'laço');
  assert.deepEqual(p.trocados, [['laço', 'vínculo']]);
  assert.match(C.explicar(p), /não aparece/);
});

test('cérebro do mascote: perguntas de revisão saem do texto e têm uma resposta certa', () => {
  const r = C.revisao(E, texto, 3, () => 0.5);
  assert.ok(r.length >= 1);
  for (const q of r) {
    assert.match(q.lacuna, /_____/);
    assert.equal(q.opcoes.length, 3);
    assert.equal(q.opcoes.filter((o) => o === q.certo).length, 1);
  }
  assert.equal(C.rapido(E, texto).length, 3);
});

test('cérebro do mascote: pergunta à estante inteira', () => {
  for (const t of ['qual livro fala de apego seguro?', 'quais arquivos falam sobre apego seguro', 'procurar apego seguro na estante', 'buscar em todos os livros por apego seguro']) {
    assert.deepEqual([i(t).tipo, i(t).q], ['estante', 'apego seguro'], t);
  }
  assert.equal(i('qual livro fala de apego', aberto).tipo, 'estante');
  assert.equal(i('buscar vínculo', aberto).tipo, 'buscar');
  const outro = [{ i: 0, blocos: [{ t: 'Este relatório reúne os atendimentos realizados pela unidade ao longo do ano anterior.' }] }];
  const r = C.naEstante(E, [{ b: { titulo: 'Relatório' }, unidades: outro }, { b: { titulo: 'Apego' }, unidades: texto }], 'apego seguro');
  assert.deepEqual(r.map((x) => x.b.titulo), ['Apego']);
  assert.equal(r[0].melhor.u, 0);
});

test('mascote: "pesquisar" um termo vai à internet; "no texto" continua no arquivo', () => {
  const aberto = { aberto: true };
  for (const [frase, q] of [['pesquisar apego', 'apego'], ['Paulus, pesquise o significado de resiliência, por favor', 'resiliência'], ['pode pesquisar sobre teoria do apego na internet?', 'teoria do apego'], ['procurar vínculo no google', 'vínculo'], ['pesquisa o termo anomia', 'anomia'], ['pesquisar', '']]) {
    assert.deepEqual(i(frase, aberto), { tipo: 'web', q }, frase);
  }
  assert.deepEqual(i('pesquisar apego no texto', aberto), { tipo: 'buscar', q: 'apego' });
  assert.equal(i('buscar apego', aberto).tipo, 'buscar');
  assert.equal(i('o que é apego?', aberto).tipo, 'consulta');
  assert.equal(i('pesquisa qualitativa?', aberto).tipo, 'consulta');
  assert.deepEqual(i('e resiliência?', { aberto: true, ultima: 'web' }), { tipo: 'web', q: 'resiliência' });
});

test('mascote: pedido de ajuda com a leitura fala da página aberta', () => {
  for (const frase of ['me ajude', 'Paulus, pode me ajudar a entender esta página?', 'me ajuda na leitura', 'não entendi', 'explique esta página', 'ajuda aqui']) assert.equal(i(frase, { aberto: true }).tipo, 'aqui', frase);
  assert.equal(i('ajuda', { aberto: true }).tipo, 'ajuda');
  assert.notEqual(i('me ajude', { aberto: false }).tipo, 'aqui');
});

test('mascote: reconhece pergunta que pede raciocínio e o pedido direto à IA', () => {
  for (const q of ['por que o apego importa?', 'como isso afeta a criança?', 'qual a relação entre apego e exploração?']) assert.ok(C.pedeRaciocinio(q), q);
  assert.ok(!C.pedeRaciocinio('o que é apego?'));
  assert.deepEqual(i('pense: o autor tem razão?', { aberto: true }), { tipo: 'ia', q: 'o autor tem razão' });
  assert.equal(i('e na escola?', { aberto: true, ultima: 'ia' }).tipo, 'ia');
});

test('mascote: entende o pedido de habilidade e acha os roteiros do aplicativo', async () => {
  const { lerTodas } = await import('../scripts/build-habilidades.mjs');
  const lista = lerTodas();
  for (const [frase, q] of [['habilidade visita domiciliar', 'visita domiciliar'], ['me ensine sobre crase', 'crase'], ['o que você sabe sobre PAIF?', 'PAIF'], ['habilidades', '']]) assert.deepEqual(i(frase, { aberto: true }), { tipo: 'habilidade', q }, frase);
  assert.match(C.acharHabilidades(lista, 'crase')[0].nome, /crase/i);
  assert.ok(C.acharHabilidades(lista, 'visita domiciliar').length > 0);
  assert.equal(C.acharHabilidades(lista, 'xyzzyqw').length, 0);
  assert.equal(C.acharHabilidades(lista, 'visita domiciliar')[0].nome, 'Visita domiciliar');
  assert.deepEqual(lista.filter(h => !C.acharHabilidades(lista, h.nome, lista.length).some(x => x.id === h.id)).map(h => h.id), []);
});

test('mascote: termo desconhecido é procurado na base do aparelho', async () => {
  for (const frase of ['o que significa resiliência?', 'significado de resiliência', 'não sei o que é resiliência']) {
    assert.equal(i(frase, { aberto: false }).tipo, 'significado', frase);
    assert.deepEqual(i(frase, aberto), { tipo: 'consulta', q: 'resiliência', definir: true }, frase);
  }
  assert.ok(C.ehTermo('matriciamento'));
  assert.ok(!C.ehTermo('a tese do autor sobre o tema'));
  const Paulus = (await import('../client/paulus.mjs')).default;
  const outros = ['acolhida', 'visita', 'benefício', 'território', 'registro', 'escola', 'moradia', 'trabalho'].map((w, k) => ({ id: 'o' + k, doc: 'd' + k, titulo: 'Outro ' + w, texto: 'Orientação geral sobre ' + w + ' no serviço.' }));
  Paulus.init({ conhecimento: [{ id: 'a', doc: 'd', titulo: 'Guia', referencia: 'Guia, p. 1', texto: 'Matriciamento é o apoio especializado às equipes.' }].concat(outros) });
  const r = await Paulus.consultarBase('matriciamento');
  assert.match(r.trechos[0].texto, /apoio especializado/);
  assert.equal((await Paulus.consultarBase('xyzzyqw')).trechos.length, 0);
  Paulus.init({ conhecimento: [
    { id: 'a', doc: 'd', titulo: 'Rede', texto: 'A reunião tratou de matriciamento com a equipe.' },
    { id: 'b', doc: 'e', titulo: 'Guia', texto: 'Introdução. O matriciamento é o apoio especializado às equipes de referência.' },
    { id: 'c', doc: 'f', titulo: 'Norma', texto: 'O Serviço de Proteção e Atendimento Integral à Família (PAIF) é ofertado no CRAS.' }].concat(outros) });
  assert.match((await Paulus.consultarBase('matriciamento')).trechos[0].texto, /^O matriciamento é o apoio/);
  assert.equal((await Paulus.consultarBase('paif')).trechos[0].texto, 'PAIF: Serviço de Proteção e Atendimento Integral à Família');
  assert.equal(i('meus termos', aberto).tipo, 'termos');
  const { glossarioAchar } = await import('../shared/glossario-termos.mjs');
  for (const t of ['CadÚnico', 'cadunico', 'condicionalidades', 'Apoio Matricial', 'paif']) assert.ok(glossarioAchar(t), t);
  assert.equal(glossarioAchar('xyzzyqw'), null);
  assert.equal((await Paulus.consultarBase('CadÚnico')).glossario.termo, 'CadÚnico');
});

test('pesquisa na internet: limpeza, fonte e trechos', () => {
  assert.equal(C.limparSelecao('vulnera-\nbilidade'), 'vulnerabilidade');
  assert.equal(C.termo('o que é a Lei 14.601?'), 'Lei 14.601');
  assert.equal(C.fonte('https://www.gov.br/a.pdf').oficial, true);
  assert.equal(C.fonte('https://gov.br.exemplo.com/').oficial, false);
  assert.deepEqual(C.trechosDaPagina('Menu.\nA busca ativa identifica famílias ainda não atendidas.', 'busca ativa'), ['A busca ativa identifica famílias ainda não atendidas.']);
});

test('pesquisa na internet: sem repetidos, oficial primeiro e resposta rápida', () => {
  const l = C.arrumarResultados([{ url: 'https://x.com/a', snippet: 'x' }, { url: 'https://www.gov.br/p/', snippet: 'A busca ativa identifica famílias ainda não atendidas.' }, { url: 'https://gov.br/p', snippet: 'y' }, { url: 'javascript:1' }]);
  assert.deepEqual(l.map((x) => C.fonte(x.url).site), ['gov.br', 'x.com']);
  assert.equal(C.respostaRapida(l, 'busca ativa').url, 'https://www.gov.br/p/');
  assert.equal(C.respostaRapida([{ url: 'https://x.com', snippet: 'A busca ativa é uma estratégia usada para...' }], 'busca ativa'), null);
});

test('mascote: pedido de revistas científicas', () => {
  const p = (t, ctx = aberto) => C.pedidoArtigos(t, globalThis.PaulusArtigos, ctx);
  for (const [frase, assunto] of [['artigos sobre apego', 'apego'], ['pesquisar em revistas científicas sobre luto infantil', 'luto infantil'], ['buscar artigos científicos sobre resiliência na internet', 'resiliência']]) {
    assert.equal(p(frase)?.assunto, assunto, frase);
  }
  assert.equal(p('artigos salvos').salvos, true);
  assert.equal(p('e vínculo?', { aberto: true, ultima: 'artigos' }).assunto, 'vínculo');
  for (const frase of ['quais artigos falam de apego', 'artigo 5 da LOAS', 'pesquisar apego', 'e vínculo?']) assert.equal(p(frase), null, frase);
});

test('mascote: ajuste da busca de artigos não vira assunto novo', () => {
  const j = (t) => C.ajusteArtigos(t, 2027);
  for (const [frase, filtros] of [['só em português', { idioma: 'pt' }], ['e mais recentes?', { ordem: 'recentes' }], ['e em inglês?', { idioma: 'en' }],
    ['apenas revisões', { revisao: true }], ['só os abertos', { aberto: true }], ['últimos 3 anos', { de: 2024 }], ['desde 2020', { de: 2020 }]]) {
    assert.deepEqual(j(frase)?.filtros, filtros, frase);
    assert.equal(C.pedidoArtigos(frase, globalThis.PaulusArtigos, { aberto: true, ultima: 'artigos' }), null, frase);
  }
  assert.equal(j('só da scielo').scielo, true);
  assert.equal(j('sem filtros').acao, 'limpar');
  assert.equal(j('copiar as referências').acao, 'refs');
  assert.equal(j('baixar ris').acao, 'ris');
  for (const frase of ['e vínculo?', 'e a revisão de literatura no SUAS', 'português instrumental', 'artigos sobre inglês']) assert.equal(j(frase), null, frase);
});

test('mascote: acha causa e conclusão pelas pistas do texto', () => {
  const ab = { aberto: true, opcoes: 0, ultima: '' };
  assert.equal(C.interpretar('qual a conclusão?', ab).modo, 'conclusao');
  assert.deepEqual([C.interpretar('por que a evasão cresce?', ab).modo, C.interpretar('por que a evasão cresce?', ab).q], ['causa', 'a evasão cresce']);
});

test('mascote: mapa do texto e continuação no mesmo assunto', () => {
  assert.equal(C.interpretar('quais os pontos principais?', { aberto: true }).tipo, 'mapa');
  assert.equal(C.interpretar('e as consequências?', { aberto: true, ultima: 'raciocinio' }).herdar, true);
  assert.equal(C.interpretar('o que a pobreza causa?', { aberto: true }).q, 'pobreza');
  const m = C.mapa(E, [{ i: 0, blocos: [{ t: 'O objetivo deste estudo é analisar a evasão escolar. Conclui-se que o acompanhamento contínuo reduz a evasão.' }] }]);
  assert.deepEqual(m.map(x => !!x.achado), [true, true, false]);
});

test('mascote: pesquisa a fundo, investigação e continuação do assunto na internet', () => {
  const aberto = { aberto: true };
  assert.deepEqual(i('pesquisar a fundo teoria do apego', aberto), { q: 'teoria do apego', tipo: 'fundo' });
  assert.deepEqual(i('Paulus, faça uma pesquisa profunda sobre o BPC na internet', aberto), { q: 'o BPC', tipo: 'fundo' });
  assert.deepEqual(i('pesquise resiliência a fundo', aberto), { q: 'resiliência', tipo: 'fundo' });
  assert.deepEqual(i('investigue o prazo do recurso do Bolsa Família', aberto), { q: 'o prazo do recurso do Bolsa Família', tipo: 'investigar' });
  assert.deepEqual(i('investigar', aberto), { q: '', tipo: 'investigar' });
  assert.notEqual(i('investigar apego no texto', aberto).tipo, 'investigar');
  assert.equal(i('pesquisar apego', aberto).tipo, 'web');
  const ctx = { aberto: true, ultima: 'web', assuntoWeb: 'BPC' };
  assert.equal(i('e o prazo?', ctx).q, 'BPC prazo');
  assert.equal(i('e em Roraima?', ctx).q, 'BPC em Roraima');
  assert.equal(i('e resiliência?', ctx).q, 'resiliência');
});

test('mascote: junta as buscas e cruza as fontes, marcando apoio e número que não bate', () => {
  const a = { url: 'https://blog.exemplo.com/x', title: 'Outro', snippet: '' };
  const b = { url: 'https://www.gov.br/bpc', title: 'BPC prazo', snippet: 'prazo do BPC' };
  assert.equal(C.juntarBuscas([[a, b], [b]], 'prazo BPC')[0].url, b.url);
  assert.equal(C.juntarBuscas([[a, b], [b]], 'prazo BPC').length, 2);
  const frase = 'O prazo para apresentar o recurso do benefício é de 30 dias contados da notificação.';
  const r = C.cruzarFontes([
    { url: 'https://www.gov.br/a', text: frase },
    { url: 'https://um.org.br/b', text: 'Para apresentar o recurso do benefício, o prazo é de 30 dias a partir da notificação.' },
    { url: 'https://velho.com/c', text: 'O prazo para apresentar o recurso do benefício é de 45 dias contados da notificação.' }
  ], 'prazo recurso benefício');
  assert.equal(r.pontos[0].apoio, 2);
  assert.ok(r.divergencias.length >= 1);
  assert.deepEqual(C.cruzarFontes([], 'x').pontos, []);
});
