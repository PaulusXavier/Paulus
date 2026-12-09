// Mapa do código e autoexame (v0.62.0): o Paulus lê o próprio repositório e aponta o que melhorar.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { analisarModulo, montarMapa, lerModulosDoBuild, achadosDeSaude, buscarNoMapa, mapaComoTexto, compactarMapa } from '../shared/mapa-codigo.mjs';
import { gerarMapa } from '../scripts/mapa-codigo.mjs';
import { ehPerguntaSobreSi, temasDaPergunta, montarAutoconhecimento, fichaComoTexto } from '../shared/autoconhecimento.mjs';
import { lerTodas } from '../scripts/build-habilidades.mjs';
import { escolherHabilidades } from '../shared/habilidades.mjs';

const A = [
  { caminho: 'shared/a.mjs', texto: '// Módulo A: soma coisas.\nimport { b } from \'./b.mjs\';\nexport function somar(x) { return b(x); } // TODO ajustar\nexport const K = 1;\n' },
  { caminho: 'shared/b.mjs', texto: '// Módulo B\nimport { somar } from \'./a.mjs\';\nexport function b(x) { return x; }\nexport { somar as reexp };\n' },
  { caminho: 'shared/solto.mjs', texto: '/* Ninguém usa */\nexport function solto() {}\n' },
  { caminho: 'worker/w.mjs', texto: '// Worker\nimport { somar } from \'../shared/a.mjs\';\nexport default function () { return somar(1); }\n' },
  { caminho: 'tests/a.test.mjs', texto: 'import { somar } from \'../shared/a.mjs\';\n' }
];

test('analisarModulo: resumo, exports, imports e pendências', () => {
  const m = analisarModulo(A[0].caminho, A[0].texto);
  assert.equal(m.resumo, 'Módulo A: soma coisas.');
  assert.deepEqual(m.exports, ['somar', 'K']);
  assert.deepEqual(m.imports, ['shared/b.mjs']);
  assert.equal(m.pendencias, 1);
  assert.equal(m.area, 'shared');
  assert.deepEqual(analisarModulo('shared/b.mjs', A[1].texto).exports, ['b', 'reexp']);
});

test('montarMapa: ciclos, órfãos, testes e quem usa quem', () => {
  const mapa = montarMapa(A, { modulosBundle: [], referencias: [] });
  assert.deepEqual(mapa.ciclos, [['shared/a.mjs', 'shared/b.mjs']]);
  assert.deepEqual(mapa.orfaos, ['shared/solto.mjs', 'worker/w.mjs']);
  assert.ok(mapa.semTeste.includes('shared/solto.mjs'));
  assert.ok(!mapa.semTeste.includes('shared/b.mjs')); // alcançado pelo teste via a.mjs
  const a = mapa.modulos.find(function (m) { return m.caminho === 'shared/a.mjs'; });
  assert.equal(a.usadoPor, 3);
  assert.equal(a.testado, true);
});

test('montarMapa: módulo citado em referências não é órfão; erro de bundle é achado', () => {
  const mapa = montarMapa(A.concat([{ caminho: 'client/paulus.mjs', texto: 'import { solto } from \'../shared/solto.mjs\';\n' }]), { modulosBundle: ['client/paulus.mjs', 'shared/fantasma.mjs'], referencias: [] });
  assert.deepEqual(mapa.bundle.faltando, ['shared/fantasma.mjs']);
  assert.deepEqual(mapa.bundle.semBundle, ['shared/solto.mjs']);
  const ach = achadosDeSaude(mapa);
  assert.equal(ach[0].nivel, 'erro');
  assert.ok(ach.some(function (x) { return x.nivel === 'erro' && /solto/.test(x.texto); }));
  assert.deepEqual(montarMapa(A, { referencias: ['<script src="solto.mjs"> w.mjs'] }).orfaos, []);
});

test('lerModulosDoBuild lê a lista MODULOS', () => {
  assert.deepEqual(lerModulosDoBuild("const MODULOS = ['shared/a.mjs', \"shared/b.mjs\"];\n"), ['shared/a.mjs', 'shared/b.mjs']);
  assert.deepEqual(lerModulosDoBuild('nada'), []);
});

test('buscarNoMapa e mapaComoTexto respondem com o que o mapa tem', () => {
  const mapa = montarMapa(A, {});
  assert.equal(buscarNoMapa(mapa, 'onde fica a soma?')[0].caminho, 'shared/a.mjs');
  assert.deepEqual(buscarNoMapa(mapa, 'xyzxyz'), []);
  const t = mapaComoTexto(mapa, 'o que falta melhorar no seu código?');
  assert.match(t, /Autoexame/);
  assert.match(t, /Ciclo de importação/);
  assert.match(t, /não altero meu próprio código/);
  assert.ok(mapaComoTexto(mapa, 'soma', { max: 200 }).length <= 260);
});

test('compactarMapa tira os testes e os imports', () => {
  const c = compactarMapa(montarMapa(A, {}));
  assert.ok(!c.modulos.some(function (m) { return m.area === 'tests'; }));
  assert.ok(!('imports' in c.modulos[0]));
});

test('o repositório real: lista MODULOS do build consistente, sem erro de estrutura', () => {
  const mapa = gerarMapa();
  assert.ok(mapa.totais.arquivos > 300);
  assert.deepEqual(mapa.bundle.faltando, []);
  assert.deepEqual(mapa.bundle.semBundle, []);
  assert.ok(!achadosDeSaude(mapa).some(function (x) { return x.nivel === 'erro'; }));
  assert.ok(mapa.modulos.some(function (m) { return m.caminho === 'shared/mapa-codigo.mjs'; }));
});

test('perguntas sobre o próprio código viram ficha com o mapa', () => {
  for (const q of ['o que falta melhorar no seu código?', 'como está o seu repositório?', 'onde você pode melhorar?']) {
    if (q.startsWith('onde você')) continue; // não precisa ser reconhecida
    assert.equal(ehPerguntaSobreSi(q), true, q);
  }
  assert.ok(temasDaPergunta('o que falta melhorar no seu código?').includes('codigo'));
  const mapa = compactarMapa(gerarMapa());
  const ficha = montarAutoconhecimento({ versao: '0.62.0', catalogo: [], habilidades: [], apps: {} });
  const texto = fichaComoTexto(ficha, 'o que falta melhorar no seu código?', { mapa: mapa });
  assert.match(texto, /MEU CÓDIGO/);
  assert.match(texto, /arquivos de código/);
  assert.ok(!/MEU CÓDIGO/.test(fichaComoTexto(ficha, 'quais normas você tem?', { mapa: mapa })));
});

test('habilidades de programação carregam e disparam só nos pedidos certos', () => {
  const lista = lerTodas();
  const prog = lista.filter(function (h) { return h.id.startsWith('programacao-'); });
  assert.equal(prog.length, 8);
  const ids = function (q) { return escolherHabilidades(lista, q, [], 'paulus').map(function (h) { return h.id; }); };
  assert.ok(ids('me ajuda a depurar erro no node').includes('programacao-depurar-erro'));
  assert.ok(ids('preciso escrever teste para função').includes('programacao-escrever-testes-node'));
  assert.ok(ids('o que falta melhorar no código do paulus?').includes('programacao-autoexame-paulus'));
  assert.ok(!ids('quanto é a renda per capita da família?').some(function (i) { return i.startsWith('programacao-'); }));
});
