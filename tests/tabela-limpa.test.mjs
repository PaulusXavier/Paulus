// Leitura de tabelas reais para a aba Gráficos: R$, %, negativos, totais, linhas vazias, células mescladas, título, data+hora.
import test from 'node:test';
import assert from 'node:assert/strict';
import { tabelaLimpar } from '../shared/tabela-limpa.mjs';
import { psiLerTabela } from '../shared/psicometria.mjs';
import { graficoDesenhar } from '../shared/grafico-cadeia.mjs';
import { graficoMenuResponder } from '../shared/grafico-menu.mjs';

const ler = (t) => { const l = tabelaLimpar(t); return { l, r: psiLerTabela(l.texto, { leve: true }) }; };
const col = (r, nome) => r.colunas.find((c) => c.nome === nome);

test('R$ e % viram número (antes a coluna virava categoria e a soma não saía)', () => {
  const { l, r } = ler('bairro;valor;pct\nCentro;R$ 1.234,56;12,5%\nCaimbé;R$ 800,00;8%\nBuritis;R$ 2.000,10;30%\nCentro;R$ 100,00;5%\n');
  assert.equal(col(r, 'valor').tipo, 'num');
  assert.deepEqual(col(r, 'valor').valores, [1234.56, 800, 2000.1, 100]);
  assert.deepEqual(col(r, 'pct').valores, [12.5, 8, 30, 5]);
  assert.deepEqual(l.numeros, ['valor (R$)', 'pct (%)']);
});
test('soma por categoria funciona com valores em R$', () => {
  const g = graficoDesenhar('gráfico de barras de soma de valor por bairro', 'bairro;valor\nCentro;R$ 1.000,50\nCaimbé;R$ 800,00\nBuritis;R$ 2.000,10\nCentro;R$ 100,00\n'.replace(/^/, '') );
  const l = tabelaLimpar('bairro;valor\nCentro;R$ 1.000,50\nCaimbé;R$ 800,00\nBuritis;R$ 2.000,10\nCentro;R$ 100,00\n');
  const g2 = graficoDesenhar('gráfico de barras de soma de valor por bairro', l.texto);
  assert.ok(g2 && g2.svg);
  assert.deepEqual(g2.grafico.labels, ['Buritis', 'Centro', 'Caimbé']);
  assert.deepEqual(g2.grafico.values, [2000.1, 1100.5, 800]);
  void g;
});
test('formato americano, negativo entre parênteses e milhar com espaço', () => {
  assert.deepEqual(col(ler('cat,valor\nA,"1,234.50"\nB,"2,000.00"\nC,"300.25"\nA,"10.00"\n').r, 'valor').valores, [1234.5, 2000, 300.25, 10]);
  assert.deepEqual(col(ler('cat;saldo\nA;(100,00)\nB;200,00\nC;-50,00\nA;10\n').r, 'saldo').valores, [-100, 200, -50, 10]);
  assert.deepEqual(col(ler('cat;valor\nA;1 234,50\nB;2 000,00\nC;300,25\nA;10,00\n').r, 'valor').valores, [1234.5, 2000, 300.25, 10]);
});
test('coluna que a leitura padrão já entende fica intacta', () => {
  const t = 'a;b;c\nx;1,5;2\ny;2,5;3\nz;3,5;4\n';
  assert.equal(tabelaLimpar(t).mudou, false);
  assert.equal(tabelaLimpar('a;b\nx;1.234\ny;2.500\nz;3.100\n').mudou, false);
});
test('telefone, CEP, CPF e datas não viram número', () => {
  const t = 'nome;tel;cep;data;qtd\nA;(95) 99999-1111;69301-000;01/02/2024;1\nB;(95) 98888-2222;69301-010;02/02/2024;2\nC;(95) 97777-3333;69305-120;03/02/2024;3\n';
  const l = tabelaLimpar(t);
  assert.deepEqual(l.numeros, []);
});
test('linha de Total com a largura da tabela sai (senão dobra todas as somas)', () => {
  const { l, r } = ler('bairro;qtd;valor\nCentro;10;100\nCaimbé;20;200\nBuritis;30;300\nTotal;60;600\n');
  assert.equal(r.n, 3); assert.equal(l.totaisRemovidos, 1);
  assert.ok(!col(r, 'bairro').valores.includes('Total'));
});
test('Subtotal no meio e "Total geral" saem; categoria parecida fica', () => {
  const { r } = ler('grupo;qtd;valor\nA;10;100\nSubtotal;10;100\nB;20;200\nTotalmente;5;50\nTotal geral;35;350\n');
  assert.deepEqual(col(r, 'grupo').valores, ['A', 'B', 'Totalmente']);
});
test('linhas e colunas só com separadores (;;;;) saem', () => {
  const { l, r } = ler('bairro;qtd;valor;;\nCentro;10;100;;\nCaimbé;20;200;;\n;;;;\nBuritis;30;300;;\n;;;;\n');
  assert.equal(r.n, 3); assert.equal(r.colunas.length, 3);
  assert.equal(l.colunasVaziasRemovidas, 2); assert.ok(l.vaziasRemovidas >= 2);
});
test('células mescladas: o grupo é repetido nas linhas de baixo', () => {
  const { l, r } = ler('bairro;sexo;qtd\nCentro;F;10\n;M;12\nCaimbé;F;20\n;M;22\nBuritis;F;5\n;M;6\n');
  assert.deepEqual(col(r, 'bairro').valores, ['Centro', 'Centro', 'Caimbé', 'Caimbé', 'Buritis', 'Buritis']);
  assert.deepEqual(l.preenchidas, ['bairro']);
});
test('coluna opcional com lacunas (observação) NÃO é preenchida', () => {
  const { l, r } = ler('bairro;obs;qtd\nCentro;ok;10\nCaimbé;;12\nBuritis;;20\nCentro;revisar;5\n');
  assert.deepEqual(l.preenchidas, []); assert.equal(col(r, 'obs').valores.filter((v) => v === null).length, 2);
});
test('título com colunas em branco e "Fonte:" no fim com a largura da tabela', () => {
  const { l, r } = ler('Relatório mensal;;;\nGerado em 01/12/2026;;;\nbairro;qtd;valor;sexo\nCentro;10;100;F\nCaimbé;20;200;M\nBuritis;30;300;F\nFonte: SMS;;;\n');
  assert.deepEqual(r.colunas.map((c) => c.nome), ['bairro', 'qtd', 'valor', 'sexo']);
  assert.equal(r.n, 3); assert.equal(l.acimaRemovidas, 2); assert.equal(l.abaixoRemovidas, 1);
});
test('data com hora vira só a data; serial do Excel com fração de dia também', () => {
  const a = ler('data;qtd;x\n05/01/2024 10:30;1;a\n06/01/2024 11:00;2;b\n07/01/2024 12:00;3;a\n');
  assert.deepEqual(col(a.r, 'data').valores, ['05/01/2024', '06/01/2024', '07/01/2024']); assert.deepEqual(a.l.datasHora, ['data']);
  const b = ler('data;qtd;x\n45672.5;1;a\n45673.25;2;b\n45674;3;a\n');
  assert.deepEqual(col(b.r, 'data').valores, ['15/01/2025', '16/01/2025', '17/01/2025']);
  const c = ler('quando;qtd;x\n2024-01-05T10:30:00;1;a\n2024-01-06 11:00;2;b\n2024-01-07;3;a\n');
  assert.deepEqual(col(c.r, 'quando').valores, ['2024-01-05', '2024-01-06', '2024-01-07']);
});
test('célula com quebra de linha entre aspas não derruba a linha', () => {
  const { r } = ler('nome;obs;qtd\nA;"linha 1\nlinha 2";1\nB;x;2\nC;y;3\nD;z;4\n');
  assert.equal(r.n, 4); assert.deepEqual(col(r, 'qtd').valores, [1, 2, 3, 4]);
});
test('linha curta (última célula em branco cortada) é completada, não perdida', () => {
  const { l, r } = ler('a;b;c\n1;2;3\n4;5\n7;8;9\n10;11;12\n');
  assert.equal(r.n, 4); assert.equal(l.completadas, 1);
});
test('cabeçalhos repetidos ganham (2)', () => {
  const { l, r } = ler('x;x;y\nA;1;2\nB;3;4\nC;5;6\n');
  assert.deepEqual(r.colunas.map((c) => c.nome), ['x', 'x (2)', 'y']); assert.deepEqual(l.renomeadas, ['x']);
});
test('vírgula decimal convive com R$ sem misturar estilos', () => {
  const { r } = ler('g;a;v\nx;1,5;R$ 1.000,25\ny;2,5;R$ 2.000,50\nz;3,5;R$ 3,00\n');
  assert.deepEqual(col(r, 'a').valores, [1.5, 2.5, 3.5]); assert.deepEqual(col(r, 'v').valores, [1000.25, 2000.5, 3]);
});
test('tabela limpa fica igual (mudou=false) e é idempotente', () => {
  const t = 'bairro;qtd;valor\nCentro;10;100\nCaimbé;20;200\nBuritis;30;300\n';
  assert.equal(tabelaLimpar(t).mudou, false);
  const sujo = 'Título;;\nbairro;qtd;valor\nCentro;10;R$ 1.000,00\nCaimbé;20;R$ 200,00\nBuritis;30;R$ 300,00\nTotal;60;R$ 1.500,00\n';
  const um = tabelaLimpar(sujo); assert.equal(tabelaLimpar(um.texto).mudou, false);
});
test('prosa com vírgulas não vira tabela', () => {
  const t = 'Olá, tudo bem\nSim, e você\nTambém, obrigado\nAté logo, amigo\n';
  assert.equal(tabelaLimpar(t).mudou, false);
});
test('menu de gráficos avisa o que foi arrumado', () => {
  const t = 'Relatório;;;\nbairro;valor;sexo;data\nCentro;R$ 1.000,00;F;05/01/2024 10:30\nCaimbé;R$ 200,00;M;06/01/2024 11:00\nBuritis;R$ 300,00;F;07/01/2024 12:00\nCentro;R$ 50,00;M;08/01/2024 09:00\nCaimbé;R$ 70,00;F;09/01/2024 09:00\nTotal;R$ 1.620,00;;\n';
  const m = graficoMenuResponder('gráficos', t, (p, tx) => graficoDesenhar(p, tx));
  assert.ok(m && m.menu);
  assert.match(m.texto, /li como número valor \(R\$\)/);
  assert.match(m.texto, /1 linha\(s\) de total/);
  assert.match(m.texto, /só a data/);
});
