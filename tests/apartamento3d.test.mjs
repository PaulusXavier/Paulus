import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const sandbox = { window: {} };
vm.runInNewContext(readFileSync(new URL('../console/apartamento3d.js', import.meta.url), 'utf8'), sandbox);
const A = sandbox.window.PaulusApto3D;
const P = A.planta;

test('apartamento 3D: a pegada com paredes fecha os 64,25 m² do contrato e do folder', () => {
  assert.equal(P.areaPrivativa, 64.25);
  assert.equal(P.areaReal, 118.6);
  assert.ok(Math.abs(A.pegada() - 64.25) < 0.15, `pegada ${A.pegada()}`);
  const r = A.areas();
  assert.ok(r.total > 58 && r.total < 64.25, `soma dos cômodos ${r.total}`);   // eixo a eixo, sem a faixa das paredes
});

test('apartamento 3D: quadro de ambientes igual ao do folder (1 a 11) e composição do contrato', () => {
  const nomes = {
    1: 'Sala de jantar', 2: 'Sala de estar', 3: 'Cozinha americana', 4: 'Área técnica', 5: 'Área de serviço', 6: 'Varanda gourmet',
    7: 'WC social', 8: 'Home office', 9: 'Quarto', 10: 'Suíte master', 11: 'WC suíte'
  };
  for (const [n, nome] of Object.entries(nomes)) {
    const c = P.comodos.find((x) => x.n === Number(n));
    assert.ok(c, `falta o ambiente ${n}`);
    assert.equal(c.nome, nome);
  }
  assert.equal(P.comodos.filter((c) => c.n > 0).length, 11);
  assert.equal(P.comodos.filter((c) => /^quarto$|^suite$/.test(c.id)).length, 2);   // 2 quartos, um deles suíte
});

test('apartamento 3D: cômodos não se sobrepõem e ficam dentro do contorno da laje', () => {
  const rs = [];
  for (const c of P.comodos) for (const q of c.rects) { assert.ok(q[2] > q[0] && q[3] > q[1], c.id); rs.push([c.id, q]); }
  for (let i = 0; i < rs.length; i++) for (let j = i + 1; j < rs.length; j++) {
    const a = rs[i][1], b = rs[j][1];
    const w = Math.min(a[2], b[2]) - Math.max(a[0], b[0]), h = Math.min(a[3], b[3]) - Math.max(a[1], b[1]);
    assert.ok(!(w > 1e-9 && h > 1e-9), `${rs[i][0]} x ${rs[j][0]}`);
  }
  // o contorno é a união de três retângulos: confere cantos e centro de cada cômodo (com folga de 1 mm para dentro)
  const noContorno = (x, y) => P.contorno.some((k) => x >= k[0] && x <= k[2] && y >= k[1] && y <= k[3]);
  for (const [id, q] of rs) {
    const e = 0.001, xs = [q[0] + e, (q[0] + q[2]) / 2, q[2] - e], ys = [q[1] + e, (q[1] + q[3]) / 2, q[3] - e];
    for (const x of xs) for (const y of ys) assert.ok(noContorno(x, y), `${id} fora do contorno em ${x},${y}`);
  }
  // os cômodos cobrem a laje inteira (sem buracos)
  const laje = P.contorno.reduce((t, k) => t + (k[2] - k[0]) * (k[3] - k[1]), 0);
  assert.ok(Math.abs(laje - A.areas().total) < 0.05, `laje ${laje} x cômodos ${A.areas().total}`);
});

test('apartamento 3D: disposição do folder (quem fica ao lado de quem; no 3D y cresce para cima, então o topo do folder é o maior y)', () => {
  const c = (id) => P.comodos.find((x) => x.id === id);
  const D = P.profundidade;
  assert.ok(Math.abs(c('varanda').y1 - D) < 1e-9 && Math.abs(c('tecnica').y1 - D) < 1e-9);       // varanda e área técnica no topo do desenho
  assert.ok(c('tecnica').x1 <= c('varanda').x0 + 1e-9);                                           // área técnica ao lado da varanda
  assert.ok(c('servico').y1 <= c('tecnica').y0 + 1e-9);                                           // serviço logo abaixo da área técnica
  assert.ok(c('sala').y1 <= c('varanda').y0 + 1e-9);                                              // estar abaixo da varanda
  assert.ok(c('quarto').x0 >= c('sala').x1 - 1e-9);                                               // quarto à direita da sala
  assert.ok(c('suite').x0 >= c('quarto').x1 - 1e-9);                                              // suíte à direita do quarto
  assert.ok(c('bsuite').x1 <= c('suite').x1 && c('bsuite').y1 <= c('office').y0 + 1e-9);          // WC da suíte abaixo do home office
  assert.ok(c('entrada').x0 === c('bsocial').x1 && c('entrada').x1 === c('bsuite').x0);           // entrada entre os dois WCs
  assert.ok(Math.abs(c('entrada').y0) < 1e-9);                                                    // entrada na borda de baixo do desenho
  assert.equal(c('suite').rects.length, 2);                                                       // suíte em L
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
    for (const [x, y] of [[1, 1], [6.5, 3.9], [10, 6.5]]) {
      const s = A.projetar(cam, x, y, 0), q = A.planoDe(cam, s[0], s[1]);
      assert.ok(Math.abs(q[0] - x) < 1e-6 && Math.abs(q[1] - y) < 1e-6, `${yaw}/${pitch} ${x},${y}`);
    }
  }
  const Dp = P.profundidade;                          // y do 3D = D - y do desenho do folder
  assert.equal(A.comodoEm(2.5, Dp - 0.5).id, 'varanda');
  assert.equal(A.comodoEm(10, Dp - 4).id, 'suite');
  assert.equal(A.comodoEm(10, Dp - 6.2).id, 'suite'); // parte de baixo do L
  assert.equal(A.comodoEm(7.5, Dp - 6.2).id, 'bsuite');
  assert.equal(A.comodoEm(6, Dp - 2).id, 'quarto');
  assert.equal(A.comodoEm(10, Dp - 1), null);         // vazio acima da suíte (fora do apartamento)
  assert.equal(A.comodoEm(20, 20), null);
});
