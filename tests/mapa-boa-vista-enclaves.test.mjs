import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFileSync } from 'node:fs';

// Mapa 3D de Boa Vista: enclaves (bairro inteiro dentro de outro) viram furo no bairro de fora.
// Antes, Mecejana cobria a Vila Militar e Paraviana cobria a Vila dos Suboficiais: o enclave ficava escondido e o clique caía no bairro de fora.

const arquivo = (c) => readFileSync(new URL('../' + c, import.meta.url), 'utf8');
const html = arquivo('modelos/mapa-boa-vista-3d-didatico-v1.html');
const gabarito = arquivo('scripts/modelos/mapa-boa-vista.modelo.html');

function pura() {
  const a = gabarito.indexOf('// <<GEOM-PURA'), b = gabarito.indexOf('// GEOM-PURA>>');
  assert.ok(a > 0 && b > a, 'marcadores da parte pura da geometria');
  const ctx = {};
  vm.runInNewContext(gabarito.slice(a, b) + '\nthis.f = { triangular, ligarFuro, costurarFuros, achaFuros, dentroDoAnel, areaAnel };', ctx);
  return ctx.f;
}
function dados() {
  const i = html.indexOf('const DADOS = '), j = html.indexOf('\n', i);
  return JSON.parse(html.slice(i + 'const DADOS = '.length, j).replace(/;\s*$/, ''));
}
const antiHorario = (r) => { let s = 0; for (let i = 0, j = r.length - 1; i < r.length; j = i++) s += r[j][0] * r[i][1] - r[i][0] * r[j][1]; return s < 0 ? r.slice().reverse() : r; };
const areaTriangulos = (pts, tri) => { let s = 0; for (let k = 0; k < tri.length; k += 3) { const a = pts[tri[k]], b = pts[tri[k + 1]], c = pts[tri[k + 2]]; s += Math.abs((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])) / 2; } return s; };

test('geometria: um quadrado com furo é triangulado sem cobrir o furo', () => {
  const { triangular, ligarFuro, areaAnel, dentroDoAnel } = pura();
  const fora = [[0, 0], [10, 0], [10, 10], [0, 10]];
  const furo = [[4, 4], [4, 6], [6, 6], [6, 4]];                            // horário
  const costurado = ligarFuro(fora, furo);
  assert.ok(costurado.length > fora.length + furo.length, 'a ponte entrou no anel');
  const tri = triangular(costurado);
  assert.ok(Math.abs(areaTriangulos(costurado, tri) - (100 - 4)) < 1e-6, 'área = fora − furo');
  for (let k = 0; k < tri.length; k += 3) {
    const c = [0, 1].map((e) => (costurado[tri[k]][e] + costurado[tri[k + 1]][e] + costurado[tri[k + 2]][e]) / 3);
    assert.ok(!dentroDoAnel(c, furo), 'nenhum triângulo dentro do furo');
  }
  assert.equal(areaAnel(fora), 100);
  assert.ok(Math.abs(areaTriangulos(fora, triangular(fora)) - 100) < 1e-9, 'sem furo, o resultado é o de sempre');
});

test('geometria: furo que não cabe (cruza a borda) é ignorado em vez de estragar o bairro', () => {
  const { ligarFuro } = pura();
  const fora = [[0, 0], [10, 0], [10, 10], [0, 10]];
  const furoFora = [[20, 20], [20, 22], [22, 22], [22, 20]];
  const r = ligarFuro(fora, furoFora);
  assert.ok(r.length >= fora.length, 'não quebra');
});

test('mapa de Boa Vista: cada enclave real vira furo no bairro de fora e a área fecha', () => {
  const { triangular, costurarFuros, achaFuros, dentroDoAnel, areaAnel } = pura();
  const M = dados().bairros.map((b) => ({ ...b, partesP: b.partes.map(antiHorario) }));
  achaFuros(M);
  const por = Object.fromEntries(M.map((m) => [m.nome, m]));
  const nomes = (m) => m.furos.map((f) => f.de.nome);
  assert.ok(nomes(por['Mecejana']).includes('Vila Militar do Exército'), 'Vila Militar é enclave de Mecejana');
  assert.ok(nomes(por['Paraviana']).includes('Vila dos Suboficiais e Sargentos da Aeronáutica'), 'Suboficiais é enclave de Paraviana');
  // só esses dois bairros têm enclave; a Vila Militar tem 2 anéis dentro de Mecejana e a dos Suboficiais 1 dentro de Paraviana
  assert.deepEqual(M.filter((m) => m.furos.length).map((m) => m.nome).sort(), ['Mecejana', 'Paraviana']);
  assert.equal(M.reduce((n, m) => n + m.furos.length, 0), 3);
  for (const m of M.filter((x) => x.furos.length)) {
    for (const f of m.furos) {
      const rh = m.partesP[f.parte];
      assert.ok(f.anel.every((q) => dentroDoAnel(q, rh)), m.nome + ': furo dentro do anel de fora');
      assert.ok(areaAnel(f.anel) < areaAnel(rh), m.nome + ': furo menor que o bairro');
    }
    // cada parte costura os seus furos e a área dos triângulos = área de fora − furos
    m.partesP.forEach((rh, k) => {
      const meus = m.furos.filter((f) => f.parte === k), { topo, usados } = costurarFuros(rh, meus.map((f) => f.anel));
      assert.equal(usados.length, meus.length, m.nome + ': todos os furos da parte ganharam ponte');
      const tira = meus.reduce((n, f) => n + areaAnel(f.anel), 0);
      const tri = triangular(topo);
      assert.ok(Math.abs(areaTriangulos(topo, tri) - (areaAnel(rh) - tira)) < 1e-6 * areaAnel(rh) + 1e-9, m.nome + ': área da parte ' + k + ' fecha');
      for (let q = 0; q < tri.length; q += 3) {
        const c = [0, 1].map((e) => (topo[tri[q]][e] + topo[tri[q + 1]][e] + topo[tri[q + 2]][e]) / 3);
        m.furos.filter((f) => f.parte === k).forEach((f) => assert.ok(!dentroDoAnel(c, f.anel), m.nome + ': triângulo dentro do furo de ' + f.de.nome));
      }
    });
  }
});

test('mapa de Boa Vista: o gabarito chama achaFuros antes de montar a geometria e o HTML gerado leva o mesmo código', () => {
  assert.ok(gabarito.indexOf('achaFuros(M);') > gabarito.indexOf('// GEOM-PURA>>'));
  assert.ok(html.includes('function achaFuros(') && html.includes('function ligarFuro('));
});
