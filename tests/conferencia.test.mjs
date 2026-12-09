// Fila de conferência das normas (v0.67.0): núcleo da comparação com o PDF, registro, exportação e script que aplica no repositório.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import * as N from '../console/conferencia-nucleo.mjs';
import { amostrar as amostrarScript } from '../scripts/conferir.mjs';
import { aplicar } from '../scripts/aplicar-conferencias.mjs';

const ler = (f) => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const T1 = 'O Centro de Referência de Assistência Social é a porta de entrada da Proteção Social Básica e organiza a oferta de serviços no território, com equipe de referência e trabalho social com famílias em situação de vulnerabilidade.';
const T2 = 'A Proteção Social Especial de média complexidade atende famílias e indivíduos com direitos violados, mas sem rompimento dos vínculos, por meio de acompanhamento especializado e articulação com a rede de serviços e o sistema de garantia de direitos.';
const T3 = 'O Serviço de Convivência e Fortalecimento de Vínculos é ofertado de forma complementar ao trabalho social com famílias realizado pelo PAIF, com atividades em grupo organizadas por faixa etária e foco no convívio comunitário.';
const PDF = [T1, 'Cabeçalho da página 2 ' + T2, T3 + ' Rodapé 3'];

test('normalização, hifenização e página citada', () => {
  assert.equal(N.normalizar('Proteção  Social, Lei 8.742/93 — Art. 2º'), 'protecao social lei 8 742 93 art 2');
  assert.deepEqual(N.palavras(''), []);
  assert.equal(N.juntarItens([{ str: 'a pre-', hasEOL: true }, { str: 'venção do risco', hasEOL: false }]), 'a prevenção do risco');
  assert.equal(N.juntarItens([{ str: 'linha um', hasEOL: true }, { str: 'linha dois', hasEOL: false }]), 'linha um linha dois');
  assert.equal(N.juntarItens([{ str: 'Lei 8.742-', hasEOL: true }, { str: '1993', hasEOL: false }]).includes('8.742-'), true, 'hífen antes de número não é hifenização');
  assert.equal(N.paginaDaReferencia('Apresentação (parte 1), p. 7'), 7);
  assert.equal(N.paginaDaReferencia('pp. 12-14'), 12);
  assert.equal(N.paginaDaReferencia('Art. 5º, caput'), null);
  assert.equal(N.paginaDaReferencia('Parte 1 – Capítulo 3'), null);
  for (const [t, q] of [[10, 4], [3, 8], [99, 8], [1, 1], [0, 5]]) assert.deepEqual(N.amostrar(t, q), amostrarScript(t, q));
});

test('comparar: texto igual bate; troca de palavra, palavra a menos e texto estranho são apontados', () => {
  const ix = N.indexar(PDF);
  const igual = N.conferirTrecho(ix, T1);
  assert.equal(igual.status, 'confere'); assert.equal(igual.pagina, 1); assert.deepEqual(igual.nao, []);
  const troca = N.conferirTrecho(ix, T2.replace('média', 'alta'));
  assert.equal(troca.status, 'atencao'); assert.equal(troca.nao.length, 1);
  assert.equal(N.conferirTrecho(ix, T2).pagina, 2);
  const menos = N.conferirTrecho(ix, T2.replace('mas sem ', 'sem '));
  assert.equal(menos.status, 'atencao', 'palavra que falta é apontada mesmo com todas as outras presentes');
  assert.ok(menos.nao.length >= 2);
  const estranho = N.conferirTrecho(ix, 'Texto totalmente diferente que não consta do documento original nem em nenhuma das suas páginas impressas aqui.');
  assert.equal(estranho.status, 'divergente'); assert.equal(estranho.pagina, null);
  assert.equal(N.conferirTrecho(ix, '').status, 'vazio');
});

