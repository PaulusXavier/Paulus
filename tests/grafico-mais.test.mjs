import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { graficoMaisEhPedido, graficoMaisResponder, graficoMaisSVG } from '../shared/grafico-mais.mjs';
import { graficoResponder } from '../shared/grafico.mjs';
import { juntar } from '../scripts/build.mjs';

// Mesma tabela dos testes de agrupamento: 8 registros, um sem valor (Mecejana, 28/03). Tudo conferido à mão.
const csv = [
  'data;bairro;sexo;idade;valor',
  '05/01/2026;Centro;F;25;100,50',
  '12/01/2026;Centro;M;65;200',
  '20/02/2026;Caimbé;F;70;50',
  '03/03/2026;Caimbé;M;10;75',
  '15/03/2026;Centro;F;40;120',
  '28/03/2026;Mecejana;M;80;',
  '10/03/2026;Centro;M;33;80',
  '11/03/2026;Mecejana;F;5;30'
].join('\n');

const arr = (x) => Array.from(x);
const serie = (r, nome) => arr(r.grafico.series.find((s) => s.nome === nome).valores);
const bemFormado = (r) => { assert.ok(r.svg.startsWith('<svg'), 'começa com <svg'); assert.ok(r.svg.endsWith('</svg>'), 'termina com </svg>'); assert.match(r.svg, /<title id="titulo">/); assert.match(r.svg, /<desc id="desc">/); };

test('detecta pedidos de gráfico e não captura perguntas comuns', () => {
  assert.equal(graficoMaisEhPedido('mapa de calor de bairro por sexo'), true);
  assert.equal(graficoMaisEhPedido('colunas empilhadas de bairro por sexo'), true);
  assert.equal(graficoMaisEhPedido('matriz de correlação'), true);
  assert.equal(graficoMaisEhPedido('pareto de bairro'), true);
  assert.equal(graficoMaisEhPedido('o que é média?'), false);
  assert.equal(graficoMaisEhPedido('contagem por bairro'), false);
});

test('sem tabela ou fora do assunto, devolve null; pedidos simples ficam com o gráfico simples', () => {
  assert.equal(graficoMaisResponder('pareto de bairro', ''), null);
  assert.equal(graficoMaisResponder('o que é média?', csv), null);
  assert.equal(graficoMaisResponder('gráfico de barras por bairro', csv), null);
  assert.equal(graficoMaisResponder('histograma de idade', csv), null);
  assert.equal(graficoResponder('gráfico de barras por bairro', csv).analise, 'barras');
});

test('colunas agrupadas: soma de valor por bairro e sexo, com os números conferidos à mão', () => {
  const r = graficoMaisResponder('gráfico de colunas de soma de valor por bairro e sexo', csv);
  assert.equal(r.tipo, 'grafico'); assert.equal(r.analise, 'colunas'); bemFormado(r);
  assert.deepEqual(arr(r.grafico.cats), ['Centro', 'Caimbé', 'Mecejana']);
  assert.deepEqual(serie(r, 'F'), [220.5, 50, 30]);
  assert.deepEqual(serie(r, 'M'), [280, 75, null]); // Mecejana/M existe, mas sem valor: fica ausente, não zero
  assert.match(r.texto, /não consumiu cota de IA/);
  assert.match(r.texto, /7 de 8 registros usados/);
  assert.ok(r.csv && r.csvNome.endsWith('.csv'));
});

test('colunas empilhadas e empilhadas a 100% (percentual da linha)', () => {
  const e = graficoMaisResponder('colunas empilhadas de bairro por sexo', csv);
  assert.equal(e.grafico.empilhado, true); assert.equal(e.grafico.pct100, false); bemFormado(e);
  assert.deepEqual(serie(e, 'F'), [2, 1, 1]); assert.deepEqual(serie(e, 'M'), [2, 1, 1]);
  const p = graficoMaisResponder('colunas empilhadas de bairro por sexo com percentual da linha', csv);
  assert.equal(p.grafico.pct100, true);
  assert.deepEqual(serie(p, 'F'), [50, 50, 50]);
  assert.match(p.svg, /100%/);
});

test('linhas por mês preenchem os meses e seguem a ordem do tempo; filtro vale no gráfico', () => {
  const r = graficoMaisResponder('gráfico de linhas de contagem por mês', csv);
  assert.equal(r.analise, 'linha'); bemFormado(r);
  assert.deepEqual(arr(r.grafico.cats), ['jan/2026', 'fev/2026', 'mar/2026']);
  assert.deepEqual(serie(r, 'Registros'), [2, 1, 5]);
  const f = graficoMaisResponder('gráfico de linhas de contagem por mês onde sexo = F', csv);
  assert.deepEqual(serie(f, 'Registros'), [1, 1, 2]);
  assert.match(f.texto, /Filtro: sexo = F/);
  assert.match(f.texto, /4 de 8 registros usados/);
});

