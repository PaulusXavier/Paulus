import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFileSync, existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { inflateRawSync } from 'node:zlib';
import { DIRETORIO_BOA_VISTA } from '../shared/diretorio-boa-vista.mjs';
import { MODELOS_3D, lerPedidoDeModelo, respostaDeModelo, urlDoModelo } from '../shared/modelos.mjs';
import { escolherHabilidades } from '../shared/habilidades.mjs';
import { lerTodas } from '../scripts/build-habilidades.mjs';
import { juntar, construir } from '../scripts/build.mjs';
import { areaAnelKm2, simplificar, pontoDeRotulo } from '../scripts/montar-mapa-roraima.mjs';
import { montarDados as montarDadosBV, chave as chaveBV, categoriaDoGrupo as categoriaDoGrupoBV } from '../scripts/montar-mapa-boa-vista.mjs';

const RAIZ = new URL('../', import.meta.url);
const html = (m) => readFileSync(new URL('modelos/' + m.arquivo, RAIZ), 'utf8');
// O painel Rotas do mapa de Boa Vista (marcadores ROTAS-REDE) é o único trecho com rede e com localStorage (rotas salvas); o resto segue sem.
const semRotasRede = (s) => { const a = s.indexOf('/*<<ROTAS-REDE*/'), b = s.indexOf('/*ROTAS-REDE>>*/'); return a >= 0 && b > a ? s.slice(0, a) + s.slice(b + 16) : s; };

