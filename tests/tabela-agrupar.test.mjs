import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { agruparEhPedido, agruparResponder } from '../shared/tabela-agrupar.mjs';
import { juntar } from '../scripts/build.mjs';

// 8 registros; um sem valor (Mecejana, 28/03). Tudo conferido à mão.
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

// linhas da tabela exportável: { rótulo: [demais células] }
const mapa = (r) => Object.fromEntries(r.tabela.linhas.map((l) => [String(l[0]), l.slice(1).map(String)]));

test('detecta pedidos de agrupamento e não captura perguntas comuns, estatística nem gráficos', () => {
  assert.equal(agruparEhPedido('contagem por bairro'), true);
  assert.equal(agruparEhPedido('média de valor por sexo'), true);
  assert.equal(agruparEhPedido('o que é média?'), false);
  assert.equal(agruparEhPedido('teste t de valor por sexo'), false);
  assert.equal(agruparEhPedido('gráfico de barras de contagem por bairro'), false);
  assert.equal(agruparEhPedido('qual a capital do Brasil'), false);
});

test('sem tabela anexada ou fora do assunto, devolve null (não rouba a pergunta)', () => {
  assert.equal(agruparResponder('contagem por bairro', ''), null);
  assert.equal(agruparResponder('contagem por bairro', undefined), null);
  assert.equal(agruparResponder('o que é média?', csv), null);
  assert.equal(agruparResponder('quantos em Centro', csv), null);
  assert.equal(agruparResponder('teste t de valor por sexo', csv), null);
  assert.equal(agruparResponder('gráfico de barras por bairro', csv), null);
});

test('contagem por bairro: ordem por valor, desempate alfabético e total', () => {
  const r = agruparResponder('contagem por bairro', csv);
  assert.equal(r.tipo, 'tabela');
  assert.equal(r.sensivel, true);
  assert.deepEqual(r.tabela.linhas.map((l) => [l[0], Number(l[1])]), [['Centro', 4], ['Caimbé', 2], ['Mecejana', 2], ['Total', 8]]);
  assert.match(r.texto, /8 de 8 registros usados/);
  assert.match(r.texto, /não consumiu cota/);
});

