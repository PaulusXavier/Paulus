// Painel Rotas do mapa 3D de Boa Vista (v0.92.0): destino, paradas, modos, posição e rotas salvas.
// Único trecho do mapa com rede (OpenStreetMap) e com localStorage, isolado entre /*<<ROTAS-REDE*/ e /*ROTAS-REDE>>*/, sempre com plano B no aparelho.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const html = readFileSync(new URL('../modelos/mapa-boa-vista-3d-didatico-v1.html', import.meta.url), 'utf8');
const fonte = readFileSync(new URL('../scripts/modelos/mapa-rotas.js', import.meta.url), 'utf8');
const A = '/*<<ROTAS-REDE*/', B = '/*ROTAS-REDE>>*/';
const bloco = html.slice(html.indexOf(A), html.indexOf(B) + B.length);
const fora = html.slice(0, html.indexOf(A)) + html.slice(html.indexOf(B) + B.length);

test('rotas: o trecho aparece uma vez, igual ao arquivo-fonte, e o laço de desenho o chama', () => {
  assert.equal(html.split(A).length, 2);
  assert.equal(html.split(B).length, 2);
  assert.equal(bloco.trim(), fonte.trim());
  assert.ok(html.includes('if (typeof desenhaRotas === "function") desenhaRotas();'));
  assert.ok(!html.includes('/*__ROTAS__*/'), 'marcador do montador deve ser substituído');
});

test('rotas: rede e localStorage só dentro do trecho isolado', () => {
  assert.ok(/fetch\s*\(/.test(bloco) && /routing\.openstreetmap\.de/.test(bloco) && bloco.includes('localStorage'));
  assert.ok(!/\bfetch\s*\(|XMLHttpRequest|WebSocket/.test(fora), 'rede fora do painel Rotas');
  assert.ok(!/localStorage|sessionStorage|indexedDB/.test(fora), 'armazenamento fora do painel Rotas');
});

test('rotas: painel, modos, posição, salvar, plano B local e aviso de privacidade', () => {
  for (const f of ['id="rtAbre"', 'id="rtQ"', 'data-modo="carro"', 'data-modo="pe"', 'data-modo="bike"', 'id="rtPos"', 'id="rtSalva"', 'id="rtAviso"', 'paulus.mapa3d.rotas', 'viaLocal(']) assert.ok(bloco.includes(f), f);
  assert.match(bloco, /try\s*\{[\s\S]*fetch[\s\S]*\}\s*catch/, 'rede dentro de try/catch com plano B');
  assert.match(bloco, /OpenStreetMap/);
});

test('rotas: tempo limite na rede, resposta validada, estimativa offline e rotas salvas validadas', () => {
  assert.ok(bloco.includes('AbortController') && bloco.includes('8000'), 'tempo limite nas chamadas de rede');
  assert.ok(bloco.includes('j.code !== "Ok"'), 'resposta do serviço é conferida antes de usar');
  assert.ok(bloco.includes('(estimativa)') && bloco.includes('VEL['), 'sem rede o tempo é estimado e avisado como estimativa');
  assert.ok(bloco.includes('reta: true'), 'destino fora das vias principais não gera NaN');
  assert.ok(bloco.includes('Number.isFinite(p.lat)') && bloco.includes('Array.isArray(l)'), 'rota salva corrompida é descartada');
  assert.ok(bloco.includes('Partida: minha posição'), 'a partida pela posição aparece na lista e pode ser removida');
  assert.ok(bloco.includes('"Escape"'), 'Esc fecha o painel');
});

test('rotas: a posição atual nunca é gravada nas rotas salvas', () => {
  const i = bloco.indexOf('el("rtSalva").onclick'), f = bloco.indexOf('};', i);
  assert.ok(!/origem/.test(bloco.slice(i, f)));
});

// As funções do link rodam de verdade, com o mínimo de ambiente simulado.
function funcoesDoLink(hash, href = 'https://exemplo.test/mapa.html') {
  const a = bloco.indexOf('const limpaTexto'), b = bloco.indexOf('function enquadra');
  assert.ok(a > 0 && b > a);
  const f = new Function('R', 'VEL', 'location', 'URLSearchParams', bloco.slice(a, b) + '\nreturn { linkDaRota, lerLink, limpaTexto };');
  const R = { paradas: [{ nome: 'Praça do Centro Cívico', lat: 2.82, lng: -60.67 }, { nome: 'A|B;C&D', lat: 2.8301234, lng: -60.7 }], modo: 'pe' };
  return { R, ...f(R, { carro: 30, pe: 5, bike: 15 }, { href, hash }, URLSearchParams) };
}

test('rotas: o link vai no #, volta igual, e não leva posição nem texto que quebre o formato', () => {
  const { linkDaRota } = funcoesDoLink('');
  const url = linkDaRota();
  assert.ok(url.startsWith('https://exemplo.test/mapa.html#rota='));
  const volta = funcoesDoLink(new URL(url).hash).lerLink();
  assert.equal(volta.modo, 'pe');
  assert.equal(volta.paradas.length, 2);
  assert.equal(volta.paradas[0].nome, 'Praça do Centro Cívico');
  assert.equal(volta.paradas[1].lat, 2.83012);
  assert.ok(!/A\|B;C&D/.test(volta.paradas[1].nome), 'separadores do formato saem do nome');
});

test('rotas: o link só aceita coordenadas de Boa Vista, no máximo 30 paradas e modo conhecido', () => {
  const l = (h) => funcoesDoLink(h).lerLink();
  assert.equal(l(''), null);
  assert.equal(l('#rota=abc|def|x'), null, 'não é número');
  assert.equal(l('#rota=' + encodeURIComponent('-23.55|-46.63|São Paulo')), null, 'fora de Boa Vista');
  assert.equal(l('#rota=' + encodeURIComponent('2.82|-60.67|X') + '&modo=moto').modo, 'carro', 'modo desconhecido volta ao padrão');
  const muitas = Array.from({ length: 40 }, () => '2.82|-60.67|X').join(';');
  assert.equal(l('#rota=' + encodeURIComponent(muitas)).paradas.length, 30);
});
