// v0.52.0: "ocultar grupos com menos de N casos" (tabelas e gráficos) e CSV em todos os tipos de gráfico.
import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { agruparMinimo, agruparResponder } from '../shared/tabela-agrupar.mjs';
import { graficoDesenhar } from '../shared/grafico-cadeia.mjs';
import { juntar } from '../scripts/build.mjs';

// Tabela com grupos pequenos de propósito: Pricumã tem 3 casos; Caimbé × M tem 2 (e a palavra "raroX" aparece só neles).
const linhas = ['data;bairro;sexo;idade;valor;motivo;etapa'];
let c = 0;
const add = (b, s, k, mot) => { for (let i = 0; i < k; i++) { c++; linhas.push([`${String(1 + c % 27).padStart(2, '0')}/${String(1 + c % 9).padStart(2, '0')}/2026`, b, s, 20 + (c * 7) % 50, 100 + (c * 37) % 800, mot || ['fome', 'moradia', 'renda'][c % 3], ['A', 'B', 'C'][c % 3]].join(';')); } };
add('Centro', 'F', 12); add('Centro', 'M', 9); add('Caimbé', 'F', 8); add('Caimbé', 'M', 2, 'raroX'); add('Pricumã', 'F', 3, 'raroY'); add('Liberdade', 'M', 7); add('Liberdade', 'F', 6);
const TAB = linhas.join('\n'), P = ' ocultando grupos com menos de 5 casos';
const vaza = (r) => /Pricum|raroX|raroY/.test(JSON.stringify(r.grafico || {}) + r.texto + (r.svg || '') + (r.csv || ''));

test('lê o pedido de proteção em várias formas e não confunde com filtro', () => {
  assert.equal(agruparMinimo('contagem por bairro ocultando grupos com menos de 5 casos'), 5);
  assert.equal(agruparMinimo('sem grupos com menos de 8'), 8);
  assert.equal(agruparMinimo('mínimo de 4 casos'), 4);
  assert.equal(agruparMinimo('ocultar grupos pequenos'), 5);
  assert.equal(agruparMinimo('ocultando grupos com menos de 500 casos'), 50, 'limite de 50');
  assert.equal(agruparMinimo('contagem por bairro onde idade menor que 5'), 0, 'filtro comum não é proteção');
  assert.equal(agruparMinimo('contagem por bairro'), 0);
});

test('tabela de uma coluna: o grupo pequeno some e o total só conta o que aparece', () => {
  const t = agruparResponder('contagem por bairro' + P, TAB).texto;
  assert.ok(!/Pricum/.test(t)); assert.match(t, /Centro \| 21/); assert.match(t, /Total \(exibidos\)\*\* \| 44/);
  assert.match(t, /1 grupo\(s\) com menos de 5 casos ficaram de fora/);
  assert.ok(!/47 de 47/.test(t), 'não entrega o total da base ao lado do total exibido');
  assert.match(agruparResponder('contagem por bairro', TAB).texto, /Pricumã \| 3/, 'sem o pedido, nada muda');
});

