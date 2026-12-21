import test from 'node:test';
import assert from 'node:assert/strict';
import { tabelaCriarResponder as R, tabelaCriarEhPedido as E, tabelaCriarCsv, tabelaCriarTsv } from '../shared/tabela-criar.mjs';

const hoje = new Date(2026, 11, 20);
const r = (s, o) => R(s, Object.assign({ hoje }, o || {}));

test('colunas ditas na frase e número de linhas', () => {
  const x = r('crie uma tabela com as colunas Item, Valor e Data com 3 linhas');
  assert.deepEqual(x.tabela.cab, ['Item', 'Valor', 'Data']);
  assert.equal(x.tabela.linhas.length, 3);
  assert.equal(x.tipo, 'tabela'); assert.equal(x.sensivel, true);
});

test('dados digitados viram tabela; CSV com BOM, ; e vírgula decimal', () => {
  const x = r('crie a tabela:\nItem; Valor\nCafé; 12,50\nPão; 8\nLeite; 1.200,40');
  assert.deepEqual(x.tabela.cab, ['Item', 'Valor']);
  assert.equal(x.tabela.linhas.length, 3);
  assert.ok(x.csv.startsWith('\uFEFFItem;Valor\r\n'));
  assert.equal(tabelaCriarTsv(['a', 'b'], [['1', '2']]), 'a\tb\n1\t2');
  assert.match(tabelaCriarCsv(['a'], [['x;y']]), /"x;y"/);
});

test('modelos de trabalho', () => {
  assert.equal(r('lista de presença para 25 pessoas').tabela.linhas.length, 25);
  const f = r('monte a frequência de março de 2026').tabela;
  assert.equal(f.cab.length, 2 + 22 + 1);   // 22 dias úteis em março/2026
  const c = r('crie um calendário de abril de 2027').tabela;
  assert.deepEqual(c.linhas[0], ['', '', '', '', '1', '2', '3']);
  assert.equal(r('cronograma semanal das 8 às 11').tabela.linhas.length, 3);
  assert.equal(r('tabuada do 7').tabela.linhas[9][1], '70');
  assert.equal(r('crie uma tabela de quadrados de 1 a 10').tabela.linhas[9].join(), '10,100');
  assert.deepEqual(r('monte um comparativo entre Argo, Anona e Umbrella').tabela.cab, ['Critério', 'Argo', 'Anona', 'Umbrella']);
  assert.equal(r('faça um plano de ação 5W2H').tabela.cab.length, 7);
});

test('não captura perguntas nem assuntos do Bolsa Família', () => {
  for (const s of ['me dê o calendário de março do Bolsa Família', 'quero saber a frequência mínima do bolsa família', 'qual a tabela do imposto de renda?', 'crie uma tabela de contagem por bairro', 'a tabela periódica tem quantos elementos?']) assert.equal(r(s), null, s);
  assert.equal(E('o que é uma tabela'), false);
  assert.equal(r('crie uma tabela', { temDocumento: true }), null);
  assert.match(r('crie uma tabela').texto, /Posso montar a tabela/);
});

test('ajustes na última tabela', () => {
  let u = r('crie a tabela:\nItem; Valor\nCafé; 12,50\nPão; 8\nLeite; 1.200,40').tabelaCriada;
  const aj = (s) => { const x = r(s, { ultima: u }); if (x && x.tabelaCriada && !/^Não achei/.test(x.texto)) u = x.tabelaCriada; return x; };
  assert.equal(aj('mais 2 linhas').tabela.linhas.length, 5);
  aj('remova a linha 5'); aj('remova a linha 4');
  assert.equal(aj('adicione a coluna Telefone').tabela.cab.join(), 'Item,Valor,Telefone');
  assert.equal(aj('ordene por valor').tabela.linhas[0][0], 'Pão');
  assert.equal(aj('ordene por item decrescente').tabela.linhas[0][0], 'Pão');
  const s = aj('some a coluna valor').tabela.linhas.pop();
  assert.equal(s[0], 'Total'); assert.equal(s[1], '1.220,90');
  assert.equal(aj('renomeie a coluna Item para Produto').tabela.cab[0], 'Produto');
  assert.equal(aj('título: Compras da semana').tabela.titulo, 'Compras da semana');
  assert.match(aj('ordene por xyz').texto, /Não achei a coluna/);
  assert.equal(aj('numere as linhas').tabela.cab[0], 'Nº');
  assert.equal(aj('troque linhas por colunas').tabela.cab[0], 'Nº');
});

test('limites: 500 linhas e prévia de 40 no texto', () => {
  const x = r('crie uma tabela com as colunas A e B com 500 linhas');
  assert.equal(x.tabela.linhas.length, 500);
  assert.match(x.texto, /Mostrei as primeiras 40 de 500 linhas/);
});
