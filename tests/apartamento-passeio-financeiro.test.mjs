import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const raiz = new URL('../', import.meta.url);
const ler = (c) => readFileSync(new URL(c, raiz), 'utf8');
const gl = ler('console/apartamento3d-gl.js'), ui = ler('console/apartamento3d.js'), ap = ler('console/apartamento.js');

test('passeio 3D: acabamentos, caminho até o cômodo, foto e direcional analógico no motor WebGL', () => {
  for (const t of [/function comAO/, /RGB_RODAPE/, /matCer/, /function caminho\(/, /function seguir\(/, /andarAtePonto/, /function foto\(/, /k\.jf/, /k\.run/]) assert.match(gl, t);
  assert.match(gl, /acab\.visible = walk/);
});

test('passeio 3D: mapa clicável, tour guiado, tela cheia, foto e Esc na interface', () => {
  for (const t of [/a3-mini/, /a3-joy/, /var TOUR = \[/, /function iniciarTour/, /function telaCheia/, /function foto\(/, /fechar: function/]) assert.match(ui, t);
  assert.match(ap, /PaulusApto3D\.fechar/);
  const ids = [...ui.matchAll(/var TOUR = \[([^\]]*)\]/g)][0][1].match(/'(\w+)'/g).map((x) => x.replace(/'/g, ''));
  for (const id of ids) assert.match(ui, new RegExp("id: '" + id + "'"), 'cômodo do tour inexistente: ' + id);
});

test('financeiro: desembolso por ano, cenários de INCC e navegação do Orçamento', () => {
  for (const t of [/function desembolsoAnual/, /function blocoDesembolso/, /function cenarioIncc/, /function blocoIncc/, /function navegacao/, /CSS6/]) assert.match(ap, t);
  assert.match(ap, /ap-resumo tres/);
});
