// Exportação reproduzível (R/Python) + parágrafo APA. Referências: scipy 1.18 sobre tests/dados-spss.csv.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { psiLerTabela } from '../shared/psicometria.mjs';
import { relRespostaDoPedido } from '../shared/est-relatorio.mjs';

const tb = psiLerTabela(readFileSync('tests/dados-spss.csv', 'utf8'));
const R = (q, o) => relRespostaDoPedido(q, tb, o);
const tem = (t, re) => assert.match(t, re);

test('pedido sem script nem APA não é tratado aqui', () => {
  assert.equal(R('teste t de nota por sexo'), null);
});

test('t independentes: APA e scripts R e Python', () => {
  const r = R('teste t de nota por sexo, exporte o script em R e o parágrafo APA');
  assert.equal(r.analise, 'relatorio-grupos');
  tem(r.texto, /teste \*t\* de Student para amostras independentes/);
  tem(r.texto, /\*t\*\(118\) = 0,00, \*p\* = ,998/);
  assert.ok(r.scripts.r && !r.scripts.python);
  tem(r.scripts.r, /t\.test\(x1, x2, var\.equal = TRUE\)/);
  tem(r.scripts.r, /Resultado do Paulus, para conferir: t\(118\) = 0,003/);
});

test('"em python" gera só Python; sem linguagem gera os dois', () => {
  assert.deepEqual(Object.keys(R('teste t de nota por sexo, exporte em python').scripts), ['python']);
  assert.deepEqual(Object.keys(R('teste t de nota por sexo, script').scripts).sort(), ['python', 'r']);
});

test('Mann-Whitney, ANOVA, Kruskal, pareado, correlações, qui e uma amostra conferem com scipy', () => {
  tem(R('mann-whitney de nota por sexo, script').scripts.r, /U = 1764,0, Z = 0,09, p = ,924/);
  tem(R('anova de nota por j1, script').scripts.python, /F\(2, 117\) = 1,178, p = ,311, η² = ,020/);
  tem(R('kruskal de nota por j1, script').scripts.python, /H\(2\) = 2,01, p = ,366/);
  tem(R('t pareado entre t1 e t2, script').scripts.python, /t\(119\) = -5,490, p < ,001, dz = -0,50/);
  tem(R('correlação de pearson entre idade e nota, script').scripts.python, /r\(118\) = -,027, p = ,767/);
  tem(R('correlação de spearman entre idade e nota, script').scripts.python, /ρ\(118\) = -,042, p = ,649/);
  tem(R('qui-quadrado entre sexo e y, script').scripts.python, /χ²\(1\) = 0,95, p = ,330, V = ,089/);
  tem(R('t de uma amostra de nota contra 6, script').scripts.python, /t\(119\) = 3,477, p < ,001, d = 0,32/);
});

test('base grande lê o arquivo em vez de embutir os dados', () => {
  const grande = { ...tb, colunas: tb.colunas.map(c => ({ ...c, valores: Array.from({ length: 500 }, (_, i) => c.valores[i % c.valores.length]) })) };
  const r = relRespostaDoPedido('teste t de nota por sexo, exporte em R', grande, { nomeArquivo: 'base.csv' });
  tem(r.scripts.r, /read\.csv\("base\.csv"/);
});

test('pedido incompleto devolve orientação', () => {
  assert.equal(R('correlação de pearson, script em R').analise, 'relatorio-erro');
});
