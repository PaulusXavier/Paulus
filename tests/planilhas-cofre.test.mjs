import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { selarRegistro, abrirRegistro, criarBackup, lerBackup, gerarSenhaZip, zipComSenha } from '../shared/planilhas-mds.mjs';

async function novoCofre(senha) {
  const g = new Map(), ctx = { window: {}, localStorage: { getItem: (k) => g.get(k) ?? null, setItem: (k, v) => g.set(k, v) }, crypto, TextEncoder, TextDecoder, btoa, atob };
  vm.runInNewContext(readFileSync(new URL('../console/cofre.js', import.meta.url), 'utf8'), ctx);
  const C = ctx.window.PaulusCofre;
  if (senha) await C.destrancar(senha);
  return C;
}
const registro = { id: 'local_1', filename: 'x.xlsx', mes: 1, ano: 2026, sizeKB: 1, uploadedAt: 1, dataBase64: Buffer.from('CPF 000.000.000-00 '.repeat(10)).toString('base64') };

test('planilhas: guarda cifrado, abre igual e não cifra duas vezes', async () => {
  const C = await novoCofre('senha-de-teste-123');
  const s = await selarRegistro(registro, C);
  assert.ok(C.cifrado(s.dataBase64));
  assert.ok(!s.dataBase64.includes(registro.dataBase64));
  assert.equal(await selarRegistro(s, C), s);
  assert.deepEqual(await abrirRegistro(s, C), registro);
  assert.deepEqual(await abrirRegistro(registro, C), registro); // cópia antiga em claro
});

test('planilhas: sem cofre aberto nada é gravado', async () => {
  await assert.rejects(selarRegistro(registro, undefined), /cofre/);
});

test('planilhas: backup cifrado volta a ser um backup válido', async () => {
  const C = await novoCofre('senha-de-teste-123');
  const x = C.selar(JSON.stringify(criarBackup([registro])));
  assert.ok(C.cifrado(x) && !x.includes('local_1'));
  assert.equal(lerBackup(await C.abrirAsync(x), []).novos.length, 1);
});

test('zip: senha gerada é forte e senha curta é recusada', async () => {
  const s = gerarSenhaZip();
  assert.match(s, /^[A-HJKMNP-Za-kmnp-z2-9]{4}(-[A-HJKMNP-Za-kmnp-z2-9]{4}){3}$/);
  assert.notEqual(s, gerarSenhaZip());
  await assert.rejects(zipComSenha({}, [], 'curta'), /10 caracteres/);
});
