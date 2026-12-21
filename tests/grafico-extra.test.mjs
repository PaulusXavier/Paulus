import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { graficoExtraEhPedido, graficoExtraResponder } from '../shared/grafico-extra.mjs';
import { juntar } from '../scripts/build.mjs';

// Mesma tabela dos testes de agrupamento: 8 registros, um sem valor (Mecejana, 28/03). Números conferidos à mão.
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

const bemFormado = (r) => {
  assert.equal(r.tipo, 'grafico'); assert.ok(r.svg.startsWith('<svg'), 'começa com <svg'); assert.ok(r.svg.endsWith('</svg>'), 'termina com </svg>');
  assert.match(r.svg, /<title id="titulo">/); assert.match(r.svg, /<desc id="desc">/); assert.match(r.texto, /não consumiu cota de IA/);
  assert.ok(!/NaN|undefined|Infinity/.test(r.svg), 'sem NaN/undefined no desenho');
};

test('detecta os tipos novos e não captura perguntas comuns', () => {
  ['violino de idade por sexo', 'treemap de contagem por bairro', 'funil de contagem por sexo', 'radar de contagem por bairro e sexo', 'sankey de bairro para sexo', 'qq plot de idade', 'média móvel de contagem por mês', 'waffle de bairro', 'calendário de atendimentos', 'medidor da média de idade', 'dispersão de idade e valor com tendência']
    .forEach((p) => assert.equal(graficoExtraEhPedido(p), true, p));
  ['o que é média?', 'contagem por bairro', 'gráfico de barras por bairro', 'histograma de idade'].forEach((p) => assert.equal(graficoExtraEhPedido(p), false, p));
});

test('sem tabela, fora do assunto ou dispersão simples: devolve null', () => {
  assert.equal(graficoExtraResponder('violino de idade por sexo', ''), null);
  assert.equal(graficoExtraResponder('o que é média?', csv), null);
  assert.equal(graficoExtraResponder('dispersão de idade e valor', csv), null);
});

test('dispersão com tendência: r e R² conferidos pela fórmula', () => {
  const r = graficoExtraResponder('dispersão de idade e valor com tendência', csv); bemFormado(r);
  assert.equal(r.analise, 'dispersao'); assert.equal(r.grafico.pts.length, 7); // o registro sem valor fica de fora
  const pts = r.grafico.pts, mx = pts.reduce((a, p) => a + p.x, 0) / 7, my = pts.reduce((a, p) => a + p.y, 0) / 7;
  const sxy = pts.reduce((a, p) => a + (p.x - mx) * (p.y - my), 0), sxx = pts.reduce((a, p) => a + (p.x - mx) ** 2, 0), syy = pts.reduce((a, p) => a + (p.y - my) ** 2, 0);
  assert.ok(Math.abs(r.grafico.retas[0].r - sxy / Math.sqrt(sxx * syy)) < 1e-9); assert.ok(Math.abs(r.grafico.retas[0].b - sxy / sxx) < 1e-9);
  assert.match(r.texto, /7 de 8 registros usados/); assert.match(r.svg, /R² = /);
  assert.ok(r.csv && r.csvNome.endsWith('.csv'));
});

test('dispersão por grupo e bolhas', () => {
  const g = graficoExtraResponder('dispersão de idade e valor por sexo com tendência', csv); bemFormado(g); assert.deepEqual(g.grafico.grupos.slice().sort(), ['F', 'M']);
  const b = graficoExtraResponder('bolhas de idade, valor e idade', csv); assert.ok(b === null || b.tipo === 'grafico');
});

test('funil, cascata e pirulito usam os números do agrupamento', () => {
  const f = graficoExtraResponder('funil de contagem por bairro', csv); bemFormado(f); assert.deepEqual(Array.from(f.grafico.valores), [4, 2, 2]); assert.deepEqual(Array.from(f.grafico.cats), ['Centro', 'Caimbé', 'Mecejana']);
  const c = graficoExtraResponder('cascata de contagem por bairro', csv); bemFormado(c); const p = c.grafico.passos; assert.equal(p[p.length - 1].ate, 8); assert.equal(p[p.length - 1].total, true);
  const l = graficoExtraResponder('pirulito de soma de valor por bairro', csv); bemFormado(l); assert.equal(l.grafico.valores[0], 500.5);
});

