// Tabelas grandes: a leitura não corta em 600 mil caracteres/15 mil linhas e as contas continuam locais e rápidas.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { docPreparar } from '../shared/documento.mjs';
import { agruparResponder } from '../shared/tabela-agrupar.mjs';
import { consultaResponder } from '../shared/consulta-tabela.mjs';

function arquivo(nome, conteudo) {
  const b = Buffer.from(conteudo);
  return { name: nome, size: b.length, text: async () => b.toString('utf8'), arrayBuffer: async () => b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) };
}
function leitor() {
  const w = {};
  vm.runInNewContext(readFileSync('console/docs.js', 'utf8'), { window: w, WeakMap, TextDecoder, DecompressionStream, Response, Uint8Array, Promise, Math, String, Array, Error, Number, document: {}, URL });
  return w.PaulusDocs;
}
function csv(n) {
  const b = ['Centro', 'Caimbé', 'Buritis', 'Pricumã'];
  let o = 'bairro,idade,renda\n';
  for (let i = 0; i < n; i++) o += `${b[i % 4]},${18 + (i * 7) % 70},${(i * 13) % 3000}\n`;
  return o;
}

test('CSV de 200 mil linhas é lido inteiro (antes parava em ~600 mil caracteres)', async () => {
  const d = await leitor().ler([arquivo('grande.csv', csv(200000))]);
  assert.equal(d.texto.split('\n').length, 200001);
  assert.equal(d.cortado, undefined);
});

test('contas locais sobre 200 mil linhas: contagem exata e em poucos segundos', async () => {
  const d = await leitor().ler([arquivo('grande.csv', csv(200000))]);
  const t0 = Date.now();
  const ag = agruparResponder('quantos por bairro', d.texto);
  const co = consultaResponder('quantos em Centro', d.texto);
  assert.match(ag.texto, /50\.000/);
  assert.match(co.texto, /50\.000 linha/);
  assert.match(co.texto, /200\.000/);
  assert.ok(Date.now() - t0 < 15000);
});

test('TSV mantém os tabs (antes viravam espaços)', async () => {
  const d = await leitor().ler([arquivo('a.tsv', 'coluna a\tcoluna b\tcoluna c\n1\t2\t3\n4\t5\t6\n7\t8\t9\n10\t11\t12\n')]);
  assert.ok(d.texto.includes('coluna a\tcoluna b'));
});

test('à IA só vai o começo de uma tabela enorme (docPreparar limita a 600 mil caracteres)', () => {
  const p = docPreparar({ nome: 'g.csv', texto: csv(200000) }, 'resuma');
  assert.ok(p.total * 900 <= 700000, 'total de trechos limitado');
});
