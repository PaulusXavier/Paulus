import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const ler = (f) => readFileSync(new URL('../' + f, import.meta.url), 'utf8');

test('chat v6: balão do usuário, painel do Paulus, cápsula de digitação e texto-guia de uma linha', () => {
  const css = ler('console/polimento.css'), html = ler('console/index.html'), js = ler('console/console.js');
  for (const parte of ['Chat v6', '.m.u{align-self:flex-end', '.m.p .mh .q::before', '#row{align-items:flex-end', '#go::before', '#q::placeholder{white-space:nowrap', '#log>.m{flex:none}'])
    assert.ok(css.includes(parte), parte);
  assert.match(html, /placeholder="Pergunte ao Paulus ou digite \/"/);
  assert.ok(!/EXEMPLOS\[iEx\] \+ \(iEx \? ''/.test(js), 'o texto-guia não leva mais o sufixo que quebrava a linha');
  assert.match(js, /var EXEMPLOS = \['Pergunte ao Paulus ou digite \/'/);
});
