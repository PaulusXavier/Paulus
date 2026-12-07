import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';

const raiz = new URL('../', import.meta.url);
const ler = (c) => readFileSync(new URL(c, raiz), 'utf8');
const gl = ler('console/apartamento3d-gl.js');

// A função do sol é pura: extrai do módulo (que importa o three.js do navegador) e roda aqui.
const trecho = gl.slice(gl.indexOf('function lim('), gl.indexOf('function criar('));
const solPlano = new Function(trecho.replace(/export function/g, 'function') + '\nreturn solPlano;')();

test('apartamento 3D (WebGL): sol de dezembro em Boa Vista, varanda ao nascente (leste = +y da maquete)', () => {
  const manha = solPlano(8), meio = solPlano(12), tarde = solPlano(16.5), noite = solPlano(22);
  assert.ok(manha.y > 0.5 && tarde.y < -0.5, 'de manhã o sol vem do lado da varanda (+y), à tarde do lado oposto');
  assert.ok(manha.z > 0 && tarde.z > 0, 'sol acima do horizonte de manhã e à tarde');
  assert.ok(meio.elevacao * 180 / Math.PI > 60 && meio.elevacao * 180 / Math.PI < 70, `elevação ao meio-dia ${meio.elevacao}`);   // 90 - |2,8 - (-22,8)| ≈ 64°
  assert.ok(meio.x > 0.3, 'em dezembro, ao meio-dia, o sol está ao sul (+x da maquete)');
  assert.ok(noite.z < 0, 'às 22 h o sol está abaixo do horizonte');
  for (const s of [manha, meio, tarde, noite]) assert.ok(Math.abs(Math.hypot(s.x, s.y, s.z) - 1) < 1e-9, 'vetor unitário');
});

test('apartamento 3D (WebGL): módulo, three.js local e cache offline estão ligados', () => {
  assert.match(gl, /import \* as THREE from '\.\/three\.module\.min\.js'/);
  assert.ok(existsSync(new URL('vendor/three.module.min.js', raiz)) && existsSync(new URL('vendor/three.LICENSE.md', raiz)));
  const sw = ler('sw.js'), build = ler('scripts/build.mjs');
  for (const f of ['apartamento3d-gl.js', 'three.module.min.js']) {
    assert.ok(sw.includes("'" + f + "'"), 'sw.js sem ' + f);
    assert.ok(build.includes("'" + f + "'"), 'build.mjs sem ' + f);
  }
  assert.match(build, /vendor', 'three\.module\.min\.js'/);
  // o painel carrega o motor como script de módulo (a CSP só aceita arquivos do próprio site) e mantém a maquete 2D como reserva
  const a3 = ler('console/apartamento3d.js');
  assert.match(a3, /sc\.type = 'module'/);
  assert.match(a3, /apartamento3d-gl\.js/);
  assert.match(ler('console/apartamento.js'), /PaulusApto3D\.montar\(\{ tour: SITE\.tour \}\)/);
});

test('apartamento 3D (WebGL): passeio colide com paredes, guarda-corpo e mobília; a porta de correr da varanda abre', () => {
  assert.match(gl, /COLIS_MOV/);
  assert.match(gl, /tipo !== 'guarda'\) return;/);                 // só o vidro do guarda-corpo bloqueia
  assert.match(gl, /walk && v\.tipo === 'correr'/);                // porta de correr meio aberta no passeio
  assert.match(gl, /RAIO = 0\.2/);
});

test('apartamento 3D (WebGL): visão do condomínio com 5 torres de 4 pavimentos e o A301 no 3º andar da Torre A', () => {
  assert.match(gl, /NPAV = 4/);
  for (const l of ['A', 'B', 'C', 'D']) assert.match(gl, new RegExp("torreCruz\\('" + l + "'"));
  assert.match(gl, /'Torre E'/);
  assert.match(gl, /destaque && a\[0\] === '01' \? 2 : -1/);        // ala 01, índice 2 = 3º andar
  const a3 = ler('console/apartamento3d.js');
  assert.match(a3, /chip\('🏢 Condomínio', 'cam', 'condo'/);
  assert.match(a3, /sem escala/);
});
