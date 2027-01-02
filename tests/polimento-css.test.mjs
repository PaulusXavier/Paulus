import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const ler = (f) => readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const css = ler('console/polimento.css');
const html = ler('console/index.html');
const sw = ler('sw.js');
const build = ler('scripts/build.mjs');

test('polimento.css: vem depois do jarvis.css e antes só do leitura.css, guardada offline e publicada no build', () => {
  assert.match(html, /<link rel="stylesheet" href="jarvis\.css">\s*<link rel="stylesheet" href="polimento\.css">\s*<link rel="stylesheet" href="leitura\.css">\s*<\/head>/);
  assert.match(sw, /'jarvis\.css', 'polimento\.css'/);
  assert.equal((build.match(/'jarvis\.css', 'polimento\.css'/g) || []).length, 2, 'lista de versões e lista de cópia');
});

test('polimento.css: chaves balanceadas, sem !important e sem fonte externa', () => {
  assert.equal((css.match(/\{/g) || []).length, (css.match(/\}/g) || []).length, 'chaves balanceadas');
  assert.doesNotMatch(css, /!important/);
  assert.doesNotMatch(css, /@import|url\(\s*['"]?https?:/i, 'a política de segurança do console não carrega recurso externo');
});

test('polimento.css: respeita "reduzir movimento" e não força o tema claro', () => {
  assert.match(css, /prefers-reduced-motion:reduce/);
  // regras só do escuro usam body:not(.claro); o tema claro não é reescrito por elas
  assert.match(css, /body:not\(\.claro\) \.pt\{/);
});

test('polimento.css: rótulos do HUD não ficam abaixo de 11 px', () => {
  const pequenos = [...css.matchAll(/font-size:\s*(\d+(?:\.\d+)?)px/g)].map((m) => Number(m[1])).filter((n) => n < 11);
  assert.deepEqual(pequenos, [], 'nenhum tamanho de letra abaixo de 11 px');
});

test('polimento.css: abas do Apartamento não encolhem e o mapa tem variante escura', () => {
  assert.match(css, /\.ap-abas button[^{]*\{flex:0 0 auto\}/);
  assert.match(css, /body:not\(\.claro\) #mp-dialog\{/);
  assert.match(css, /color-scheme:dark/);
});

test('polimento.css: a conversa termina acima da barra de entrada no celular', () => {
  assert.match(css, /@media\(max-width:700px\)\{\s*#log\{padding-bottom:/);
});
