import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { graficoNovosEhPedido, graficoNovosResponder as R, graficoSemTitulo, graficoTituloPersonalizado, gnvTcrit, gnvRocPontos, gnvMomentos, gnvResumo } from '../shared/grafico-novos.mjs';
import { graficoExtraResponder } from '../shared/grafico-extra.mjs';
import { juntar } from '../scripts/build.mjs';

const mk = (cab, linhas) => [cab].concat(linhas.map((l) => l.join(';'))).join('\n');
const bemFormado = (r) => {
  assert.ok(r, 'respondeu'); assert.equal(r.tipo, 'grafico'); assert.ok(r.svg.startsWith('<svg') && r.svg.endsWith('</svg>'));
  assert.match(r.svg, /<title id="titulo">/); assert.match(r.texto, /não consumiu cota de IA/); assert.ok(!/NaN|undefined|Infinity/.test(r.svg), 'sem NaN/undefined no desenho'); return r;
};
const t6 = mk('data;bairro;sexo;idade;valor', [['05/01/2026', 'Centro', 'F', 20, 10], ['12/01/2026', 'Centro', 'M', 60, 20], ['20/02/2026', 'Caimbé', 'F', 40, 30], ['03/02/2026', 'Caimbé', 'M', 50, 40], ['15/03/2026', 'Centro', 'F', 30, 50], ['10/03/2026', 'Caimbé', 'M', 70, 60]]);

test('detecta os tipos novos e não captura perguntas comuns nem a análise ROC em texto', () => {
  ['likert de q1 a q4', 'haltere de antes e depois', 'gráfico de antes e depois de nota', 'barras de erro de idade por sexo', 'gráfico de média com IC 95% de idade',
    'gráfico da curva ROC de escore para desfecho', 'gráfico de bala com meta 40', 'strip plot de idade', 'histograma de idade com curva normal', 'scree plot de a, b, c',
    'coordenadas paralelas', 'mosaico de bairro por sexo', 'pequenos múltiplos de contagem por mês e bairro', 'bland-altman de a e b', 'barras e linha de soma de valor e média de idade por mês']
    .forEach((t) => assert.equal(graficoNovosEhPedido(t), true, t));
  ['qual a média de idade por sexo', 'teste t pareado de antes e depois', 'análise ROC de escore para desfecho', 'média com IC 95% de idade', 'histograma de idade', 'gráfico de barras de contagem por bairro', 'oi tudo bem']
    .forEach((t) => assert.equal(graficoNovosEhPedido(t), false, t));
});

test('sem tabela ou sem tipo novo, deixa para os outros gráficos', () => {
  assert.equal(R('likert de q1', ''), null); assert.equal(R('gráfico de barras de contagem por bairro', 'a;b\n1;2\n3;4\n5;6'), null);
});

test('valor crítico t de 95%, resumo com IC e momentos batem com valores de referência', () => {
  assert.equal(gnvTcrit(1), 12.706); assert.equal(gnvTcrit(9), 2.262); assert.equal(gnvTcrit(30), 2.042); assert.ok(Math.abs(gnvTcrit(60) - 2.0) < 1e-9); assert.ok(gnvTcrit(1000) < 1.97 && gnvTcrit(1000) > 1.96);
  const r = gnvResumo([1, 2, 3, 4, 5]); assert.ok(Math.abs(r.m - 3) < 1e-12 && Math.abs(r.sd - 1.5811388) < 1e-6 && Math.abs(r.se - 0.7071068) < 1e-6 && Math.abs(r.hi - 3 - 1.9631) < 1e-3);
  const m = gnvMomentos([1, 2, 3, 4, 5, 6, 7, 8, 9]); assert.ok(Math.abs(m.assim) < 1e-12 && Math.abs(m.curt - -1.23) < 1e-9);
});

test('Likert numérico: percentuais por nível e parte positiva/negativa', () => {
  // q1: 1,1,2,3,4,5,5,5,4,4 -> n=10; níveis 1..5 = 20,10,10,30,30 %; positivo = 4+5 = 60%, negativo = 1+2 = 30%
  const t = mk('q1;q2', [[1, 5], [1, 5], [2, 4], [3, 4], [4, 4], [5, 3], [5, 2], [5, 1], [4, 1], [4, 1]]);
  const r = bemFormado(R('likert de q1 e q2', t)), it = r.grafico.itens[0];
  assert.deepEqual(it.pct.map((x) => Math.round(x)), [20, 10, 10, 30, 30]); assert.equal(Math.round(it.pos), 60); assert.equal(Math.round(it.neg), 30);
  assert.equal(r.grafico.itens[1].pos, 50); assert.match(r.csv, /% positivo/); assert.match(r.svg, /% positivo/);
});

