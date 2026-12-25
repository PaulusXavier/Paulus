import test from 'node:test';
import assert from 'node:assert/strict';
import { lerTodas } from '../scripts/build-habilidades.mjs';
import * as H from '../shared/habilidades.mjs';
test('roteiros de fundamentos de programação existem', () => {
  const ids = new Set(lerTodas().map((h) => h.id));
  for (const n of ['javascript-listas-objetos','dom-eventos','html-semantico','css-responsivo','seguranca-web-xss','armazenamento-navegador','regex','firebase-regras','github-actions-pages','json-csv','inspecionar-celular']) assert.ok(ids.has('programacao-' + n), n);
});

test('perguntas comuns chamam o roteiro certo', () => {
  const lista = lerTodas();
  const casos = [
    ['como agrupar dados em javascript', 'javascript-listas-objetos'], ['o botão não funciona no meu app', 'dom-eventos'],
    ['como criar página html', 'html-semantico'], ['como usar flexbox', 'css-responsivo'], ['o que é xss', 'seguranca-web-xss'],
    ['como usar indexeddb', 'armazenamento-navegador'], ['me explica regex', 'regex'], ['deu permission denied no firebase', 'firebase-regras'],
    ['o github actions falhou', 'github-actions-pages'], ['como exportar csv', 'json-csv'], ['como ver o console no celular', 'inspecionar-celular']
  ];
  for (const [q, n] of casos) {
    const ids = H.escolherHabilidades(lista, q, [], '').map((h) => h.id);
    assert.ok(ids.includes('programacao-' + n), q + ' → ' + ids.join(', '));
  }
});