test('tabela cruzada: célula vira "<5", linha pequena sai, totais e percentuais que permitiriam deduzir ficam ocultos', () => {
  const r = agruparResponder('tabela cruzada de bairro por sexo com percentual da linha' + P, TAB);
  assert.match(r.texto, /Caimbé \| 8 \| <5 \| – \|/); assert.ok(!/Pricum/.test(r.texto));
  assert.match(r.texto, /Centro \| 12 \(57,1%\) \| 9 \(42,9%\) \| 21/); // linha sem célula pequena mantém o percentual
  assert.ok(!/Caimbé \| 8 \(/.test(r.texto), 'linha com célula pequena não mostra percentual');
  assert.match(r.csv, /Caimbé;8;<5;\r\n/); assert.match(r.csv, /Total;26;;\r\n/);
  const col = agruparResponder('tabela cruzada de bairro por sexo com percentual da coluna' + P, TAB).texto;
  assert.match(col, /Centro \| 12 \(46,2%\) \| 9 \| 21/, 'coluna M tem célula pequena: sem percentual nela');
});

test('média e resumo por grupo também escondem o grupo pequeno; tudo pequeno vira aviso', () => {
  assert.ok(!/Pricum/.test(agruparResponder('média de idade por bairro' + P, TAB).texto));
  assert.ok(!/Pricum/.test(agruparResponder('resumo de idade por bairro' + P, TAB).texto));
  assert.match(agruparResponder('contagem por bairro ocultando grupos com menos de 50 casos', TAB).texto, /não deixou mostrar nenhum/);
});

test('períodos pequenos não viram zero no meio da série', () => {
  const t = agruparResponder('contagem por mês ocultando grupos com menos de 20 casos', TAB);
  assert.ok(!/\| 0 \|/.test(t.texto), t.texto);
});

test('todo gráfico que diz aplicar a proteção esconde o grupo pequeno no desenho, no texto e no CSV', () => {
  ['gráfico de barras de contagem de bairro', 'gráfico de pizza de bairro', 'pareto de bairro', 'mapa de calor de bairro por sexo', 'boxplot de idade por bairro', 'treemap de contagem por bairro',
    'colunas empilhadas de bairro por sexo', 'waffle de bairro', 'funil de contagem por etapa', 'rosa polar de bairro', 'pirulito de bairro', 'cascata de soma de valor por bairro',
    'radar de média de idade por bairro', 'pirâmide de idade por sexo em faixas de 10', 'violino de idade por bairro', 'densidade de idade por bairro', 'distribuição acumulada de idade por bairro',
    'qq plot de idade por bairro', 'strip plot de idade por bairro', 'barras de erro de idade por bairro', 'sankey de bairro para motivo', 'nuvem de palavras de motivo',
    'gráfico de linhas de contagem por mês', 'previsão de contagem por mês', 'barras divergentes de média de idade por bairro', 'bump de contagem por mês e bairro',
    'média móvel de contagem por mês', 'gráfico de bala de média de idade por bairro com meta 30', 'pequenos múltiplos de contagem por mês e bairro', 'bolhas de bairro por sexo'].forEach((p) => {
    const r = graficoDesenhar(p + P, TAB);
    assert.ok(r && r.svg, p + ' desenhou'); assert.ok(r.grafico.protegido, p + ' vem marcado como protegido'); assert.ok(!vaza(r), p + ' vazou o grupo pequeno');
  });
});

test('sem o pedido de proteção, os mesmos gráficos mostram os grupos (a proteção não muda o padrão)', () => {
  assert.match(graficoDesenhar('gráfico de barras de contagem de bairro', TAB).svg, /Pricum/);
  assert.match(graficoDesenhar('violino de idade por bairro', TAB).svg, /Pricum/);
});

test('gráficos de categoria no tempo também escondem o grupo pequeno (tabela maior)', () => {
  const l2 = ['data;bairro;sexo;idade;valor;motivo;etapa'];
  [['Centro', 'F', 60], ['Centro', 'M', 45], ['Caimbé', 'F', 40], ['Caimbé', 'M', 30], ['Pricumã', 'F', 3], ['Liberdade', 'M', 35], ['Liberdade', 'F', 30]].forEach(([b, sx, k]) => { for (let i = 0; i < k; i++) { c++; l2.push([`${String(1 + c % 27).padStart(2, '0')}/${String(1 + c % 9).padStart(2, '0')}/2026`, b, sx, 20 + (c * 7) % 50, 100 + (c * 37) % 800, 'fome', 'A'].join(';')); } });
  ['área empilhada de contagem por trimestre e bairro', 'bump de contagem por trimestre e bairro', 'gráfico de linhas de contagem por trimestre e bairro'].forEach((p) => {
    const r = graficoDesenhar(p + P, l2.join('\n'));
    assert.ok(r && r.svg, p + ' desenhou'); assert.ok(r.grafico.protegido, p); assert.ok(!vaza(r), p + ' vazou');
  });
});

test('tipo que ainda não aplica a proteção é recusado, não desenhado em silêncio', () => {
  ['histograma de idade', 'dispersão de idade e valor com tendência', 'calendário de atendimentos', 'medidor da média de idade com meta 50', 'gráfico de controle de contagem por mês', 'matriz de correlação', 'mosaico de bairro por sexo'].forEach((p) => {
    const r = graficoDesenhar(p + P, TAB);
    assert.ok(r && !r.svg, p + ' não deveria desenhar'); assert.match(r.texto, /ainda não aplica essa proteção|não deixou|precis|Diga/i, p);
  });
  assert.match(graficoDesenhar('dispersão de idade e valor' + P, TAB).texto, /ainda não aplica essa proteção/);
});

test('todos os tipos do painel entregam CSV', () => {
  const l = ['data;bairro;sexo;idade;valor;faltas;motivo;etapa;inicio;fim'];
  const bs = ['Centro', 'Caimbé', 'Pricumã', 'Liberdade', 'São Vicente'];
  for (let i = 0; i < 120; i++) { const d = 1 + (i * 7) % 28, m = 1 + (i % 11), dd = String(d).padStart(2, '0') + '/' + String(m).padStart(2, '0') + '/2026'; l.push([dd, bs[i % 5], ['F', 'M'][(i * 3) % 2], 18 + (i * 13) % 60, 100 + (i * 37) % 900, (i * 5) % 9, ['fome moradia', 'violência doméstica', 'desemprego renda', 'saúde idoso', 'criança escola'][(i * 7) % 5], ['A', 'B', 'C'][i % 3], dd, String(Math.min(28, d + 5)).padStart(2, '0') + '/' + String(m).padStart(2, '0') + '/2026'].join(';')); }
  const tab = l.join('\n');
  ['nuvem de palavras de motivo', 'sankey de bairro para etapa', 'densidade de idade por sexo', 'distribuição acumulada de valor', 'qq plot de idade', 'boxplot de idade por sexo', 'violino de valor por sexo',
    'matriz de dispersão de idade, valor e faltas', 'matriz de correlação', 'gráfico de controle de contagem por mês', 'calendário de atendimentos', 'medidor da média de idade com meta 50'].forEach((p) => {
    const r = graficoDesenhar(p, tab);
    assert.ok(r && r.svg, p); assert.ok(r.csv && r.csv.includes('\r\n') && r.csvNome && /\.csv$/.test(r.csvNome), p + ' sem CSV'); assert.ok(!/NaN|undefined|Infinity/.test(r.csv), p + ' CSV com NaN');
  });
  assert.match(graficoDesenhar('nuvem de palavras de motivo', tab).csv, /^Palavra;Ocorrências\r\n/);
  assert.match(graficoDesenhar('boxplot de idade por sexo', tab).csv, /^Grupo;n;Mín\. \(bigode\);Q1;Mediana;Q3;Máx\. \(bigode\);Média;Valores atípicos\r\n/);
  assert.match(graficoDesenhar('matriz de correlação', tab).csv, /^Coluna;idade;valor;faltas\r\nidade;1;/);
  assert.match(graficoDesenhar('medidor da média de idade com meta 50', tab).csv, /% da meta/);
});

test('o arquivo do navegador aplica a proteção e gera CSV igual', () => {
  const ctx = { self: {}, module: { exports: {} }, console }; ctx.self = ctx; vm.createContext(ctx); vm.runInContext(juntar(), ctx);
  const Pa = ctx.Paulus || ctx.module.exports;
  const a = Pa.grafico.desenhar('gráfico de barras de contagem de bairro' + P, TAB);
  assert.ok(a.svg && a.grafico.protegido && !/Pricum/.test(a.svg) && a.csv);
  const b = Pa.grafico.desenhar('dispersão de idade e valor' + P, TAB);
  assert.ok(!b.svg); assert.match(b.texto, /ainda não aplica/);
  assert.ok(Pa.grafico.desenhar('boxplot de idade por bairro', TAB).csv);
});
