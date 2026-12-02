// Remover senha (shared/pdf.mjs → removerSenhaPdfLocal): PDF protegido de verdade (pdf-encrypt) aberto pelo pdf.js de vendor/ com a senha certa.
// O que precisa de canvas (desenhar a página) fica de fora: a imagem é um JPEG minúsculo fixo; o texto vem do pdf.js de verdade.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { pathToFileURL, fileURLToPath } from 'node:url';
import { join, dirname } from 'node:path';
import { carregarPDFLib } from './pdflib-carregar.mjs';
import { removerSenhaPdfLocal, SENHA_MAX_PAGINAS } from '../shared/pdf.mjs';
import { montarPedidoCentral, ferramentaDaCentral } from '../shared/pdf-central-local.mjs';

const PDFLib = carregarPDFLib();
const VENDOR = join(dirname(fileURLToPath(import.meta.url)), '..', 'vendor');
globalThis.DOMMatrix = globalThis.DOMMatrix || class DOMMatrix {};
globalThis.Path2D = globalThis.Path2D || class Path2D {};
const pdfjs = await import(pathToFileURL(join(VENDOR, 'pdf.min.mjs')).href);
pdfjs.GlobalWorkerOptions.workerSrc = pathToFileURL(join(VENDOR, 'pdf.worker.min.mjs')).href;
const enc = (function () { const m = { exports: {} }; new Function('module', 'exports', 'self', 'require', readFileSync(join(VENDOR, 'pdf-encrypt.umd.js'), 'utf8')).call(globalThis, m, m.exports, globalThis, function () { return PDFLib; }); return m.exports; })();
const JPEG = Uint8Array.from(Buffer.from('/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRofHh0aHBwgJC4nICIsIxwcKDcpLDAxNDQ0Hyc5PTgyPC4zNDL/2wBDAQkJCQwLDBgNDRgyIRwhMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjL/wAARCAAIAAgDASIAAhEBAxEB/8QAHwAAAQUBAQEBAQEAAAAAAAAAAAECAwQFBgcICQoL/8QAtRAAAgEDAwIEAwUFBAQAAAF9AQIDAAQRBRIhMUEGE1FhByJxFDKBkaEII0KxwRVS0fAkM2JyggkKFhcYGRolJicoKSo0NTY3ODk6Q0RFRkdISUpTVFVWV1hZWmNkZWZnaGlqc3R1dnd4eXqDhIWGh4iJipKTlJWWl5iZmqKjpKWmp6ipqrKztLW2t7i5usLDxMXGx8jJytLT1NXW19jZ2uHi4+Tl5ufo6erx8vP09fb3+Pn6/8QAHwEAAwEBAQEBAQEBAQAAAAAAAAECAwQFBgcICQoL/8QAtREAAgECBAQDBAcFBAQAAQJ3AAECAxEEBSExBhJBUQdhcRMiMoEIFEKRobHBCSMzUvAVYnLRChYkNOEl8RcYGRomJygpKjU2Nzg5OkNERUZHSElKU1RVVldYWVpjZGVmZ2hpanN0dXZ3eHl6goOEhYaHiImKkpOUlZaXmJmaoqOkpaanqKmqsrO0tba3uLm6wsPExcbHyMnK0tPU1dbX2Nna4uPk5ebn6Onq8vP09fb3+Pn6/9oADAMBAAIRAxEAPwD3+iiigD//2Q==', 'base64'));

async function pdfSimples(textos) {
  const doc = await PDFLib.PDFDocument.create(), f = await doc.embedFont(PDFLib.StandardFonts.Helvetica);
  textos.forEach(function (t) { doc.addPage([300, 400]).drawText(t, { x: 20, y: 360, size: 12, font: f }); });
  return new Uint8Array(await doc.save());
}
const SENHA = 'chave-forte-123';
async function pdfComSenha(textos) { return enc.encryptPDF(await pdfSimples(textos), SENHA, { algorithm: 'AES-256' }); }

