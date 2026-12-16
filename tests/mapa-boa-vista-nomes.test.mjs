// Nomes no chão do mapa 3D de Boa Vista (v0.90.0): rios, pontes, avenidas e praças escritos ao longo do traçado.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { interpretarOrdem } from '../shared/mapa-ordens.mjs';

const html = readFileSync(new URL('../modelos/mapa-boa-vista-3d-didatico-v1.html', import.meta.url), 'utf8');
const ctx = { bairros: [{ nome: 'Centro', id: 'centro' }], camadas: [] };
const acoes = (t) => JSON.stringify(interpretarOrdem(t, ctx).acoes);

function puras() {
  const a = html.indexOf('// <<NOMES-PURA'), b = html.indexOf('// NOMES-PURA>>');
  assert.ok(a > 0 && b > a, 'marcadores das funções puras');
  return new Function(html.slice(a, b) + '\nreturn { juntarTracos, nomeCurtoVia, pontoNoTraco };')();
}

test('nomes no chão: botão, camada e ordem em português', () => {
  assert.ok(html.includes('id="bNomesChao"'));
  assert.ok(html.includes('function desenhaNomesChao'));
  assert.ok(acoes('mostre os nomes das ruas').includes('"que":"nomes","estado":true'));
  assert.ok(acoes('esconda os nomes das avenidas').includes('"que":"nomes","estado":false'));
  assert.ok(!acoes('mostre os nomes das ruas').includes('"que":"rotulos"'), 'não liga os nomes dos bairros por engano');
  assert.ok(acoes('esconda os nomes').includes('"que":"rotulos"'), 'a ordem antiga continua valendo');
});

test('nomes no chão: trechos do mesmo nome que se tocam viram um traçado só', () => {
  const { juntarTracos } = puras();
  const r = juntarTracos([[0, 0, 1, 0], [2, 0, 1, 0], [2, 0, 3, 1], [10, 10, 11, 11]]);
  assert.equal(r.length, 2);
  const grande = r.find((t) => t.length > 4);
  assert.deepEqual(grande, [0, 0, 1, 0, 2, 0, 3, 1]);
  assert.deepEqual(juntarTracos([[0, 0, 1, 1]]), [[0, 0, 1, 1]]);
});

test('nomes no chão: abreviações e ponto no meio do traçado', () => {
  const { nomeCurtoVia, pontoNoTraco } = puras();
  assert.equal(nomeCurtoVia('Avenida Ville Roy'), 'Av. Ville Roy');
  assert.equal(nomeCurtoVia('Ponte sobre o Rio Branco'), 'Ponte Rio Branco');
  assert.equal(nomeCurtoVia('Praça dos Bambus (Inácio Lopes de Magalhães)'), 'Praça dos Bambus');
  const p = pontoNoTraco([0, 0, 4, 0], 0.5);
  assert.deepEqual([p[0], p[1], p[4]], [2, 0, 4]);
  assert.ok(p[2] > 0 && p[3] === 0, 'direção ao longo do traçado');
});
