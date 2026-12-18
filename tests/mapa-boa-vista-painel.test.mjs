// Mapa 3D de Boa Vista, aba Painel (sem mudar a versão do Paulus): contas puras do painel e ligação com o gabarito e com o arquivo pronto.
import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFileSync } from 'node:fs';

const js = readFileSync(new URL('../scripts/modelos/mapa-painel.js', import.meta.url), 'utf8');
const gab = readFileSync(new URL('../scripts/modelos/mapa-boa-vista.modelo.html', import.meta.url), 'utf8');
const pronto = readFileSync(new URL('../modelos/mapa-boa-vista-3d-didatico-v1.html', import.meta.url), 'utf8');

// só as funções puras (de "// ---- contas" até "// ---- faixa do histograma"), com nf e nd do mapa
const contas = js.slice(js.indexOf('// ---------------------------------------------------------------- contas'), js.indexOf('// ---------------------------------------------------------------- faixa do histograma'));
const ctx = vm.createContext({ M: [], METRICAS: {}, norm: () => 0, corDe: () => [0, 0, 0], rgb: () => '', fmtRs: (v) => 'R$ ' + v, metrica: 'x', PN: {}, PN_NB: 8,
  nf: (v) => Math.round(v).toLocaleString('pt-BR'), nd: (v, c) => v.toLocaleString('pt-BR', { minimumFractionDigits: c, maximumFractionDigits: c }) });
vm.runInContext(contas, ctx);
const f = (n) => vm.runInContext(n, ctx);

test('painel: resumo, quantis e correlação', () => {
  const r = f('pnResumo')([1, 2, 3, 4, 10].map((v) => ({ v })));
  assert.deepEqual([r.n, r.soma, r.med, r.min, r.max], [5, 20, 3, 1, 10]);
  assert.equal(f('pnQuantil')([0, 10], 0.25), 2.5);
  const p = f('pnPearson')([1, 2, 3, 4], [2, 4, 6, 8]);
  assert.ok(Math.abs(p.r - 1) < 1e-12 && Math.abs(p.a - 2) < 1e-12 && Math.abs(p.b) < 1e-12);
  assert.equal(f('pnPearson')([1, 1, 1], [1, 2, 3]), null);        // sem variação não há correlação
  assert.equal(f('pnPearson')([1, 2], [1, 2]), null);              // poucos pontos
});

test('painel: postos com empate dividem a posição e o Spearman não é puxado por um valor enorme', () => {
  assert.deepEqual(Array.from(f('pnPostos')([10, 20, 20, 30])), [1, 2.5, 2.5, 4]);
  const x = [1, 2, 3, 4, 5, 6], y = [10, 20, 30, 40, 50, 100000];
  const sp = f('pnPearson')(f('pnPostos')(x), f('pnPostos')(y));
  assert.ok(Math.abs(sp.r - 1) < 1e-12);
  assert.ok(f('pnPearson')(x, y).r < 0.99);
});

test('painel: força da relação e números curtos', () => {
  const g = f('pnForca');
  assert.deepEqual(Array.from([0.1, -0.3, 0.5, -0.7, 0.95].map(g)), ['praticamente nenhuma', 'fraca', 'moderada', 'forte', 'muito forte']);
  assert.equal(f('pnf')(81), '81');
  assert.equal(f('pnf')(0.5), '0,5');
  assert.equal(f('pnf')(null), '–');
  assert.equal(f('pnf')(12.34), '12,3');
});

test('painel: o gabarito tem a aba, o marcador, o gancho da faixa e a posição na dica', () => {
  assert.ok(gab.includes('id="aba-painel"') && gab.includes('/*__PAINEL__*/'));
  assert.match(gab, /aba === "painel"\) htmlPainel\(c\)/);
  assert.match(gab, /typeof FAIXA_FORA === "function" && FAIXA_FORA\(m\)/);
  assert.match(gab, /typeof rankTxt === "function"/);
});

test('painel: o arquivo pronto traz o código no lugar do marcador, sem rede e sem gravar no navegador', () => {
  assert.ok(!pronto.includes('/*__PAINEL__*/'));
  assert.ok(pronto.includes('function htmlPainel') && pronto.includes('function FAIXA_FORA'));
  assert.ok(!/fetch\(|XMLHttpRequest|localStorage|sessionStorage|indexedDB/.test(js));
  assert.match(js, /nada de pessoa|nenhum dado de pessoa/);
});

test('painel: perfil do bairro (posição, não nota) e soma ou mediana por zona', () => {
  assert.ok(pronto.includes('function pnPerfil') && pronto.includes('function pnPorZona'));
  assert.match(js, /É posição, não nota/);
  assert.match(js, /Mediana dos bairros de cada zona, não o índice da zona/);
});