test('comparar: frase curta (título) só vale se aparece inteira; página e hifenização do PDF', () => {
  const ix = N.indexar(PDF);
  assert.equal(N.conferirTrecho(ix, 'Proteção Social Especial').status, 'confere');
  assert.equal(N.conferirTrecho(ix, 'Proteção Social Mínima').status, 'divergente');
  const hif = N.indexar([N.juntarItens([{ str: 'o acompa-', hasEOL: true }, { str: 'nhamento especializado das famílias', hasEOL: false }])]);
  assert.equal(N.conferirTrecho(hif, 'o acompanhamento especializado das famílias').status, 'confere');
  assert.equal(N.conferirTrecho(N.indexar(['a', 'b', 'c ' + T1 + ' d']), T1, { esperada: 3 }).pagina, 3);
});

test('documento inteiro: deslocamento entre página impressa e do PDF, resumo e o que uma pessoa precisa olhar', () => {
  const trechos = [{ referencia: 'Art. 1º, p. 1', texto: T1 }, { referencia: 'Art. 2º, p. 2', texto: T2 }, { referencia: 'Art. 3º, p. 3', texto: T3 }, { referencia: 'Art. 4º', texto: 'Nada disso aparece no PDF anexado, é um texto bem diferente do documento original da norma em questão.' }];
  const pdf = ['capa', ...PDF];
  const r = N.conferirDocumento(N.indexar(pdf), trechos);
  assert.deepEqual(r.desloc, { valor: 1, trechos: 3 });
  assert.deepEqual(r.itens.map((i) => i.pagina).slice(0, 3), [2, 3, 4]);
  const s = N.resumo(r.itens);
  assert.deepEqual([s.total, s.confere, s.divergente, s.pct], [4, 3, 1, 75]);
  assert.deepEqual(N.paraRevisar(r.itens, 1), [0, 3], 'o que não bateu + 1 da amostra');
  assert.deepEqual(N.paraRevisar(r.itens, 8), [0, 1, 2, 3]);
  assert.equal(N.podeMarcar([], []).ok, false);
  assert.equal(N.podeMarcar(r.itens, [0]).faltam, 3);
  assert.equal(N.podeMarcar(r.itens, [0, 1, 2, 3]).ok, true);
  assert.equal(N.podeMarcar(N.conferirDocumento(N.indexar(['texto de outro documento qualquer']), trechos).itens, []).ok, false, 'PDF errado não libera');
});

test('segmentar: destaca só as palavras certas e não perde nem troca nenhum caractere', () => {
  const ix = N.indexar(PDF), texto = T2.replace('média', 'alta');
  const r = N.conferirTrecho(ix, texto), seg = N.segmentar(texto, r.nao);
  assert.equal(seg.map((s) => s.t).join(''), texto);
  assert.deepEqual(seg.filter((s) => s.d).map((s) => s.t), ['alta']);
  assert.deepEqual(N.segmentar('abc, def', []), [{ t: 'abc, def', d: false }]);
  assert.deepEqual(N.segmentar('', [0]), []);
  const t = 'Lei 8.742/93, art. 2º.';
  assert.equal(N.segmentar(t, [0, 1, 2, 3]).map((s) => s.t).join(''), t);
});

test('registro: exportação, comandos e leitura do arquivo (nome inválido é recusado)', () => {
  const itens = N.conferirDocumento(N.indexar(PDF), [{ referencia: 'p. 1', texto: T1 }]).itens;
  const reg = { 'b-doc': N.novoRegistro('b-doc', itens, { agora: 0, arquivo: 'b.pdf', revisados: 1 }), 'a-doc': N.novoRegistro('a-doc', itens, { agora: 0 }) };
  assert.equal(reg['a-doc'].em, '1970-01-01T00:00:00.000Z');
  assert.deepEqual([reg['a-doc'].total, reg['a-doc'].confere], [1, 1]);
  const json = N.exportar(reg, 0), lido = N.lerExportacao(json);
  assert.equal(JSON.parse(json).geradoEm, '1970-01-01T00:00:00.000Z');
  assert.deepEqual(lido.conferencias.map((c) => c.doc), ['a-doc', 'b-doc']);
  assert.deepEqual(N.comandos(reg), ['npm run conferir -- a-doc --conferido', 'npm run conferir -- b-doc --conferido']);
  assert.throws(() => N.novoRegistro('../x', itens), /inválido/);
  assert.throws(() => N.exportar({ x: { doc: 'A/B' } }), /inválido/);
  assert.throws(() => N.lerExportacao('{ruim'), /JSON/);
  assert.throws(() => N.lerExportacao({ versao: 2, conferencias: [] }), /não reconhecido/);
  assert.throws(() => N.lerExportacao({ versao: 1, conferencias: [{ doc: '../../etc/passwd' }] }), /inválido/);
});

