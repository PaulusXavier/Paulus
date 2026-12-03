// Mapa de Roraima: municípios pintados pela quantidade, com o contorno do IBGE, no aparelho.
import test from 'node:test';
import assert from 'node:assert/strict';
import { graficoDesenhar } from '../shared/grafico-cadeia.mjs';
import { graficoMenuResponder } from '../shared/grafico-menu.mjs';
import { MAPA_RR_GEO } from '../shared/mapa-rr-geo.mjs';

const muns = ['Boa Vista', 'Cantá', 'Mucajaí', 'Rorainópolis', 'São Luís', 'Pacaraima', 'Alto Alegre', 'Manaus'];
let csv = 'Município;Idade\n'; let k = 0;
muns.forEach((m, i) => { for (let j = 0; j < (muns.length - i) * 3; j++) csv += m + ';' + (20 + (k++ % 50)) + '\n'; });

test('o contorno tem os 15 municípios, sem repetir nome', () => {
  assert.equal(MAPA_RR_GEO.municipios.length, 15);
  assert.equal(new Set(MAPA_RR_GEO.municipios.map((m) => m.n)).size, 15);
  assert.equal(MAPA_RR_GEO.caixa.length, 4);
  MAPA_RR_GEO.municipios.forEach((m) => { assert.ok(m.c.length === 2 && m.p.length >= 1 && m.p[0][0].length >= 8, m.n); });
});
test('pinta cada município, liga São Luís a São Luiz e avisa o que ficou sem contorno', () => {
  const r = graficoDesenhar('mapa de Roraima de contagem por Município', csv);
  assert.equal(r.grafico.tipo, 'maparr');
  assert.equal(r.grafico.itens.length, muns.length - 1);
  assert.equal(r.grafico.itens[0].rot, 'Boa Vista');
  assert.ok(r.grafico.itens.some((i) => i.rot === 'São Luiz'));
  assert.equal((r.svg.match(/<path d="M/g) || []).length >= 15, true);
  assert.ok(!/NaN|undefined|Infinity/.test(r.svg));
  assert.match(r.svg, /IBGE/);
  assert.match(r.texto, /Sem contorno no mapa \(1 de 8 nomes[^)]*\): Manaus/);
  assert.match(r.texto, /Sem registro na tabela[^.]*Amajari/);
});
test('pedidos por texto: "mapa por município" e coroplético de municípios desenham o mapa; bairros continuam no de Boa Vista', () => {
  assert.equal(graficoDesenhar('mapa por município de contagem por Município', csv).grafico.tipo, 'maparr');
  assert.equal(graficoDesenhar('coroplético de contagem por Município de Roraima', csv).grafico.tipo, 'maparr');
  const bairros = 'Bairro;Idade\nCentro;30\nCentro;31\nPricumã;40\nCaçari;50\nCaçari;51\n';
  assert.equal(graficoDesenhar('mapa de Boa Vista de contagem por Bairro', bairros).grafico.tipo, 'mapabv');
  assert.equal(graficoDesenhar('coroplético de contagem por Bairro', bairros).grafico.tipo, 'mapabv');
});
test('soma, filtro e título valem; média é recusada; coluna de fora de Roraima não vira mapa', () => {
  const r = graficoDesenhar('mapa de Roraima de soma de Idade por Município onde Idade >= 40 com título "Idade por município"', csv);
  assert.equal(r.grafico.tipo, 'maparr');
  assert.match(r.svg, /Idade por município/);
  assert.match(r.texto, /Filtro: Idade >= 40/);
  const m = graficoDesenhar('mapa de Roraima de média de Idade por Município', csv);
  assert.ok(m && !m.svg && /média/.test(m.texto));
  const fora = graficoDesenhar('mapa de Roraima de contagem por Cidade', 'Cidade;Idade\nManaus;30\nBelém;40\nRecife;50\nManaus;31\n');
  assert.ok(fora && !fora.svg && /Não reconheci municípios de Roraima/.test(fora.texto));
});
test('Boa Vista muito maior que os demais liga a escala em raiz quadrada; quintis também; o CSV lista o que ficou sem contorno', () => {
  let c = 'Município;Idade\n'; for (let i = 0; i < 80; i++) c += 'Boa Vista;30\n'; ['Cantá', 'Mucajaí', 'Bonfim', 'Iracema'].forEach((b) => { c += b + ';30\n' + b + ';31\n'; }); c += 'Lugar Inventado;30\n';
  const r = graficoDesenhar('mapa de Roraima de contagem por Município', c);
  assert.equal(r.grafico.escala, 'raiz');
  assert.match(r.svg, /raiz quadrada/);
  assert.match(r.csv, /^Município no mapa;/);
  assert.match(r.csv, /\(sem contorno\);1;/);
  const q = graficoDesenhar('mapa de Roraima em quintis de contagem por Município', csv);
  assert.equal(q.grafico.escala, 'faixas');
});
test('o menu oferece o mapa quando a coluna Município bate com os contornos, e não quando não bate', () => {
  const tentar = (p, t) => graficoDesenhar(p, t);
  assert.ok(JSON.stringify(graficoMenuResponder('gráficos', csv, tentar)).includes('mapa de Roraima de contagem por Município'));
  const sem = 'Município;Idade\n' + ['Alfa', 'Beta', 'Gama', 'Alfa', 'Beta', 'Gama', 'Delta'].map((b, i) => b + ';' + (20 + i)).join('\n') + '\n';
  assert.ok(!JSON.stringify(graficoMenuResponder('gráficos', sem, tentar)).includes('mapa de Roraima'));
});
test('o mapa de Boa Vista continua com o crédito do OpenStreetMap', () => {
  const bairros = 'Bairro;Idade\nCentro;30\nCentro;31\nPricumã;40\nCaçari;50\nCaçari;51\nMecejana;20\n';
  assert.match(graficoDesenhar('mapa de Boa Vista de contagem por Bairro', bairros).svg, /Contorno: ©/);
});