test('área empilhada soma as séries; área sem “empilhada” avisa que as séries se sobrepõem', () => {
  const e = graficoMaisResponder('gráfico de área empilhada de contagem por mês e sexo', csv);
  assert.equal(e.analise, 'area'); assert.equal(e.grafico.empilhado, true); bemFormado(e);
  assert.match(e.svg, /fill-opacity="0.78"/);
  const s = graficoMaisResponder('gráfico de área de contagem por mês e sexo', csv);
  assert.equal(s.grafico.empilhado, false);
  assert.match(s.texto, /sobrep/);
});

test('barras com recursos extras: top N, filtro de idade e duas métricas', () => {
  const top = graficoMaisResponder('gráfico de barras de contagem por bairro top 2', csv);
  assert.equal(top.analise, 'barras'); assert.deepEqual(arr(top.grafico.cats), ['Centro', 'Caimbé']); bemFormado(top);
  const fil = graficoMaisResponder('gráfico de barras de contagem por bairro onde idade >= 60', csv);
  assert.deepEqual(arr(fil.grafico.cats), ['Caimbé', 'Centro', 'Mecejana']);
  assert.deepEqual(serie(fil, 'Registros'), [1, 1, 1]);
  const duas = graficoMaisResponder('gráfico de barras de média de idade e valor por bairro', csv);
  assert.equal(duas.grafico.series.length, 2); bemFormado(duas);
});

test('Pareto: ordena, acumula e marca onde passa de 80%', () => {
  const r = graficoMaisResponder('pareto de bairro', csv);
  assert.equal(r.analise, 'pareto'); bemFormado(r);
  assert.deepEqual(arr(r.grafico.cats), ['Centro', 'Caimbé', 'Mecejana']);
  assert.deepEqual(arr(r.grafico.series[0].valores), [4, 2, 2]);
  assert.deepEqual(arr(r.grafico.acumulado), [50, 75, 100]);
  assert.equal(r.grafico.corte, 2);
  const m = graficoMaisResponder('pareto de média de idade por bairro', csv);
  assert.match(m.texto, /Pareto/); assert.equal(m.svg, undefined);
});

test('mapa de calor cruza duas colunas e pede duas colunas quando falta uma', () => {
  const r = graficoMaisResponder('mapa de calor de bairro por sexo', csv);
  assert.equal(r.analise, 'calor'); bemFormado(r);
  assert.deepEqual(arr(r.grafico.cats), ['Centro', 'Caimbé', 'Mecejana']);
  assert.deepEqual(arr(r.grafico.colNomes), ['F', 'M']);
  assert.deepEqual(r.grafico.grade.map((l) => arr(l)), [[2, 2], [1, 1], [1, 1]]);
  assert.equal(r.grafico.max, 2);
  const u = graficoMaisResponder('mapa de calor de bairro', csv);
  assert.match(u.texto, /cruza duas colunas/); assert.equal(u.svg, undefined);
});

test('boxplot: quartis, mediana e média conferidos à mão; valor atípico fica fora dos bigodes', () => {
  const r = graficoMaisResponder('boxplot de idade por sexo', csv);
  assert.equal(r.analise, 'boxplot'); bemFormado(r);
  const f = r.grafico.caixas.find((c) => c.rot === 'F');
  assert.equal(f.n, 4); assert.equal(f.q1, 20); assert.equal(f.med, 32.5); assert.equal(f.q3, 47.5); assert.equal(f.media, 35);
  const o = graficoMaisResponder('boxplot de valor', 'x;valor\na;10\nb;11\nc;12\nd;13\ne;14\nf;200');
  const c = o.grafico.caixas[0]; assert.deepEqual(arr(c.fora), [200]); assert.equal(c.max, 14);
  const filtrado = graficoMaisResponder('boxplot de idade onde sexo = F', csv);
  assert.equal(filtrado.grafico.caixas[0].n, 4);
});

test('histograma só é do módulo com filtro ou faixas; conta os registros certos', () => {
  const f = graficoMaisResponder('histograma de idade onde sexo = F', csv);
  assert.equal(f.analise, 'histograma'); bemFormado(f);
  assert.equal(arr(f.grafico.series[0].valores).reduce((a, b) => a + b, 0), 4);
  const fx = graficoMaisResponder('histograma de idade em faixas de 10', csv);
  assert.equal(arr(fx.grafico.series[0].valores).reduce((a, b) => a + b, 0), 8);
  const vazio = graficoMaisResponder('histograma de idade onde idade > 500', csv);
  assert.match(vazio.texto, /Nenhum registro/);
});