test('Likert com respostas em texto usa a ordem da escala (nunca … sempre) e abre um item por grupo', () => {
  const t = mk('uso;x', [['Nunca', 1], ['Sempre', 2], ['Às vezes', 3], ['Raramente', 4], ['Sempre', 5], ['Frequentemente', 6]]);
  const r = bemFormado(R('likert de uso', t));
  assert.deepEqual(r.grafico.niveis, ['Nunca', 'Raramente', 'Às vezes', 'Frequentemente', 'Sempre']); assert.deepEqual(r.grafico.itens[0].cont, [1, 1, 1, 1, 2]);
  const gr = mk('g;q', [['A', 1], ['A', 5], ['A', 5], ['B', 1], ['B', 2], ['B', 3]]);
  const p = bemFormado(R('likert de q por g', gr)); assert.deepEqual(p.grafico.itens.map((i) => i.nome), ['A', 'B']); assert.equal(Math.round(p.grafico.itens[0].pos), 67);
  assert.match(R('likert de idade', t6).texto, /escala|respostas/);
});

test('antes e depois: diferença média conferida; haltere por grupo e por registro', () => {
  const t = mk('grupo;antes;depois', [['A', 10, 14], ['A', 20, 22], ['B', 30, 29], ['B', 40, 47]]);
  const r = bemFormado(R('gráfico de antes e depois de antes e depois', t)); assert.match(r.texto, /Diferença média \(depois − antes\) = 3 /); assert.match(r.texto, /3 subiram, 1 desceram, 0 ficaram iguais/);
  const h = bemFormado(R('haltere de antes e depois por grupo', t)); assert.equal(h.grafico.linhas.length, 2); assert.equal(h.grafico.linhas[0].rot, 'A (n=2)'); assert.equal(h.grafico.linhas[0].a, 15); assert.equal(h.grafico.linhas[0].b, 18);
  const i = bemFormado(R('haltere de antes e depois', t)); assert.equal(i.grafico.linhas.length, 4); assert.equal(i.grafico.linhas[0].rot, 'Registro 4');
  const s = bemFormado(R('slope de antes e depois por grupo', t)); assert.equal(s.grafico.medias.length, 2); assert.equal(s.grafico.indiv.length, 4);
});

test('média com IC 95%: limites da distribuição t conferidos à mão; desvio e erro padrão', () => {
  // x = 1..5 -> média 3, DP = 1,5811, EP = 0,7071, t(4) = 2,776 -> ± 1,963
  const t = mk('x;y', [[1, 5], [2, 4], [3, 3], [4, 2], [5, 1]]);
  const g = bemFormado(R('gráfico de média com IC 95% de x', t)).grafico.grupos[0];
  assert.ok(Math.abs(g.m - 3) < 1e-9 && Math.abs(g.hi - g.m - 1.9631) < 1e-3 && Math.abs(g.m - g.lo - 1.9631) < 1e-3);
  assert.ok(Math.abs(bemFormado(R('barras de erro com desvio padrão de x', t)).grafico.grupos[0].hi - 3 - 1.5811) < 1e-3);
  assert.ok(Math.abs(bemFormado(R('barras de erro com erro padrão de x', t)).grafico.grupos[0].hi - 3 - 0.7071) < 1e-3);
  const gp = bemFormado(R('barras de erro de idade por sexo', t6)).grafico; assert.deepEqual(gp.grupos.map((x) => x.rot), ['F', 'M']); assert.equal(gp.grupos[0].m, 30);
});

