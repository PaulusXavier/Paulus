import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFileSync } from 'node:fs';
import { tabelaLimpar } from '../shared/tabela-limpa.mjs';
import { graficoResponder } from '../shared/grafico.mjs';
import { graficoMaisResponder } from '../shared/grafico-mais.mjs';
import { graficoExtraResponder } from '../shared/grafico-extra.mjs';
import { graficoV47Responder } from '../shared/grafico-v47.mjs';
import { graficoNovosResponder, graficoSemTitulo, graficoTituloPersonalizado } from '../shared/grafico-novos.mjs';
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
  const nomes = ['Ana', 'Bruno', 'Camila', 'Daniel', 'Eduarda', 'Fábio', 'Gabi', 'Hugo', 'Ines', 'João', 'Lia', 'Marco'];
  const deps = ['Tecnologia', 'Vendas', 'RH', 'Financeiro'];
  const linhas = nomes.map((n, i) => [i + 1, n + ' Silva', deps[i % 4], i % 3 === 0 ? 'Inativo' : 'Ativo', 45672 + i * 40, 25 + i * 2, 3000 + i * 500].join('\t'));
  const tab = tabelaLimpar(['ID\tNome\tDepartamento\tStatus\tData de Cadastro\tIdade\tSalário', ...linhas].join('\n')).texto;
  const desenhar = (p) => { const tg = graficoSemTitulo(p); return graficoTituloPersonalizado(p, graficoV47Responder(tg, tab) || graficoNovosResponder(tg, tab) || graficoExtraResponder(tg, tab) || graficoMaisResponder(tg, tab) || graficoResponder(tg, tab)); };
  const entradas = { 0: [''], 1: ['Departamento', ''] , 2: ['Salário', 'Departamento'] };
  for (const t of F._teste.TIPOS) {
    const [a, b] = t.min === 0 ? ['', ''] : t.min === 1 ? entradas[1] : ['Idade', 'Salário'];
    let args = [a, b];
    // tipos que misturam número e grupo precisam da ordem certa
    if (/Média|Soma|Boxplot|Violino/.test(t.r)) args = ['Salário', 'Departamento'];
    if (/Mapa de calor/.test(t.r)) args = ['Departamento', 'Status'];
    if (t.r === 'Histograma' || t.r === 'Densidade') args = ['Idade', ''];
    if (t.r === 'Pizza' || t.r === 'Rosca') args = ['Status', ''];
    const pedido = t.f(args[0], args[1]);
    const r = desenhar(pedido);
    assert.ok(r && r.svg, t.r + ' → "' + pedido + '" não gerou gráfico: ' + (r && r.texto));
  }
});

test('Central de PDF: o catálogo tem ferramentas em todos os grupos e cada uma tem rótulo e descrição para o painel', () => {
  const grupos = new Set(CENTRAL_PDF_GRUPOS.map((g) => g.id));
  for (const f of CENTRAL_PDF_FERRAMENTAS) { assert.ok(grupos.has(f.grupo), f.id + ' sem grupo'); assert.ok(f.rotulo && f.descricao, f.id); }
  for (const g of grupos) assert.ok(CENTRAL_PDF_FERRAMENTAS.some((f) => f.grupo === g), 'grupo vazio ' + g);
});
