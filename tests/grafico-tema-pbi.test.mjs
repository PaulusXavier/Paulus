// Tema Power BI: título à esquerda, cartão com borda, paleta do Power BI, barras de uma série numa cor só e idempotência.
import test from 'node:test';
import assert from 'node:assert/strict';
import { graficoDesenhar } from '../shared/grafico-cadeia.mjs';
import { temaPowerBISvg, PBI_PALETA } from '../shared/grafico-tema-pbi.mjs';

const CSV = 'cras,valor\nCentro,50\nNorte,30\nSul,20\nLeste Longo Nome De Teste,10';
test('gráfico simples sai com o tema Power BI', () => {
  const r = graficoDesenhar('gráfico de barras de cras', CSV);
  assert.ok(r && r.svg);
  assert.match(r.svg, /data-tema="pbi"/);
  assert.match(r.svg, /Segoe UI/);
  assert.match(r.svg, /<text class="title" x="24"[^>]*text-anchor="start"/);
  assert.ok(r.svg.includes(PBI_PALETA[0]));
  assert.doesNotMatch(r.svg, /#1769aa/i);
  const cores = new Set((r.svg.match(/<rect x="[\d.]+" y="[\d.]+" width="[\d.]+" height="[\d.]+" fill="(#[0-9A-Fa-f]{6})"/g) || []).map((x) => /fill="(#[^"]+)"/.exec(x)[1]));
  assert.equal(cores.size, 1, 'uma série só: todas as barras na mesma cor');
});
test('tema é idempotente e ignora texto que não é SVG', () => {
  const r = graficoDesenhar('gráfico de barras de cras', CSV);
  assert.equal(temaPowerBISvg(r.svg), r.svg);
  assert.equal(temaPowerBISvg('oi'), 'oi');
  assert.equal(temaPowerBISvg(null), null);
});
test('rosca mantém o total no centro (só o primeiro título vai à esquerda)', () => {
  const r = graficoDesenhar('rosca de cras', CSV);
  assert.ok(r && r.svg);
  const titulos = r.svg.match(/<text class="title"[^>]*>/g) || [];
  assert.ok(titulos.length >= 1);
  assert.match(titulos[0], /x="24"/);
  titulos.slice(1).forEach((t) => assert.doesNotMatch(t, /x="24"/));
});