test('curva ROC: AUC pelo método de pares (7,5 de 9 = 0,833) e sentido invertido', () => {
  // positivos 4,5,6 / negativos 1,2,5: p=4 ganha de 1 e 2; p=5 ganha de 1 e 2 e empata com 5; p=6 ganha dos 3 -> 7,5 de 9
  const r0 = gnvRocPontos([4, 5, 6, 1, 2, 5], [1, 1, 1, 0, 0, 0]); assert.ok(Math.abs(r0.auc - 7.5 / 9) < 1e-12); assert.deepEqual(r0.pts[0], [0, 0]); assert.deepEqual(r0.pts[r0.pts.length - 1], [1, 1]);
  const t = mk('escore;desfecho', [[4, 1], [5, 1], [6, 1], [1, 0], [2, 0], [5, 0]]);
  const r = bemFormado(R('gráfico da curva roc de escore para desfecho', t)); assert.ok(Math.abs(r.grafico.auc - 0.8333) < 1e-3); assert.equal(r.grafico.invertido, false);
  // Youden: ≥ 4 pega os 3 positivos e 1 dos 3 negativos (S = 1, E = 2/3, J = 0,667); ≥ 6 e ≥ 5 dão só J = 1/3
  assert.equal(r.grafico.corte.valor, 4); assert.equal(r.grafico.corte.sens, 1); assert.ok(Math.abs(r.grafico.corte.esp - 2 / 3) < 1e-12);
  const inv = bemFormado(R('gráfico da curva roc de escore para desfecho', mk('escore;desfecho', [[4, 0], [5, 0], [6, 0], [1, 1], [2, 1], [5, 1]]))); assert.equal(inv.grafico.invertido, true); assert.ok(inv.grafico.auc > 0.8); assert.equal(inv.grafico.corte.op, '≤');
  assert.match(R('curva roc de idade para valor', t6).texto, /desfecho com dois valores/); // sem desfecho citado, não adivinha uma coluna binária qualquer
  assert.match(R('curva roc de idade para sexo onde bairro = Caimbé', t6).texto, /ao menos 2/);
});

test('bala e tiras: desenham com os números certos', () => {
  const b = bemFormado(R('gráfico de bala de média de idade por bairro com meta 40', t6)).grafico; assert.equal(b.meta, 40); assert.deepEqual(b.cats.slice().sort(), ['Caimbé', 'Centro']);
  assert.ok(Math.abs(b.valores[b.cats.indexOf('Centro')] - 110 / 3) < 1e-9 && Math.abs(b.valores[b.cats.indexOf('Caimbé')] - 160 / 3) < 1e-9);
  assert.match(R('gráfico de bala de média de idade por bairro com meta 40', t6).texto, /1 de 2 categoria/);
  assert.match(R('gráfico de bala de média de idade por bairro', t6).texto, /informe a meta/);
  const s = bemFormado(R('strip plot de idade por sexo', t6)).grafico; assert.equal(s.grupos.length, 2); assert.equal(s.grupos.find((k) => k.rot === 'F').med, 30); assert.equal(s.grupos.find((k) => k.rot === 'M').med, 60);
  const f = bemFormado(R('strip plot de idade por sexo onde bairro = Centro', t6)); assert.equal(f.grafico.grupos.reduce((a, k) => a + k.n, 0), 3);
  assert.match(R('strip plot de idade onde idade > 500', t6).texto, /Nenhum registro/);
});

test('título personalizado vale para os gráficos novos e para os antigos', () => {
  const t = mk('x;y', [[1, 5], [2, 4], [3, 3], [4, 2], [5, 1]]);
  assert.equal(graficoSemTitulo('média com IC 95% de x com título "Minha análise"'), 'média com IC 95% de x');
  const pedido = 'gráfico de média com IC 95% de x com título "Resultado & teste"', r = graficoTituloPersonalizado(pedido, R(graficoSemTitulo(pedido), t));
  assert.equal(r.grafico.titulo, 'Resultado & teste'); assert.match(r.svg, /<title id="titulo">Resultado &amp; teste<\/title>/); assert.match(r.svg, /class="title"[^>]*>Resultado &amp; teste</); assert.match(r.texto, /“Resultado & teste”/);
  const velho = graficoTituloPersonalizado('funil de contagem por bairro título "Funil novo"', graficoExtraResponder('funil de contagem por bairro', mk('bairro;x', [['A', 1], ['A', 2], ['B', 3], ['B', 4], ['C', 5]]))); assert.equal(velho.grafico.titulo, 'Funil novo');
  assert.equal(graficoTituloPersonalizado('sem título aqui', r), r); assert.equal(graficoTituloPersonalizado('x título "a"', null), null);
});

