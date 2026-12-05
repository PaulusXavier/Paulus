// RMA do CAS: blocos mensais empilhados por ano (cabeçalhos de data lidos errado pelo Excel), eventos em texto livre e verificações.
import test from 'node:test';
import assert from 'node:assert/strict';
import { rmaExpandir, rmaAbaPorTema, rmaResumoTexto } from '../shared/rma-cas.mjs';
import { graficoDesenhar } from '../shared/grafico-cadeia.mjs';
import { tabelaLimpar } from '../shared/tabela-limpa.mjs';

const T = (l) => l.map((x) => x.join('\t')).join('\n');
const A = ['ATENDIMENTO INDIVIDUAL', 'VISITAS DOMICILIARES', 'ORIENTAÇÃO FAMILIAR', 'RELATÓRIO'];
function bloco(titulo, cabMeses, vals, totalCol) {
  const l = [['', '', '', '', titulo], ['ITEM', 'ATIVIDADE'].concat(cabMeses, ['TOTAL'])];
  A.forEach((a, i) => l.push([String(i + 1), a].concat(vals[i].map(String), [totalCol ? String(vals[i].reduce((s, v) => s + v, 0)) : ''])));
  l.push(['TOTAL MENSAL', ''].concat(cabMeses.map((_, j) => String(vals.reduce((s, r) => s + r[j], 0))), ['']));
  return l;
}
function doc() {
  const m26 = ['jan.26', 'fev.26', 'mar/26'], m24 = ['45315', '45346', '45375'];   // 45315 = 24/01/2024 (título 2023, mas o Excel leu as datas como 2024)
  const rma = T(bloco('RMA - 2026', m26, [[7, 8, 6], [0, 0, 1], [7, 5, 3], [3, 1, 2]], false).concat([[]], bloco('RMA - 2023', m24, [[11, 17, 22], [0, 4, 4], [15, 8, 7], [0, 1, 0]], true)));
  const ev = T([[], ['TITULO DA PALESTRA', 'PALESTRANTE', 'DATA', 'LOCAL', 'DESCRIÇÃO DA PALESTRA', 'PÚBLICO ALVO'],
    ['Circuito do Saber — trabalho infantil', 'Equipe', '46185', 'SETRABES', 'Atividade educativa', '27 crianças e adolescentes']]);
  const ex = T([[], ['TRABALHO EXTERNO', 'DATA', 'PARTICIPANTES', 'EQUIPE', 'LOCAL'],
    ['Circuito do Saber — panfletagem', '12/06/2026', '27 crianças e adolescentes', 'Equipe', 'SETRABES']]);
  return { texto: rma, folhas: [{ nome: 'RMA PSICOSSOCIAL', texto: rma }, { nome: 'PALESTRA', texto: ev }, { nome: 'TRABALHO EXTERNO', texto: ex }] };
}
test('RMA: reconhece blocos por ano, corrige cabeçalhos de data e soma os meses', () => {
  const d = rmaExpandir(doc());
  assert.ok(d.rma);
  assert.deepEqual(d.folhas.slice(0, 2).map((f) => f.nome), ['RMA mensal', 'RMA anual']);
  const linhas = d.folhas[0].texto.split('\n').slice(1).map((l) => l.split('\t'));
  assert.equal(linhas.length, 24);
  assert.deepEqual([...new Set(linhas.map((l) => l[1]))], ['2023', '2026']);
  assert.equal(linhas.filter((l) => l[1] === '2023' && l[5] === 'Atendimento individualizado').reduce((s, l) => s + +l[7], 0), 50);
  assert.equal(rmaExpandir(d), d);
  assert.match(rmaResumoTexto(d), /RMA reconhecido: 24 registros/);
});
test('RMA: TOTAL em branco e eventos repetidos entre abas viram verificações', () => {
  const d = rmaExpandir(doc()), ver = d.folhas.find((f) => f.nome === 'Verificações').texto;
  assert.match(ver, /A coluna TOTAL está em branco/);
  assert.match(ver, /Os cabeçalhos de mês viraram datas/);
  const ev = d.folhas.find((f) => f.nome === 'Eventos').texto.split('\n');
  assert.equal(ev.length, 2, 'o mesmo evento nas duas abas conta uma vez');
  assert.match(ev[1], /Trabalho infantil/);
});
test('RMA: tabela comum não é mexida e a aba certa sai pelo assunto', () => {
  const simples = { texto: 'a\tb\n1\t2', folhas: [{ nome: 'x', texto: 'a\tb\n1\t2' }] };
  assert.equal(rmaExpandir(simples), simples);
  const d = rmaExpandir(doc());
  assert.equal(rmaAbaPorTema(d, 'participantes por tema').nome, 'Eventos');
  assert.equal(rmaAbaPorTema(d, 'barras de quantidade por atividade').nome, 'RMA mensal');
});
test('RMA: o gráfico por atividade e por ano sai da aba derivada', () => {
  const d = rmaExpandir(doc()), t = tabelaLimpar(d.folhas[0].texto).texto;
  const g = graficoDesenhar('gráfico de barras de soma de Quantidade por Atividade', t);
  assert.ok(g && g.svg);
  const g2 = graficoDesenhar('gráfico de linhas de soma de Quantidade por mês de Data', t);
  assert.ok(g2 && g2.svg);
});
