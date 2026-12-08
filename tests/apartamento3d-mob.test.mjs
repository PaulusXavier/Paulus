import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const sandbox = { window: {} };
for (const f of ['apartamento3d-mob.js', 'apartamento3d.js']) vm.runInNewContext(readFileSync(new URL('../console/' + f, import.meta.url), 'utf8'), sandbox);
const A = sandbox.window.PaulusApto3D, M = sandbox.window.PaulusAptoMob;
M.ligar(A);

test('mobília: o layout de exemplo cabe inteiro na planta (nada fora, nada em porta)', () => {
  const L = M.exemplo();
  assert.ok(L.length >= 30);
  for (const p of L) { const v = M.validar(p, L); assert.equal(v.est, 'ok', `${p.t} ${p.x},${p.y}: ${v.msg}`); }
});

test('mobília: catálogo com medidas plausíveis e todas as peças geram caixas', () => {
  for (const it of M.catalogo) {
    assert.ok(it.w > 0.2 && it.w < 3 && it.d > 0.05 && it.d < 2.5 && it.h > 0 && it.h < 2.3, it.t);
    const caixas = M.caixas({ id: 'x', t: it.t, x: 1, y: 1, r: 0 });
    assert.ok(caixas.length >= 1, it.t);
    for (const b of caixas) { assert.ok(b.x1 > b.x0 && b.y1 > b.y0 && b.z1 > b.z0, it.t); assert.ok(b.x0 >= 1 - it.w / 2 - 0.03 && b.x1 <= 1 + it.w / 2 + 0.03, it.t + ' passou da pegada'); }
  }
});

test('mobília: giro de 90° troca largura e profundidade; as caixas ficam dentro da pegada', () => {
  const p = { id: 'a', t: 'sofa3', x: 3, y: 4, r: 1 }, q = M.pegada(p);
  assert.ok(Math.abs((q[2] - q[0]) - 0.92) < 1e-9 && Math.abs((q[3] - q[1]) - 2.1) < 1e-9);
  for (const b of M.caixas(p)) assert.ok(b.x0 >= q[0] - 1e-6 && b.x1 <= q[2] + 1e-6 && b.y0 >= q[1] - 1e-6 && b.y1 <= q[3] + 1e-6);
});

test('mobília: parede, fora do apartamento, móvel e porta são reconhecidos', () => {
  assert.equal(M.validar({ id: 'a', t: 'cama', x: -1, y: 3, r: 0 }, []).est, 'fora');                         // fora da planta
  assert.equal(M.validar({ id: 'a', t: 'cama', x: 6.5, y: 3.2, r: 0 }, []).est, 'fora');                       // atravessa a parede da circulação
  assert.equal(M.validar({ id: 'a', t: 'guardaRoupa', x: 5.5, y: 3.6, r: 2 }, []).est, 'porta');              // na frente da porta do quarto
  const a = { id: 'a', t: 'mesaJantar4', x: 3.4, y: 1.0, r: 0 }, b = { id: 'b', t: 'mesaJantar4', x: 3.6, y: 1.1, r: 0 };
  assert.equal(M.validar(b, [a]).est, 'fora');
  b.x = 3.4; b.y = 1.0 + 0.8; assert.equal(M.validar(b, [a]).est, 'ok');
  // TV sobre o rack não bate no rack; tapete não conta como obstáculo
  const rack = { id: 'r', t: 'rack', x: 3, y: 4, r: 0 }, tv = { id: 't', t: 'tvRack', x: 3, y: 4, r: 0 }, tap = { id: 'p', t: 'tapete', x: 3, y: 4, r: 0 };
  assert.equal(M.validar(tv, [rack]).est, 'ok'); assert.equal(M.validar(tap, [rack]).est, 'ok');
});

test('mobília: encaixe na parede (até 12 cm) e achar lugar ao girar', () => {
  const p = { id: 'a', t: 'sofa3', x: 1.58 + 0.065 + 0.46 + 0.07, y: 4.2, r: 1 };   // 7 cm da parede oeste da sala
  const s = M.encaixar(p, []);
  assert.ok(s.colou && Math.abs(s.x - (1.58 + 0.065 + 0.46)) < 0.006, `x ${s.x}`);
  const longe = { id: 'a', t: 'sofa3', x: 3, y: 4.2, r: 1 }; assert.equal(M.encaixar(longe, []).colou, false);
});

test('mobília: colocar peça nova no cômodo escolhido, e não quando não cabe', () => {
  const L = M.exemplo(), r = M.posicionarNoComodo('sofa2', 'quarto', L);
  assert.ok(r.cabe); assert.equal(r.sala, 'quarto');
  const p = Object.assign({ id: 'n', t: 'sofa2' }, r.lugar); assert.notEqual(M.validar(p, L).est, 'fora');
  assert.equal(M.posicionarNoComodo('cama', 'bsocial', L).cabe, false);   // cama no WC social não cabe
});

test('mobília: serializar e normalizar (formato, limites, ids, cor, preço)', () => {
  const L = M.exemplo(), s = M.serializar(L);
  assert.equal(s.v, 1); assert.equal(s.p.length, L.length);
  assert.equal(JSON.stringify(M.normalizar(JSON.parse(JSON.stringify(s.p)))), JSON.stringify(s.p));
  const ruim = M.normalizar([{ t: 'nao-existe', x: 1, y: 1 }, null, 7, { t: 'cama', x: 'a', y: 1 }, { t: 'cama', x: 99999, y: 1, r: 9, w: -3, c: [999, -5, 'x'], p: 1234.567, id: 'a b' }]);
  assert.equal(ruim.length, 1); assert.equal(ruim[0].x, 20); assert.ok(ruim[0].r >= 0 && ruim[0].r <= 3); assert.equal(ruim[0].w, undefined);
  assert.equal(ruim[0].c.join(','), '255,0,0'); assert.equal(ruim[0].p, 1234.57); assert.match(ruim[0].id, /^[\w-]{1,24}$/);
  assert.equal(M.normalizar(Array.from({ length: 400 }, () => ({ t: 'cama', x: 1, y: 1 }))).length, 150);
  assert.equal(M.normalizar('lixo').length, 0);
});

test('mobília: inventário agrupa iguais e soma só os preços informados', () => {
  const L = [{ id: 'a', t: 'cadeira', x: 1, y: 1, r: 0, p: 100 }, { id: 'b', t: 'cadeira', x: 2, y: 1, r: 0 }, { id: 'c', t: 'cama', x: 3, y: 1, r: 0, p: 2500.5 }];
  const inv = M.inventario(L);
  assert.equal(inv.pecas, 3); assert.equal(inv.linhas.length, 2); assert.equal(inv.linhas.find((l) => l.t === 'cadeira').n, 2); assert.equal(inv.total, 2600.5); assert.equal(inv.comPreco, 2);
});

test('mobília: ligada ao painel (index, sw, build, apartamento.js)', () => {
  const ler = (f) => readFileSync(new URL('../' + f, import.meta.url), 'utf8');
  assert.ok(ler('sw.js').includes("'apartamento3d-mob.js'")); assert.ok(ler('scripts/build.mjs').includes("'apartamento3d-mob.js'"));
  const idx = ler('console/index.html'); assert.ok(idx.indexOf('apartamento3d-mob.js') > 0 && idx.indexOf('apartamento3d-mob.js') < idx.indexOf('"apartamento3d.js"'));
  assert.match(ler('console/apartamento.js'), /salvarMob/);
});
