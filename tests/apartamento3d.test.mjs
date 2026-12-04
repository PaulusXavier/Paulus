import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const sandbox = { window: {} };
vm.runInNewContext(readFileSync(new URL('../console/apartamento3d.js', import.meta.url), 'utf8'), sandbox);
const A = sandbox.window.PaulusApto3D;
const P = A.planta;

test('apartamento 3D: os cômodos somam a área privativa do contrato (64,25 m²)', () => {
  const r = A.areas();
  assert.equal(r.total, 64.25);
  assert.equal(P.areaPrivativa, 64.25);
  assert.ok(Math.abs(P.largura * P.profundidade - 64.25) < 1e-3);
  assert.equal(r.lista.length, 9);
});

test('apartamento 3D: composição do contrato (1 suíte, 1 quarto, 2 banheiros, sala, cozinha, lavanderia, varanda)', () => {
  const ids = P.comodos.map((c) => c.id).sort();
  for (const id of ['varanda', 'sala', 'cozinha', 'lav', 'suite', 'quarto', 'bsuite', 'bsocial']) assert.ok(ids.includes(id), id);
  assert.equal(P.comodos.filter((c) => /^quarto|^suite/.test(c.id)).length, 2);
});

test('apartamento 3D: cômodos não se sobrepõem e ficam dentro do contorno', () => {
  const c = P.comodos;
  for (const a of c) assert.ok(a.x0 >= 0 && a.y0 >= 0 && a.x1 <= P.largura + 1e-9 && a.y1 <= P.profundidade + 1e-9 && a.x1 > a.x0 && a.y1 > a.y0, a.id);
  for (let i = 0; i < c.length; i++) for (let j = i + 1; j < c.length; j++) {
    const w = Math.min(c[i].x1, c[j].x1) - Math.max(c[i].x0, c[j].x0), h = Math.min(c[i].y1, c[j].y1) - Math.max(c[i].y0, c[j].y0);
    assert.ok(!(w > 1e-9 && h > 1e-9), `${c[i].id} x ${c[j].id}`);
  }
});

test('apartamento 3D: aberturas cabem dentro da parede e alturas fazem sentido', () => {
  for (const w of A.paredes) {
    const horiz = w.y0 === w.y1, a0 = horiz ? w.x0 : w.y0, a1 = horiz ? w.x1 : w.y1;
    const abs = w.ab.slice().sort((p, q) => p.de - q.de);
    abs.forEach((o, i) => {
      assert.ok(o.de >= a0 && o.ate <= a1 && o.ate > o.de, `${w.id} abertura ${i}`);
      assert.ok(o.z0 >= 0 && o.z1 <= P.peDireito && o.z1 > o.z0, `${w.id} altura ${i}`);
      if (i) assert.ok(o.de >= abs[i - 1].ate, `${w.id} aberturas sobrepostas`);
    });
  }
});

test('apartamento 3D: parede de 13 cm, pé-direito 2,60 m e guarda-corpo de 1,20 m (memorial)', () => {
  assert.equal(P.parede, 0.13);
  const g = A.geometria();
  const maxZ = Math.max(...g.caixas.filter((b) => b.tipo === 'parede').map((b) => b.z1));
  assert.equal(maxZ, 2.6);
  assert.equal(Math.max(...g.caixas.filter((b) => b.tipo === 'guarda').map((b) => b.z1)), 1.2);
  assert.ok(g.vidros.some((v) => v.tipo === 'correr') && g.vidros.some((v) => v.tipo === 'balancim') && g.vidros.some((v) => v.tipo === 'guarda'));
  for (const b of g.caixas.concat(g.moveis)) assert.ok(b.x1 > b.x0 && b.y1 > b.y0 && b.z1 > b.z0, 'caixa vazia');
});

test('apartamento 3D: câmera ortonormal e o toque na tela volta ao ponto certo do piso', () => {
  for (const [yaw, pitch] of [[0.52, 0.84], [0, 1.5], [1.5708, 0.2], [-2, 0.5]]) {
    const b = A.base(yaw, pitch), dot = (p, q) => p[0] * q[0] + p[1] * q[1] + p[2] * q[2];
    assert.ok(Math.abs(dot(b.c, b.c) - 1) < 1e-9 && Math.abs(dot(b.r, b.r) - 1) < 1e-9 && Math.abs(dot(b.u, b.u) - 1) < 1e-9);
    assert.ok(Math.abs(dot(b.c, b.r)) < 1e-9 && Math.abs(dot(b.c, b.u)) < 1e-9 && Math.abs(dot(b.r, b.u)) < 1e-9);
    const cam = { yaw, pitch, s: 40, cx: 300, cy: 200 };
    for (const [x, y] of [[1, 1], [6.5, 3.9], [8.8, 6.5]]) {
      const s = A.projetar(cam, x, y, 0), q = A.planoDe(cam, s[0], s[1]);
      assert.ok(Math.abs(q[0] - x) < 1e-6 && Math.abs(q[1] - y) < 1e-6, `${yaw}/${pitch} ${x},${y}`);
    }
  }
  assert.equal(A.comodoEm(1, 1).id, 'varanda');
  assert.equal(A.comodoEm(7, 1).id, 'suite');
  assert.equal(A.comodoEm(8, 6).id, 'quarto');
  assert.equal(A.comodoEm(20, 20), null);
});
