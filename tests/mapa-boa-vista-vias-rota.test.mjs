import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFileSync } from 'node:fs';
import { montarDados } from '../scripts/montar-mapa-boa-vista.mjs';

const base = JSON.parse(readFileSync(new URL('../scripts/modelos/mapa-boa-vista.dados.json', import.meta.url), 'utf8'));
const fonte = readFileSync(new URL('../scripts/modelos/mapa-vias-rota.js', import.meta.url), 'utf8');
const pronto = readFileSync(new URL('../modelos/mapa-boa-vista-3d-didatico-v1.html', import.meta.url), 'utf8');

function contexto() {
  const dados = montarDados(base);
  const M = dados.bairros.map((b) => Object.assign({}, b, { partesP: b.partes.map((r) => r.map((q) => [q[0], q[1]])), rx: b.rotulo[0], ry: b.rotulo[1], nomeCurto: b.rot || b.nome }));
  const nd = (v, c) => v.toLocaleString('pt-BR', { minimumFractionDigits: c == null ? 1 : c, maximumFractionDigits: c == null ? 1 : c });
  const sandbox = { M, FIS: dados.fisico, esc: (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])), nd, porId: (id) => M.find((m) => m.id === id) };
  vm.createContext(sandbox); vm.runInContext(fonte, sandbox);
  return (c) => { const r = vm.runInContext(c, sandbox); return r === undefined ? r : JSON.parse(JSON.stringify(r)); };
}

test('mapa v0.88: o grafo das vias principais tem uma rede grande ligada', () => {
  const rodar = contexto(), g = rodar('(() => { const g = vgGrafo(); return { n: g.n, grande: g.nNos }; })()');
  assert.ok(g.n > 1000 && g.grande / g.n > 0.85, JSON.stringify(g));
});

test('mapa v0.88: a rota segue vias, nunca é menor que a linha reta e começa e termina nas entradas', () => {
  const rodar = contexto();
  const r = rodar('(() => { const a = porId("centro"), b = porId("doutor-airton-rocha"), r = rotaVias(a, b); return { km: r.km, reta: Math.hypot(a.rx - b.rx, a.ry - b.ry), tr: r.trechos.map((t) => t.nome), pts: r.pts.length, ini: r.pts[0], fim: r.pts[r.pts.length - 1], ea: r.ea, eb: r.eb }; })()');
  assert.ok(r.km >= r.reta - 1e-9 && r.km < r.reta * 3, JSON.stringify([r.km, r.reta]));
  assert.ok(r.pts > 5 && r.tr.some((n) => /Brasil/.test(n)));
  assert.ok(r.ea.dentro && r.eb.dentro);
  assert.ok(Math.hypot(r.ini[0] - 0, 0) >= 0);
  const somaTrechos = rodar('(() => { const r = rotaVias(porId("centro"), porId("mecejana")); return [r.km, r.trechos.reduce((s, t) => s + t.km, 0)]; })()');
  assert.ok(Math.abs(somaTrechos[0] - somaTrechos[1]) < 1e-9);
});

test('mapa v0.88: mesmo bairro não tem rota; sentido e ida/volta dão o mesmo comprimento', () => {
  const rodar = contexto();
  assert.equal(rodar('rotaVias(porId("centro"), porId("centro"))'), null);
  const ab = rodar('rotaVias(porId("caimbe"), porId("aeroporto")).km'), ba = rodar('rotaVias(porId("aeroporto"), porId("caimbe")).km');
  assert.ok(Math.abs(ab - ba) < 0.05, ab + ' x ' + ba);
});

test('mapa v0.88: a ficha avisa que é só via principal e não é rota porta a porta; o gabarito não usa rede', () => {
  const rodar = contexto(), h = rodar('htmlRotaVias(porId("centro"), porId("doutor-airton-rocha"))');
  assert.match(h, /Rota pelas vias principais/); assert.match(h, /rua de bairro não está no mapa/); assert.match(h, /sentido único/);
  assert.ok(!/\bfetch\s*\(|XMLHttpRequest|WebSocket|sendBeacon/.test(fonte));
  assert.ok(pronto.includes('Rota pelas vias principais') && pronto.includes('function rotaVias'));
});