test('matriz de correlação de Pearson confere com o cálculo independente (pares completos)', () => {
  const r = graficoMaisResponder('matriz de correlação', csv);
  assert.equal(r.analise, 'correlacao'); bemFormado(r);
  assert.deepEqual(arr(r.grafico.cats), ['idade', 'valor']);
  const x = [25, 65, 70, 10, 40, 33, 5], y = [100.5, 200, 50, 75, 120, 80, 30];
  const mx = x.reduce((a, b) => a + b) / 7, my = y.reduce((a, b) => a + b) / 7;
  const rr = x.reduce((s, v, i) => s + (v - mx) * (y[i] - my), 0) / Math.sqrt(x.reduce((s, v) => s + (v - mx) ** 2, 0) * y.reduce((s, v) => s + (v - my) ** 2, 0));
  assert.ok(Math.abs(r.grafico.grade[0][1] - rr) < 1e-9);
  assert.equal(r.grafico.grade[0][0], 1);
  assert.match(r.texto, /associação, não causa/);
  const so1 = graficoMaisResponder('matriz de correlação', 'a;b\nx;1\ny;2\nz;3');
  assert.match(so1.texto, /pelo menos duas colunas numéricas/);
});

test('pizza e rosca: partes de um todo; média não vira pizza; fatias demais viram “Outros”', () => {
  const r = graficoMaisResponder('gráfico de rosca de bairro', csv);
  assert.equal(r.analise, 'pizza'); assert.equal(r.grafico.rosca, true); bemFormado(r);
  assert.deepEqual(arr(r.grafico.series[0].valores), [4, 2, 2]);
  const m = graficoMaisResponder('gráfico de rosca de média de idade por bairro', csv);
  assert.match(m.texto, /só serve para contagem ou soma/); assert.equal(m.svg, undefined);
  const muitos = ['cat;qtd'].concat(Array.from({ length: 12 }, (_, i) => 'c' + i + ';' + (i + 1))).join('\n');
  const o = graficoMaisResponder('gráfico de rosca de soma de qtd por cat', muitos);
  assert.equal(o.grafico.cats.length, 8); assert.equal(o.grafico.cats[7], 'Outros');
  assert.equal(arr(o.grafico.series[0].valores).reduce((a, b) => a + b, 0), 78);
});

test('o SVG escapa rótulos e o pedido sem colunas explica como pedir', () => {
  const r = graficoMaisResponder('colunas empilhadas de grupo por tipo', 'grupo;tipo\n<script>;"a"\nnormal;b\nnormal;a');
  assert.match(r.svg, /&lt;script&gt;/); assert.doesNotMatch(r.svg, /<script>/);
  const sem = graficoMaisResponder('pareto', csv);
  assert.match(sem.texto, /Não entendi por qual coluna/); assert.equal(sem.svg, undefined);
  assert.equal(graficoMaisSVG(null), '');
  assert.equal(graficoMaisSVG({ tipo: 'desconhecido' }), '');
});

test('com dados pessoais ou identificador na tabela, essas colunas não entram nos gráficos', () => {
  const r = graficoMaisResponder('mapa de calor de bairro por sexo', 'id;cpf;bairro;sexo\n1;11122233344;Centro;F\n2;22233344455;Centro;M\n3;33344455566;Caimbé;F');
  assert.ok(r && r.svg); assert.doesNotMatch(r.svg, /11122233344|cpf/i);
});

test('no pacote do navegador: gráficos extras respondem sem rede e o simples continua valendo', async () => {
  let chamadas = 0;
  const sandbox = { self: {}, fetch: async () => { chamadas++; throw new Error('não deve haver rede'); }, TextDecoder, AbortController, setTimeout, clearTimeout, navigator: { onLine: true } };
  vm.runInNewContext(juntar(), sandbox);
  const P = sandbox.self.Paulus, doc = { documento: { nome: 'dados.csv', texto: csv } };
  const a = await P.perguntar('colunas empilhadas de bairro por sexo', doc);
  assert.equal(a.tipo, 'grafico'); assert.equal(a.analise, 'colunas'); assert.equal(a.sensivel, true); assert.equal(a.pergunta, '');
  const b = await P.perguntar('pareto de bairro', doc); assert.equal(b.analise, 'pareto');
  const c = await P.perguntar('gráfico de barras por bairro', doc); assert.equal(c.analise, 'barras');
  assert.equal(typeof P.grafico.mais, 'function'); assert.equal(typeof P.grafico.maisSvg, 'function');
  assert.equal(chamadas, 0);
});
