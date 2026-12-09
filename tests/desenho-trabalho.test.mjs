// Desenhos do trabalho no CRAS (árvore de problemas, linha da vida, roda da vida, matriz GUT) e pedidos em frase (também ecomapa).
import test from 'node:test';
import assert from 'node:assert/strict';
import { desenhoSVG, desenhoResponder, desenhoLerPedido, DESENHO_TIPOS } from '../shared/desenho.mjs';

const PERMITIDAS = /^(svg|g|defs|title|desc|path|rect|circle|ellipse|line|polyline|polygon|text|tspan|lineargradient|radialgradient|stop|marker)$/i;
function simples(svg) { for (const m of svg.matchAll(/<\/?([a-zA-Z]+)/g)) assert.match(m[1], PERMITIDAS, 'tag fora da lista: ' + m[1]); assert.doesNotMatch(svg, /javascript:|<script|url\(http|NaN|undefined/i); }

test('tipos novos constam em DESENHO_TIPOS', () => { for (const t of ['arvore-problemas', 'linha-vida', 'roda', 'gut']) assert.ok(DESENHO_TIPOS.includes(t), t); });

test('árvore de problemas: causas embaixo, efeitos em cima, só com o que foi informado', () => {
  const d = desenhoSVG({ tipo: 'arvore-de-problemas', problema: 'Evasão escolar', causas: ['Trabalho infantil', 'Falta de transporte'], efeitos: ['Defasagem'] });
  assert.ok(d); simples(d.svg); assert.equal(d.tipo, 'arvore-problemas'); assert.match(d.svg, /PROBLEMA CENTRAL/); assert.match(d.descricao, /Trabalho infantil/);
  assert.equal(desenhoSVG({ tipo: 'arvore-problemas', problema: 'X' }), null);
  const so = desenhoSVG({ tipo: 'arvore-problemas', problema: 'X', causas: ['a'] }); assert.ok(so); assert.doesNotMatch(so.svg, /EFEITOS/);
});

test('linha da vida: valor positivo, difícil e neutro; textos longos cabem; menos de 2 momentos não desenha', () => {
  const d = desenhoSVG({ tipo: 'linha-da-vida', eventos: [{ quando: '2010', texto: 'Mudança de cidade com a família e troca de escola no meio do ano', valor: -2 }, { quando: '2015', texto: 'Primeiro emprego', valor: 'positivo' }, { texto: 'Nascimento da filha', valor: 5 }, { texto: 'Sem valor' }] });
  assert.ok(d); simples(d.svg); assert.match(d.descricao, /difícil/); assert.match(d.descricao, /positivo/);
  const alt = Number(/viewBox="0 0 [\d.]+ ([\d.]+)"/.exec(d.svg)[1]); assert.ok(alt > 150);
  assert.equal(desenhoSVG({ tipo: 'linha-vida', eventos: [{ texto: 'a' }] }), null);
});

test('roda da vida: valores limitados ao máximo, comparação opcional, mínimo de 3 áreas', () => {
  const d = desenhoSVG({ tipo: 'roda', areas: [{ nome: 'Saúde', valor: 7 }, { nome: 'Lazer', valor: 3 }, { nome: 'Família', valor: 15 }] });
  assert.ok(d); simples(d.svg); assert.match(d.descricao, /Família 10/);
  const c = desenhoSVG({ tipo: 'roda', legenda: ['Início', 'Agora'], areas: [{ nome: 'A', valor: 2, valor2: 5 }, { nome: 'B', valor: 3, valor2: 6 }, { nome: 'C', valor: 4, valor2: 7 }] });
  assert.ok(c); simples(c.svg); assert.match(c.svg, /Início/);
  assert.equal(desenhoSVG({ tipo: 'roda', areas: [{ nome: 'A', valor: 1 }, { nome: 'B', valor: 2 }] }), null);
  assert.equal(desenhoSVG({ tipo: 'roda', areas: [{ nome: 'A', valor: 'x' }, { nome: 'B', valor: 2 }, { nome: 'C', valor: 3 }] }), null);
});

test('matriz GUT: pontuação G×U×T, ordenada, valores fora de 1 a 5 são descartados', () => {
  const d = desenhoSVG({ tipo: 'gut', itens: [{ texto: 'Fome', g: 4, u: 5, t: 4 }, { texto: 'Evasão', g: 5, u: 4, t: 3 }, { texto: 'Inválido', g: 9, u: 1, t: 1 }] });
  assert.ok(d); simples(d.svg); assert.match(d.descricao, /^Matriz GUT, da maior para a menor prioridade: Fome \(G4 U5 T4 = 80\); Evasão \(G5 U4 T3 = 60\)\.$/);
  assert.equal(desenhoSVG({ tipo: 'gut', itens: [{ texto: 'Só um', g: 1, u: 1, t: 1 }] }), null);
});

test('pedido em frase: ecomapa com vínculos', () => {
  const s = desenhoLerPedido('Faça um ecomapa da família Silva: Escola - forte; UBS - fraco; Vizinhos - conflito; Igreja');
  assert.equal(s.tipo, 'ecomapa'); assert.equal(s.centro, 'Família Silva');
  assert.deepEqual(s.conexoes.map(c => c.vinculo), ['forte', 'fraco', 'conflito', 'normal']);
  const r = desenhoResponder('Faça um ecomapa da família Silva: Escola - forte; UBS - fraco; Vizinhos - conflito'); assert.equal(r.tipo, 'desenho'); simples(r.svg);
  assert.equal(desenhoLerPedido('Faça um ecomapa: Escola; UBS'), null);
});

test('pedido em frase: árvore, linha da vida, roda e GUT', () => {
  const a = desenhoLerPedido('Faça uma árvore de problemas:\nProblema: Evasão escolar\nCausas: trabalho infantil; transporte\nEfeitos: defasagem'); assert.equal(a.tipo, 'arvore-problemas'); assert.equal(a.causas.length, 2);
  const l = desenhoLerPedido('Desenhe uma linha da vida: 2010 - mudança de cidade (-2); 2015 - primeiro emprego (+3)'); assert.equal(l.tipo, 'linha-vida'); assert.equal(l.eventos[0].quando, '2010'); assert.equal(l.eventos[0].valor, -2); assert.equal(l.eventos[1].valor, 3);
  const r = desenhoLerPedido('Faça uma roda da vida: Saúde 7; Lazer 3; Família 8'); assert.equal(r.tipo, 'roda'); assert.equal(r.areas[2].valor, 8);
  const g = desenhoLerPedido('Monte uma matriz GUT: Evasão: 5 4 3; Fome: 4 5 4'); assert.equal(g.tipo, 'gut'); assert.deepEqual([g.itens[1].g, g.itens[1].u, g.itens[1].t], [4, 5, 4]);
  for (const t of ['Faça uma matriz GUT: Evasão: 5 4 3; Fome: 4 5 4', 'Faça uma roda da vida: Saúde 7; Lazer 3; Família 8']) assert.equal(desenhoResponder(t).tipo, 'desenho');
});
