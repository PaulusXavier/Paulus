import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { montarDados } from '../scripts/montar-mapa-boa-vista.mjs';
import { interpretarOrdem } from '../shared/mapa-ordens.mjs';

const base = JSON.parse(readFileSync(new URL('../scripts/modelos/mapa-boa-vista.dados.json', import.meta.url), 'utf8'));
const html = readFileSync(new URL('../modelos/mapa-boa-vista-3d-didatico-v1.html', import.meta.url), 'utf8');
const ctx = { bairros: [{ nome: 'Centro', id: 'centro' }, { nome: 'Loteamento Parque Rio Branco', id: 'lprb' }], camadas: [] };

test('mapa físico: geometria e estatística por bairro vêm do OpenStreetMap', () => {
  const d = montarDados(base);
  assert.ok(d.fisico.v.length > 1000 && d.fisico.r.length > 200 && d.fisico.a.length > 100 && d.fisico.p.length >= 80);
  const c = d.bairros.find((b) => b.nome === 'Centro');
  assert.equal(c.fis.length, 4);
  assert.ok(c.fis[0] > 10 && c.fis[2] > 1);          // vias e Praça do Centro Cívico
  assert.ok(d.bairros.every((b) => !b.fis || b.fis.every((v) => v >= 0)));
});

test('mapa físico: botões, camadas e ordens em português', () => {
  for (const id of ['bVias', 'bRios', 'bParques']) assert.ok(html.includes('id="' + id + '"'));
  for (const k of ['vias', 'viaskm2', 'verde', 'lagos', 'igara']) assert.ok(html.includes('data-metrica="' + k + '"'), k);
  const o = (f) => JSON.stringify(interpretarOrdem(f, ctx).acoes);
  assert.ok(o('mostre as vias').includes('"que":"vias","estado":true'));
  assert.ok(o('esconda os rios').includes('"que":"rios","estado":false'));
  assert.ok(o('mostre a área verde').includes('"id":"verde"'));
  assert.ok(o('vias por km2').includes('"id":"viaskm2"'));
  assert.ok(o('mostre o Loteamento Parque Rio Branco').includes('"a":"bairro"') && !o('mostre o Loteamento Parque Rio Branco').includes('alternar'));
});