test('colunas que identificam pessoas não viram eixo nem grupo', () => {
  const t = mk('nome;cpf;grupo;idade', [['Ana Souza', '111.222.333-44', 'A', 20], ['Bia Lima', '222.333.444-55', 'A', 30], ['Cris Dias', '333.444.555-66', 'B', 40], ['Davi Reis', '444.555.666-77', 'B', 50]]);
  const r = R('strip plot de idade por nome', t); assert.ok(r); assert.ok(!/Ana Souza|111\.222/.test(r.svg + r.texto));
});

test('o arquivo do navegador carrega e responde igual', () => {
  const ctx = { self: {}, module: { exports: {} }, console }; ctx.self = ctx; vm.createContext(ctx); vm.runInContext(juntar(), ctx);
  const P = ctx.Paulus || ctx.module.exports, r = P.grafico.novos('likert de q1 e q2', mk('q1;q2', [[1, 5], [2, 4], [3, 3], [4, 2], [5, 1]]));
  assert.ok(r && r.svg.startsWith('<svg')); assert.equal(typeof P.grafico.novosSvg, 'function'); assert.equal(typeof P.grafico.titulo, 'function');
});

// ---------------------------------------------------------------------------------------------------------------------------
// Bland-Altman, scree, coordenadas paralelas, mosaico, pequenos múltiplos, barras + linha e histograma com curva normal.
// Antes estes tipos só eram DETECTADOS (o pedido era reconhecido, mas nenhuma função desenhava): o teste de detecção passava.

const t5 = mk('medA;medB;idade', [[10, 9, 30], [12, 12, 41], [14, 15, 35], [16, 15, 52], [18, 20, 47], [20, 19, 39], [22, 24, 60], [24, 23, 33]]);
const gente = mk('bairro;sexo;idade;renda;valor', Array.from({ length: 60 }, (_, i) => [['Centro', 'Caimbé', 'Aparecida'][i % 3], ['F', 'M'][(i * 7 >> 1) % 2], 20 + (i * 7) % 50, 1000 + (i * 137) % 3000 + (i % 3) * 300, 10 + i * 2 + (i % 5)]));
const comData = mk('data;bairro;sexo;idade;renda;valor', Array.from({ length: 60 }, (_, i) => [String(1 + i % 28).padStart(2, '0') + '/0' + (1 + i % 6) + '/2026', ['Centro', 'Caimbé', 'Aparecida'][i % 3], ['F', 'M'][(i * 7 >> 1) % 2], 20 + (i * 7) % 50, 1000 + (i * 137) % 3000 + (i % 3) * 300, 10 + i * 2 + (i % 5)]));

test('todo tipo que o motor reconhece (bland, scree, paralelas, mosaico, múltiplos, combo, histograma+normal) também desenha', () => {
  const casos = [['bland-altman de medA e medB', 'bland'], ['scree plot de idade, renda e valor', 'scree'], ['coordenadas paralelas de idade, renda e valor', 'paralelas'],
    ['mosaico de bairro por sexo', 'mosaico'], ['pequenos múltiplos de contagem por mês e bairro', 'multiplos'], ['barras e linha de soma de valor e média de idade por mês', 'combo'],
    ['histograma de idade com curva normal', 'histnormal']];
  casos.forEach(([p, tipo]) => {
    const tab = tipo === 'bland' ? t5 : /mês/.test(p) ? comData : gente;
    const r = bemFormado(R(p, tab)); assert.equal(r.grafico.tipo, tipo, p); assert.ok(r.csv && r.csvNome, p + ' sem CSV');
  });
});

test('Bland-Altman: viés e limites de concordância batem com a conta feita à mão', () => {
  const r = bemFormado(R('bland-altman de medA e medB', t5)), g = r.grafico, d = [1, 0, -1, 1, -2, 1, -2, 1], m = d.reduce((a, b) => a + b) / d.length, sd = Math.sqrt(d.reduce((a, b) => a + (b - m) * (b - m), 0) / (d.length - 1));
  assert.ok(Math.abs(g.vies - m) < 1e-12); assert.ok(Math.abs(g.lo - (m - 1.96 * sd)) < 1e-9 && Math.abs(g.hi - (m + 1.96 * sd)) < 1e-9); assert.equal(g.n, 8);
  assert.match(r.svg, /limite superior/); assert.match(r.svg, /limite inferior/);
  assert.equal(R('bland-altman de medA', mk('medA;x', [['1', 'a'], ['2', 'b'], ['3', 'c']])).svg, undefined, 'uma coluna só não desenha');
});

