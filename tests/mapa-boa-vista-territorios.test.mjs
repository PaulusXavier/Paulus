import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { montarDados } from '../scripts/montar-mapa-boa-vista.mjs';
import { interpretarOrdem } from '../shared/mapa-ordens.mjs';

const base = JSON.parse(readFileSync(new URL('../scripts/modelos/mapa-boa-vista.dados.json', import.meta.url), 'utf8'));
const html = readFileSync(new URL('../modelos/mapa-boa-vista-3d-didatico-v1.html', import.meta.url), 'utf8');
const ctx = { bairros: [{ nome: 'Centro', id: 'centro' }] };

test('mapa de Boa Vista v0.78: Conselho Tutelar, Distrito Policial e macroárea ligados ao bairro só pelo nome (ou grafia conferida)', () => {
  const d = montarDados(base), c = Object.fromEntries(d.territorios.map((x) => [x.id, x]));
  assert.deepEqual(d.territorios.map((x) => x.id), ['ct', 'dp', 'macro', 'cras']);
  assert.equal(c.ct.itens.length, 3); assert.equal(c.dp.itens.length, 5); assert.equal(c.macro.itens.length, 8);
  const b = (n) => d.bairros.find((x) => x.nome === n);
  assert.deepEqual(b('Asa Branca').terr, { ct: 2, dp: 2, macro: 5, cras: 1 });
  assert.deepEqual(b('Centro').terr, { ct: 1, dp: 1, macro: 3 });
  assert.equal(b('Senador Hélio Campos').terr.ct, 3);          // "Hélio Campos" na lista do CT = mesmo bairro
  assert.equal(b('Olímpico').terr.dp, 2);                      // "Jardim Olímpico" na lista do DP
  assert.equal(b('Estados').terr.dp, 1);                       // "Dos Estados"
  assert.equal(b('Distrito Industrial').terr.dp, 5);           // "Governador Aquilino Mota Duarte (Distrito Industrial)"
  assert.equal(b('Vila Militar do Exército').terr, undefined); // não consta em nenhuma lista: sem chute por vizinhança
  assert.ok(c.ct.itens[0].semContorno.includes('Áreas Indígenas'));
  assert.ok(c.dp.itens[4].semContorno.some((x) => /Área rural/.test(x)) && c.dp.itens[4].semContorno.includes('Marechal Rondon'));
});

test('mapa de Boa Vista v0.78: cada território traz endereço e telefone da unidade, sem dado de pessoa', () => {
  const d = montarDados(base), c = Object.fromEntries(d.territorios.map((x) => [x.id, x]));
  assert.ok(c.ct.itens.every((z) => z.det.some((l) => /^Telefone: \(95\)/.test(l))));
  assert.ok(c.dp.itens.every((z) => z.det.some((l) => /Plant[aã]o/.test(l))));
  const m5 = c.macro.itens[4];
  assert.match(m5.info, /CAPS III, CAPS AD III/);
  assert.ok(m5.det.some((l) => /^UBS Asa Branca/.test(l)));
  assert.match(c.macro.itens[7].info, /nenhuma UBS/);          // macroárea 8: sem UBS com psicologia no cadastro, dito sem inventar
  // um bairro não pode estar em dois territórios da mesma camada
  for (const k of ['ct', 'dp', 'macro', 'cras']) { const todos = c[k].itens.flatMap((z) => z.bairros); assert.equal(new Set(todos).size, todos.length, k); }
});

test('mapa de Boa Vista v0.78: grupos de números da cidade (CadÚnico, Censo nos setores, economia, história) com fonte', () => {
  const g = montarDados(base).cidade.grupos;
  assert.equal(g.length, 5);
  assert.ok(g.every((x) => x.fonte.length > 40 && x.fatos.length >= 5 && x.fatos.every((f) => f.length === 2 && f[1])));
  assert.match(JSON.stringify(g[0]), /73\.913 famílias e 194\.614 pessoas/);
  assert.match(JSON.stringify(g[0]), /30\.658 famílias e 97\.728 pessoas/);
  assert.match(g[0].fonte, /não traz esse recorte por bairro/);   // dado da cidade toda, nunca posto num bairro
});

test('mapa de Boa Vista v0.78: botões, camadas categóricas e ordens em português no arquivo montado', () => {
  for (const k of ['ct', 'dp', 'macro', 'cras']) assert.ok(html.includes('data-metrica="' + k + '"'), k);
  assert.ok(html.includes('htmlTerrBairro') && html.includes('const ehCat'));
  for (const [frase, camada] of [['mostre os conselhos tutelares', 'ct'], ['mostre o território do conselho tutelar', 'ct'], ['mostre os distritos policiais', 'dp'], ['mostre a macroárea de saúde', 'macro'], ['mostre as zonas', 'zona']]) {
    const r = interpretarOrdem(frase, ctx).acoes;
    assert.ok(JSON.stringify(r).includes('"id":"' + camada + '"'), frase + ' -> ' + JSON.stringify(r));
  }
  assert.ok(JSON.stringify(interpretarOrdem('destaque os CRAS', ctx).acoes).includes('destaque'));   // CRAS continua sendo destaque de unidade
});
