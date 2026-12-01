import test from 'node:test';
import assert from 'node:assert/strict';
import { tabelaLimpar } from '../shared/tabela-limpa.mjs';
import { graficoMenuEhPedido, graficoMenuResponder } from '../shared/grafico-menu.mjs';
import { graficoResponder } from '../shared/grafico.mjs';
import { graficoMaisResponder } from '../shared/grafico-mais.mjs';
import { graficoExtraResponder } from '../shared/grafico-extra.mjs';
import { graficoNovosResponder, graficoSemTitulo, graficoTituloPersonalizado } from '../shared/grafico-novos.mjs';
import { juntar } from '../scripts/build.mjs';

// Saída típica do leitor de XLSX: 2 linhas de título, cabeçalho, dados com data em número de série do Excel e linha TOTAL no fim.
const nomes = ['Ana', 'Bruno', 'Camila', 'Daniel', 'Eduarda', 'Fábio', 'Gabi', 'Hugo', 'Ines', 'João'];
const deps = ['Tecnologia', 'Vendas', 'RH', 'Financeiro'];
const linhas = nomes.map((n, i) => [i + 1, n + ' Silva', n + '@x.com', deps[i % 4], i % 3 === 0 ? 'Inativo' : 'Ativo', 45672 + i * 40, 25 + i * 2, 3000 + i * 500].join('\t'));
const planilha = ['Base de Teste', 'Tabela fictícia', 'ID\tNome Completo\tE-mail\tDepartamento\tStatus\tData de Cadastro\tIdade\tSalário (R$)', ...linhas, 'TOTAL'].join('\n');

const cadeia = (tab) => (p) => { const tg = graficoSemTitulo(p); return graficoTituloPersonalizado(p, graficoNovosResponder(tg, tab) || graficoExtraResponder(tg, tab) || graficoMaisResponder(tg, tab) || graficoResponder(tg, tab)); };

test('sem a limpeza, planilha com título acima do cabeçalho não gera gráfico (motivo da limpeza)', () => {
  const r = graficoResponder('gráfico de barras de contagem de Departamento', planilha);
  assert.equal(r.svg, undefined);
});

test('tabelaLimpar tira título e TOTAL e converte data do Excel', () => {
  const l = tabelaLimpar(planilha);
  assert.equal(l.mudou, true);
  assert.equal(l.acimaRemovidas, 2);
  assert.equal(l.abaixoRemovidas, 1);
  assert.deepEqual(l.datas, ['Data de Cadastro']);
  const ls = l.texto.split('\n');
  assert.match(ls[0], /^ID\tNome Completo/);
  assert.equal(ls.length, 11);
  assert.match(ls[1], /\t15\/01\/2025\t/);   // 45672 = 15/01/2025
});

test('tabela que já está certa passa sem mudança', () => {
  const csv = 'a;b;c\n1;x;10\n2;y;20\n3;x;30';
  const l = tabelaLimpar(csv);
  assert.equal(l.mudou, false);
  assert.equal(l.texto, csv);
  assert.equal(tabelaLimpar('').mudou, false);
});

test('número em coluna que não é data não vira data', () => {
  const l = tabelaLimpar('Título\nid\tidade\tvalor\n1\t45672\t10\n2\t45700\t20\n3\t45800\t30');
  assert.deepEqual(l.datas, []);
  assert.match(l.texto, /45672/);
});

test('só "gráficos" abre o menu; pedido específico ou pergunta de conceito não', () => {
  for (const q of ['gráficos', 'Gráfico', 'quais gráficos dá pra fazer com essa tabela?', 'me mostra os gráficos possíveis', 'que tipos de gráfico tem?']) assert.equal(graficoMenuEhPedido(q), true, q);
  for (const q of ['gráfico de barras de departamento', 'histograma de idade', 'o que é um gráfico?', 'pizza', 'gráfico por mês', 'qual a idade média', '']) assert.equal(graficoMenuEhPedido(q), false, q);
});

test('menu sem tabela deixa o gráfico simples explicar como anexar', () => {
  assert.equal(graficoMenuResponder('gráficos', '', () => null), null);
});

test('menu da planilha: colunas certas, sem dado pessoal, e todo botão desenha de verdade', () => {
  const tab = tabelaLimpar(planilha).texto;
  const r = graficoMenuResponder('gráficos', planilha, cadeia(tab));
  assert.equal(r.tipo, 'grafico');
  assert.ok(!r.svg);
  assert.match(r.texto, /2 linha\(s\) de título/);
  assert.match(r.texto, /Departamento/);
  assert.doesNotMatch(r.texto, /categorias:[^·]*Nome|E-mail/);
  const pedidos = r.opcoesGrafico.flatMap((g) => g.itens.map((i) => i.pedido));
  assert.ok(pedidos.length >= 8, 'ao menos 8 opções, veio ' + pedidos.length);
  assert.ok(pedidos.some((p) => /histograma de Idade/.test(p)));
  assert.ok(pedidos.some((p) => /dispers/.test(p)));
  assert.ok(pedidos.some((p) => /soma de Salário/.test(p)), 'soma só para coluna de valor');
  assert.ok(!pedidos.some((p) => /soma de Idade/.test(p)), 'não soma idade');
  assert.ok(!pedidos.some((p) => /Nome|E-mail/.test(p)), 'nenhum botão usa coluna que identifica pessoa');
  for (const p of pedidos) { const g = cadeia(tab)(p); assert.ok(g && g.svg && g.svg.startsWith('<svg'), 'botão sem gráfico: ' + p); }
});

test('tabela sem combinação útil explica em vez de abrir botões vazios', () => {
  const r = graficoMenuResponder('gráficos', 'a;b;c\nx1;y1;z1\nx2;y2;z2\nx3;y3;z3', () => null);
  assert.ok(r);
  assert.deepEqual(r.opcoesGrafico, []);
  assert.match(r.texto, /Não achei combinações/);
});

test('o bundle do navegador monta com os módulos novos', () => {
  const js = juntar();
  assert.match(js, /function graficoMenuResponder/);
  assert.match(js, /function tabelaLimpar/);
});
