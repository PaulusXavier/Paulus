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

test('leitura: folha carregada por último, guardada para uso sem internet, e destaques/tabelas marcados', () => {
  const css = ler('console/leitura.css'), html = ler('console/index.html'), js = ler('console/console.js'), sw = ler('sw.js');
  assert.ok(html.indexOf('href="leitura.css"') > html.indexOf('href="polimento.css"'));
  assert.ok(sw.includes("'leitura.css'") && ler('scripts/build.mjs').includes("'leitura.css'"));
  for (const parte of ['p.nota', '.tw.empilha', 'var(--fs)', 'ul.fontes', 'counter(list-item)']) assert.ok(css.includes(parte), parte);
  const RE = new RegExp(js.match(/var RE_NOTA = \/(.*)\/i;/)[1], 'i');
  for (const s of ['**Atenção:** x', 'Em resumo: x', 'Exemplo prático: x', 'Dica: x']) assert.match(s, RE);
  for (const s of ['A atenção básica: x', 'Resumo do caso. Depois: x']) assert.doesNotMatch(s, RE);
  const tem = new Function(js.match(/function temMarcacao\(t\) \{.*\}/)[0] + '; return temMarcacao;')();
  assert.equal(tem('**Crase** é a fusão'), true);
  assert.equal(tem('2**3 + 4**2 = 24'), false);
});
