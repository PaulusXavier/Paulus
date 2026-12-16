// Régua do mapa 3D de Boa Vista (v0.91.0): distância em linha reta entre pontos tocados no mapa.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { interpretarOrdem } from '../shared/mapa-ordens.mjs';

const html = readFileSync(new URL('../modelos/mapa-boa-vista-3d-didatico-v1.html', import.meta.url), 'utf8');
const ctx = { bairros: [{ nome: 'Centro', id: 'centro' }], camadas: [{ id: 'dist', nome: 'Distância ao Centro', curto: 'km' }] };
const acoes = (t) => JSON.stringify(interpretarOrdem(t, ctx).acoes);

test('régua: botão, função de medir e ordem em português', () => {
  assert.ok(html.includes('id="bRegua"') && html.includes('function desenhaRegua') && html.includes('function marcarRegua'));
  assert.ok(html.includes('em linha reta (não é rota)'), 'o texto avisa que não é rota');
  assert.ok(acoes('ligue a régua').includes('"que":"regua","estado":true'));
  assert.ok(acoes('medir distância').includes('"que":"regua"'));
  assert.ok(!acoes('mostre a distância ao centro').includes('"que":"regua"'), 'a camada Distância ao Centro continua sendo camada');
});

test('régua: distâncias e texto', () => {
  const a = html.indexOf('// <<REGUA-PURA'), b = html.indexOf('// REGUA-PURA>>');
  assert.ok(a > 0 && b > a);
  const { textoDistancia, trechosDaRegua } = new Function(html.slice(a, b) + '\nreturn { textoDistancia, trechosDaRegua };')();
  assert.equal(textoDistancia(0.456), '460 m');
  assert.equal(textoDistancia(2.34), '2,3 km');
  assert.equal(textoDistancia(NaN), '');
  const r = trechosDaRegua([{ x: 0, y: 0 }, { x: 3, y: 4 }, { x: 3, y: 5 }]);
  assert.deepEqual(r.trechos, [5, 1]);
  assert.equal(r.total, 6);
  assert.deepEqual(trechosDaRegua([{ x: 1, y: 1 }]), { trechos: [], total: 0 });
});
