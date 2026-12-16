import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFileSync } from 'node:fs';
import { montarDados } from '../scripts/montar-mapa-boa-vista.mjs';
import { interpretarOrdem, sanearAcoes } from '../shared/mapa-ordens.mjs';

const base = JSON.parse(readFileSync(new URL('../scripts/modelos/mapa-boa-vista.dados.json', import.meta.url), 'utf8'));
const fonte = readFileSync(new URL('../scripts/modelos/mapa-comparar.js', import.meta.url), 'utf8');
const gabarito = readFileSync(new URL('../scripts/modelos/mapa-boa-vista.modelo.html', import.meta.url), 'utf8');
const pronto = readFileSync(new URL('../modelos/mapa-boa-vista-3d-didatico-v1.html', import.meta.url), 'utf8');

// Roda o módulo num contexto isolado, com o mínimo do mapa (bairros com contorno em km, formatação e ganchos de tela trocados por registros).
function contexto(extra = {}) {
  const dados = montarDados(base), chamadas = [];
  const M = dados.bairros.map((b) => Object.assign({}, b, { partesP: b.partes.map((r) => r.map((q) => [q[0], q[1]])), rx: b.rotulo[0], ry: b.rotulo[1], nomeCurto: b.rot || b.nome, h: 0.05, lift: 0, eq: b.eq || [] }));
  const el = () => ({ addEventListener() {}, querySelectorAll: () => [], innerHTML: '', style: {}, dataset: {} });
  const nd = (v, c) => v.toLocaleString('pt-BR', { minimumFractionDigits: c == null ? 1 : c, maximumFractionDigits: c == null ? 1 : c });
  const sandbox = Object.assign({
    URLSearchParams, setTimeout, M, TERR: dados.territorios, DEST: { ativo: false }, METRICAS: { tot: { get: (m) => m.tot, fmt: String }, renda: { get: (m) => m.renda, fmt: String }, pop: { get: (m) => m.pop, fmt: String } }, metrica: 'tot', vista: 0, holo: false, VISTAS: [0, 1, 2], aba: 'ficha', selecionado: null, sobre: null,
    nf: (v) => Math.round(v).toLocaleString('pt-BR'), nd, esc: (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])), fmtRs: (v) => 'R$ ' + Math.round(v),
    $: () => el(), document: { addEventListener() {}, querySelector: () => null, body: { classList: { contains: () => false } } }, location: { hash: '', href: 'https://x.test/mapa.html' }, navigator: {},
    porId: (id) => M.find((m) => m.id === id), ehCat: () => false, norm: (k, v) => (v || 0) / 1e4, renderAba() {}, irParaAba() {}, ligarHolo() {}, estadoPainel() {}, pillTexto() {}, pino() {},
    mudarMetrica: (k) => chamadas.push('camada:' + k), selecionar: (m) => { chamadas.push('sel:' + m.id); sandbox.selecionado = m; },
    sujo: false, W: 1400, focar: false, mexeu: false, alvoCam: null, jogoMapa: null, clamp: (v, a, b) => Math.max(a, Math.min(b, v)), TANV: 0.4, H: 800, LW: 900, LH: 600, distAjuste: 40
  }, extra);
  vm.createContext(sandbox);
  vm.runInContext(fonte, sandbox);
  const rodar = (c) => { const r = vm.runInContext(c, sandbox); return r === undefined ? r : JSON.parse(JSON.stringify(r)); };   // sai do contexto isolado como dado comum
  return { sandbox, M, chamadas, rodar };
}

test('mapa v0.79: vizinhos calculados pelos contornos reais (simétricos, sem chute por distância)', () => {
  const { rodar, M } = contexto();
  const viz = (id) => rodar(`vizinhosDe(porId("${id}")).map((x) => x.m.id)`);
  assert.ok(viz('centro').includes('sao-vicente') && viz('centro').includes('mecejana') && viz('centro').includes('sao-francisco'));
  assert.ok(!viz('centro').includes('aeroporto'));
  for (const m of M) for (const v of viz(m.id)) assert.ok(viz(v).includes(m.id), m.id + ' <-> ' + v);   // se A é vizinho de B, B é vizinho de A
  const km = rodar('vizinhosDe(porId("centro")).map((x) => x.km)');
  assert.deepEqual(km, km.slice().sort((a, b) => b - a));                                   // do maior trecho em comum para o menor
  assert.ok(km.every((k) => k >= 0.1));
});

