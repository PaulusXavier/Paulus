import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { montarDados } from '../scripts/montar-mapa-boa-vista.mjs';
import { interpretarOrdem } from '../shared/mapa-ordens.mjs';

const base = JSON.parse(readFileSync(new URL('../scripts/modelos/mapa-boa-vista.dados.json', import.meta.url), 'utf8'));
const html = readFileSync(new URL('../modelos/mapa-boa-vista-3d-didatico-v1.html', import.meta.url), 'utf8');

test('mapa de Boa Vista v0.74: zonas históricas ligadas só pelo nome inteiro', () => {
  const d = montarDados(base);
  const z = Object.fromEntries(d.zonas.map((x) => [x.nome, x]));
  assert.equal(z['Zona Oeste'].bairros.length, 33);
  assert.deepEqual(z['Zona Sul'].semContorno, ['Marechal Rondon']);      // sem contorno: aparece à parte, nunca é chutado
  assert.equal(d.bairros.find((b) => b.nome === 'Cauamé').zona, 'Zona Oeste');
  assert.equal(d.bairros.find((b) => b.nome === 'Nossa Senhora Aparecida').zona, 'Zona Norte');
  assert.equal(d.bairros.find((b) => b.nome === 'Said Salomão').zona, undefined);   // fora da tabela de 2000: sem zona
  assert.ok(d.cidade.fatos.length >= 8);
});

test('mapa de Boa Vista v0.74: novas camadas no arquivo montado e nas ordens em português', () => {
  for (const k of ['vagos', 'env', 'rdep', 'pbranca', 'zona']) {
    assert.ok(html.includes('data-metrica="' + k + '"'), k + ' sem botão');
    assert.ok(html.includes('  ' + k + ':'), k + ' sem definição');
  }
  for (const [frase, camada] of [['mostre o envelhecimento', 'env'], ['mostre os domicílios vagos', 'vagos'], ['mostre a razão de dependência', 'rdep'], ['mostre as pessoas brancas', 'pbranca'], ['mostre as zonas', 'zona']]) {
    const r = interpretarOrdem(frase, { bairros: [{ nome: 'Centro', id: 'centro' }] }).acoes;
    assert.ok(JSON.stringify(r).includes(camada), frase + ' -> ' + JSON.stringify(r));
  }
});

test('mapa de Boa Vista v0.76: legenda de zonas isola uma zona (botões, sem rede)', () => {
  assert.ok(html.includes('button class="sd zsel"') && html.includes('ZONA_SEL'));
});