test('waffle fecha em 100 quadrados e treemap soma 100%', () => {
  const w = graficoExtraResponder('waffle de bairro', csv); bemFormado(w); assert.equal(w.grafico.celulas.length, 100);
  const t = graficoExtraResponder('treemap de contagem por bairro', csv); bemFormado(t); assert.ok(Math.abs(t.grafico.itens.reduce((a, i) => a + i.p, 0) - 100) < 1e-9);
});

test('medidor: média, percentual com filtro e meta', () => {
  const m = graficoExtraResponder('medidor da média de idade com meta 50', csv); bemFormado(m); assert.equal(m.grafico.meta, 50); assert.ok(Math.abs(m.grafico.valor - 328 / 8) < 1e-9);
  const p = graficoExtraResponder('medidor de percentual onde idade >= 60', csv); bemFormado(p); assert.equal(p.grafico.valor, 37.5); // 65, 70 e 80 de 8
});

test('pirâmide, radar e sankey', () => {
  const p = graficoExtraResponder('pirâmide de idade por sexo em faixas de 20', csv); bemFormado(p); assert.equal(p.grafico.nomeEsq, 'F'); assert.equal(p.grafico.esq.length, p.grafico.cats.length);
  const r = graficoExtraResponder('radar de contagem por bairro e sexo', csv); bemFormado(r); assert.equal(r.grafico.eixos.length, 3);
  const s = graficoExtraResponder('sankey de bairro para sexo', csv); bemFormado(s); assert.equal(s.grafico.fluxos.reduce((a, f) => a + f.v, 0), 8);
});

test('violino, densidade, ECDF, QQ e controle', () => {
  ['violino de idade por sexo', 'densidade de idade por sexo', 'distribuição acumulada de idade', 'qq plot de idade', 'gráfico de controle de idade'].forEach((p) => bemFormado(graficoExtraResponder(p, csv)));
  const e = graficoExtraResponder('distribuição acumulada de idade', csv); assert.deepEqual(Array.from(e.grafico.grupos[0].xs), [5, 10, 25, 33, 40, 65, 70, 80]);
});

test('calendário conta registros por dia; nuvem conta palavras', () => {
  const c = graficoExtraResponder('calendário de atendimentos', csv); bemFormado(c); assert.equal(c.grafico.contagem.reduce((a, x) => a + x[1], 0), 8);
  const n = graficoExtraResponder('nuvem de palavras de bairro', csv); bemFormado(n); assert.equal(n.grafico.palavras.find((x) => x.rot === 'centro').v, 4);
});

test('filtro vale; sem registros avisa; coluna ausente pede ajuda ou usa a padrão', () => {
  const f = graficoExtraResponder('funil de contagem por bairro onde idade >= 60', csv); bemFormado(f); assert.match(f.texto, /Filtro/);
  const v = graficoExtraResponder('funil de contagem por bairro onde idade > 200', csv); assert.ok(!v.svg); assert.match(v.texto, /Nenhum|nenhum/);
  const s = graficoExtraResponder('radar', csv); assert.ok(!s.svg); assert.match(s.texto, /Diga por qual coluna/);
  assert.ok(graficoExtraResponder('violino', csv).svg, 'sem coluna citada, usa a primeira numérica');
});

test('o arquivo do navegador carrega e responde igual', () => {
  const ctx = { self: {}, module: { exports: {} }, console }; ctx.self = ctx; vm.createContext(ctx); vm.runInContext(juntar(), ctx);
  const P = ctx.Paulus || ctx.module.exports, r = P.grafico.extra('funil de contagem por bairro', csv);
  assert.ok(r && r.svg && r.svg.startsWith('<svg')); assert.equal(typeof P.grafico.extraSvg, 'function');
});

test('calendário de período longo mostra os últimos 12 meses e avisa', () => {
  const r = graficoExtraResponder('calendário de atendimentos', 'Data;Sexo\n01/01/2024;F\n05/03/2026;M\n06/03/2026;F');
  bemFormado(r);
  assert.equal(r.grafico.contagem.reduce((a, x) => a + x[1], 0), 2);
  assert.match(r.grafico.notas.join(' '), /1 registro\(s\) mais antigo/);
});
