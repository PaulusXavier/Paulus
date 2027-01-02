import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFileSync } from 'node:fs';
import { tabelaLimpar } from '../shared/tabela-limpa.mjs';
import { graficoDesenhar } from '../shared/grafico-cadeia.mjs';
import { tabelaEscolherAba } from '../shared/tabela-limpa.mjs';
import { CENTRAL_PDF_FERRAMENTAS, CENTRAL_PDF_GRUPOS } from '../shared/pdf-central-local.mjs';

const ler = (f) => readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const html = ler('console/index.html'), js = ler('console/ferramentas.js'), con = ler('console/console.js'), sw = ler('sw.js'), build = ler('scripts/build.mjs');

test('botões Central de PDF e Gráficos estão no cabeçalho, com o CSS e o script ligados', () => {
  assert.match(html, /<button id="pd" class="hb"[^>]*aria-label="Central de PDF"/);
  assert.match(html, /<button id="gf" class="hb"[^>]*aria-label="Gráficos"/);
  assert.match(html, /<link rel="stylesheet" href="ferramentas\.css">/);
  assert.match(html, /<script src="ferramentas\.js"><\/script>/);
  assert.ok(html.indexOf('id="pd"') < html.indexOf('id="mr"'), 'PDF vem antes do mapa na barra');
});