// Mesma ponte do app (client/paulus.mjs), sem o canvas.
function abrir(bytes, senha) {
  return pdfjs.getDocument({ data: new Uint8Array(bytes), password: senha || undefined, isEvalSupported: false, useSystemFonts: false }).promise.then(function (doc) {
    return {
      numPaginas: doc.numPages,
      pagina: async function (i) {
        const pg = await doc.getPage(i + 1), vp = pg.getViewport({ scale: 1 }), tc = await pg.getTextContent(), itens = [];
        tc.items.forEach(function (it) { if (it.str && it.str.trim()) { const m = pdfjs.Util.transform(vp.transform, it.transform); itens.push({ str: it.str, x: m[4], y: vp.height - m[5], tamanho: Math.hypot(m[2], m[3]) || Math.hypot(m[0], m[1]) }); } });
        return { largura: vp.width, altura: vp.height, imagem: JPEG, itens: itens };
      },
      destruir: function () { return doc.destroy(); }
    };
  }, function (e) {
    const er = new Error('abrir');
    if (e && e.name === 'PasswordException') er.codigo = e.code === 2 ? 'senha-incorreta' : 'senha-necessaria';
    throw er;
  });
}
const DEPS = { PDFLib, abrir };

test('remover senha: senha certa gera cópia sem /Encrypt, com o texto buscável', async () => {
  const prot = await pdfComSenha(['Pagina um do relatorio', 'Pagina dois do relatorio']);
  const r = await removerSenhaPdfLocal([{ nome: 'relatorio.pdf', bytes: prot }], SENHA, DEPS);
  assert.equal(r.ok, true, r.texto);
  assert.equal(r.arquivos.length, 1);
  assert.equal(r.arquivos[0].nome, 'relatorio-sem-senha.pdf');
  assert.equal(r.arquivos[0].paginas, 2);
  const saida = r.arquivos[0].bytes;
  let ult = ''; for (const b of saida.subarray(saida.length - 4096)) ult += String.fromCharCode(b);
  assert.ok(!/\/Encrypt\b/.test(ult), 'a cópia não pode ter /Encrypt');
  const doc = await pdfjs.getDocument({ data: new Uint8Array(saida), isEvalSupported: false }).promise;   // abre sem senha
  assert.equal(doc.numPages, 2);
  const txt = (await (await doc.getPage(1)).getTextContent()).items.map(i => i.str).join(' ');
  assert.match(txt, /Pagina um do relatorio/);
  assert.match(r.texto, /perde formulários preenchíveis e links/);
  assert.match(r.texto, /autorização/);
});

test('remover senha: sem senha ou com senha errada, pede a senha e não gera nada', async () => {
  const prot = await pdfComSenha(['Texto sigiloso']);
  const sem = await removerSenhaPdfLocal([{ nome: 'a.pdf', bytes: prot }], '', DEPS);
  assert.equal(sem.ok, false); assert.equal(sem.pedeSenha, true); assert.deepEqual(sem.arquivos, []);
  assert.match(sem.texto, /pede uma senha/);
  const errada = await removerSenhaPdfLocal([{ nome: 'a.pdf', bytes: prot }], 'senha-errada-99', DEPS);
  assert.equal(errada.ok, false); assert.equal(errada.pedeSenha, true);
  assert.match(errada.texto, /não confere/);
  [sem, errada].forEach(r => { assert.ok(!JSON.stringify(r).includes('senha-errada-99')); assert.ok(!JSON.stringify(r).includes(SENHA)); });
});

test('remover senha: PDF sem senha de abrir também funciona com o campo em branco', async () => {
  const r = await removerSenhaPdfLocal([{ nome: 'livre.pdf', bytes: await pdfSimples(['Aberto']) }], '', DEPS);
  assert.equal(r.ok, true, r.texto);
});

test('remover senha: limites e entradas ruins', async () => {
  const ok = await pdfSimples(['x']);
  assert.equal((await removerSenhaPdfLocal([], 'a', DEPS)).ok, false);
  assert.equal((await removerSenhaPdfLocal(Array(6).fill({ nome: 'a.pdf', bytes: ok }), 'a', DEPS)).ok, false);
  assert.equal((await removerSenhaPdfLocal([{ nome: 'a.txt', bytes: new TextEncoder().encode('não é pdf') }], 'a', DEPS)).ok, false);
  assert.equal((await removerSenhaPdfLocal([{ nome: 'a.pdf', bytes: ok }], 'a', { PDFLib })).ok, false);   // sem leitor
  assert.equal((await removerSenhaPdfLocal([{ nome: 'a.pdf', bytes: ok }], 123, DEPS)).ok, false);
  const grande = { numPaginas: SENHA_MAX_PAGINAS + 1, pagina: async () => { throw new Error('não deveria desenhar'); } };
  const r = await removerSenhaPdfLocal([{ nome: 'a.pdf', bytes: ok }], 'a', { PDFLib, abrir: async () => grande });
  assert.equal(r.ok, false); assert.match(r.texto, /limite/);
});

