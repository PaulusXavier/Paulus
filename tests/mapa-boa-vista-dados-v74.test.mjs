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

test('mapa de Boa Vista v0.77: renda do responsável por bairro (Censo 2022) no arquivo montado e nas ordens', () => {
  for (const k of ['renda', 'rendaMed']) {
    assert.ok(html.includes('data-metrica="' + k + '"'), k + ' sem botão');
    assert.ok(html.includes('  ' + k + ':'), k + ' sem definição');
  }
  const R = JSON.parse(html.match(/const IBGE_RENDA = (\{.*?\});/)[1]);
  assert.equal(Object.keys(R).length, 53);
  assert.deepEqual(R['centro'], [1382, 4869, 3000]);             // IBGE: V06001, V06004, V06006
  assert.deepEqual(R['sao-bento'], [3288, 1490, 1200]);
  assert.deepEqual(R['distrito-industrial'], [238, 1746, 1212]);  // "Governador Aquilino Mota Duarte" do IBGE
  assert.equal(R['5-de-outubro'], undefined);                     // sem contorno no mapa: não é chutado
  for (const [frase, camada] of [['mostre a renda', 'renda'], ['renda média por bairro', 'renda'], ['mostre a renda mediana', 'rendaMed'], ['mostre o rendimento dos moradores', 'renda']]) {
    const r = interpretarOrdem(frase, { bairros: [{ nome: 'Centro', id: 'centro' }], camadas: [{ id: 'renda' }, { id: 'rendaMed' }] }).acoes;
    assert.ok(JSON.stringify(r).includes('"' + camada + '"'), frase + ' -> ' + JSON.stringify(r));
  }
});

test('mapa de Boa Vista v0.77: ao soltar uma tabela a apresentação foca nos dados dela (câmera, apagado, rótulos)', () => {
  assert.ok(html.includes('function focarNaTabela') && html.includes('enquadrar(L)'), 'câmera não enquadra os bairros da tabela');
  assert.ok(html.includes('FOCO_TAB() && METRICAS[metrica].get(m) == null'), 'bairro sem valor não fica apagado');
  assert.ok(html.includes('function desfocarTabela'), 'ao limpar a tabela a câmera não volta');
});

test('mapa de Boa Vista v0.77: qualquer tabela vira foco (NIS/CPF não é somado; bairros nos títulos viram linhas)', () => {
  assert.ok(html.includes('function colunaIdentificador') && html.includes('colunaIdentificador(tab, c)'), 'coluna de NIS/CPF ainda pode ser somada');
  assert.ok(html.includes('function transporSeBairrosNoCabecalho') && html.includes('t = transporSeBairrosNoCabecalho(t, INDICE)'), 'tabela com bairros nas colunas não é virada');
  const ini = html.indexOf('// <<TABELA-PURA'), fim = html.indexOf('// TABELA-PURA>>');
  assert.ok(html.indexOf('function colunaIdentificador') > ini && html.indexOf('function colunaIdentificador') < fim, 'helpers fora da parte pura testável');
});

test('mapa de Boa Vista: modo holograma (botão, tecla H, shaders, feixes no destaque e ordem em português)', () => {
  assert.ok(html.includes('id="bHolo"') && html.includes('function ligarHolo') && html.includes('body.holo'));
  assert.ok(html.includes('uniform float u_holo; uniform float u_t;') && html.includes('if (u_holo > 0.5)'), 'shaders sem modo holograma');
  assert.ok(html.includes('if (!holo) desenhaSombras()') && html.includes('feixe de luz subindo'));
  for (const f of ['modo holograma', 'ligue o holograma', 'mapa estilo prometheus', 'scanner']) {
    const r = interpretarOrdem(f, { bairros: [{ nome: 'Centro', id: 'centro' }], camadas: [] }).acoes;
    assert.ok(JSON.stringify(r).includes('"holo"'), f + ' -> ' + JSON.stringify(r));
  }
});
