// Funções pensadas para o celular: receber texto compartilhado de outro app, compartilhar a resposta e dica de instalação no iPhone.
import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFileSync } from 'node:fs';

const ler = (c) => readFileSync(new URL('../' + c, import.meta.url), 'utf8');

test('manifest: o app instalado aparece no menu Compartilhar e recebe título, texto e endereço', () => {
  const m = JSON.parse(ler('manifest.webmanifest'));
  assert.equal(m.share_target.method, 'POST');
  assert.equal(m.share_target.enctype, 'multipart/form-data');
  assert.equal(m.share_target.action, './');
  const { files, ...texto } = m.share_target.params;
  assert.deepEqual(texto, { title: 'title', text: 'text', url: 'url' });
  assert.ok(files[0].accept.includes('application/pdf'), 'PDF pode ser compartilhado com o Paulus');
  assert.equal(m.start_url, './');
});

test('console.js: sintaxe válida, botão Compartilhar só com navigator.share e sem enviar nada sozinho', () => {
  const c = ler('console/console.js');
  assert.doesNotThrow(() => new vm.Script(c));
  assert.match(c, /typeof navigator\.share === 'function'/);
  assert.match(c, /r\.tipo !== 'crise'/, 'resposta de crise não ganha botão de compartilhar');
  // o texto recebido só preenche a caixa de pergunta: nada de enviar(...) nesse trecho
  const i = c.indexOf("['title', 'text', 'url'].map");
  assert.ok(i > 0);
  assert.doesNotMatch(c.slice(i, i + 900), /\benviar\(/);
});

test('sw.js: arquivo compartilhado é guardado para o leitor e texto compartilhado volta pelo endereço', async () => {
  const ouvintes = {}, guardados = [];
  const ctx = { URL, URLSearchParams, Response, location: { origin: 'https://x.test' },
    self: { registration: { scope: 'https://x.test/Paulus/' }, addEventListener: (t, f) => { ouvintes[t] = f; } },
    caches: { open: async () => ({ put: async (u, r) => { guardados.push([u, r.headers.get('x-nome')]); } }) } };
  vm.runInNewContext(ler('sw.js'), ctx);
  const enviar = async (campos) => {
    let resposta;
    const fd = { get: (k) => campos[k] || null, getAll: (k) => campos[k] || [] };
    ouvintes.fetch({ request: { method: 'POST', url: 'https://x.test/Paulus/', formData: async () => fd }, respondWith: (p) => { resposta = p; } });
    return (await resposta).headers.get('location');
  };
  assert.equal(await enviar({ arquivos: [{ name: 'Relatório.pdf', size: 3, type: 'application/pdf' }] }), 'https://x.test/Paulus/?recebido=1');
  assert.equal(guardados[0][1], encodeURIComponent('Relatório.pdf'));
  assert.equal(await enviar({ text: 'olá mundo' }), 'https://x.test/Paulus/?text=ol%C3%A1+mundo');
});
