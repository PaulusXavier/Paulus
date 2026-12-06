import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { juntar } from '../scripts/build.mjs';
import { MAPA_RR_GEO } from '../shared/mapa-rr-geo.mjs';
import { respostaDeMapaRR, RR_VIZINHOS } from '../shared/mapa-rr-saber.mjs';

const T = (q) => (respostaDeMapaRR(q) || {}).texto || '';

test('mapa RR: vizinhança é simétrica e cobre os 15 municípios', () => {
  const nomes = MAPA_RR_GEO.municipios.map((m) => m.n).sort();
  assert.deepEqual(Object.keys(RR_VIZINHOS).sort(), nomes);
  for (const [a, vs] of Object.entries(RR_VIZINHOS)) for (const b of vs) assert.ok(RR_VIZINHOS[b].includes(a), a + ' <-> ' + b);
});

test('mapa RR: vizinhança confere com o contorno (limite compartilhado > 3 km)', () => {
  const G = MAPA_RR_GEO.municipios, TH = 4;
  const seg = (m) => { const e = []; m.p.forEach((pt) => { const r = pt[0]; for (let k = 0; k < r.length; k += 2) { const k2 = (k + 2) % r.length; e.push([r[k], r[k + 1], r[k2], r[k2 + 1]]); } }); return e; };
  const d = (px, py, [x1, y1, x2, y2]) => { const dx = x2 - x1, dy = y2 - y1, l2 = dx * dx + dy * dy; let t = l2 ? ((px - x1) * dx + (py - y1) * dy) / l2 : 0; t = Math.max(0, Math.min(1, t)); return Math.hypot(px - x1 - t * dx, py - y1 - t * dy); };
  const E = G.map(seg);
  G.forEach((m, i) => {
    const achados = [];
    G.forEach((o, j) => { if (i === j) return; let len = 0;
      for (const e of E[i]) { const mx = (e[0] + e[2]) / 2, my = (e[1] + e[3]) / 2; if (E[j].some((f) => d(mx, my, f) < TH)) len += Math.hypot(e[2] - e[0], e[3] - e[1]) * 0.111; }
      if (len > 3) achados.push(o.n); });
    assert.deepEqual(achados.sort(), RR_VIZINHOS[m.n].slice().sort(), m.n);
  });
});

test('mapa RR: perguntas respondidas sem IA', () => {
  assert.match(T('quais municípios fazem divisa com Boa Vista?'), /Alto Alegre.*Bonfim.*Cantá.*Amajari.*Mucajaí.*Normandia.*Pacaraima/);
  assert.match(T('vizinhos de Uiramutã'), /Normandia e Pacaraima/);
  assert.match(T('quais municípios de Roraima fazem fronteira com a Venezuela?'), /Pacaraima/);
  assert.match(T('Bonfim faz fronteira com a Guiana?'), /faz fronteira com a Guiana/);
  assert.match(T('o equador passa por quais municípios de Roraima?'), /Caracaraí e Rorainópolis/);
  assert.match(T('qual o município mais ao norte de Roraima?'), /Uiramutã/);
  assert.match(T('qual o município mais ao sul de Roraima?'), /Rorainópolis/);
  assert.match(T('qual o maior município de Roraima em área?'), /Caracaraí/);
  assert.match(T('qual o menor município de Roraima em área?'), /São Luiz/);
  assert.match(T('quantos municípios tem Roraima?'), /15 municípios/);
  assert.match(T('ponto extremo norte do Brasil em Roraima'), /Caburaí/);
});

test('mapa RR: fora do assunto, caso e tema sensível vão para a IA', () => {
  for (const q of ['qual o tempo hoje', 'quantos municípios tem o Amazonas?', 'meu caso: divisa com Boa Vista e violência', 'quantos habitantes tem Boa Vista?', 'posso visitar Bonfim na divisa?', '']) assert.equal(respostaDeMapaRR(q), null, q);
});

test('mapa RR: o pacote do navegador inclui o contorno e o gráfico de mapa funciona', () => {
  const sandbox = { self: {}, fetch: async () => { throw new Error('sem rede'); }, TextDecoder, AbortController, setTimeout, clearTimeout, navigator: { onLine: true } };
  vm.runInNewContext(juntar(), sandbox);
  const P = sandbox.self.Paulus; P.init({ app: 'paulus' });
  const csv = 'Município;Idade\nBoa Vista;30\nBoa Vista;31\nCantá;40\nMucajaí;50\nBonfim;22\n';
  const r = P.grafico.desenhar('mapa de Roraima de contagem por Município', csv);
  assert.ok(r && r.grafico, 'gráfico do mapa de Roraima deve sair no navegador');
});
