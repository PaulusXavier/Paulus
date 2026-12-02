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
  assert.match(con, /var ORDEM = \[[^\]]*'pd', 'gf'/);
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
  const cab = 'ID\tNome\tDepartamento\tStatus\tData de Cadastro\tIdade\tSalário\tBônus\tNota\tInício\tFim';
  const linhas = nomes.map((n, i) => [i + 1, n + ' Silva', deps[i % 4], i % 3 === 0 ? 'Inativo' : 'Ativo', 45672 + i * 9, 25 + (i * 7) % 30, 3000 + i * 500, 2800 + i * 430 + (i % 5) * 100, 1 + (i * 2) % 5,
    '0' + (1 + i % 9) + '/03/2026', '1' + (i % 9) + '/04/2026'].join('\t'));
  const tab = tabelaLimpar([cab, ...linhas].join('\n')).texto;
  const desenhar = (p) => graficoDesenhar(p, tab);   // a mesma cadeia do app
  // colunas certas para cada tipo (número, categoria ou escala)
  const por = {
    'Barras': ['Departamento', ''], 'Colunas agrupadas': ['Departamento', 'Status'], 'Colunas 100%': ['Departamento', 'Status'],
    'Média por grupo': ['Salário', 'Departamento'], 'Soma por grupo': ['Salário', 'Departamento'], 'Barras divergentes': ['Salário', 'Departamento'],
    'Cascata': ['Salário', 'Departamento'], 'Radar': ['Salário', 'Departamento'], 'Antes e depois (haltere)': ['Salário', 'Bônus'], 'Antes e depois (slope)': ['Salário', 'Bônus'],
    'Likert': ['Nota', ''], 'Sankey': ['Departamento', 'Status'], 'Pirâmide': ['Idade', 'Status'],
    'Histograma': ['Idade', ''], 'Densidade': ['Idade', ''], 'Distribuição acumulada': ['Salário', ''], 'QQ plot': ['Idade', ''],
    'Boxplot': ['Salário', 'Departamento'], 'Violino': ['Salário', 'Departamento'], 'Tiras (strip plot)': ['Salário', 'Departamento'], 'Média com IC 95%': ['Salário', 'Departamento'],
    'Dispersão': ['Idade', 'Salário'], 'Bolhas': ['Idade', 'Salário'], 'Mapa de calor': ['Departamento', 'Status'], 'Curva ROC': ['Idade', 'Status'],
    'Área empilhada': ['Status', ''], 'Ranking no tempo (bump)': ['Departamento', ''], 'Cronograma (Gantt)': ['Departamento', ''], 'Bala (meta por grupo)': ['Salário', 'Departamento'], 'Dispersão': ['Idade', 'Salário']
  };
  const nTipos = F._teste.TIPOS.length;
  assert.ok(nTipos >= 46, 'o painel deve oferecer todos os tipos que o motor desenha (' + nTipos + ')');
  for (const t of F._teste.TIPOS) {
    const [a, b] = por[t.r] || (t.min === 0 ? ['', ''] : ['Departamento', '']);
    const pedido = t.f(a, b, { meta: 5000 });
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
  assert.match(con.length ? readFileSync(new URL('../client/paulus.mjs', import.meta.url), 'utf8') : '', /graficoDesenhar\(tx, tabelaGrafico\)/);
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
