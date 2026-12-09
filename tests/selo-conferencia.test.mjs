// Selo "conferida com o original / não conferida" na fonte da resposta (README, pendências).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fonteDe } from '../shared/busca.mjs';

test('fonteDe leva a revisão do documento (conferido ou pendente) e ignora valor estranho', () => {
  const base = { doc: 'x', titulo: 'Norma X', norma: 'Lei X', ano: 2020, referencia: 'Art. 1º' };
  assert.equal(fonteDe({ ...base, revisao: 'conferido' }).revisao, 'conferido');
  assert.equal(fonteDe({ ...base, revisao: 'pendente' }).revisao, 'pendente');
  assert.equal('revisao' in fonteDe({ ...base, revisao: 'qualquer' }), false);
  assert.equal('revisao' in fonteDe(base), false);
});

test('a base gerada marca cada trecho com a revisão do seu documento', () => {
  const cat = JSON.parse(readFileSync(new URL('../knowledge/catalogo.json', import.meta.url), 'utf8'));
  const base = JSON.parse(readFileSync(new URL('../knowledge/conhecimento.json', import.meta.url), 'utf8'));
  const rev = Object.fromEntries(cat.map((d) => [d.doc, d.revisao]));
  const comRev = base.filter((t) => rev[t.doc]);
  assert.ok(comRev.length > 0);
  for (const t of comRev) assert.equal(t.revisao, rev[t.doc], t.id);
});

test('o console desenha o selo nas duas situações', () => {
  const c = readFileSync(new URL('../console/console.js', import.meta.url), 'utf8');
  assert.match(c, /conferida com o original/);
  assert.match(c, /text: 'não conferida'/);
});