test('remover senha: falha ao desenhar uma página não entrega arquivo pela metade', async () => {
  const ok = await pdfSimples(['x', 'y']);
  const r = await removerSenhaPdfLocal([{ nome: 'a.pdf', bytes: ok }], '', { PDFLib, abrir: async () => ({ numPaginas: 2, pagina: async (i) => { if (i === 1) throw new Error('canvas'); return { largura: 100, altura: 100, imagem: JPEG, itens: [] }; } }) });
  assert.equal(r.ok, false); assert.deepEqual(r.arquivos, []);
});

test('remover senha: página sem texto avisa que parece escaneada', async () => {
  const ok = await pdfSimples(['x']);
  const r = await removerSenhaPdfLocal([{ nome: 'scan.pdf', bytes: ok }], '', { PDFLib, abrir: async () => ({ numPaginas: 1, pagina: async () => ({ largura: 100, altura: 100, imagem: JPEG, itens: [] }) }) });
  assert.equal(r.ok, true); assert.match(r.avisos.join(' '), /OCR/);
});

test('central: botão Remover senha existe e monta via senha-abrir (a senha nunca vai no pedido)', () => {
  const f = ferramentaDaCentral('semsenha');
  assert.ok(f); assert.equal(f.rotulo, 'Remover senha'); assert.equal(f.grupo, 'privacidade');
  const m = montarPedidoCentral('semsenha', { senha: 'x' }, { nArquivos: 1, nPdfs: 1, total: 3 });
  assert.equal(m.via, 'senha-abrir'); assert.ok(!JSON.stringify(m).includes('"x"'));
  assert.ok(montarPedidoCentral('semsenha', {}, { nArquivos: 0, nPdfs: 0 }).erro);
});

test('remover senha (chat): no console abre o campo local; nos outros apps segue para a Central do Argo; senha digitada não vaza', async () => {
  const { default: vm } = await import('node:vm');
  const { webcrypto } = await import('node:crypto');
  const { juntar } = await import('../scripts/build.mjs');
  const chamadas = [];
  const sandbox = { self: {}, fetch: async (...a) => { chamadas.push(a); throw new Error('sem rede'); }, TextDecoder, AbortController, setTimeout, clearTimeout, navigator: { onLine: true }, PDFLib, Uint8Array, ArrayBuffer, crypto: webcrypto };
  vm.runInNewContext(juntar(), sandbox);
  const P = sandbox.self.Paulus;
  const bytes = await pdfSimples(['x']);
  P.init({ app: 'paulus', endpoint: 'https://x.exemplo.workers.dev', conhecimento: [], PDFLib, pdfProtegerLocal: true, minIntervaloMs: 0 });
  const r = await P.perguntar('remover a senha do pdf, senha é SEGREDO-DA-SENHA-77', { arquivos: [{ nome: 'a.pdf', bytes }] });
  assert.equal(r.tipo, 'pdf'); assert.equal(r.requerSenhaAbrir, true);
  assert.doesNotMatch(JSON.stringify(r), /SEGREDO-DA-SENHA-77/);
  assert.equal(chamadas.length, 0);
  assert.equal(P.pdf.pedeRemoverSenha('proteger o pdf com senha', { temArquivo: true }), false);
  P.init({ app: 'argo', endpoint: 'https://x.exemplo.workers.dev', conhecimento: [], PDFLib, pdfProtegerLocal: false, minIntervaloMs: 0 });
  const f = await P.perguntar('remover a senha do pdf', { arquivos: [{ nome: 'a.pdf', bytes }] });
  assert.ok(!f.requerSenhaAbrir);
  assert.equal(chamadas.length, 0);
});
