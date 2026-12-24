// Site fora do catálogo: pelo nome vira pesquisa no Google (direto com "site", com confirmação sem ela).
import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { juntar } from '../scripts/build.mjs';

function montar() {
  const sandbox = { self: {}, fetch: async () => { throw new Error('sem rede'); }, TextDecoder, AbortController, setTimeout, clearTimeout, navigator: { onLine: true } };
  vm.runInNewContext(juntar(), sandbox);
  const P = sandbox.self.Paulus;
  P.init({ app: 'paulus' });
  const abertos = [];
  P.registrarAcao({ id: 'site-inss', titulo: 'INSS', rotulos: ['inss', 'meu inss'], executar: () => abertos.push('inss') });
  P.registrarSiteLivre((u) => abertos.push(u));
  return { P, abertos };
}
const busca = (q) => 'https://www.google.com/search?q=' + encodeURIComponent(q);

test('com "site" a pesquisa abre direto', async () => {
  for (const [frase, nome] of [['abrir o site da Natura', 'Natura'], ['pode abrir o portal Zeta Cursos por favor', 'Zeta Cursos']]) {
    const { P, abertos } = montar();
    const r = await P.perguntar(frase);
    assert.equal(r.executada, true, frase);
    assert.deepEqual(abertos, [busca(nome)], frase);
  }
});

test('sem "site" pergunta antes e só abre ao confirmar', async () => {
  const { P, abertos } = montar();
  const r = await P.perguntar('abrir natura');
  assert.equal(r.pedeConfirmacao, true);
  assert.deepEqual(abertos, []);
  r.confirmar();
  assert.deepEqual(abertos, [busca('natura')]);
});

test('nome conhecido segue o catálogo', async () => {
  const { P, abertos } = montar();
  await P.perguntar('abrir o site do INSS');
  assert.deepEqual(abertos, ['inss']);
});

test('arquivo, cadastro, pergunta e dado pessoal não viram pesquisa', async () => {
  for (const frase of ['abrir um chamado', 'abrir a ficha da Maria', 'abrir o site do CPF 529.982.247-25', 'como abrir uma conta no banco?']) {
    const { P, abertos } = montar();
    const r = await P.perguntar(frase).catch(() => null);
    assert.ok(!r || r.acao !== 'site-pesquisa', frase);
    assert.deepEqual(abertos, [], frase);
  }
});

test('endereço com terminação nova abre direto', async () => {
  const { P, abertos } = montar();
  await P.perguntar('abrir minhaloja.shop');
  assert.deepEqual(abertos, ['https://minhaloja.shop']);
});
