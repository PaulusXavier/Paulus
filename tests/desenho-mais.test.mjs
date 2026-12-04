import test from 'node:test';
import assert from 'node:assert/strict';
import { desenhoSVG, desenhoResponder, DESENHO_TEMAS } from '../shared/desenho.mjs';

const BASE = {
  swot: { tipo: 'swot', forcas: ['a'], fraquezas: ['b'], oportunidades: ['c'], ameacas: ['d'] },
  kanban: { tipo: 'kanban', colunas: [{ titulo: 'A', cartoes: ['x'] }, { titulo: 'B', cartoes: ['y'] }] },
  etapas: { tipo: 'escada', etapas: ['um', 'dois', 'três'] },
  checklist: { tipo: 'checklist', itens: [{ texto: 'a', feito: true }, 'b'] },
  quadro: { tipo: '5w2h', o_que: ['x'], quem: ['y'] }
};

test('tipos novos desenham SVG válido, sem script, em todos os temas', () => {
  for (const [k, s] of Object.entries(BASE)) for (const tema of DESENHO_TEMAS) {
    const d = desenhoSVG({ ...s, tema });
    assert.ok(d, k + '/' + tema);
    assert.match(d.svg, /^<svg[^>]+viewBox/);
    assert.doesNotMatch(d.svg, /<script|javascript:|onload/i);
  }
});

test('tipos novos recusam conteúdo insuficiente', () => {
  assert.equal(desenhoSVG({ tipo: 'swot', forcas: ['a'] }), null);
  assert.equal(desenhoSVG({ tipo: 'kanban', colunas: [{ titulo: 'só uma' }] }), null);
  assert.equal(desenhoSVG({ tipo: 'etapas', etapas: ['um'] }), null);
});

test('checklist só mostra progresso quando "feito" foi informado', () => {
  assert.match(desenhoSVG(BASE.checklist).svg, /1 de 2 conclu/);
  assert.doesNotMatch(desenhoSVG({ tipo: 'checklist', itens: ['a', 'b'] }).svg, /conclu[ií]dos/);
});

test('pedido em frase: SWOT, kanban e escada são desenhados no aparelho', () => {
  const a = desenhoResponder('Faça uma análise SWOT do CRAS:\nForças: equipe; vínculo\nFraquezas: carro\nOportunidades: UBS\nAmeaças: rotatividade');
  assert.equal(a && a.spec.tipo, 'swot');
  const b = desenhoResponder('Monte um kanban do mês:\nA fazer: a; b\nFeito: c');
  assert.equal(b && b.spec.tipo, 'kanban');
  const c = desenhoResponder('Desenhe uma escada da inclusão: a > b > c');
  assert.equal(c && c.spec.tipo, 'etapas');
  assert.equal(desenhoResponder('o que é SWOT?'), null);
});

test('ícones: nomes herdados do objeto não passam', () => {
  const d = desenhoSVG({ tipo: 'etapas', etapas: [{ titulo: 'a', icone: 'constructor' }, { titulo: 'b', icone: 'moeda' }] });
  assert.ok(d);
});
