import test from 'node:test';
import assert from 'node:assert/strict';
import { consultaResponder, consultaLerTabela } from '../shared/consulta-tabela.mjs';
import { graficoResponder } from '../shared/grafico.mjs';

// dados fictícios
const csv = [
  'nome;bairro;renda;telefone;situacao',
  'Maria Souza;Centro;1.200,50;95991110001;aberto',
  'João Lima;Pintolândia;800,00;95991110002;fechado',
  'Maria Alves;Centro;2.000,00;95991110003;aberto',
  'Ana Costa;Caimbé;450,25;95991110004;aberto'
].join('\n');

test('sem tabela anexada não responde (segue o fluxo normal)', () => {
  assert.equal(consultaResponder('qual o telefone de Maria Souza', ''), null);
  assert.equal(consultaResponder('qual o telefone de Maria Souza', null), null);
});

test('entrega um dado de uma linha achada pelo valor', () => {
  const r = consultaResponder('qual o telefone de Maria Souza?', csv);
  assert.equal(r.tipo, 'consulta');
  assert.equal(r.sensivel, true);
  assert.match(r.texto, /telefone: 95991110001/);
  assert.equal(r.linha, 1);
});

test('ignora acentos e maiúsculas e prefere o nome mais longo', () => {
  const r = consultaResponder('qual a renda do joao lima', csv);
  assert.match(r.texto, /renda: 800,00/);
  const m = consultaResponder('situação de MARIA ALVES', csv);
  assert.match(m.texto, /situacao: aberto/);
  assert.doesNotMatch(m.texto, /Maria Souza/);
});

test('valor que repete em várias linhas lista cada uma', () => {
  const r = consultaResponder('qual a renda de quem mora no Centro', csv);
  assert.match(r.texto, /2 linhas/);
  assert.match(r.texto, /Maria Souza/);
  assert.match(r.texto, /Maria Alves/);
});

test('mostra a ficha completa quando não se indica a coluna', () => {
  const r = consultaResponder('mostre os dados de Ana Costa', csv);
  assert.match(r.texto, /bairro: Caimbé/);
  assert.match(r.texto, /telefone: 95991110004/);
});

test('linha por número, sem contar o cabeçalho', () => {
  const r = consultaResponder('mostre a linha 2', csv);
  assert.match(r.texto, /João Lima/);
  const c = consultaResponder('qual o bairro da linha 4', csv);
  assert.match(c.texto, /bairro: Caimbé/);
  const fora = consultaResponder('mostre a linha 99', csv);
  assert.match(fora.texto, /só tem 4 linha/);
});

test('conta linhas com filtro e total da tabela', () => {
  assert.match(consultaResponder('quantos moram no Centro', csv).texto, /^2 linha\(s\)/);
  assert.match(consultaResponder('quantas linhas tem a tabela', csv).texto, /4 linha/);
  const ab = consultaResponder('quantos com situação aberto no Centro', csv);
  assert.equal(ab.quantidade, 2);
});

test('soma e média com filtro entendem vírgula decimal e ponto de milhar', () => {
  const s = consultaResponder('soma da renda no Centro', csv);
  assert.equal(s.valor, 3200.5);
  const m = consultaResponder('média da renda de quem está aberto', csv);
  assert.ok(Math.abs(m.valor - (1200.5 + 2000 + 450.25) / 3) < 1e-9);
});

test('maior e menor valor trazem a linha', () => {
  const mx = consultaResponder('qual a maior renda', csv);
  assert.equal(mx.valor, 2000);
  assert.match(mx.texto, /Maria Alves/);
  const mn = consultaResponder('menor renda', csv);
  assert.equal(mn.valor, 450.25);
  assert.match(mn.texto, /Ana Costa/);
});

test('lista as colunas', () => {
  const r = consultaResponder('quais as colunas da tabela', csv);
  assert.match(r.texto, /nome/);
  assert.match(r.texto, /renda \(numérica\)/);
  assert.match(r.texto, /telefone \(texto\)/);
});

test('telefone e CPF com zero à esquerda ou muitos dígitos são texto, não número', () => {
  const t = consultaLerTabela(csv);
  assert.equal(t.colunas.find((c) => c.nome === 'telefone').tipo, 'cat');
  assert.equal(t.colunas.find((c) => c.nome === 'renda').tipo, 'num');
});

test('não rouba pedidos de gráfico nem perguntas sem relação com a tabela', () => {
  assert.equal(consultaResponder('gráfico de barras de renda por bairro', csv), null);
  assert.equal(consultaResponder('o que é o BPC?', csv), null);
  assert.equal(consultaResponder('qual o prazo para recorrer do benefício', csv), null);
});

test('soma por grupo fica para gráfico/estatística', () => {
  assert.equal(consultaResponder('soma da renda por bairro', csv), null);
});

test('avisa quando a pessoa pede a tabela e o valor não existe', () => {
  const r = consultaResponder('qual o telefone de Carlos Pereira na tabela', csv);
  assert.match(r.texto, /Não encontrei/);
  assert.match(r.texto, /Colunas disponíveis/);
});

test('aceita CSV com vírgula e a saída de XLSX (tabulação)', () => {
  const v = 'item,qtd\nlápis,10\ncaneta,25\nborracha,5';
  assert.match(consultaResponder('qual a qtd de caneta', v).texto, /qtd: 25/);
  const tab = 'item\tqtd\nlápis\t10\ncaneta\t25\nborracha\t5';
  assert.match(consultaResponder('qual a qtd de borracha', tab).texto, /qtd: 5/);
});

test('com vários arquivos juntos consulta o primeiro bloco', () => {
  const dois = '=== a.csv ===\nitem,qtd\nlápis,10\ncaneta,25\n\n=== b.csv ===\nitem,qtd\nlápis,99\ncaneta,98';
  assert.match(consultaResponder('qual a qtd de lápis', dois).texto, /qtd: 10/);
});

test('o gráfico continua funcionando com a mesma tabela', () => {
  const g = graficoResponder('gráfico de barras de renda por bairro', csv);
  assert.equal(g.tipo, 'grafico');
});
