// Trava a coerência entre os textos de worker/apps.mjs, os mascotes (client/skins.mjs) e a documentação de integração,
// para um app novo (ou renomeado) não ficar pela metade: sem mascote, sem linha no conjunto ou sem seção no INTEGRACAO.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { APPS, ECOSSISTEMA } from '../worker/apps.mjs';
import { SKINS } from '../client/skins.mjs';

const ler = (c) => readFileSync(new URL('../' + c, import.meta.url), 'utf8');
const integ = ler('docs/INTEGRACAO.md'), readme = ler('README.md');
const NOME_NO_CONJUNTO = { argo: 'Argo SUAS', umbrella: 'Umbrella', anona: 'Anona', toth: 'Toth', grafia: 'Grafia', verbus: 'Verbus' };
const SECAO = { argo: /^## 1\. Argo SUAS/m, umbrella: /^## 1b\. Umbrella/m, anona: /^## 1c\. Anona/m, toth: /^## 1d\. Toth/m, grafia: /^## 1e\. Grafia/m, verbus: /^## 1f\. Verbus/m };
const ids = Object.keys(APPS).filter((k) => k !== 'paulus');

test('apps: todo app do Worker tem mascote, linha no conjunto e seção na integração', () => {
  assert.deepEqual(ids.sort(), Object.keys(NOME_NO_CONJUNTO).sort(), 'app novo: acrescente aqui, no ECOSSISTEMA e no INTEGRACAO');
  for (const id of ids) {
    assert.ok(SKINS[id], 'sem mascote em client/skins.mjs: ' + id);
    assert.ok(ECOSSISTEMA.includes('- ' + NOME_NO_CONJUNTO[id]), 'sem linha no ECOSSISTEMA: ' + id);
    assert.match(integ, SECAO[id], 'sem seção no INTEGRACAO: ' + id);
    assert.ok(readme.includes(NOME_NO_CONJUNTO[id]), 'README não cita ' + id);
  }
});
test('apps: todo app que guarda dado avisa que a IA não tem acesso e pede para não identificar pessoas', () => {
  for (const id of ids.filter((k) => k !== 'argo')) {
    const c = APPS[id].contextoBase;
    assert.match(c, /NÃO tem acesso/, id);
    assert.match(c, /O QUE O APP TEM/, id);
    assert.match(c, /nunca peça/i, id);
  }
});
test('apps: README e INTEGRACAO não dizem mais que o Verbus está sem seção', () => {
  assert.ok(!/ainda não tem seção no INTEGRACAO/.test(readme));
  assert.match(integ, /^## 1g\. Revisar os textos dos apps/m);
});