test('aplicar-conferencias: troca só a linha "revisao:" dos documentos que existem e não aceita caminho fora da pasta', () => {
  const pasta = fs.mkdtempSync(path.join(os.tmpdir(), 'conf-'));
  const cab = (d, rev) => '---\ndoc: ' + d + '\ntitulo: T\nnorma: N\nano: 2020\n' + (rev ? 'revisao: ' + rev + '\n' : '') + '---\n\n## Art. 1\n\nTexto.\n';
  fs.writeFileSync(path.join(pasta, 'um.md'), cab('um', 'pendente'));
  fs.writeFileSync(path.join(pasta, 'dois.md'), cab('dois', 'conferido'));
  fs.writeFileSync(path.join(pasta, 'tres.md'), cab('tres'));
  const exp = N.exportar([{ doc: 'um' }, { doc: 'dois' }, { doc: 'tres' }, { doc: 'sumiu' }]);
  const sim = aplicar(exp, { pasta, simular: true });
  assert.deepEqual(sim.aplicados, ['tres', 'um']);
  assert.match(fs.readFileSync(path.join(pasta, 'um.md'), 'utf8'), /revisao: pendente/, 'simular não grava');
  const r = aplicar(exp, { pasta });
  assert.deepEqual([r.aplicados, r.jaConferidos, r.inexistentes], [['tres', 'um'], ['dois'], ['sumiu']]);
  assert.equal(fs.readFileSync(path.join(pasta, 'um.md'), 'utf8'), cab('um', 'conferido'));
  assert.equal(fs.readFileSync(path.join(pasta, 'tres.md'), 'utf8'), cab('tres', 'conferido'));
  assert.throws(() => aplicar({ versao: 1, conferencias: [{ doc: '../fora' }] }, { pasta }), /inválido/);
  fs.rmSync(pasta, { recursive: true, force: true });
});

test('dados reais: os trechos de um documento da base batem 100% com um "PDF" feito do próprio texto, e a edição de uma palavra é apontada', () => {
  const base = JSON.parse(ler('knowledge/conhecimento.json'));
  const doc = base.find((t) => t.doc === 'abp-cfm-suicidio-2014').doc;
  const trechos = base.filter((t) => t.doc === doc).slice(0, 40).map((t) => ({ referencia: t.referencia, texto: t.texto }));
  const ix = N.indexar(trechos.map((t) => t.texto));
  const r = N.conferirDocumento(ix, trechos);
  assert.equal(N.resumo(r.itens).confere, trechos.length);
  const longo = trechos.findIndex((t) => N.palavras(t.texto).length > 30);
  const ws = trechos[longo].texto.split(' '); ws[Math.floor(ws.length / 2)] = 'zzzxyz';
  const alt = N.conferirTrecho(ix, ws.join(' '));
  assert.notEqual(alt.status, 'confere'); assert.ok(alt.nao.length >= 1);
});

test('ligações: tela no console, no service worker, no build, selo com botão "conferir" e ação por nome', () => {
  for (const f of ['conferencia-nucleo.mjs', 'conferencia-ui.mjs']) {
    assert.ok(ler('sw.js').includes("'" + f + "'"), 'sw.js ' + f);
    assert.equal(ler('scripts/build.mjs').split("'" + f + "'").length - 1, 2, 'build.mjs ' + f);
  }
  assert.match(ler('console/index.html'), /<script type="module" src="conferencia-ui\.mjs"><\/script>/);
  assert.match(ler('console/console.js'), /PaulusConferencia\.abrir\(f\.documento\)/);
  assert.match(ler('console/console.js'), /id: 'painel-conferencia'/);
  assert.match(ler('package.json'), /"conferir:aplicar": "node scripts\/aplicar-conferencias\.mjs"/);
});