test('mapa v0.79: distância em linha reta entre os pontos de rótulo e divisa em comum', () => {
  const { rodar } = contexto();
  const d = rodar('distanciaKm(porId("centro"), porId("mecejana"))');
  assert.ok(d > 0.3 && d < 4, String(d));
  assert.equal(rodar('distanciaKm(porId("centro"), porId("centro"))'), 0);
  assert.ok(rodar('divisaEntre(porId("centro"), porId("mecejana"))') > 0.1);
  assert.equal(rodar('divisaEntre(porId("centro"), porId("aeroporto"))'), 0);
});

test('mapa v0.79: diferença entre dois bairros diz quem tem mais, em vezes ou em pontos percentuais, e não inventa sem dado', () => {
  const { rodar } = contexto();
  assert.equal(rodar('diferencaAB(10, 16, "abs")'), 'B ×1,6');
  assert.equal(rodar('diferencaAB(16, 10, "abs")'), 'A ×1,6');
  assert.equal(rodar('diferencaAB(20, 23.2, "pp")'), 'B +3,2 p.p.');
  assert.equal(rodar('diferencaAB(5, 5, "abs")'), 'iguais');
  assert.equal(rodar('diferencaAB(null, 5, "abs")'), 'sem dado para comparar');
  assert.equal(rodar('diferencaAB(0, 5, "abs")'), 'B tem mais');                          // sem dividir por zero
});

