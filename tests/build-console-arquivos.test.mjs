// Garante que todo arquivo que o console carrega (index.html e cache offline do sw.js) é copiado para dist/ pelo build
// e entra na lista de versões. Antes, dias-uteis.js, busca-global.js e hoje.js ficaram de fora: a página dava 404 e,
// como o sw.js usa cache.addAll(BASE), um único 404 derrubava a instalação do service worker (sem offline, sem atualização).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join, dirname } from 'node:path';

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), '..');
const ler = (c) => readFileSync(join(RAIZ, c), 'utf8');
const build = ler('scripts/build.mjs');
const sw = ler('sw.js');
const index = ler('console/index.html');

const lista = (texto, rotulo) => {
  const m = texto.match(rotulo);
  assert.ok(m, 'não achei a lista: ' + rotulo);
  return [...m[1].matchAll(/'([^']+)'/g)].map((x) => x[1]);
};
const copiados = lista(build, /for \(const f of (\['login\.js'[^\n]*?\])\) \{ const o = join\(RAIZ, 'console'/);
const versionados = lista(build, /const ARQUIVOS_VERSIONADOS = (\[[^\n]*?\]);/);
const base = lista(sw, /var BASE = (\[[^\n]*?\]);/);
const doIndex = [...index.matchAll(/(?:src|href)="([^":#?]+\.(?:m?js|css))"/g)].map((m) => m[1]);
// arquivos que o build copia de outro lugar (shared/, vendor/, dist) e não de console/
const deOutroLugar = new Set(['paulus.v1.js', 'relatorios-bf.mjs', 'relatorios-abrigos.mjs', 'rota-folhas.mjs', 'planilhas-mds.mjs', 'visitas.mjs']);

test('build: todo script/estilo do index.html do console é copiado para dist/', () => {
  const faltam = doIndex.filter((f) => !deOutroLugar.has(f) && !copiados.includes(f));
  assert.deepEqual(faltam, []);
});

test('build: todo arquivo do cache offline (BASE do sw.js) é copiado para dist/', () => {
  const faltam = base.filter((f) => f !== './' && !/\.(png|webp|webmanifest)$/.test(f) && f !== 'index.html' && !deOutroLugar.has(f) && !copiados.includes(f));
  assert.deepEqual(faltam, []);
});

test('build: todo arquivo copiado existe em console/ e entra na lista de versões (versao.json)', () => {
  const semOrigem = copiados.filter((f) => !existsSync(join(RAIZ, 'console', f)));
  assert.deepEqual(semOrigem, []);
  const semVersao = doIndex.filter((f) => f !== 'paulus.v1.js' && !versionados.includes(f));
  assert.deepEqual(semVersao, []);
});

test('console: nenhum arquivo .js/.mjs de console/ referenciado no index.html fica fora do cache offline', () => {
  const fora = doIndex.filter((f) => !base.includes(f));
  assert.deepEqual(fora, []);
  assert.ok(readdirSync(join(RAIZ, 'console')).length > 0);
});

test('console: todo script do index.html tem preload (senão o navegador volta a baixar um por vez)', () => {
  const scripts = [...index.matchAll(/<script(?: type="module")? src="([^":]+)"><\/script>/g)].map((m) => m[1]);
  const preload = [...index.matchAll(/<link rel="(?:module)?preload"[^>]*href="([^"]+)">/g)].map((m) => m[1]);
  assert.deepEqual(scripts.filter((f) => !preload.includes(f)), []);
});