test('scree plot: autovalores somam o número de variáveis e vêm em ordem decrescente', () => {
  const r = bemFormado(R('scree plot de idade, renda e valor', gente)), ev = r.grafico.ev;
  assert.equal(ev.length, 3); assert.ok(Math.abs(ev.reduce((a, b) => a + b) - 3) < 1e-8); assert.ok(ev[0] >= ev[1] && ev[1] >= ev[2]);
  assert.ok(Math.abs(r.grafico.acum[2] - 100) < 1e-6);
  const sem = mk('a;b', [[1, 2], [2, 3], [3, 5], [4, 4]]); assert.equal(R('scree plot', sem).svg, undefined, 'com 2 colunas numéricas não desenha');
});

test('coordenadas paralelas: um eixo por coluna, cor por grupo e linhas entre 0 e 1', () => {
  const r = bemFormado(R('coordenadas paralelas de idade, renda e valor por sexo', gente)), g = r.grafico;
  assert.equal(g.eixos.length, 3); assert.deepEqual(g.grupos, ['F', 'M']); assert.equal(g.grupoNome, 'sexo');
  g.linhas.forEach((l) => { assert.equal(l.v.length, 3); l.v.forEach((v) => assert.ok(v >= 0 && v <= 1)); });
  assert.ok(g.linhas.length <= 150);
});

test('mosaico: contagens, qui-quadrado e V de Cramér de uma tabela 2×2 conhecida', () => {
  const linhas = []; for (let i = 0; i < 20; i++) linhas.push(['Centro', 'F']); for (let i = 0; i < 10; i++) linhas.push(['Centro', 'M']); for (let i = 0; i < 10; i++) linhas.push(['Caimbé', 'F']); for (let i = 0; i < 20; i++) linhas.push(['Caimbé', 'M']);
  const r = bemFormado(R('mosaico de bairro por sexo', mk('bairro;sexo', linhas))), g = r.grafico;
  assert.equal(g.total, 60); assert.deepEqual(g.a.map((x) => x.rot), ['Caimbé', 'Centro']); assert.deepEqual(g.a.find((x) => x.rot === 'Centro').cel, [20, 10]);
  assert.match(r.texto, /qui-quadrado = 6,67/); assert.match(r.texto, /V de Cramér = 0,33/);
  const filtrado = R('mosaico de bairro por sexo onde sexo = F', mk('bairro;sexo', linhas)); assert.ok(filtrado.grafico.total === 30, 'o filtro vale para o mosaico');
});

test('pequenos múltiplos: um painel por grupo, mesma escala, totais certos', () => {
  const r = bemFormado(R('pequenos múltiplos de contagem por mês e bairro', t6)), g = r.grafico;
  assert.equal(g.paineis.length, 2); assert.equal(g.rotulos.length, 3); g.paineis.forEach((p) => assert.equal(p.valores.length, 3));
  assert.equal(g.paineis.reduce((a, p) => a + p.tot, 0), 6); assert.match(r.svg, /Caimbé/);
});

test('barras + linha: duas medidas por período, cada uma com o seu cálculo', () => {
  const r = bemFormado(R('barras e linha de soma de valor e média de idade por mês', t6)), g = r.grafico;
  assert.deepEqual(g.rotulos.length, 3); assert.deepEqual(g.barras.valores, [30, 70, 110]); assert.deepEqual(g.linha.valores, [40, 45, 50]);
  assert.match(r.svg, /esq\./); assert.match(r.svg, /dir\./);
  assert.match(R('barras e linha de soma de valor', t6).texto, /duas medidas/);
});

test('histograma com curva normal: frequências somam n e a curva usa a média e o desvio dos dados', () => {
  const r = bemFormado(R('histograma de idade com curva normal', gente)), g = r.grafico;
  assert.equal(g.bins.reduce((a, b) => a + b.n, 0), 60); assert.ok(g.curva.length > 40 && g.curva.every((c) => c[1] > 0));
  assert.ok(Math.abs(g.mu - r.grafico.mu) < 1e-12 && g.dp > 0); assert.match(r.svg, /Curva normal/);
  assert.equal(R('histograma de idade com curva normal', mk('idade;x', [[1, 'a'], [2, 'b']])).svg, undefined, 'poucos valores não desenha');
});