test('mapa v0.79: a comparação mostra A e B com divisa, distância, barras e territórios; nada de dado de pessoa', () => {
  const { rodar, sandbox } = contexto();
  sandbox.selecionado = sandbox.porId('centro'); rodar('COMP.b = porId("mecejana")');
  const h = rodar('htmlComparar(porId("centro"))');
  assert.match(h, /Distância em linha reta[^<]*≈ \d/); assert.match(h, /Fazem divisa/);
  assert.ok(h.includes('class="tagA"') && h.includes('class="tagB"') && h.includes('id="cmpTroca"') && h.includes('id="cmpFecha"') && h.includes('id="cmpSel"'));
  assert.match(h, /Moradores \(Censo 2022\)/); assert.match(h, /Conselho Tutelar/); assert.match(h, /não é rota/);
  assert.ok((h.match(/class="barra /g) || []).length >= 20);
  assert.ok(!/nome da pessoa|cpf|nis\b|endere[cç]o de resid/i.test(h));
  rodar('COMP.b = null');
  const sem = rodar('htmlComparar(porId("centro"))');
  assert.ok(sem.includes('id="cmpMapa"') && !sem.includes('cmpTroca'));
  assert.ok(!sem.includes('value="centro"'));                                             // o A não aparece na lista do B
});

test('mapa v0.79: link da vista leva camada, bairro e comparação; camada "meus dados" nunca vai no link', () => {
  const { rodar, sandbox } = contexto();
  assert.equal(rodar('linkDaVista()'), 'https://x.test/mapa.html#camada=tot');
  sandbox.selecionado = sandbox.porId('centro'); rodar('COMP.b = porId("sao-vicente")'); sandbox.metrica = 'renda'; sandbox.vista = 1; sandbox.holo = true;
  assert.equal(rodar('linkDaVista()'), 'https://x.test/mapa.html#camada=renda&bairro=centro&comparar=sao-vicente&vista=1&holo=1');
  sandbox.metrica = 'meus'; assert.ok(!rodar('linkDaVista()').includes('camada='));
  sandbox.metrica = 'tot'; sandbox.DEST = { ativo: true, q: 'CRAS, CREAS' };
  assert.ok(rodar('linkDaVista()').endsWith('destacar=CRAS%2C%20CREAS') && !rodar('linkDaVista()').includes('camada='));
});

test('mapa v0.79: ao abrir com #bairro= e #comparar= o mapa escolhe os dois; endereço ruim é ignorado', () => {
  const { rodar, chamadas } = contexto({ location: { hash: '#camada=renda&bairro=centro&comparar=sao-vicente', search: '', href: 'x' } });
  assert.deepEqual(chamadas, ['camada:renda', 'sel:centro']);
  assert.equal(rodar('COMP.b.id'), 'sao-vicente');
  const igual = contexto({ location: { hash: '#bairro=centro&comparar=centro', search: '', href: 'x' } });
  assert.equal(igual.rodar('COMP.b'), null);
  const ruim = contexto({ location: { hash: '#camada=__proto__&bairro=nao-existe&comparar=%E0%A4%A', search: '', href: 'x' } });
  assert.equal(ruim.rodar('COMP.b'), null); assert.deepEqual(ruim.chamadas, []);
  const meus = contexto({ location: { hash: '#camada=meus', search: '', href: 'x' } });
  assert.deepEqual(meus.chamadas, []);
});

test('mapa v0.79: o gabarito e o arquivo pronto trazem os ganchos (ficha, legenda, desenho, botão Copiar link) e o módulo', () => {
  for (const g of ['htmlVizComp(m)', 'desenhaComparacao()', 'pintarDist()', 'marcaDist()', 'comparaClique(m)', 'id="lgDist"', 'id="bLink"', '/*__COMPARAR__*/']) assert.ok(gabarito.includes(g), g);
  assert.ok(!pronto.includes('/*__COMPARAR__*/') && pronto.includes('function calcularVizinhos') && pronto.includes('function linkDaVista') && pronto.includes('id="bLink"'));
  assert.ok(!/fetch\(|XMLHttpRequest|localStorage|sessionStorage/.test(fonte), 'sem rede e sem gravar no navegador');
});

test('mapa v0.79: ordens em português "compare X com Y" e "vizinhos do X" (A é quem foi citado primeiro) e a IA só passa ids que existem', () => {
  const ctx = { bairros: [{ id: 'centro', nome: 'Centro' }, { id: 'mecejana', nome: 'Mecejana' }, { id: 'sao-vicente', nome: 'São Vicente' }], camadas: [{ id: 'pop', nome: 'Moradores', curto: 'moradores' }] };
  const acoes = (t) => interpretarOrdem(t, ctx).acoes;
  assert.deepEqual(acoes('compare o Centro com Mecejana'), [{ a: 'comparar', x: 'centro', y: 'mecejana' }]);
  assert.deepEqual(acoes('compare Mecejana e Centro'), [{ a: 'comparar', x: 'mecejana', y: 'centro' }]);
  assert.deepEqual(acoes('Mecejana versus São Vicente'), [{ a: 'comparar', x: 'mecejana', y: 'sao-vicente' }]);
  assert.deepEqual(acoes('compare o Centro'), [{ a: 'comparar', x: 'centro', y: null }]);
  assert.deepEqual(acoes('vizinhos do Centro'), [{ a: 'vizinhos', id: 'centro' }]);
  assert.deepEqual(acoes('quais bairros fazem divisa com São Vicente?'), [{ a: 'vizinhos', id: 'sao-vicente' }]);
  assert.deepEqual(acoes('mostre a população'), [{ a: 'camada', id: 'pop' }]);
  assert.deepEqual(acoes('vá para o Centro'), [{ a: 'bairro', id: 'centro' }]);
  const ok = sanearAcoes([{ a: 'comparar', x: 'centro', y: 'mecejana' }, { a: 'comparar', x: 'centro', y: 'nao-existe' }, { a: 'vizinhos', id: 'nao-existe' }, { a: 'vizinhos', id: 'centro' }, { a: 'comparar', x: 'centro', y: 'centro' }], ctx, { ia: true });
  assert.deepEqual(ok, [{ a: 'comparar', x: 'centro', y: 'mecejana' }, { a: 'comparar', x: 'centro', y: null }, { a: 'vizinhos', id: 'centro' }, { a: 'comparar', x: 'centro', y: null }]);
});

test('mapa v0.86: caminho por bairros vizinhos (encadeia divisas, não é rota de ruas)', () => {
  const { rodar } = contexto();
  const ids = (a, b) => { const c = rodar(`caminhoEntre(porId("${a}"), porId("${b}"))`); return c && c.bairros.map((m) => m.id); };
  assert.deepEqual(ids('centro', 'mecejana'), ['centro', 'mecejana']);                           // vizinhos: dois pontos só
  const longo = rodar('caminhoEntre(porId("centro"), porId("doutor-airton-rocha"))');
  assert.ok(longo && longo.bairros.length >= 3, 'esperava bairros no meio');
  assert.equal(longo.bairros[0].id, 'centro'); assert.equal(longo.bairros[longo.bairros.length - 1].id, 'doutor-airton-rocha');
  for (let i = 1; i < longo.bairros.length; i++) assert.ok(rodar(`vizinhosDe(porId("${longo.bairros[i - 1].id}")).some((x) => x.m.id === "${longo.bairros[i].id}")`), 'cada passo é uma divisa');
  assert.ok(longo.km >= rodar('distanciaKm(porId("centro"), porId("doutor-airton-rocha"))') - 1e-9);   // nunca menor que a linha reta
  assert.equal(rodar('caminhoEntre(porId("centro"), porId("centro"))'), null);
  assert.match(rodar('htmlCaminho(porId("centro"), porId("doutor-airton-rocha"))'), /Não é rota de ruas/);
  assert.equal(rodar('htmlCaminho(porId("centro"), porId("mecejana"))'), '');
});

test('mapa v0.86: camada do território do CRAS traz só bairros, sem nome de técnico', () => {
  const d = montarDados(base), c = d.territorios.find((x) => x.id === 'cras');
  assert.ok(c && c.itens.length === 3);
  assert.ok(c.itens[0].bairros.includes('Centenário') && c.itens[0].bairros.includes('Asa Branca'));
  assert.deepEqual(c.itens[1].bairros.slice().sort(), ['13 de Setembro', 'Profª. Aracelis Souto Maior']);
  assert.ok(!/Fernanda|Cléo|Marina|Susy|Paloma|Rafaela|Keomara|Danilo|Paulo/.test(JSON.stringify(c)));
  assert.ok(/^cras|território do cras/i.test(c.curto) || /CRAS/.test(c.curto));
  assert.ok(c.itens.every((i) => i.bairros.length || i.semContorno.length));
  assert.ok(pronto.includes('Território do CRAS Cristiana Vicente Nunes'));
});

test('mapa v0.87: unidade mais próxima por tipo, pelos bairros vizinhos', () => {
  const a = gabarito.indexOf('// <<DESTAQUE-PURA'), b = gabarito.indexOf('// DESTAQUE-PURA>>');
  const puro = {}; vm.runInNewContext(gabarito.slice(a, b) + '\nthis.f = { dtNorm, dtCalcular };', puro);
  const dados = montarDados(base);
  const { rodar } = contexto({ dtCalcular: puro.f.dtCalcular, DADOS: { eqGrupos: dados.eqGrupos } });
  const tipos = rodar('tiposProx().map((t) => [t.rot, t.por.size])');
  assert.deepEqual(tipos.map((t) => t[0]), ['CRAS', 'CREAS', 'CAPS', 'UBS', 'Hospital', 'Delegacia', 'Abrigo']);
  assert.ok(tipos.find((t) => t[0] === 'CRAS')[1] >= 3, 'há CRAS ligados a bairros');
  // quem tem a unidade no próprio bairro: distância 0
  const comCras = rodar('(() => { const t = tiposProx()[0]; return [...t.por.keys()][0]; })()');
  const aqui = rodar(`proximaDe(porId("${comCras}"), tiposProx()[0])`);
  assert.equal(aqui.aqui, true); assert.equal(aqui.km, 0);
  // quem não tem: o bairro achado tem a unidade, está ligado por divisas e a distância é a do caminho (nunca menor que a linha reta)
  const sem = rodar('M.find((m) => !tiposProx()[0].por.has(m.id) && tiposProx()[0].por.size && proximaDe(m, tiposProx()[0])).id');
  const r = rodar(`(() => { const m = porId("${sem}"), t = tiposProx()[0], p = proximaDe(m, t); return { b: p.b.id, km: p.km, tem: t.por.has(p.b.id), reta: distanciaKm(m, p.b), meio: p.meio, cam: caminhoEntre(m, p.b).km }; })()`);
  assert.equal(r.tem, true); assert.ok(r.km >= r.reta - 1e-9); assert.ok(Math.abs(r.km - r.cam) < 1e-9); assert.ok(r.meio >= 0);
  // nenhum outro bairro com a unidade está mais perto pelo mesmo critério
  assert.equal(rodar(`(() => { const m = porId("${sem}"), t = tiposProx()[0], p = proximaDe(m, t), ar = arvoreDe(m); return M.filter((x) => t.por.has(x.id) && ar.dist.has(x) && ar.dist.get(x) < p.km - 1e-9).length; })()`), 0);
  const html = rodar(`htmlProximas(porId("${sem}"))`);
  assert.match(html, /Unidade mais próxima/); assert.match(html, /não é rota/); assert.match(html, /data-cmp=/);
  assert.ok(!/telefone|CPF/i.test(html));
});
