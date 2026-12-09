// Abertura sem travar: o índice de busca em fatias dá o mesmo resultado do índice de uma vez, e cede o controle ao navegador.
import test from 'node:test';
import assert from 'node:assert/strict';
import { criarIndice, criarIndiceEmFatias, buscarFontes } from '../shared/busca.mjs';

const base = [];
for (let i = 0; i < 400; i++) base.push({ id: i, doc: 'd' + (i % 7), titulo: 'Norma ' + i, norma: 'Lei ' + i, ano: 2000 + (i % 20), referencia: 'art. ' + i, texto: 'benefício de prestação continuada ' + (i % 5 ? 'idoso' : 'pessoa com deficiência') + ' assunto' + (i % 11) + ' texto do artigo ' + i });

test('índice em fatias é idêntico ao índice de uma vez', async () => {
  let cedidas = 0;
  const a = criarIndice(base);
  const b = await criarIndiceEmFatias(base, async () => { cedidas++; }, 0.01);
  assert.equal(b.N, a.N);
  assert.equal(b.avg, a.avg);
  assert.deepEqual(Object.keys(b.df).sort(), Object.keys(a.df).sort());
  assert.deepEqual(b.post, a.post);
  assert.ok(cedidas > 0, 'deve devolver o controle ao navegador durante a montagem');
  const q = 'prestação continuada idoso';
  assert.deepEqual(buscarFontes(b, q, { k: 5 }).map(x => x.id), buscarFontes(a, q, { k: 5 }).map(x => x.id));
});

test('base vazia ou inválida não quebra', async () => {
  assert.equal((await criarIndiceEmFatias([], null)).N, 0);
  assert.equal((await criarIndiceEmFatias(null)).N, 0);
});