test('soma e média ignoram valor ausente e informam o n de cada grupo', () => {
  const s = agruparResponder('soma de valor por bairro', csv), m = mapa(s);
  assert.deepEqual(m.Centro, ['500,5', '4']);
  assert.deepEqual(m.Caimbé, ['125', '2']);
  assert.deepEqual(m.Mecejana, ['30', '1']);
  assert.deepEqual(m.Total, ['655,5', '7']);
  assert.match(s.texto, /7 de 8 registros usados \(o resto ficou de fora/);
  assert.match(s.texto, /\| Centro \| 500,50 \| 4 \|/);
  const md = agruparResponder('média de valor por bairro', csv);
  assert.match(md.texto, /\| Centro \| 125,13 \| 4 \|/);
});

test('sem a função, usa média e avisa; sem coluna numérica, pede uma', () => {
  const r = agruparResponder('valor por sexo', csv);
  assert.match(r.texto, /Média de valor por sexo/);
  assert.match(r.texto, /usei a média/);
  const e = agruparResponder('média por bairro', csv);
  assert.match(e.texto, /indique uma coluna numérica/);
});

test('datas: por mês, por dia da semana e por trimestre, com períodos vazios preenchidos', () => {
  const mes = agruparResponder('atendimentos por mês', csv), mm = mapa(mes);
  assert.deepEqual([mm['jan/2026'], mm['fev/2026'], mm['mar/2026']].map((x) => Number(x[0])), [2, 1, 5]);
  const ds = agruparResponder('atendimentos por dia da semana', csv).texto;
  assert.match(ds, /\| segunda \| 2 \|/);
  assert.match(ds, /\| quinta \| 0 \|/);
  assert.match(ds, /\| domingo \| 1 \|/);
  const tri = agruparResponder('contagem por trimestre', csv);
  assert.deepEqual(tri.tabela.linhas.map((l) => [l[0], Number(l[1])]), [['1º tri/2026', 8], ['Total', 8]]);
});

test('filtros: operador numérico, entre, igualdade de categoria, mês e data', () => {
  const a = agruparResponder('contagem por bairro onde idade >= 60', csv);
  assert.match(a.texto, /Filtro: idade >= 60/);
  assert.match(a.texto, /3 de 8 registros usados/);
  const b = agruparResponder('contagem por bairro onde idade entre 20 e 40 e sexo = F', csv);
  assert.deepEqual(b.tabela.linhas.map((l) => [l[0], Number(l[1])]), [['Centro', 2], ['Total', 2]]);
  assert.match(b.texto, /Filtro: idade entre 20 e 40 e sexo = F/);
  const c = agruparResponder('contagem por bairro em março de 2026', csv);
  assert.equal(Number(mapa(c).Total[0]), 5);
  assert.match(c.texto, /data em março de 2026/);
  const d = agruparResponder('contagem por sexo onde data >= 01/03/2026', csv);
  assert.equal(Number(mapa(d).Total[0]), 5);
});

test('filtro impossível vira mensagem clara, e filtro sem resultado diz que não há registros', () => {
  const e = agruparResponder('soma de valor por bairro onde bairro > 5', csv);
  assert.match(e.texto, /só serve para coluna numérica ou de data/);
  const v = agruparResponder('contagem por bairro onde idade > 200', csv);
  assert.match(v.texto, /Nenhum registro atende/);
  assert.match(v.texto, /0 de 8 registros usados/);
});

test('tabela cruzada com percentual da linha, da coluna e do total', () => {
  const r = agruparResponder('tabela cruzada de bairro por sexo', csv);
  assert.match(r.texto, /\| bairro \\ sexo \| F \| M \| Total \|/);
  assert.match(r.texto, /\| Centro \| 2 \| 2 \| 4 \|/);
  assert.match(r.texto, /\| \*\*Total\*\* \| 4 \| 4 \| 8 \|/);
  assert.doesNotMatch(r.texto, /%/);
  const lin = agruparResponder('tabela cruzada de bairro por sexo com percentual da linha', csv);
  assert.match(lin.texto, /Percentual sobre o total de cada linha/);
  assert.match(lin.texto, /\| Caimbé \| 1 \(50,0%\) \| 1 \(50,0%\) \| 2 \|/);
  const col = agruparResponder('tabela cruzada de bairro por sexo com percentual da coluna', csv);
  assert.match(col.texto, /\| Centro \| 2 \(50,0%\) \| 2 \(50,0%\) \| 4 \|/);
  const tot = agruparResponder('contagem de bairro por sexo com percentual do total', csv);
  assert.match(tot.texto, /\| Centro \| 2 \(25,0%\) \| 2 \(25,0%\) \| 4 \|/);
  const media = agruparResponder('média de valor por bairro e sexo', csv);
  assert.match(media.texto, /\| Centro \| 110,25 \| 140,00 \| 125,13 \|/);
});

test('faixas numéricas: de N, quantidade e etárias', () => {
  const f = agruparResponder('agrupar idade em faixas de 20', csv);
  assert.deepEqual(f.tabela.linhas.map((l) => [l[0], Number(l[1])]), [['0–19', 2], ['20–39', 2], ['40–59', 1], ['60–79', 2], ['80–99', 1], ['Total', 8]]);
  const e = agruparResponder('contagem por faixa etária', csv);
  assert.deepEqual(e.tabela.linhas.map((l) => [l[0], Number(l[1])]), [['0–5', 1], ['6–11', 1], ['12–17', 0], ['18–29', 1], ['30–59', 2], ['60+', 3], ['Total', 8]]);
  assert.match(e.texto, /Faixas etárias usadas/);
});

test('top N, menores, ordem alfabética e percentual simples', () => {
  const t = agruparResponder('top 1 bairro', csv);
  assert.deepEqual(t.tabela.linhas.map((l) => String(l[0])), ['Centro', 'Total']);
  assert.match(t.texto, /Total \(exibidos\)/);
  assert.match(t.texto, /Mostrando os 1 primeiros \(2 grupo\(s\) ficaram de fora\)/);
  const m = agruparResponder('2 menores bairros por contagem', csv);
  assert.deepEqual(m.tabela.linhas.slice(0, 2).map((l) => l[0]), ['Caimbé', 'Mecejana']);
  const a = agruparResponder('contagem por bairro em ordem alfabética', csv);
  assert.deepEqual(a.tabela.linhas.map((l) => l[0]), ['Caimbé', 'Centro', 'Mecejana', 'Total']);
  const p = agruparResponder('contagem por bairro com percentual', csv);
  assert.match(p.texto, /\| Centro \| 4 \| 50,0% \|/);
  assert.match(p.texto, /\| \*\*Total\*\* \| 8 \| 100,0% \|/);
});

test('resumo: n, média, DP, mínimo, mediana e máximo (conferido com pandas)', () => {
  const r = agruparResponder('resumo de valor por sexo', csv);
  // F: 100,5 / 50 / 120 / 30 (média 75,125; DP 42,13); M: 200 / 75 / 80 (média 118,33; DP 70,77). Grupos em ordem de média.
  assert.match(r.texto, /\| F \| 4 \| 75,13 \| 42,13 \| 30 \| 75,25 \| 120 \|/);
  assert.match(r.texto, /\| M \| 3 \| 118,33 \| 70,77 \| 75 \| 80,00 \| 200 \|/);
  assert.match(r.texto, /\| \*\*Total\*\* \| 7 \| 93,64 \| 55,59 \| 30 \| 80,00 \| 200 \|/);
  const g = agruparResponder('resumo de valor', csv);
  assert.match(g.texto, /\| valor \| 7 \|/);
});

test('mais de uma coluna de valor e duas colunas de agrupamento', () => {
  const r = agruparResponder('mediana de valor e idade por bairro', csv);
  assert.match(r.texto, /Mediana de valor \| Mediana de idade/);
  assert.match(r.texto, /\| Centro \| 110,25 \| 36,50 \| 4 \|/);
});

test('CSV exportável: BOM, separador ponto e vírgula, decimal com vírgula e nome do arquivo', () => {
  const r = agruparResponder('soma de valor por bairro', csv);
  assert.equal(r.csv.charCodeAt(0), 0xfeff);
  const linhas = r.csv.slice(1).trim().split('\r\n');
  assert.equal(linhas[0], 'bairro;Soma de valor;n');
  assert.equal(linhas[1], 'Centro;500,5;4');
  assert.equal(linhas[linhas.length - 1], 'Total;655,5;7');
  assert.match(r.csvNome, /^tabela-soma-de-valor-por-bairro\.csv$/);
});

test('coluna que identifica pessoa não entra no agrupamento', () => {
  const t = 'nome;bairro;valor\nMaria Souza;Centro;10\nJoão Lima;Centro;20\nAna Paz;Caimbé;30';
  const r = agruparResponder('contagem por nome', t);
  assert.doesNotMatch(r.texto, /Maria|João|Ana/);
  const ok = agruparResponder('soma de valor por bairro', t);
  assert.doesNotMatch(ok.texto, /Maria|João|Ana/);
  assert.match(ok.texto, /\| Centro \| 30 \| 2 \|/);
});

test('texto sem coluna reconhecida mostra ajuda com as colunas da tabela', () => {
  const r = agruparResponder('agrupar', csv);
  assert.match(r.texto, /Não entendi por qual coluna agrupar/);
  assert.match(r.texto, /bairro, sexo/);
  assert.match(r.texto, /idade, valor/);
});

test('pergunta com anexo responde no cliente sem fetch, sem histórico de IA, e deixa a consulta pontual para a consulta', async () => {
  let chamadas = 0;
  const sandbox = { self: {}, fetch: async () => { chamadas++; throw new Error('não deve haver rede'); }, TextDecoder, AbortController, setTimeout, clearTimeout, navigator: { onLine: true } };
  vm.runInNewContext(juntar(), sandbox);
  const P = sandbox.self.Paulus;
  const r = await P.perguntar('contagem por bairro', { documento: { nome: 'dados.csv', texto: csv } });
  assert.equal(r.tipo, 'tabela');
  assert.equal(r.sensivel, true);
  assert.equal(r.pergunta, '');
  assert.ok(r.csv.length > 10);
  const q = await P.perguntar('quantos em Centro', { documento: { nome: 'dados.csv', texto: csv } });
  assert.equal(q.tipo, 'consulta');
  assert.equal(chamadas, 0);
  assert.equal(typeof P.tabela.agrupar, 'function');
});