test('modelos: cada modelo do catálogo existe, é um .html único e não puxa nada da internet', () => {
  assert.ok(MODELOS_3D.length >= 1);
  const ids = new Set();
  for (const m of MODELOS_3D) {
    assert.ok(!ids.has(m.id), 'id repetido ' + m.id); ids.add(m.id);
    assert.match(m.arquivo, /^[a-z0-9-]+\.html$/);
    assert.ok(existsSync(new URL('modelos/' + m.arquivo, RAIZ)), m.arquivo);
    const t = semRotasRede(html(m));
    assert.match(t, /^<!DOCTYPE html>/i);
    assert.ok(!/(src|href)\s*=\s*["']https?:\/\//i.test(t), m.id + ' carrega arquivo externo');
    assert.ok(!/url\(\s*["']?https?:/i.test(t) && !/@import/i.test(t), m.id + ' usa CSS externo');
    assert.ok(!/\bfetch\s*\(|XMLHttpRequest|WebSocket/.test(t), m.id + ' faz chamada de rede');
    assert.ok(m.recursos.length >= 3 && m.resumo.length > 40 && m.nome && m.versao);
  }
});

test('modelos: a base do Sistema Solar tem as listas de dados e elas se ligam entre si', () => {
  const t = html(MODELOS_3D.find((m) => m.id === 'sistema-solar'));
  for (const lista of ['THEMES', 'BODIES', 'LESSONS', 'QUIZ_QUESTIONS', 'MOONS']) assert.match(t, new RegExp('const ' + lista + ' = \\['), lista);
  const ids = [...t.matchAll(/\n {8}id: "([a-z]+)"/g)].map((x) => x[1]);
  assert.equal(new Set(ids).size, ids.length, 'ids de corpo repetidos');
  assert.ok(ids.includes('sun') && ids.includes('earth'));
  for (const x of t.matchAll(/targetId: "([a-z]+)"/g)) assert.ok(ids.includes(x[1]), 'lição aponta para corpo que não existe: ' + x[1]);
  for (const x of t.matchAll(/parentId: "([a-z]+)"/g)) assert.ok(ids.includes(x[1]), 'lua de corpo que não existe: ' + x[1]);
  const respostas = [...t.matchAll(/answer: (\d+)/g)].map((x) => +x[1]);
  assert.ok(respostas.length >= 5 && respostas.every((n) => n >= 0 && n <= 3));
});

test('modelos: reconhece o pedido do modelo e não confunde com modelo de texto, pergunta de astronomia ou pedido de ajuda', () => {
  for (const t of ['me manda o modelo 3D do sistema solar', 'quero um modelo didático 3d', 'me mande o simulador 3d do sistema solar', 'me manda o arquivo do sistema solar', 'faça um modelo 3d do corpo humano', 'modelo 3d do átomo']) {
    assert.ok(lerPedidoDeModelo(t), t);
  }
  for (const t of ['modelo de ofício', 'me manda um modelo de relatório técnico', 'modelo didático de PAF', 'quantos planetas tem o sistema solar?', 'explique o sistema solar',
    'faça um resumo sobre o sistema solar', 'qual a base do sistema solar', 'dados do modelo 3d do átomo', 'roteiro de modelo 3d de célula', 'como adaptar o modelo 3d?', 'revisar o modelo 3d', 'você sabe fazer modelo 3d?', '']) {
    assert.equal(lerPedidoDeModelo(t), null, t);
  }
});

test('modelos: Sistema Solar entrega a base; tema novo entrega a base e diz o que dá para fazer (com a grafia da pessoa)', () => {
  const a = respostaDeModelo('me manda o modelo 3D do sistema solar');
  assert.equal(a.modelo.id, 'sistema-solar'); assert.equal(a.novoTema, '');
  assert.match(a.texto, /arquivo único/); assert.match(a.texto, /sem internet/);
  const b = respostaDeModelo('faça um modelo 3D do corpo humano igual ao que eu mandei');
  assert.equal(b.modelo.id, 'sistema-solar'); assert.equal(b.novoTema, 'corpo humano');
  assert.match(b.texto, /não monto o arquivo inteiro sozinho/); assert.match(b.texto, /Claude, no chat/);
  assert.equal(respostaDeModelo('crie um modelo 3D de célula').novoTema, 'célula');
  assert.equal(respostaDeModelo('quero um modelo 3d').novoTema, '', 'sem tema, a base é o Sistema Solar');
});

test('modelos: urlDoModelo usa modelos/ por padrão e aceita outra pasta', () => {
  const m = MODELOS_3D[0];
  assert.equal(urlDoModelo(m), 'modelos/' + m.arquivo);
  assert.equal(urlDoModelo(m, 'https://x.github.io/paulus/modelos'), 'https://x.github.io/paulus/modelos/' + m.arquivo);
});

function carregar() {
  const sandbox = { self: {}, fetch: async () => { throw new Error('sem rede'); }, TextDecoder, AbortController, setTimeout, clearTimeout, navigator: { onLine: true } };
  vm.runInNewContext(juntar(), sandbox);
  return sandbox.self.Paulus;
}

test('modelos: no navegador, Paulus.perguntar responde no aparelho com tipo "modelo" e o arquivo para baixar', async () => {
  const Paulus = carregar();
  Paulus.init({ app: 'argo', minIntervaloMs: 0 });
  const r = await Paulus.perguntar('me manda o modelo 3D do sistema solar');
  assert.equal(r.tipo, 'modelo');
  assert.equal(r.arquivos[0].nome, 'sistema-solar-3d-didatico-v6.html');
  assert.equal(r.arquivos[0].url, 'modelos/sistema-solar-3d-didatico-v6.html');
  assert.equal(r.modelo.id, 'sistema-solar');
  assert.ok(Array.isArray(Paulus.modelos.catalogo) && typeof Paulus.modelos.baixar === 'function');
  Paulus.init({ app: 'argo', minIntervaloMs: 0, modelosUrl: 'https://x.github.io/paulus/modelos/' });
  assert.match((await Paulus.perguntar('quero o simulador 3d do sistema solar')).arquivos[0].url, /^https:\/\/x\.github\.io\/paulus\/modelos\/sistema-solar/);
});

test('modelos: a opção semModelos devolve a pergunta ao fluxo normal', async () => {
  const Paulus = carregar();
  Paulus.init({ app: 'argo', minIntervaloMs: 0 });
  const r = await Paulus.perguntar('me manda o modelo 3D do sistema solar', { semModelos: true });
  assert.notEqual(r.tipo, 'modelo');
});

test('modelos: as três habilidades existem e só entram quando o pedido é de modelo 3D', () => {
  const lista = lerTodas();
  const ids = (p) => escolherHabilidades(lista, p, [], 'umbrella').map((h) => h.id);
  for (const id of ['modelo-3d-didatico', 'modelo-3d-didatico-dados', 'modelo-3d-didatico-qualidade', 'modelo-3d-mapa-roraima']) assert.ok(lista.some((h) => h.id === id), id);
  assert.ok(ids('como fazer um modelo 3d didático para a escola?').includes('modelo-3d-didatico'));
  const dados = ids('quais os dados do modelo 3d de átomo?');
  assert.ok(dados.includes('modelo-3d-didatico-dados'), dados.join(','));
  assert.ok(ids('checklist para revisar o modelo 3d').includes('modelo-3d-didatico-qualidade'));
  for (const p of ['como escrever um relatório técnico', 'modelo de ofício para o conselho', 'quantos planetas tem o sistema solar', 'montar o PAF da família']) {
    assert.ok(!ids(p).some((i) => i.startsWith('modelo-3d')), p);
  }
});

test('modelos: o build copia modelos/*.html para dist/modelos/ e o módulo entra no pacote do navegador', () => {
  assert.match(juntar(), /shared\/modelos\.mjs/);
  const dist = construir();
  const copiados = readdirSync(join(dist, 'modelos'));
  for (const m of MODELOS_3D) assert.ok(copiados.includes(m.arquivo), m.arquivo);
  assert.equal(readFileSync(join(dist, 'modelos', MODELOS_3D[0].arquivo), 'utf8'), html(MODELOS_3D[0]));
});

// ------------------------------------------------------------------ mapa 3D de Roraima (v0.21.0)

const mapaHtml = () => html(MODELOS_3D.find((m) => m.id === 'mapa-roraima'));
function dadosDoMapa() {
  const t = mapaHtml(), i = t.indexOf('const DADOS = '), f = t.indexOf('};\n', i);
  return JSON.parse(t.slice(i + 'const DADOS = '.length, f + 1));
}
function dentroDoAnel(p, anel) {
  let c = false;
  for (let i = 0, j = anel.length - 1; i < anel.length; j = i++) {
    const [xi, yi] = anel[i], [xj, yj] = anel[j];
    if ((yi > p[1]) !== (yj > p[1]) && p[0] < (xj - xi) * (p[1] - yi) / (yj - yi) + xi) c = !c;
  }
  return c;
}

test('mapa 3D: o catálogo tem o mapa de Roraima e o arquivo é único, sem rede e sem biblioteca', () => {
  const m = MODELOS_3D.find((x) => x.id === 'mapa-roraima');
  assert.ok(m && m.arquivo === 'mapa-roraima-3d-didatico-v1.html');
  const t = mapaHtml();
  assert.ok(!/<script[^>]+src=/i.test(t), 'script externo');
  assert.ok(!/https?:\/\//.test(t.replace(/"fonte":"[^"]*"/, '')), 'endereço de internet dentro do arquivo');
  assert.match(t, /<canvas id="mapa"/);
});

test('mapa 3D: 15 municípios, população soma a do estado, áreas do contorno perto das oficiais, rótulo dentro do contorno', () => {
  const d = dadosDoMapa();
  assert.equal(d.municipios.length, 15);
  assert.equal(new Set(d.municipios.map((m) => m.id)).size, 15);
  assert.equal(d.municipios.reduce((s, m) => s + m.pop, 0), d.estado.pop);
  const soma = d.municipios.reduce((s, m) => s + m.areaCalcKm2, 0);
  assert.ok(Math.abs(soma / d.estado.areaKm2 - 1) < 0.02, 'área total do contorno: ' + soma);
  for (const m of d.municipios) {
    assert.ok(m.anel.length >= 20, m.nome + ' com contorno pobre');
    for (const [x, y] of m.anel) assert.ok(x > -65 && x < -58.5 && y > -2 && y < 5.5, m.nome + ' fora de Roraima');
    assert.ok(dentroDoAnel(m.rotulo, m.anel), m.nome + ': rótulo fora do contorno');
    if (m.areaKm2) assert.ok(Math.abs(m.areaCalcKm2 / m.areaKm2 - 1) < 0.02, m.nome + ': área do contorno x oficial');
    assert.ok(m.pop > 0 && (m.indPct == null || (m.indPct >= 0 && m.indPct <= 100)));
  }
  const bv = d.municipios.find((m) => m.id === 'boa-vista');
  assert.ok(bv.capital && bv.pop === 413486);
  assert.deepEqual(d.municipios.filter((m) => m.capital).map((m) => m.id), ['boa-vista']);
});

test('mapa 3D: o gerador calcula área, simplifica e acha ponto de rótulo corretamente', () => {
  const quadrado = [[-60, 0], [-59, 0], [-59, 1], [-60, 1], [-60, 0]];
  const a = areaAnelKm2(quadrado);
  assert.ok(a > 12100 && a < 12500, 'área de 1° x 1° no Equador: ' + a);
  const reta = []; for (let i = 0; i <= 100; i++) reta.push([-60 + i / 100, 0.0001 * Math.sin(i)]); reta.push([-60, 0.5]); reta.push([-60 + 0, 0.0001]);
  const simples = simplificar(reta, 0.003);
  assert.ok(simples.length < reta.length && simples.length >= 4);
  assert.deepEqual(simples[0], reta[0]); assert.deepEqual(simples[simples.length - 1], reta[reta.length - 1]);
  const L = [[0, 0], [10, 0], [10, 1], [1, 1], [1, 10], [0, 10], [0, 0]];
  assert.ok(dentroDoAnel(pontoDeRotulo(L), L), 'rótulo de polígono em L cai dentro');
});

test('mapa 3D: o pedido é reconhecido (inclusive a frase de comparação) e não confunde com rota, ajuda ou mapa sem 3D', () => {
  for (const t of ['mapa 3d de roraima', 'me manda o mapa 3D de Roraima', 'faça um mapa 3d de roraima como o do sistema solar',
    'quero que a ia tenha a habilidade de fazer um mapa 3d de roraima como tem do sistema solar', 'mapa de Roraima em 3D', 'modelo 3d do mapa de roraima',
    'maquete 3D dos municípios de Roraima', 'me mande o mapa 3d']) {
    const r = lerPedidoDeModelo(t);
    assert.ok(r, t); assert.equal(r.modelo.id, 'mapa-roraima', t); assert.equal(r.novoTema, '', t);
  }
  for (const t of ['mapa de roraima', 'mapa de visitas', 'traçar rota no mapa de Boa Vista', 'quantos municípios tem Roraima', 'como fazer um mapa 3d de roraima',
    'dados do mapa 3d de roraima', 'como adaptar o modelo 3d?', 'mapa mental 3d', 'explique o mapa 3d de roraima']) {
    assert.equal(lerPedidoDeModelo(t), null, t);
  }
  assert.equal(lerPedidoDeModelo('me manda o modelo 3D do sistema solar').modelo.id, 'sistema-solar');
});

test('mapa 3D: resposta do mapa de Roraima e de outro lugar (base + caminho, com a grafia da pessoa)', () => {
  const a = respostaDeModelo('mapa 3d de roraima');
  assert.equal(a.modelo.id, 'mapa-roraima'); assert.equal(a.novoTema, '');
  assert.match(a.texto, /arquivo único/); assert.match(a.texto, /sem internet/); assert.match(a.texto, /Censo 2022/);
  assert.match(a.avisos.join(' '), /não representa relevo/);
  const b = respostaDeModelo('faça um mapa 3d de Rondônia');
  assert.equal(b.modelo.id, 'mapa-roraima'); assert.equal(b.novoTema, 'rondônia');
  assert.match(b.texto, /não monto o arquivo inteiro sozinho/); assert.match(b.texto, /Claude, no chat/); assert.match(b.texto, /GeoJSON/);
  assert.equal(respostaDeModelo('mapa 3d do Amazonas em 3D').novoTema, 'amazonas');
});

test('mapa 3D: no navegador, Paulus.perguntar entrega o mapa de Roraima para baixar', async () => {
  const Paulus = carregar();
  Paulus.init({ app: 'argo', minIntervaloMs: 0 });
  const r = await Paulus.perguntar('faça um mapa 3d de roraima como o do sistema solar');
  assert.equal(r.tipo, 'modelo');
  assert.equal(r.modelo.id, 'mapa-roraima');
  assert.equal(r.arquivos[0].nome, 'mapa-roraima-3d-didatico-v1.html');
  assert.equal(r.arquivos[0].url, 'modelos/mapa-roraima-3d-didatico-v1.html');
});

test('mapa 3D: a habilidade entra no pedido de ajuda com mapa 3D e não entra em rota ou texto', () => {
  const lista = lerTodas();
  const ids = (p) => escolherHabilidades(lista, p, [], 'argo').map((h) => h.id);
  assert.ok(ids('como fazer um mapa 3d de roraima para a equipe do CRAS').includes('modelo-3d-mapa-roraima'));
  assert.ok(ids('dados do mapa 3d de roraima: de onde vêm os números?').includes('modelo-3d-mapa-roraima'));
  for (const p of ['traçar rota entre as visitas no mapa de Boa Vista', 'modelo de ofício para o conselho', 'quantos habitantes tem Rorainópolis']) {
    assert.ok(!ids(p).includes('modelo-3d-mapa-roraima'), p);
  }
});

test('mapa 3D: o build copia o mapa para dist/modelos/', () => {
  const dist = construir();
  assert.ok(readdirSync(join(dist, 'modelos')).includes('mapa-roraima-3d-didatico-v1.html'));
});

// ------------------------------------------------------------------ mapa 3D de Boa Vista (v0.68.0)

const bvHtml = () => html(MODELOS_3D.find((m) => m.id === 'mapa-boa-vista'));
function dadosDoBV() {
  const t = bvHtml(), i = t.indexOf('const DADOS = '), f = t.indexOf('};\n', i);
  return JSON.parse(t.slice(i + 'const DADOS = '.length, f + 1));
}

test('mapa 3D de Boa Vista: arquivo único, sem rede, sem biblioteca; o catálogo o conhece', () => {
  const m = MODELOS_3D.find((x) => x.id === 'mapa-boa-vista');
  assert.ok(m && m.arquivo === 'mapa-boa-vista-3d-didatico-v1.html');
  const t = semRotasRede(bvHtml());
  assert.ok(!/<script[^>]+src=/i.test(t), 'script externo');
  // os nomes de formato do .pptx (schemas.openxmlformats.org) são identificadores do XML: nada é baixado deles
  assert.ok(!/https?:\/\//.test(t.replace(/"fonte":"[^"]*"/, '').replace(/http:\/\/schemas\.openxmlformats\.org\//g, '')), 'endereço de internet dentro do arquivo');
  assert.match(t, /<canvas id="mapa"/);
});

test('mapa 3D de Boa Vista: dados do arquivo batem com o gerador e entre si', () => {
  const d = dadosDoBV();
  assert.equal(d.bairros.length, 61);
  assert.equal(new Set(d.bairros.map((b) => b.id)).size, 61);
  assert.ok(!d.bairros.some((b) => b.nome === 'Colina Park'), 'bairro fora do quadro não entra');
  assert.deepEqual(d.foraDoQuadro, ['Colina Park']);
  const somaLigados = d.bairros.reduce((s, b) => s + (b.n ? b.n.t : 0), 0);
  assert.equal(somaLigados, d.ligados);
  assert.equal(d.ligados + d.soltos, d.totalLugares, 'todo lugar ou está num bairro ou está contado como sem contorno');
  const centro = d.bairros.find((b) => b.id === 'centro');
  assert.ok(centro.n.t >= 50 && centro.nota);
  for (const b of d.bairros) {
    assert.ok(b.areaKm2 > 0.05 && b.areaKm2 < 40, b.nome + ' área ' + b.areaKm2);
    for (const p of b.partes) { assert.ok(p.length >= 3, b.nome); for (const [x, y] of p) assert.ok(Math.abs(x) < 12 && Math.abs(y) < 12, b.nome + ' fora do quadro'); }
    if (b.n) assert.equal(Object.values(b.n.c).reduce((s, v) => s + v, 0), b.n.t, b.nome + ': categorias não somam o total');
  }
  assert.equal(d.cidade.pop, 413486);
  assert.deepEqual(montarDadosBV(JSON.parse(readFileSync(new URL('scripts/modelos/mapa-boa-vista.dados.json', RAIZ), 'utf8'))).bairros.map((b) => b.id), d.bairros.map((b) => b.id));
});

test('mapa 3D de Boa Vista: bairro é ligado ao lugar só pelo nome (Doutor/Dr., número por extenso), nunca por parte do nome', () => {
  assert.equal(chaveBV('Doutor Silvio Leite'), chaveBV('Silvio Leite'));
  assert.equal(chaveBV('Treze de Setembro'), chaveBV('13 de Setembro'));
  assert.equal(chaveBV('Trinta e Um de Março'), chaveBV('31 de março'));
  assert.notEqual(chaveBV('Jardim Caranã'), chaveBV('Caranã'));
  const d = dadosDoBV(), por = (n) => d.bairros.find((b) => b.nome === n);
  assert.ok(por('13 de Setembro').n, 'Treze de Setembro ligado'); assert.ok(por('Caranã').n && por('Jardim Caranã').n);
  assert.ok(d.semContorno.some((s) => /Novo Planalto/.test(s.nome)), 'loteamento sem contorno fica de fora, contado à parte');
});

test('mapa 3D de Boa Vista: o pedido é reconhecido e não rouba o de Roraima nem confunde com rota ou ajuda', () => {
  for (const t of ['mapa 3d de boa vista', 'me manda o mapa 3D de Boa Vista', 'faça um mapa 3d de boa vista igual ao do sistema solar', 'maquete 3d dos bairros',
    'mapa de Boa Vista em 3D', 'mapa 3d dos bairros de Boa Vista', 'quero que o aplicativo possa criar um mapa 3d de boa vista semelhante ao do sistema solar',
    'mapa 3d boa vista', '3d boa vista', 'boa vista 3d', 'mapa3d boa vista', 'mapa 3d bv', 'mapa 3d da cidade', 'mapa 3d da capital']) {
    const r = lerPedidoDeModelo(t);
    assert.ok(r, t); assert.equal(r.modelo.id, 'mapa-boa-vista', t); assert.equal(r.novoTema, '', t);
  }
  for (const t of ['mapa 3d de roraima', 'mapa 3d dos municípios de Roraima', 'me mande o mapa 3d']) assert.equal(lerPedidoDeModelo(t).modelo.id, 'mapa-roraima', t);
  assert.equal(lerPedidoDeModelo('mapa 3d dos bairros de Manaus').modelo.id, 'mapa-roraima');
  for (const t of ['traçar rota no mapa de Boa Vista', 'mapa de Boa Vista', 'como fazer um mapa 3d de boa vista', 'dados do mapa 3d de boa vista', 'quantos bairros tem Boa Vista']) assert.equal(lerPedidoDeModelo(t), null, t);
});

test('mapa 3D de Boa Vista: a resposta avisa os limites do OpenStreetMap e o Paulus entrega o arquivo no navegador', async () => {
  const a = respostaDeModelo('mapa 3d de boa vista');
  assert.equal(a.modelo.id, 'mapa-boa-vista');
  assert.match(a.texto, /arquivo único/); assert.match(a.texto, /sem internet/); assert.match(a.texto, /OpenStreetMap/);
  assert.match(a.avisos.join(' '), /não representa relevo/); assert.match(a.avisos.join(' '), /incompleto/);
  const Paulus = carregar();
  Paulus.init({ app: 'argo', minIntervaloMs: 0 });
  const r = await Paulus.perguntar('faça um mapa 3d de boa vista como o do sistema solar');
  assert.equal(r.tipo, 'modelo'); assert.equal(r.modelo.id, 'mapa-boa-vista');
  assert.equal(r.arquivos[0].url, 'modelos/mapa-boa-vista-3d-didatico-v1.html');
});

test('mapa 3D de Boa Vista: a habilidade existe, entra no pedido de ajuda e não entra em rota ou texto; o build copia o arquivo', () => {
  const lista = lerTodas();
  assert.ok(lista.some((h) => h.id === 'modelo-3d-mapa-boa-vista'));
  const ids = (p) => escolherHabilidades(lista, p, [], 'argo').map((h) => h.id);
  assert.ok(ids('como fazer um mapa 3d de boa vista para a equipe do CRAS').includes('modelo-3d-mapa-boa-vista'));
  for (const p of ['traçar rota entre as visitas no mapa de Boa Vista', 'modelo de ofício para o conselho']) assert.ok(!ids(p).includes('modelo-3d-mapa-boa-vista'), p);
  assert.ok(readdirSync(join(construir(), 'modelos')).includes('mapa-boa-vista-3d-didatico-v1.html'));
});

test('mapa 3D de Boa Vista: a aba Dados lê tabela colada (separador, aspas, número brasileiro) e liga ao bairro só pelo nome', () => {
  const src = semRotasRede(bvHtml()), a = src.indexOf('// <<TABELA-PURA'), b = src.indexOf('// TABELA-PURA>>');
  assert.ok(a > 0 && b > a, 'marcadores da parte pura');
  const ctx = {}; vm.runInNewContext(src.slice(a, b) + '\nthis.f = { chaveNome, lerTabela, numero, detectarColunas, juntarTabela };', ctx);
  const { chaveNome, lerTabela, numero, detectarColunas, juntarTabela } = ctx.f;
  const d = dadosDoBV(), indice = new Map();
  d.bairros.forEach((x) => [x.nome].concat(x.al || []).forEach((n) => { const k = chaveNome(n); if (k && !indice.has(k)) indice.set(k, x.id); }));
  assert.equal(numero('1.234,5'), 1234.5); assert.equal(numero('1,234.5'), 1234.5); assert.equal(numero('12,5%'), 12.5); assert.equal(numero('R$ 1.200'), 1200);
  assert.equal(numero('3.5'), 3.5); assert.equal(numero('-7'), -7); assert.equal(numero('abc'), null); assert.equal(numero(''), null);
  assert.equal(lerTabela('só uma linha').erro !== undefined, true);
  const t = lerTabela('Bairro;Famílias;Região\n"Centro";1.234;a\nAsa Branca;340,5;b\nasa branca;10;b\nDoutor Silvio Leite;55;c\nTreze de Setembro;70;c\nJardim Floresta;5;c\nFloresta;9;c\nLoteamento Novo Planalto;7;x\nSanta Tereza;abc;x');
  assert.equal(t.cabec.join('|'), 'Bairro|Famílias|Região');
  const col = detectarColunas(t, indice); assert.equal(col.colB + ',' + col.colV, '0,1');
  const r = juntarTabela(t, 0, 1, 'soma', indice), v = (id) => r.valores.get(id);
  assert.equal(v('centro'), 1234); assert.equal(v('asa-branca'), 350.5, 'linhas repetidas somam'); assert.equal(v('silvio-leite'), 55); assert.equal(v('13-de-setembro'), 70);
  assert.equal(v('jardim-floresta'), 5, '"Floresta" não vira "Jardim Floresta"'); assert.ok(r.nao.has('Floresta') && r.nao.has('Loteamento Novo Planalto'));
  assert.equal(r.ignoradas, 1, 'valor que não é número é ignorado'); assert.equal(juntarTabela(t, 0, 1, 'media', indice).valores.get('asa-branca'), 175.25);
  assert.equal(juntarTabela(t, 0, -1, 'contar', indice).valores.get('asa-branca'), 2);
  const tsv = lerTabela('Bairro\tQtd\nCentro\t3\nCaimbé\t4');
  assert.equal(tsv.linhas.length, 2); assert.equal(juntarTabela(tsv, 0, 1, 'soma', indice).valores.get('caimbe'), 4);
  assert.ok(!/localStorage|sessionStorage|indexedDB/.test(src), 'os dados do usuário não são guardados no navegador');
});

test('mapa 3D de Boa Vista: equipamentos do diretório ligados ao bairro só pelo nome inteiro, com o resto contado à parte', () => {
  const d = dadosDoBV();
  assert.equal(d.eqTotal, DIRETORIO_BOA_VISTA.length - 2, 'Atendimento CRAS e Atendimento CAS são painéis de atendimento, não equipamentos');
  assert.deepEqual(d.eqPaineis.map((x) => x[0]).sort(), ['Atendimento CAS', 'Atendimento CRAS']);
  assert.ok(![...d.bairros.flatMap((b) => b.eq || []), ...d.eqSem].some((e) => /^Atendimento (CRAS|CAS)$/.test(e[0])));
  const nos = d.bairros.reduce((n, b) => n + (b.eq || []).length, 0);
  assert.equal(nos, d.eqLigados); assert.equal(d.eqLigados + d.eqSem.length, d.eqTotal, 'toda unidade ou está num bairro ou está na lista sem bairro');
  assert.ok(d.eqLigados > 280, 'quase todo o diretório tem bairro');
  assert.deepEqual(d.eqCats.map((c) => c.id), ['saude', 'educ', 'social', 'seg', 'just', 'dir', 'trab', 'doc', 'serv']);
  for (const b of d.bairros) for (const e of b.eq || []) { assert.equal(e.length, 4); assert.ok(d.eqCats.some((c) => c.id === e[1]), e[0]); assert.ok(d.eqGrupos[e[3]], 'o 4º campo é o número do grupo do diretório: ' + e[0]); }
  for (const e of d.eqSem) { assert.equal(e.length, 5); assert.ok(d.eqGrupos[e[4]], e[0]); }
  const por = (n) => d.bairros.find((b) => b.nome === n);
  assert.ok(por('Centro').eq.some((e) => e[0] === 'Hospital Coronel Mota' && e[1] === 'saude'));
  assert.ok(por('13 de Setembro').eq.some((e) => e[0] === 'UBS 13 de Setembro'), '"Treze de Setembro" e "13 de Setembro" são o mesmo bairro');
  assert.ok(por('Caranã').eq.some((e) => /Pinho Lima/.test(e[0])), 'rede estadual traz só o bairro no endereço');
  assert.ok(!por('Jardim Caranã').eq || !por('Jardim Caranã').eq.some((e) => /Pinho Lima/.test(e[0])), '"Caranã" não vira "Jardim Caranã"');
  assert.ok(d.eqSem.some((x) => /Zona Rural/.test(x[3])) && d.eqSem.some((x) => /Farmácia Popular/.test(x[0])), 'zona rural e rede de farmácias ficam sem bairro, sem chute');
  assert.ok(por('Centro').eq.some((e) => e[0] === 'SEMADS'), 'bairro com CEP no lugar do nome: acha o bairro no endereço');
  assert.ok(!/\(\d{2}\)\s?\d{4,5}-?\d{4}/.test(JSON.stringify(d.eqSem) + JSON.stringify(d.bairros.map((b) => b.eq))), 'sem telefone');
  assert.equal(categoriaDoGrupoBV('Clínicas-Escola de Psicologia'), 'saude'); assert.equal(categoriaDoGrupoBV('Rede Municipal - Escolas'), 'educ');
  assert.equal(categoriaDoGrupoBV('Distritos Policiais'), 'seg'); assert.equal(categoriaDoGrupoBV('grupo novo qualquer'), 'serv');
  assert.equal(categoriaDoGrupoBV('Jurídico e defensoria'), 'just'); assert.equal(categoriaDoGrupoBV('Trabalho, emprego e renda'), 'trab'); assert.equal(categoriaDoGrupoBV('INSS'), 'doc');
  assert.equal(categoriaDoGrupoBV('Restaurante Cidadão (SETRABES)'), 'social'); assert.equal(categoriaDoGrupoBV('Bancos'), 'serv'); assert.equal(categoriaDoGrupoBV('Migração e refúgio'), 'dir');
  const t = bvHtml();
  for (const f of ['id="bRazao"', 'id="bImg"', 'id="bFocar"', 'function salvarImagem(', 'function focarEm(', 'rkBusca', 'id="bEquip"', 'id="aba-equip"', 'id="solte"', 'function htmlEquip(', 'function htmlEqBairro(', 'function abrirArquivo(']) assert.ok(t.includes(f), f);
});

test('mapa 3D de Boa Vista: a aba Dados abre planilha .xlsx (abas, texto, número decimal, acentos) sem biblioteca', async () => {
  const src = semRotasRede(bvHtml()), a = src.indexOf('// <<TABELA-PURA'), b = src.indexOf('// TABELA-PURA>>');
  const ctx = { TextDecoder, DataView, Array, Math, String, Number, Map };
  vm.runInNewContext(src.slice(a, b) + '\nthis.f = { lerXlsx, lerTabela, tabelaDeMatriz, detectarColunas, juntarTabela, chaveNome, xmlTexto };', ctx);
  const { lerXlsx, tabelaDeMatriz, detectarColunas, juntarTabela, chaveNome, xmlTexto } = ctx.f;
  const buf = new Uint8Array(readFileSync(new URL('tests/mapa-boa-vista-amostra.xlsx', RAIZ)));
  const r = await lerXlsx(buf, async (x) => new Uint8Array(inflateRawSync(x)));
  assert.equal(r.abas.map((x) => x.nome).join('|'), 'Famílias|Outra');
  const t = r.abas[0].tabela;
  assert.equal(t.cabec.join('|'), 'Bairro|Famílias acompanhadas|Obs'); assert.equal(t.linhas.length, 10);
  assert.equal(t.linhas[1][1], '74,5', 'decimal do xlsx vira vírgula: "74.5" lido como número brasileiro seria 745');
  assert.equal(t.linhas[0][2], 'a & b', 'entidade XML desfeita');
  const d = dadosDoBV(), indice = new Map();
  d.bairros.forEach((x) => [x.nome].concat(x.al || []).forEach((n) => { const k = chaveNome(n); if (k && !indice.has(k)) indice.set(k, x.id); }));
  const col = detectarColunas(t, indice); assert.equal(col.colB + ',' + col.colV, '0,1');
  const j = juntarTabela(t, 0, 1, 'soma', indice);
  assert.equal(j.valores.get('asa-branca'), 74.5); assert.equal(j.valores.get('caimbe'), 1234); assert.equal(j.valores.get('13-de-setembro'), 33); assert.equal(j.valores.get('silvio-leite'), 12);
  assert.ok(j.nao.has('Loteamento Novo'));
  await assert.rejects(() => lerXlsx(new Uint8Array([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24]), async (x) => x), /xlsx/);
  assert.equal(tabelaDeMatriz([['a', 'b'], ['', '']]).erro !== undefined, true, 'só título, sem dado');
  assert.equal(tabelaDeMatriz([['Bairro', '', 'V'], ['Centro', '', '3']]).cabec.join('|'), 'Bairro|Coluna 2|V');
  assert.equal(xmlTexto('a &amp; b &lt;c&gt; &#233;'), 'a & b <c> é');
});

test('modelos: formas curtas do mapa de Boa Vista ("mapa 3d bv", "mapa 3d bairros") levam ao mapa da cidade; Roraima e outra cidade não', async () => {
  const { lerPedidoDeModelo } = await import('../shared/modelos.mjs');
  for (const t of ['mapa 3d boa vista', 'Mapa 3D Boa Vista', 'mapa3d bv', 'mapa 3d bv', 'boa vista 3d', 'bv 3d', 'mapa 3d bairros', 'mapa 3d dos bairros']) {
    assert.equal(lerPedidoDeModelo(t)?.modelo.id, 'mapa-boa-vista', t);
  }
  assert.equal(lerPedidoDeModelo('mapa 3d roraima')?.modelo.id, 'mapa-roraima');
  assert.equal(lerPedidoDeModelo('mapa 3d')?.modelo.id, 'mapa-roraima');
  assert.notEqual(lerPedidoDeModelo('mapa 3d dos bairros de Manaus')?.modelo.id, 'mapa-boa-vista');
  assert.equal(lerPedidoDeModelo('mapa boa vista'), null);          // sem 3D pode ser mapa de ruas ou rota: não abre o modelo
});

test('mapa 3D de Boa Vista: planilha real (título antes do cabeçalho, bairro só em outra aba, escola, filtro e porcentagem)', () => {
  const src = semRotasRede(bvHtml()), a = src.indexOf('// <<TABELA-PURA'), b = src.indexOf('// TABELA-PURA>>');
  const ctx = {}; vm.runInNewContext(src.slice(a, b) + '\nthis.f = { chaveNome, tabelaDeMatriz, numero, construirPontes, localizarTabela, juntarLinhas, tokensUnidade, camadasSugeridas };', ctx);
  const F = ctx.f, d = dadosDoBV(), indice = new Map();
  d.bairros.forEach((x) => [x.nome].concat(x.al || []).forEach((n) => { const k = F.chaveNome(n); if (k && !indice.has(k)) indice.set(k, x.id); }));
  assert.equal(F.numero('37 ANOS'), 37); assert.equal(F.numero('06 ANOS '), 6);
  const dep = F.tabelaDeMatriz([['CADASTRO DE DEPENDENTE', '', '', ''], ['', '', 'ALESSANDRA FERREIRA', ''], ['responsavel', 'dependente', 'genero', 'Bairro'],
    ['ANA PAULA SOUZA', 'JOAO PEDRO SOUZA', 'MASCULINO', 'Centro'], ['ANA PAULA SOUZA', 'MARIA SOUZA', 'FEMININO', 'CENTRO '], ['LUCIA MENDES', 'CARLOS MENDES', 'MASCULINO', 'Asa Branca'], ['LUCIA MENDES', 'BIA MENDES', 'FEMININO', 'Loteamento Que Nao Existe']]);
  assert.equal(dep.cabec.join('|'), 'responsavel|dependente|genero|Bairro', 'pula título e linha solta até o cabeçalho de verdade');
  const resp = F.tabelaDeMatriz([['responsaveis', 'renda'], ['ana paula souza', 'baixa'], ['Lucia Mendes', 'alta'], ['Ninguem Sabido Aqui', 'alta']]);
  const pontes = F.construirPontes([dep, resp], indice), c = { indice, pontes, unidades: [], chaves: [], memo: new Map() };
  const l1 = F.localizarTabela(dep, c); assert.equal(l1.ok, 4, 'bairro que não existe no mapa: usa o bairro do responsável'); assert.equal(l1.cont.bairro, 3); assert.equal(l1.cont.nome, 1);
  const l2 = F.localizarTabela(resp, c); assert.equal(l2.ok, 2, 'responsável sem bairro herda o bairro dos dependentes'); assert.equal(l2.cont.nome, 2);
  assert.equal(F.juntarLinhas(dep, l1, { colV: -1, modo: 'contar', fCol: -1, fVal: '' }).valores.get('centro'), 2);
  assert.equal(F.juntarLinhas(dep, l1, { colV: -1, modo: 'contar', fCol: 2, fVal: 'feminino' }).valores.get('centro'), 1, 'filtro ignora maiúscula e acento');
  const pct = F.juntarLinhas(dep, l1, { colV: -1, modo: 'pct', fCol: 2, fVal: 'FEMININO', minN: 1 }); assert.equal(pct.valores.get('centro'), 50); assert.equal(pct.valores.get('asa-branca'), 50);
  assert.equal(F.juntarLinhas(dep, l1, { colV: -1, modo: 'pct', fCol: 2, fVal: 'FEMININO', minN: 3 }).valores.size, 0, 'bairro com poucas linhas some');
  assert.equal(F.juntarLinhas(dep, l1, { colV: 0, modo: 'distintos', fCol: -1, fVal: '' }).valores.get('centro'), 1, 'um responsável, dois dependentes');
  const un = [{ id: 'centro', nome: 'E.M. Prof. Glemiria Gonzaga Dias', tk: F.tokensUnidade('E.M. Prof. Glemiria Gonzaga Dias') }, { id: 'caimbe', nome: 'CRAS Caimbé', tk: F.tokensUnidade('CRAS Caimbé') }];
  const esc = F.tabelaDeMatriz([['nome_escola'], ['ESCOLA MUNICIPAL PROFESSORA GLEMIRIA GONZAGA ANDRADE'], ['Cras Caimbe'], ['ESCOLA CRISTA PENIEL'], ['ESCOLA MUNICIPAL PROFESSORA GLEMIRIA GONZAGA ANDRADE']]);
  const l3 = F.localizarTabela(esc, { indice, pontes: new Map(), unidades: un, chaves: [], memo: new Map() }); assert.equal(l3.ok, 3); assert.equal(l3.cont.unidade, 3);
  const grande = { cabec: dep.cabec, linhas: [].concat(dep.linhas, dep.linhas, dep.linhas) };
  assert.ok(F.camadasSugeridas(grande, 10).some((x) => x.fCol === 2 && x.fVal === 'MASCULINO' || x.fVal === 'FEMININO'), 'camadas prontas por valor de coluna');
  assert.ok(!/localStorage|sessionStorage|indexedDB/.test(src));
});

test('mapa 3D de Boa Vista: "Destacar no mapa" entende CRAS, CREAS e abrigos digitados e liga cada unidade ao bairro', () => {
  const src = bvHtml(), a = src.indexOf('// <<DESTAQUE-PURA'), b = src.indexOf('// DESTAQUE-PURA>>');
  assert.ok(a > 0 && b > a, 'marcadores da parte pura');
  const ctx = {}; vm.runInNewContext(src.slice(a, b) + '\nthis.f = { dtNorm, dtTermos, dtCalcular };', ctx);
  const { dtTermos, dtCalcular } = ctx.f, rots = (t) => Array.from(dtTermos(t), (x) => x.rot);
  assert.deepEqual(rots('CRAS, CREAS e abrigos'), ['CRAS', 'CREAS', 'Abrigos e acolhimento']);
  assert.deepEqual(rots('cras creas abrigos'), ['CRAS', 'CREAS', 'Abrigos e acolhimento'], 'espaço separa quando cada palavra é um tipo conhecido');
  assert.deepEqual(rots('CRAS/CREAS'), ['CRAS', 'CREAS']);
  assert.deepEqual(rots('casa de passagem'), ['Abrigos e acolhimento'], 'frase conhecida não é partida');
  assert.deepEqual(rots('abrigo, Abrigos'), ['Abrigos e acolhimento'], 'sem repetir');
  assert.equal(rots('conselho tutelar').length, 1);
  assert.deepEqual(rots(''), []); assert.deepEqual(rots('a'), [], 'uma letra só não busca nada');
  assert.equal(rots('aa, bb, cc, dd, ee, ff, gg, hh').length, 6, 'no máximo 6 tipos de uma vez');

  const d = dadosDoBV(), calc = (q) => dtCalcular(d.bairros, d.eqSem, d.eqGrupos, q);
  const nomes = (r) => [...r.por.values()].flatMap((x) => x.itens.map((i) => i.e[0]));
  const doGrupo = (re) => DIRETORIO_BOA_VISTA.filter((e) => re.test(e.grupo)).length;

  const cras = calc('cras');
  assert.equal(cras.cont[0].u + cras.cont[0].s, doGrupo(/^CRAS \(Boa Vista\)$/), 'todo CRAS do diretório entra, com bairro ou na lista sem bairro');
  assert.ok(nomes(cras).includes('CRAS Cristiana Vicente Nunes') && nomes(cras).includes('CRAS Cauamé'));
  assert.ok(cras.por.get('centenario').itens.some((i) => i.e[0] === 'CRAS Cristiana Vicente Nunes'));
  assert.ok(!nomes(cras).some((n) => /^Atendimento CRAS$/.test(n)), 'o painel de atendimento não é unidade');
  assert.ok(!nomes(cras).some((n) => /CREAS/.test(n)), 'CRAS não puxa CREAS');

  const creas = calc('creas');
  assert.equal(creas.cont[0].u + creas.cont[0].s, doGrupo(/^CREAS/));
  assert.ok(creas.por.has('centro') && creas.por.has('centenario'));

  const abr = calc('abrigos');
  assert.equal(abr.cont[0].u + abr.cont[0].s, doGrupo(/^Abrigos de Gestão/) + doGrupo(/^Acolhimento Institucional$/) + 1, 'abrigos estaduais + acolhimento institucional + a Rede de Abrigos da Operação Acolhida');
  assert.ok(nomes(abr).includes('Abrigo Infantil Pedra Pintada') && nomes(abr).includes('Casa de Passagem'));
  assert.ok(abr.sem.some((x) => /Rede de Abrigos/.test(x.e[0])), 'sem bairro no endereço: vai para a lista à parte, sem chute');

  const varios = calc('CRAS, CREAS');
  assert.equal([...varios.por.get('centenario').ts].sort().join(), '0,1', 'o bairro com os dois tipos sabe quais são');
  assert.equal(varios.total, [...varios.por.values()].reduce((n, x) => n + x.n, 0));
  assert.equal(varios.max, Math.max(...[...varios.por.values()].map((x) => x.n)));

  const saude = calc('saúde');
  assert.equal(saude.total, d.bairros.reduce((n, b) => n + (b.eq || []).filter((e) => e[1] === 'saude').length, 0), 'área inteira (Saúde) usa a categoria do equipamento');
  assert.ok(calc('escolas').por.size > 20 && nomes(calc('escolas')).some((n) => /Carlo Casadio/.test(n)), 'escola estadual "E.E." entra');
  assert.ok(calc('cauame').por.size >= 1, 'texto livre acha pelo nome da unidade');
  assert.equal(calc('zzzzzz').total, 0); assert.equal(calc('').termos.length, 0);

  // ligação com a tela
  assert.ok(/id="destQ"/.test(src) && /id="destChips"/.test(src) && /new URLSearchParams\(location\.search\)\.get\("destacar"\)/.test(src), 'caixa, atalhos e ?destacar= na página');
  assert.ok(!/(fetch|XMLHttpRequest)\(/.test(src.slice(a, b)), 'a busca roda só no aparelho');
});

// ------------------------------------------------------------------ moto FZ15 3D (v1)
const fzHtml = () => html(MODELOS_3D.find((m) => m.id === 'fz15'));
const fzInfo = () => { const t = fzHtml(), i = t.indexOf('const INFO = '), f = t.indexOf('};', i); return JSON.parse(t.slice(i + 'const INFO = '.length, f + 1)); };

test('FZ15 3D: pedido da moto vira o modelo certo e não rouba mapa, Sistema Solar nem pergunta técnica', () => {
  for (const t of ['me manda o modelo 3d da moto fz15', 'quero a fz15 em 3d', 'modelo fz15 3d', 'fz15 modelo 3d', 'modelo 3d da fz15 holografica', 'maquete 3d da moto']) {
    const p = lerPedidoDeModelo(t); assert.ok(p, t); assert.equal(p.modelo.id, 'fz15', t); assert.equal(p.novoTema, '');
  }
  assert.equal(lerPedidoDeModelo('mapa 3d de boa vista').modelo.id, 'mapa-boa-vista');
  assert.equal(lerPedidoDeModelo('me manda o modelo 3d do sistema solar').modelo.id, 'sistema-solar');
  for (const t of ['qual a pressao do pneu da fz15', 'como adaptar o modelo 3d da moto', 'quanto custa a fz15']) assert.equal(lerPedidoDeModelo(t), null, t);
  const r = respostaDeModelo('me manda o modelo 3d da moto fz15');
  assert.equal(r.modelo.arquivo, 'fz15-3d-didatico-v2.html'); assert.match(r.texto, /manual do proprietário/); assert.match(r.texto, /esquemático/);
});

test('FZ15 3D: os números do manual do arquivo batem com a ficha do holograma e com as habilidades da FZ15', () => {
  const info = fzInfo(), holo = readFileSync(new URL('holograma/fz15-holograma.html', RAIZ), 'utf8');
  assert.equal(Object.keys(info).length, 16);
  for (const [id, [nome, texto, ref]] of Object.entries(info)) {
    assert.ok(holo.includes(JSON.stringify(nome)) && holo.includes(JSON.stringify(texto)) && holo.includes(JSON.stringify(ref)), 'ficha diferente do holograma: ' + id);
    assert.match(ref, /^Manual, /);
  }
  const t = fzHtml();
  for (const n of ['29 psi', '33 psi', '25 a 35 mm', '500 km', 'NGK MR8D', '3,0 L', '790 mm', '157 kg', 'DOT 4']) assert.ok(t.includes(n), n);
});

test('FZ15 3D: peças, lições e perguntas se ligam entre si', () => {
  const t = fzHtml(), ids = Object.keys(fzInfo());
  for (const id of ids) assert.ok(new RegExp('\\n  ' + id + ': \\{ cor: "#[0-9a-f]{6}", ex: \\[').test(t), 'sem cor/explosão: ' + id);
  for (const m of t.matchAll(/ids: \[([^\]]*)\]/g)) for (const x of m[1].split(',').map((s) => s.trim().replace(/"/g, '')).filter(Boolean)) assert.ok(ids.includes(x), 'lição com peça inexistente: ' + x);
  for (const id of ids) assert.ok(new RegExp('(?:add|rod)\\("' + id + '"|\\["' + id + '", ').test(t), 'peça sem desenho: ' + id);
  const perg = [...t.matchAll(/\{ p: "[^"]+", ops: \[([^\]]+)\], c: (\d+),/g)];
  assert.ok(perg.length >= 10);
  for (const m of perg) { const n = (m[1].match(/"[^"]*"/g) || []).length; assert.ok(n === 4 && +m[2] >= 0 && +m[2] < n, m[0].slice(0, 60)); }
});

test('FZ15 3D: aba Revisão guarda o histórico de manutenção e parte de 7 revisões e 23.000 km', () => {
  const t = fzHtml();
  const a = t.indexOf('const REV_KM'), b = t.indexOf('function htmlRevisao');
  assert.ok(a > 0 && b > a);
  const guarda = {};
  const ctx = { localStorage: { getItem: (k) => (k in guarda ? guarda[k] : null), setItem: (k, v) => { guarda[k] = v; } }, Math, Date, JSON, isFinite, String, Number, Array };
  vm.runInNewContext(t.slice(a, b) + '\nthis.f = { revLer, revGravar, revCalcula, revUltimo, revLimpaReg, REV_ITENS };', ctx);
  const f = ctx.f;
  let d = f.revLer();
  assert.equal(d.feitas, 7); assert.equal(d.kmAtual, '23000'); assert.deepEqual(Array.from(d.hist), []);
  // cópia da versão antiga (campos vazios gravados) volta ao ponto de partida
  guarda['fz15-revisao-v1'] = JSON.stringify({ feitas: 0, data: '', kmUlt: '', kmAtual: '' });
  d = f.revLer(); assert.equal(d.feitas, 7); assert.equal(d.kmAtual, '23000');
  // dados do dono (v2) não são trocados pelo padrão
  d.kmAtual = '24100'; d.feitas = 8; d.hist.push(f.revLimpaReg({ id: 'a', tipo: 'vela', data: '2026-10-20', km: 13500, valor: '35,50', nota: 'NGK MR8D' })); f.revGravar(d);
  const e = f.revLer(); assert.equal(e.kmAtual, '24100'); assert.equal(e.feitas, 8); assert.equal(e.hist.length, 1); assert.equal(e.hist[0].valor, 35.5);
  assert.equal(f.revUltimo(e.hist, 'vela').km, 13500); assert.equal(f.revUltimo(e.hist, 'oleo'), null);
  // registro inválido é limpo
  assert.equal(f.revLimpaReg(null), null); assert.equal(f.revLimpaReg({ tipo: 'xyz', km: -5, data: 'ontem' }).tipo, 'outro'); assert.equal(f.revLimpaReg({ km: -5 }).km, '');
  // prazo por km: vela a cada 10.000 km feita aos 13.500 km, hodômetro em 24.100
  const r = f.revCalcula({ data: '', kmUlt: 13500, kmAtual: 24100 }, 10000, null);
  assert.equal(r.nivel, 'venc'); assert.equal(r.kmLim, 23500); assert.equal(r.kmRest, -600);
  const ok = f.revCalcula({ data: '', kmUlt: 22000, kmAtual: 23000 }, 5000, null); assert.equal(ok.nivel, 'ok'); assert.equal(ok.kmRest, 4000);
  // todo prazo vem do manual: peças existem no modelo e itens com prazo citam a página
  const ids = Object.keys(fzInfo());
  for (const i of f.REV_ITENS) { if (i.peca) assert.ok(ids.includes(i.peca), i.k); if (i.km || i.m) assert.match(i.ref, /^Manual, p\./, i.k); }
});

test('FZ15 3D: gastos comparam com a tabela da Yamaha e a junção entre aparelhos não perde nem ressuscita registros', () => {
  const t = fzHtml(), a = t.indexOf('const REV_KM'), b = t.indexOf('function htmlRevisao');
  const ctx = { localStorage: { getItem: () => null, setItem() {} }, Math, Date, JSON, isFinite, String, Number, Array, Object };
  vm.runInNewContext(t.slice(a, b) + '\nthis.f = { revMescla, revGastos, revLimpaReg, revRefSugerida, revAssina, revMesesSeguidos, REV_PRECOS };', ctx);
  const f = ctx.f, reg = (o) => f.revLimpaReg(o);
  // comparação: 10.000 km pago 520 contra 450 da tabela; 15.000 km pago 560 contra 576
  const g = f.revGastos([reg({ id: '1', tipo: 'rev', data: '2026-03-10', km: 10000, valor: 520, n: 3, ref: 10000 }), reg({ id: '2', tipo: 'rev', data: '2026-08-20', km: 15000, valor: 560, n: 4, ref: 15000 }), reg({ id: '3', tipo: 'oleo', data: '2026-10-20', km: 22500, valor: '55,5' }), reg({ id: '4', tipo: 'pneu', km: 20000 })]);
  assert.equal(g.total, 1135.5); assert.equal(g.qtd, 3); assert.equal(g.semValor, 1);
  assert.equal(g.totPago, 1080); assert.equal(g.totDif, 54); assert.deepEqual(Array.from(g.revs, (r) => r.dif), [70, -16]);
  assert.deepEqual(Array.from(g.porTipo, (x) => x.k), ['rev', 'oleo']); assert.deepEqual(Array.from(g.porMes, (x) => x.m), ['2026-03', '2026-08', '2026-10']);
  assert.equal(f.revMesesSeguidos(g.porMes).length, 8);
  assert.equal(f.revRefSugerida(10300), 10000); assert.equal(f.revRefSugerida(23000), 25000); assert.equal(f.revRefSugerida(''), '');
  assert.equal(reg({ tipo: 'rev', ref: 777, valor: -3 }).ref, ''); assert.equal(reg({ tipo: 'rev', valor: -3 }).valor, '');
  // junção: lista unida, apagado em um aparelho some nos dois, campos soltos do mais novo
  const A = { em: 100, feitas: 8, data: '2026-10-20', kmUlt: '22500', kmAtual: '23100', hist: [reg({ id: 'x', tipo: 'oleo', km: 1 }), reg({ id: 'y', tipo: 'vela', km: 2 })], tomb: {} };
  const B = { em: 200, feitas: 9, data: '2026-12-01', kmUlt: '23900', kmAtual: '24000', hist: [reg({ id: 'y', tipo: 'vela', km: 2 }), reg({ id: 'z', tipo: 'pneu', km: 3 })], tomb: { x: 150 } };
  const M = f.revMescla(A, B);
  assert.deepEqual(Array.from(M.hist, (h) => h.id).sort(), ['y', 'z']); assert.equal(M.feitas, 9); assert.equal(M.kmAtual, '24000'); assert.equal(M.em, 200);
  assert.equal(f.revAssina(f.revMescla(M, A)), f.revAssina(f.revMescla(A, M)), 'junção igual nos dois sentidos');
  assert.equal(f.revAssina(f.revMescla(M, M)), f.revAssina(M), 'junção repetida não muda nada');
});

test('FZ15 3D: sincronização cifra com AES-GCM, não usa a senha, recusa senha errada e só roda dentro do bloco de rede', async () => {
  const t = fzHtml();
  const a = t.indexOf('/*<<ROTAS-REDE*/'), b = t.indexOf('/*ROTAS-REDE>>*/'), c0 = t.indexOf('const REV_KM'), c1 = t.indexOf('function htmlRevisao');
  assert.ok(a > 0 && b > a && c0 > 0 && c1 > c0);
  const rede = t.slice(a, b);
  assert.ok(/fetch\s*\(/.test(rede) && !/fetch\s*\(/.test(t.slice(0, a) + t.slice(b + 16)), 'a única chamada de rede fica no bloco marcado');
  assert.ok(!/localStorage\.setItem\([^)]*senha/i.test(rede), 'a senha não é guardada');
  assert.ok(/agendas\//.test(rede) && /moto-fz15/.test(rede), 'documento próprio na coleção da agenda');
  // roda o miolo com um Firestore de mentira
  const nuvem = {}, guarda = {};
  const resp = (status, corpo) => ({ status, ok: status >= 200 && status < 300, json: async () => corpo });
  const fakeFetch = async (url, op) => { const k = String(url).split('?')[0]; if (op && op.method === 'PATCH') { nuvem[k] = JSON.parse(op.body).fields; return resp(200, {}); } return nuvem[k] ? resp(200, { fields: nuvem[k] }) : resp(404, {}); };
  const mk = () => ({ localStorage: { getItem: (k) => (k in guarda ? guarda[k] : null), setItem: (k, v) => { guarda[k] = v; }, removeItem: (k) => { delete guarda[k]; } }, Math, Date, JSON, isFinite, String, Number, Array, Object, fetch: fakeFetch, crypto: globalThis.crypto, TextEncoder, TextDecoder, btoa, atob, Uint8Array, encodeURIComponent, Error });
  const ctx = mk();
  vm.runInNewContext(t.slice(c0, c1) + '\n' + rede + '\nthis.f = { revSyncRodar, revSyncGrava, revDerivaChave, revCifra, revDecifra, revLimpaReg, revLer, revSyncCfg };', ctx);
  const f = ctx.f, chave = await f.revDerivaChave('segredo1'), outra = await f.revDerivaChave('errada');
  assert.notEqual(chave, outra); assert.ok(!chave.includes('segredo'));
  const cif = await f.revCifra({ hist: [], x: 'ação' }, chave); assert.match(cif, /^g1:/); assert.ok(!cif.includes('ação'));
  assert.equal((await f.revDecifra(cif, chave)).x, 'ação'); assert.equal(await f.revDecifra(cif, outra), null);
  f.revSyncGrava({ codigo: 'meu codigo', chave });
  const d = f.revLer(); d.hist.push(f.revLimpaReg({ id: 'a1', tipo: 'oleo', km: 22000, valor: 60 })); d.em = Date.now();
  let r = await f.revSyncRodar(d); assert.equal(r.nuvem, true); assert.equal(r.local, false);
  assert.ok(Object.keys(nuvem)[0].includes('/agendas/meu%20codigo/notes/moto-fz15'));
  assert.ok(!JSON.stringify(nuvem).includes('oleo'), 'nada em claro na nuvem');
  r = await f.revSyncRodar(d); assert.equal(r.nuvem, false); assert.equal(r.local, false);
  // outro aparelho com a senha certa recebe; com a errada não altera nada
  const d2 = f.revLer(); d2.hist.length = 0; d2.em = 0; d2.kmAtual = ''; d2.feitas = 0;
  r = await f.revSyncRodar(d2); assert.equal(r.local, true); assert.equal(d2.hist.length, 1);
  f.revSyncGrava({ codigo: 'meu codigo', chave: outra });
  await assert.rejects(() => f.revSyncRodar(f.revLer()), /senha/);
});