test('no celular os dois botões vão para o menu "mais opções"', () => {
  assert.match(con, /var GRUPOS = \[[\s\S]*?ids: \[[^\]]*'pd', 'gf'/);
  assert.match(con, /pd: 'Central de PDF', gf: 'Gráficos'/);
});

test('ferramentas.js e ferramentas.css são guardados offline e publicados no build', () => {
  assert.match(sw, /'ferramentas\.js', 'ferramentas\.css'/);
  assert.equal((build.match(/'ferramentas\.js', 'ferramentas\.css'/g) || []).length, 2, 'lista de versões e lista de cópia');
});

test('o console expõe a ponte usada pelos painéis e abre os painéis por comando de texto', () => {
  assert.match(con, /window\.PaulusConsole = \{/);
  for (const k of ['anexos', 'adicionar', 'enviar', 'ocupado', 'docAtivo', 'resultado']) assert.match(con, new RegExp('\\b' + k + ':'), k);
  assert.match(con, /CPL\.ehComando\(texto\)/);
  assert.match(con, /FT\.ehPedidoGraficos\(texto\)/);
});

function carregar() {
  const win = {}; const doc = { readyState: 'complete', getElementById: () => null, addEventListener() {} };
  const ctx = vm.createContext({ window: win, document: doc, console });
  vm.runInContext(js, ctx);
  return win.PaulusFerramentas;
}

test('ferramentas.js carrega sem DOM e reconhece o pedido de abrir os gráficos', () => {
  const F = carregar();
  for (const t of ['painel de gráficos', 'abrir painel de graficos', 'abra a central de gráficos', 'mostrar o menu de gráficos', 'ferramentas de gráficos']) assert.ok(F.ehPedidoGraficos(t), t);
  for (const t of ['gráficos', 'que gráficos dá para fazer?', 'gráfico de barras de Departamento', 'explique o painel de controle']) assert.ok(!F.ehPedidoGraficos(t), t);
});

test('colunas do cabeçalho são lidas de CSV com ponto e vírgula, tab e vírgula', () => {
  const F = carregar();
  assert.deepEqual([...F._teste.gfColunas('Depto;Status;Idade\nRH;A;3\nTI;B;4\nRH;A;5')], ['Depto', 'Status', 'Idade']);
  assert.deepEqual([...F._teste.gfColunas('a\tb\tc\n1\t2\t3\n4\t5\t6\n7\t8\t9')], ['a', 'b', 'c']);
  assert.deepEqual([...F._teste.gfColunas('x,y\n1,2\n3,4\n5,6')], ['x', 'y']);
});

test('todo botão de tipo de gráfico gera um pedido que os gráficos locais desenham', () => {
  const F = carregar();
  const nomes = ['Ana', 'Bruno', 'Camila', 'Daniel', 'Eduarda', 'Fábio', 'Gabi', 'Hugo', 'Ines', 'João', 'Lia', 'Marco', 'Nara', 'Otto', 'Paula', 'Quim', 'Rita', 'Saulo', 'Tati', 'Ugo', 'Vera', 'Wilson', 'Xuxa', 'Yara'];
  const deps = ['Tecnologia', 'Vendas', 'RH', 'Financeiro'];
  const cab = 'ID\tNome\tDepartamento\tStatus\tData de Cadastro\tIdade\tSalário\tBônus\tNota\tInício\tFim\tBairro\tMunicípio\tEvento';
  const bairrosBV = ['Centro', 'Pricumã', 'Caçari', 'Mecejana', 'Treze de Setembro', 'Asa Branca'], municipiosRR = ['Boa Vista', 'Cantá', 'Mucajaí', 'Bonfim', 'Pacaraima', 'Iracema'];
  const linhas = nomes.map((n, i) => [i + 1, n + ' Silva', deps[i % 4], i % 3 === 0 ? 'Inativo' : 'Ativo', 45672 + i * 9, 25 + (i * 7) % 30, 3000 + i * 500, 2800 + i * 430 + (i % 5) * 100, 1 + (i * 2) % 5,
    '0' + (1 + i % 9) + '/03/2026', '1' + (i % 9) + '/04/2026', bairrosBV[i % 6], municipiosRR[i % 6], i % 4 === 0 ? 0 : 1].join('\t'));
  const tab = tabelaLimpar([cab, ...linhas].join('\n')).texto;
  const desenhar = (p) => graficoDesenhar(p, tab);   // a mesma cadeia do app
  // colunas certas para cada tipo (número, categoria ou escala)
  const por = {
    'Barras': ['Departamento', ''], 'Colunas agrupadas': ['Departamento', 'Status'], 'Colunas 100%': ['Departamento', 'Status'],
    'Histograma com curva normal': ['Idade', ''], 'Bland-Altman': ['Salário', 'Bônus'], 'Mosaico': ['Departamento', 'Status'], 'Pequenos múltiplos': ['Departamento', ''], 'Barras + linha (2 eixos)': ['Salário', 'Bônus'],
    'Média por grupo': ['Salário', 'Departamento'], 'Soma por grupo': ['Salário', 'Departamento'], 'Barras divergentes': ['Salário', 'Departamento'],
    'Cascata': ['Salário', 'Departamento'], 'Radar': ['Salário', 'Departamento'], 'Antes e depois (haltere)': ['Salário', 'Bônus'], 'Antes e depois (slope)': ['Salário', 'Bônus'],
    'Likert': ['Nota', ''], 'Sankey': ['Departamento', 'Status'], 'Pirâmide': ['Idade', 'Status'],
    'Curva de sobrevivência': ['Idade', 'Evento', 'Status'], 'Casos influentes (Cook)': ['Salário', 'Idade'], 'P-P plot': ['Idade', ''], 'Resíduos da regressão': ['Salário', 'Idade'], 'Histograma dos resíduos': ['Salário', 'Idade'], 'Reta com IC 95%': ['Salário', 'Idade'], 'Boxplot + normalidade': ['Salário', 'Departamento'], 'Q-Q destendenciado': ['Salário', ''], 'Histogramas em painéis': ['Salário', 'Departamento'], 'Gráfico de perfil': ['Salário', 'Departamento', 'Status'], 'Histograma': ['Idade', ''], 'Densidade': ['Idade', ''], 'Distribuição acumulada': ['Salário', ''], 'QQ plot': ['Idade', ''],
    'Boxplot': ['Salário', 'Departamento'], 'Violino': ['Salário', 'Departamento'], 'Tiras (strip plot)': ['Salário', 'Departamento'], 'Média com IC 95%': ['Salário', 'Departamento'],
    'Dispersão': ['Idade', 'Salário'], 'Bolhas': ['Idade', 'Salário'], 'Mapa de calor': ['Departamento', 'Status'], 'Mapa de Boa Vista (bairros)': ['Bairro', ''], 'Mapa de Roraima (municípios)': ['Município', ''], 'Mapa 3D de Boa Vista (bairros)': ['Bairro', ''], 'Curva ROC': ['Idade', 'Status'],
    'Área empilhada': ['Status', ''], 'Ranking no tempo (bump)': ['Departamento', ''], 'Cronograma (Gantt)': ['Departamento', ''], 'Bala (meta por grupo)': ['Salário', 'Departamento'], 'Dispersão': ['Idade', 'Salário']
  };
  const nTipos = F._teste.TIPOS.length;
  assert.ok(nTipos >= 54, 'o painel deve oferecer todos os tipos que o motor desenha (' + nTipos + ')');
  for (const t of F._teste.TIPOS) {
    const [a, b, c] = por[t.r] || (t.min === 0 ? ['', ''] : ['Departamento', '']);
    const pedido = t.f(a, b, { meta: 5000, c: c });
    const r = desenhar(pedido);
    assert.ok(r && r.svg, t.r + ' → "' + pedido + '" não gerou gráfico: ' + (r && r.texto));
    assert.ok(!/NaN|undefined|Infinity/.test(r.svg), t.r + ' com NaN/undefined no desenho');
  }
});

test('cada tipo do painel pertence a um grupo existente e não há rótulo repetido', () => {
  const F = carregar();
  const T = F._teste.TIPOS, G = F._teste.GRUPOS_G;
  assert.equal(new Set(T.map((t) => t.r)).size, T.length);
  T.forEach((t) => assert.ok(Number.isInteger(t.g) && t.g >= 0 && t.g < G.length, t.r + ' sem grupo'));
  G.forEach((_, gi) => assert.ok(T.some((t) => t.g === gi), 'grupo vazio ' + gi));
});

test('Central de PDF: o catálogo tem ferramentas em todos os grupos e cada uma tem rótulo e descrição para o painel', () => {
  const grupos = new Set(CENTRAL_PDF_GRUPOS.map((g) => g.id));
  for (const f of CENTRAL_PDF_FERRAMENTAS) { assert.ok(grupos.has(f.grupo), f.id + ' sem grupo'); assert.ok(f.rotulo && f.descricao, f.id); }
  for (const g of grupos) assert.ok(CENTRAL_PDF_FERRAMENTAS.some((f) => f.grupo === g), 'grupo vazio ' + g);
});

test('o app usa a cadeia única: previsão, ranking no tempo e gantt saem (antes o app não importava o módulo v47)', () => {
  const tab = ['Depto\tData\tInício\tFim', ...Array.from({ length: 12 }, (_, i) => ['RH', 'TI'][i % 2] + '\t' + String(1 + i).padStart(2, '0') + '/0' + (1 + i % 9) + '/2026\t01/03/2026\t1' + (i % 9) + '/04/2026')].join('\n');
  for (const p of ['previsão de contagem por mês', 'ranking ao longo do tempo de contagem por mês e Depto', 'gantt']) assert.ok(graficoDesenhar(p, tab) && graficoDesenhar(p, tab).svg, p);
  assert.match(con.length ? readFileSync(new URL('../client/paulus.mjs', import.meta.url), 'utf8') : '', /graficoDesenhar\(txGrafico, tabelaGrafico\)/);
  assert.match(build, /grafico-cadeia\.mjs/);
});

test('painel: ajustes viram pedidos que o motor desenha e que mudam o gráfico', () => {
  const F = carregar(), T = F._teste;
  const nomes = ['Ana', 'Bruno', 'Camila', 'Daniel', 'Eduarda', 'Fábio', 'Gabi', 'Hugo', 'Ines', 'João', 'Lia', 'Marco'];
  const deps = ['Tecnologia', 'Vendas', 'RH', 'Financeiro', 'Jurídico'];
  const tab = tabelaLimpar(['Nome\tDepartamento\tStatus\tData\tIdade\tSalário\tNota'].concat(nomes.map((n, i) => [n + ' S', deps[i % 5], i % 3 ? 'Ativo' : 'Inativo', '0' + (1 + i % 9) + '/0' + (1 + i % 6) + '/2026', 25 + i * 3, 3000 + i * 400, 1 + i % 5].join('\t'))).join('\n')).texto;
  const perfil = T.gfPerfil(tab), tipo = (r) => T.TIPOS.find((t) => t.r === r);
  const base = (r, a, b) => graficoDesenhar(T.gfPedido(tipo(r), a, b, '', {}, perfil).pedido, tab);
  const com = (r, a, b, o) => { const x = T.gfPedido(tipo(r), a, b, '', o, perfil); const d = graficoDesenhar(x.pedido, tab); assert.ok(d && d.svg, x.pedido + ' → ' + (d && d.texto)); return { d, x }; };
  const dif = (r, a, b, o) => { const { d } = com(r, a, b, o); assert.notEqual(d.svg, base(r, a, b).svg, r + ' ' + JSON.stringify(o)); };
  dif('Barras', 'Departamento', '', { top: { n: 2, dir: 'desc' } });
  dif('Barras', 'Departamento', '', { filtros: ['Idade >= 40'] });
  dif('Barras', 'Idade', '', { faixa: 10 });
  dif('Pizza', 'Departamento', 'Salário', { m: 'soma' });
  dif('Linhas no tempo', '', '', { per: 'trimestre' });
  dif('Colunas agrupadas', 'Departamento', 'Status', { pct: true });
  assert.match(com('Medidor', 'Idade', '', { meta: 40 }).x.pedido, /meta 40/);
  assert.match(com('Bala (meta por grupo)', 'Salário', 'Departamento', { meta: 4000 }).x.pedido, /meta 4000/);
  // o que o tipo não aceita é dito, não aplicado em silêncio
  assert.deepEqual([...T.gfPedido(tipo('Correlação'), '', '', '', { per: 'ano', top: { n: 3, dir: 'desc' } }, perfil).ignorados], ['período', 'top N']);
  assert.ok(T.gfPedido(tipo('Rosca'), 'Departamento', 'Salário', '', { m: 'média' }, perfil).ignorados.some((x) => /métrica média/.test(x)));
});

test('painel: perfil das colunas, aviso de tipo errado e escolha de aba', () => {
  const F = carregar(), T = F._teste, tipo = (r) => T.TIPOS.find((t) => t.r === r);
  const perfil = T.gfPerfil('Nome\tDepto\tIdade\tData\tSexo\nAna\tRH\t30\t01/02/2026\tF\nBia\tTI\t41\t05/03/2026\tM\nCar\tRH\t52\t09/04/2026\tF');
  assert.deepEqual([...perfil.cols.map((c) => c.tipo)], ['cat', 'cat', 'num', 'data', 'cat']);
  assert.equal(perfil.datas, 1);
  assert.match(T.gfEstado(tipo('Histograma'), 'Depto', '', '', {}, perfil).motivo, /precisa ser um número/);
  assert.match(T.gfEstado(tipo('Média por grupo'), 'Idade', 'Nome', '', {}, perfil).motivo, /identifica pessoas/);
  assert.match(T.gfEstado(tipo('Boxplot'), 'Idade', 'Xyz', '', {}, perfil).motivo, /não encontrada/);
  assert.ok(T.gfEstado(tipo('Curva ROC'), 'Idade', 'Sexo', '', {}, perfil).ok);
  assert.match(T.gfEstado(tipo('Cronograma (Gantt)'), '', '', '', {}, perfil).motivo, /duas colunas de data/);
  assert.match(T.gfEstado(tipo('Bala (meta por grupo)'), 'Idade', 'Depto', '', {}, perfil).motivo, /meta/);
  assert.match(T.gfDescrever(perfil, 'Idade'), /número/);
  // aba escolhida: a prévia usa o texto da aba, como o chat
  const doc = { nome: 'x.xlsx', texto: 'Depto\nRH\nTI', folhas: [{ nome: 'Resumo', texto: 'Depto\nRH\nTI' }, { nome: 'Visitas', texto: 'Bairro\tIdade\nA\t30\nA\t31\nB\t40\nB\t41\nB\t42\nC\t50' }] };
  const api = { desenhar: graficoDesenhar, abas: tabelaEscolherAba, limpar: tabelaLimpar };
  const r = T.gfRenderizar(api, doc, 'gráfico de barras de contagem de Bairro na aba Visitas');
  assert.ok(r && r.svg, r && r.texto);
  assert.match(r.svg, /Bairro|Contagem/);
});

// ---------------------------------------------------------------------------------------------------------------------------
// Baixar o gráfico da prévia (SVG, CSV e PNG), sem passar pela conversa

function carregarComDownloads() {
  const baixados = [], win = {};
  const el = () => ({ setAttribute(k, v) { this[k] = v; }, appendChild() {}, addEventListener() {}, click() { baixados.push({ nome: this.download, href: this.href }); }, remove() {}, style: {} });
  const doc = { readyState: 'complete', getElementById: () => null, addEventListener() {}, createElement: el, createTextNode: (t) => ({ t }), body: { appendChild() {} } };
  class Blob { constructor(partes, o) { this.partes = partes; this.type = (o && o.type) || ''; } }
  const URL_ = { createObjectURL: (b) => { const id = 'blob:' + baixados.length + ':' + Math.random(); URL_.mapa.set(id, b); return id; }, revokeObjectURL() {}, mapa: new Map() };
  const ctx = vm.createContext({ window: win, document: doc, console, Blob, URL: URL_, setTimeout: () => 0 });
  vm.runInContext(js, ctx);
  return { F: win.PaulusFerramentas, baixados, URL: URL_ };
}

test('baixar: o nome do arquivo vem do título, sem acento nem símbolo', () => {
  const { F } = carregarComDownloads(), n = F._teste.nomeGrafico;
  assert.equal(n({ grafico: { titulo: 'Média de Salário por Departamento (2026)' } }, 'svg'), 'paulus-media-de-salario-por-departamento-2026.svg');
  assert.equal(n({}, 'png'), 'paulus-grafico.png');
  assert.ok(n({ grafico: { titulo: 'x'.repeat(200) } }, 'csv').length < 80);
});

test('baixar SVG e CSV: entrega o conteúdo do gráfico (CSV com BOM para o Excel abrir os acentos) e não chama IA nem rede', () => {
  const { F, baixados, URL } = carregarComDownloads();
  const r = graficoDesenhar('barras de contagem por Departamento', 'Departamento;Idade\nRH;30\nTI;40\nRH;50\nTI;20\nRH;33\nTI;41');
  assert.ok(r && r.svg && r.csv, 'o gráfico simples traz SVG e CSV');
  F._teste.gfBaixar(r, 'svg');
  F._teste.gfBaixar(r, 'csv');
  assert.equal(baixados.length, 2);
  assert.match(baixados[0].nome, /^paulus-.*\.svg$/); assert.match(baixados[1].nome, /\.csv$/);
  const svg = URL.mapa.get(baixados[0].href), csv = URL.mapa.get(baixados[1].href);
  assert.equal(svg.partes[0], r.svg); assert.match(svg.type, /image\/svg\+xml/);
  assert.equal(csv.partes[0], '\ufeff' + r.csv); assert.match(csv.type, /text\/csv/);
});

test('baixar: sem gráfico ou sem CSV não baixa nada (e não quebra)', () => {
  const { F, baixados } = carregarComDownloads();
  F._teste.gfBaixar(null, 'svg'); F._teste.gfBaixar({ texto: 'erro' }, 'svg'); F._teste.gfBaixar({ svg: '<svg/>' }, 'csv');
  assert.equal(baixados.length, 0);
});

test('baixar PNG: lê o tamanho do viewBox e recusa SVG sem ele', async () => {
  const { F } = carregarComDownloads();
  await assert.rejects(F._teste.svgParaPng('<svg xmlns="http://www.w3.org/2000/svg"></svg>', 2), /viewBox/);
});

test('o painel mostra os três botões de baixar na prévia (SVG, PNG, CSV) e o CSV só quando existe', () => {
  assert.match(js, /\['svg', '⤓ Baixar SVG'/); assert.match(js, /\['png', '⤓ Baixar PNG'/); assert.match(js, /\['csv', '⤓ Baixar CSV'/);
  assert.match(js, /if \(f\[0\] === 'csv' && !r\.csv\) return;/);
});

test('o painel oferece todos os tipos que o motor sabe desenhar (paridade com a detecção)', () => {
  const { F } = carregarComDownloads(), rotulos = F._teste.TIPOS.map((t) => t.r.toLowerCase()).join(' | ');
  ['bland-altman', 'scree plot', 'coordenadas paralelas', 'mosaico', 'pequenos múltiplos', 'barras + linha', 'histograma com curva normal'].forEach((n) => assert.ok(rotulos.includes(n), 'falta botão: ' + n));
  const motor = readFileSync(new URL('../shared/grafico-novos.mjs', import.meta.url), 'utf8');
  const detectados = [...motor.matchAll(/^  \['([a-z]+)', \//gm)].map((m) => m[1]);
  const fun = /function gnvFun\(tipo\) \{\s*return \{([^}]*)\}/.exec(motor)[1];
  detectados.forEach((k) => assert.ok(new RegExp('\\b' + k + ':').test(fun), 'o motor detecta "' + k + '" mas não tem função que o desenhe'));
});

test('relatório em PDF dos gráficos: medidas, texto seguro, nome do arquivo e botão na prévia', () => {
  const F = carregar(), T = F._teste;
  const m = T.rpMedidas({ w: 900, h: 520 }, 500, 800);
  assert.equal(Math.round(m.w), 500); assert.equal(Math.round(m.h), 289);
  const alto = T.rpMedidas({ w: 600, h: 1400 }, 500, 600);   // alto demais: limita pela altura e mantém a proporção
  assert.equal(Math.round(alto.h), 600); assert.equal(Math.round(alto.w * 1400 / 600), 600);
  assert.equal(T.pdfTexto('Idade ≥ 18 → ok 😀'), 'Idade >= 18 -> ok');
  assert.match(T.rpNomeArquivo('Atendimentos por bairro!'), /^paulus-atendimentos-por-bairro-\d{2}-\d{2}-\d{4}\.pdf$/);
  assert.match(T.rpNomeArquivo(''), /^paulus-relatorio-de-graficos-/);
  assert.match(js, /Adicionar ao relatório/); assert.match(js, /jspdf\.umd\.min\.js/);
});

test('painel: todo card que pede coluna numérica ou grupo avisa a coluna errada (grupo Estilo SPSS completo)', () => {
  const F = carregar(), T = F._teste, tipo = (r) => T.TIPOS.find((t) => t.r === r);
  const tab = ['Departamento\tIdade\tSalário'].concat(Array.from({ length: 12 }, (_, i) => ['RH', 'TI', 'Vendas'][i % 3] + '\t' + (25 + i) + '\t' + (3000 + i * 100))).join('\n');
  const perfil = T.gfPerfil(tab);
  for (const r of ['Boxplot + normalidade', 'Reta com IC 95%', 'Histograma dos resíduos', 'Q-Q destendenciado', 'Histogramas em painéis', 'Caule e folhas', 'P-P plot']) {
    assert.equal(T.gfEstado(tipo(r), 'Departamento', '', '', {}, perfil).ok, false, r + ' devia recusar texto na coluna A');
  }
  for (const r of ['Reta com IC 95%', 'Histograma dos resíduos']) assert.equal(T.gfEstado(tipo(r), 'Salário', 'Departamento', '', {}, perfil).ok, false, r + ': B precisa ser número');
  assert.equal(T.gfEstado(tipo('Reta com IC 95%'), 'Salário', 'Idade', '', {}, perfil).ok, true);
});

test('painel Gráficos: a busca de tipo ignora acento e caixa e entende sinônimos', () => {
  const F = carregar(), T = F._teste, tipo = (r) => T.TIPOS.find((t) => t.r === r);
  assert.ok(T.gfCasaBusca(tipo('Boxplot'), 'CAIXA'));
  assert.ok(T.gfCasaBusca(tipo('Dispersão'), 'correlacao'));
  assert.ok(T.gfCasaBusca(tipo('Histograma'), 'distribuição'));
  assert.ok(T.gfCasaBusca(tipo('Boxplot'), ''), 'busca vazia mostra tudo');
  assert.ok(!T.gfCasaBusca(tipo('Pizza'), 'caixa'));
  assert.ok(!T.gfCasaBusca(tipo('Boxplot'), 'caixa zzz'), 'todas as palavras precisam casar');
  assert.ok(T.TIPOS.some((t) => T.gfCasaBusca(t, 'normalidade')), 'há tipos para normalidade');
});

test('painel Gráficos: "usados por último" guarda no máximo 6, sem repetir, o mais novo primeiro', () => {
  const T = carregar()._teste;
  let l = [];
  for (const r of ['A', 'B', 'C', 'D', 'E', 'F', 'G']) l = T.gfRecentesAtualizar(l, r);
  assert.deepEqual([...l], ['G', 'F', 'E', 'D', 'C', 'B']);
  assert.deepEqual([...T.gfRecentesAtualizar(l, 'D')], ['D', 'G', 'F', 'E', 'C', 'B']);
  assert.deepEqual([...T.gfRecentesAtualizar(undefined, 'X')], ['X']);
});

test('painel Gráficos: resumo da tabela conta linhas, tipos de coluna e colunas de pessoas', () => {
  const F = carregar(), T = F._teste;
  const perfil = T.gfPerfil('Nome\tDepto\tIdade\tData\tSexo\nAna\tRH\t30\t01/02/2026\tF\nBia\tTI\t41\t05/03/2026\tM\nCar\tRH\t52\t09/04/2026\tF');
  assert.equal(T.gfResumoTexto(perfil), '3 linhas · 5 colunas (1 número, 1 data, 2 categorias) · 1 coluna fora (identifica pessoas)');
  assert.equal(T.gfResumoTexto(null), '');
  assert.equal(T.gfResumoTexto({ cols: [], n: 0 }), '');
});

test('painel Gráficos: a prévia, o histórico da sessão e a ampliação estão ligados no código', () => {
  assert.match(js, /function gfMostrar\(/);
  assert.match(js, /HIST_MAX = 8/);
  assert.match(js, /ft-hist-it/);
  assert.match(js, /function gfAmpliar\(/);
  assert.match(js, /ft-gtog/);
  const css = ler('console/ferramentas.css');
  assert.match(css, /\.ft-zoom\{/);
  assert.match(css, /\.ft-tipos\.ft-recolhido\{display:none\}/);
});

test('camada J.A.R.V.I.S.: jarvis.css vem logo antes do polimento.css, guardada offline e publicada no build', () => {
  assert.match(html, /<\/style>\s*<link rel="stylesheet" href="jarvis\.css">\s*<link rel="stylesheet" href="polimento\.css">\s*<link rel="stylesheet" href="leitura\.css">\s*<\/head>/);
  assert.match(sw, /'ferramentas\.css', 'jarvis\.css'/);
  assert.equal((build.match(/'ferramentas\.css', 'jarvis\.css'/g) || []).length, 2, 'lista de versões e lista de cópia');
  const css = ler('console/jarvis.css');
  assert.equal((css.match(/\{/g) || []).length, (css.match(/\}/g) || []).length, 'chaves balanceadas');
  assert.match(css, /prefers-reduced-motion:reduce/);       // respeita "reduzir movimento"
  assert.match(css, /body\.foco/);                          // e o modo foco
  assert.doesNotMatch(css, /!important[^;}]*;[^}]*body\.claro/); // sem forçar o tema claro
});

// ---------------------------------------------------------------- v0.80.0: aparência, privacidade, receitas, panorama, PNG em alta
import { aparenciaLer } from '../shared/grafico-aparencia.mjs';

function tabelaDeTeste() {
  const bairros = ['Centro', 'Pricumã', 'Caçari', 'Mecejana', 'Raiar'];
  const linhas = ['Nome\tBairro\tStatus\tIdade\tData de Cadastro\tNota'];
  for (let i = 0; i < 60; i++) linhas.push(['Pessoa ' + i, bairros[i % 5 === 4 ? (i % 13 === 0 ? 4 : 0) : i % 4], i % 3 ? 'Ativo' : 'Inativo', 20 + (i * 7) % 50, '0' + (1 + i % 9) + '/0' + (1 + i % 6) + '/2026', 1 + i % 5].join('\t'));
  return tabelaLimpar(linhas.join('\n')).texto;
}

test('painel Gráficos: a cláusula de aparência que o painel monta é a que o motor lê de volta', () => {
  const F = carregar(), T = F._teste;
  assert.equal(T.gfAprFrase({}), '');
  assert.equal(T.gfAprFrase({ paleta: 'inexistente', tema: 'x', ordem: 'y' }), '', 'valor desconhecido não entra');
  const ap = { paleta: 'por-do-sol', tema: 'alto-contraste', tamanho: 'grande', orientacao: 'horizontal', ordem: 'valor-asc', valores: 'nao', legenda: false, ymin: '0', ymax: '100,5' };
  const frase = T.gfAprFrase(ap);
  const lido = aparenciaLer('barras de x' + frase);
  assert.ok(lido, frase);
  assert.deepEqual({ ...lido.opcoes }, { paleta: 'por-do-sol', tema: 'alto-contraste', tamanho: 'grande', orientacao: 'horizontal', ordem: 'valor-asc', valores: false, legenda: false, ymin: 0, ymax: 100.5 });
  assert.equal(lido.pedido, 'barras de x');
  assert.equal(T.gfOcultarFrase(5), ' ocultando grupos com menos de 5 casos');
  assert.equal(T.gfOcultarFrase(0), ''); assert.equal(T.gfOcultarFrase('abc'), '');
  // as 12 paletas do painel existem no motor (13 com o padrão)
  assert.equal(T.APR_PALETAS_G.length, 13);
});

test('painel Gráficos: aparência e proteção entram no pedido e o motor desenha (paleta muda a cor, grupos pequenos saem)', () => {
  const F = carregar(), T = F._teste, tab = tabelaDeTeste();
  const barras = T.TIPOS.find((t) => t.r === 'Barras');
  const puro = graficoDesenhar(T.gfPedido(barras, 'Bairro', '', '', {}, null).pedido, tab);
  const p1 = T.gfPedido(barras, 'Bairro', '', 'Meu título', { ap: { paleta: 'oceano', ordem: 'valor', valores: 'sim' }, ocultar: 5, filtros: ['Idade >= 20'] }, null).pedido;
  assert.match(p1, /ocultando grupos com menos de 5 casos/); assert.match(p1, /com aparência \(paleta=oceano; ordem=valor; valores=sim\)$/);
  const r = graficoDesenhar(p1, tab);
  assert.ok(r && r.svg, 'desenha');
  assert.notEqual(r.svg, puro.svg, 'a paleta mudou o desenho');
  assert.ok(r.grafico.protegido && r.grafico.protegido.ocultos >= 1 && r.grafico.protegido.min === 5, 'grupo com menos de 5 casos ficou de fora');
  assert.doesNotMatch(r.svg, /Raiar/, 'o grupo pequeno não aparece no desenho');
  assert.match(r.svg, /Meu título/);
  assert.match(F._teste.gfAprAviso(r), /Aparência aplicada: .*paleta oceano/);
  assert.match(F._teste.gfAprAviso(r), /(ficou|ficaram) de fora por ter menos de 5 casos/);
  // tipo sem a proteção: o motor avisa e não desenha (o painel mostra o aviso)
  const hist = T.TIPOS.find((t) => t.r === 'Histograma');
  const h = graficoDesenhar(T.gfPedido(hist, 'Idade', '', '', { ocultar: 5 }, null).pedido, tab);
  assert.ok(h && !h.svg && /ainda não aplica essa proteção/.test(h.texto));
  // ordem num tipo sem ordem: desenha e avisa o que ficou de fora
  const ig = graficoDesenhar(T.gfPedido(hist, 'Idade', '', '', { ap: { ordem: 'valor', paleta: 'suave' } }, null).pedido, tab);
  assert.ok(ig.svg); assert.match(T.gfAprAviso(ig), /ficou de fora: ordem/);
});

test('painel Gráficos: tema escuro e tamanho grande chegam ao desenho', () => {
  const F = carregar(), T = F._teste, tab = tabelaDeTeste(), barras = T.TIPOS.find((t) => t.r === 'Barras');
  const normal = graficoDesenhar(T.gfPedido(barras, 'Bairro', '', '', {}, null).pedido, tab);
  const escuro = graficoDesenhar(T.gfPedido(barras, 'Bairro', '', '', { ap: { tema: 'escuro', tamanho: 'enorme' } }, null).pedido, tab);
  assert.notEqual(escuro.svg, normal.svg);
  assert.match(escuro.svg, /<svg[^>]*\bwidth="/, 'tamanho enorme define largura e altura');
});

test('painel Gráficos: receitas guardam só formato conhecido, sem repetir nome, no máximo 20', () => {
  const T = carregar()._teste;
  assert.equal(T.gfReceitaLimpar(null), null);
  assert.equal(T.gfReceitaLimpar({ nome: '', tipo: 'Barras' }), null, 'sem nome');
  assert.equal(T.gfReceitaLimpar({ nome: 'x', tipo: 'Tipo que não existe' }), null, 'tipo desconhecido e sem pedido');
  const r = T.gfReceitaLimpar({ nome: '  Por   bairro  ', tipo: 'Barras', pedido: 'ignorado', campos: { a: 'Bairro', lixo: 'x', pct: true, ocultar: 5, filtro: '' } });
  assert.deepEqual({ ...r, campos: { ...r.campos } }, { nome: 'Por bairro', tipo: 'Barras', pedido: '', campos: { a: 'Bairro', pct: true, ocultar: '5' } });
  const livre = T.gfReceitaLimpar({ nome: 'Livre', pedido: 'pizza de Status' }); assert.equal(livre.pedido, 'pizza de Status'); assert.equal(livre.tipo, '');
  let l = T.gfReceitasAtualizar([], { nome: 'Por bairro', tipo: 'Barras' });
  l = T.gfReceitasAtualizar(l, { nome: 'POR BAIRRO', tipo: 'Pizza' });
  assert.equal(l.length, 1); assert.equal(l[0].tipo, 'Pizza', 'mesmo nome (sem acento e caixa) substitui');
  for (let i = 0; i < 30; i++) l = T.gfReceitasAtualizar(l, { nome: 'r' + i, tipo: 'Barras' });
  assert.equal(l.length, 20); assert.equal(l[0].nome, 'r29', 'a mais nova primeiro');
});

test('painel Gráficos: o panorama escolhe coluna que serve, ignora quem identifica pessoas e todo pedido desenha', () => {
  const T = carregar()._teste, tab = tabelaDeTeste(), perfil = T.gfPerfil(tab);
  const it = T.gfPanorama(perfil, 12);
  const nomes = it.map((x) => x.a);
  assert.ok(!nomes.includes('Nome'), 'coluna de nome fica de fora');
  assert.ok(nomes.includes('Bairro') && nomes.includes('Status') && nomes.includes('Idade'));
  assert.ok(it.some((x) => x.t.r === 'Linhas no tempo'), 'com data, entra o gráfico por mês');
  assert.equal(it.find((x) => x.a === 'Nota').t.r, 'Barras', 'escala de 5 valores vira barras');
  assert.equal(it.find((x) => x.a === 'Idade').t.r, 'Histograma');
  assert.equal(T.gfPanorama(perfil, 2).length, 2);
  assert.deepEqual([...T.gfPanorama({ cols: [], datas: 0, n: 0 }, 12)], []);
  for (const x of it) {
    const p = T.gfPedido(x.t, x.a, '', '', { ...x.o, ap: { paleta: 'suave' } }, perfil).pedido, r = graficoDesenhar(p, tab);
    assert.ok(r && r.svg, 'desenha: ' + p);
  }
});

test('painel Gráficos: receitas, panorama, aparência e PNG em alta resolução estão ligados no código', () => {
  assert.match(js, /gfPanoramaExecutar/); assert.match(js, /gfReceitasMontar\(\)/); assert.match(js, /CHAVE_RECEITAS = 'paulus_graf_receitas_v1'/);
  assert.match(js, /\['png4', '⤓ PNG alta resolução/); assert.match(js, /tipo === 'png4' \? 4 : 2/);
  assert.match(js, /u\.ajustes, u\.aparencia,/, 'a seção de aparência está na tela');
  assert.match(js, /text: 'Ver', 'aria-label': 'Ver '/, 'o relatório tem botão Ver');
  assert.ok(!/fetch\(|XMLHttpRequest/.test(js.slice(js.indexOf('GRÁFICOS'))), 'sem rede nos gráficos');
});

test('aba Buscar (pessoa e curso) da Central de Gráficos: abas, leitura local, comando do chat e módulo no build', () => {
  assert.match(js, /function gfAbasMontar\(\)/);
  assert.match(js, /Buscar pessoa ou curso/);
  assert.match(js, /P\(\)\.cadastroBusca|p\.cadastroBusca/);
  assert.match(js, /abrirBusca: abrirBusca, ehPedidoBusca: ehPedidoBusca/);
  assert.match(con, /FT\.ehPedidoBusca\(texto\)/);
  assert.match(build, /'shared\/consulta-cadastro\.mjs'/);
  assert.doesNotMatch(js.slice(js.indexOf('BUSCAR (pessoa e curso)'), js.indexOf('LIGAÇÕES')), /innerHTML|XMLHttpRequest|fetch\(/);
});
