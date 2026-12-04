import test from 'node:test';
import assert from 'node:assert/strict';
import { lerTextoLimitado, CABECALHOS_SEGURANCA } from '../worker/corpo.mjs';
import { endpointValido } from '../worker/push.mjs';
import { verificarFirebase, limparCacheFirebase } from '../worker/firebase.mjs';
import { criarManipulador } from '../worker/handler.mjs';
import { APPS } from '../worker/apps.mjs';

const ORIGEM = 'https://paulusxavier.github.io';

test('corpo: para de ler ao passar do limite, mesmo sem Content-Length', async () => {
  const fluxo = new ReadableStream({ start(c) { for (let i = 0; i < 50; i++) c.enqueue(new TextEncoder().encode('x'.repeat(1000))); c.close(); } });
  const req = new Request('https://x.test', { method: 'POST', body: fluxo, duplex: 'half' });
  assert.deepEqual(await lerTextoLimitado(req, 2000), { grande: true });
  const ok = new Request('https://x.test', { method: 'POST', body: '{"a":1}' });
  assert.deepEqual(await lerTextoLimitado(ok, 2000), { texto: '{"a":1}' });
});

test('push: só endpoints exatos de push, não qualquer googleapis.com', () => {
  assert.equal(endpointValido('https://fcm.googleapis.com/fcm/send/x'), true);
  assert.equal(endpointValido('https://updates.push.services.mozilla.com/wpush/v2/x'), true);
  assert.equal(endpointValido('https://web.push.apple.com/x'), true);
  assert.equal(endpointValido('https://storage.googleapis.com/x'), false);
  assert.equal(endpointValido('https://evil.googleapis.com/x'), false);
  assert.equal(endpointValido('https://evil.push.apple.com/x'), false);
});

test('firebase: token de conta anônima é recusado', async () => {
  limparCacheFirebase();
  const par = await crypto.subtle.generateKey({ name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' }, true, ['sign', 'verify']);
  const jwk = Object.assign(await crypto.subtle.exportKey('jwk', par.publicKey), { kid: 'k1', use: 'sig', alg: 'RS256' });
  const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
  const agora = Math.floor(Date.now() / 1000), P = 'proj-teste-1';
  async function tk(extra) {
    const base = b64({ alg: 'RS256', kid: 'k1', typ: 'JWT' }) + '.' + b64(Object.assign({ aud: P, iss: 'https://securetoken.google.com/' + P, sub: 'u', iat: agora - 5, auth_time: agora - 5, exp: agora + 3600 }, extra));
    return base + '.' + Buffer.from(await crypto.subtle.sign('RSASSA-PKCS1-v1_5', par.privateKey, new TextEncoder().encode(base))).toString('base64url');
  }
  const buscar = async () => ({ ok: true, json: async () => ({ keys: [jwk] }) });
  const env = { FIREBASE_PROJECT_ID: P };
  assert.equal(await verificarFirebase(env, await tk({ firebase: { sign_in_provider: 'anonymous' } }), { buscar }), null);
  assert.ok(await verificarFirebase(env, await tk({ email: 'a@b.org', email_verified: true, firebase: { sign_in_provider: 'password' } }), { buscar }));
});

test('worker: respostas levam cabeçalhos de segurança e /voz e /cota têm limite por IP', async () => {
  assert.equal(CABECALHOS_SEGURANCA['X-Content-Type-Options'], 'nosniff');
  const h = criarManipulador({ base: [], apps: APPS });
  const chamar = (rota) => h(new Request('https://x.workers.dev' + rota, { method: 'POST', headers: { Origin: ORIGEM, 'Content-Type': 'application/json', 'CF-Connecting-IP': '7.7.7.7' }, body: '{}' }), { ALLOWED_ORIGINS: ORIGEM });
  const r1 = await chamar('/cota');
  assert.equal(r1.headers.get('X-Content-Type-Options'), 'nosniff');
  assert.equal(r1.headers.get('X-Frame-Options'), 'DENY');
  let ultimo;
  for (let i = 0; i < 25; i++) ultimo = await chamar('/cota');
  assert.equal(ultimo.status, 429);
});
