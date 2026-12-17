import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFileSync } from 'node:fs';
import { ccIndexar, ccBuscarPessoas, ccComando, ccFicha, ccCurso, ccFichaPdf, ccCursoPdf, ccListaPdf, ccListaAbas } from '../shared/consulta-cadastro.mjs';

globalThis.self = globalThis; globalThis.window = globalThis;
await import('../vendor/jspdf.umd.min.js');

// Planilha de mentira no molde do CAS (nenhum nome é real)
const resp = [['CADASTRO DO RESPONSÁVEL'], [], ['responsaveis', 'contato_responsavel', 'num_documento', 'dt_nasc', 'genero', 'renda_familiar'],
  ['Ana Pereira Lima', '95 99999-0001', '111.111.111-11', 45000, 'FEMININO', 'ATÉ 1 SM'], ['Bruno Costa Rocha', '95 99999-0002', '222.222.222-22', '1980-05-10 00:00:00', 'MASCULINO', '2 SM']];
const dep = [[], [], ['responsavel', 'dependentes', 'dependente', 'num_documento', 'genero', 'data_nasc', 'idade', 'Bairro', 'nome_nome_escola'],
  ['Ana Pereira Lima', 'Sim', 'Caio Pereira Lima', '333.333.333-33', 'MASCULINO', '2015-03-02 00:00:00', '11 ANOS', 'PRICUMÃ', 'Escola Um']];
const ofi = [[], ['', '', '', 'TOTAIS', 'Manhã: 1 | Tarde: 1 | Noite: 2', 'Cursando: 3'], ['responsavel', 'dependentes', 'nome', 'atividade_situacao', 'horario', 'bale_I', 'jiu_jitsu'],
  ['Ana Pereira Lima', 'Sim', 'Caio Pereira Lima', 'JIU-JITSU', 'TARDE', '', 'cursando'], ['Ana Pereira Lima', 'Sim', 'Caio Pereira Lima', 'BALÉ I', 'TARDE ', 'CURSANDO', ''],
  ['Bruno Costa Rocha', 'Não', '', 'JIU-JITSU', 'NOITE', '', 'concluido']];
const ind = ccIndexar([{ nome: 'cad.xlsx', abas: [{ nome: 'responsavel', linhas: resp }, { nome: 'dependentes', linhas: dep }, { nome: 'dpse_oficinas', linhas: ofi }] }], { hoje: new Date(Date.UTC(2026, 11, 16)) });
const texto = (m) => JSON.stringify(m);

test('ficha em PDF: completa traz documentos, contato e todos os registros', () => {
  const f = ccFicha(ind, ccBuscarPessoas(ind, 'ana pereira')[0].chave);
  const m = ccFichaPdf(f, { completa: true, contato: true });
  assert.equal(m.titulo, 'Ana Pereira Lima');
  assert.match(texto(m), /111\.111\.111-11/);
  assert.match(texto(m), /95 99999-0001/);
  assert.ok(m.secoes.some((s) => s.titulo === 'Família (1)'));
  assert.ok(m.secoes.some((s) => /Registro de Caio/.test(s.titulo)));
});

test('ficha em PDF: sem contato tira CPF, NIS, telefone; resumida tira os registros', () => {
  const f = ccFicha(ind, ccBuscarPessoas(ind, 'ana pereira')[0].chave);
  const sem = ccFichaPdf(f, { completa: true, contato: false, cpf: false });
  assert.doesNotMatch(texto(sem), /11111111111|111\.111\.111-11|99999-0001|333\.333|3333333/);
  const soCpf = texto(ccFichaPdf(f, { cpf: true, contato: false }));
  assert.match(soCpf, /CPF \/ documento/);
  assert.match(soCpf, /111\.111\.111-11/);
  assert.doesNotMatch(soCpf, /99999-0001/);
  const curta = ccFichaPdf(f, { completa: false, contato: true });
  assert.equal(curta.secoes.filter((s) => s.tipo === 'pares').length, 1);
  assert.match(curta.subtitulo, /resumida/);
  assert.equal(ccFichaPdf(null), null);
});

test('curso em PDF: resumo, quem participa e tabela de participantes (contato opcional)', () => {
  const c = ccCurso(ind, ccComando(ind, 'curso jiu').cursos[0].chave);
  const m = ccCursoPdf(c, {});
  assert.equal(m.orientacao, 'paisagem');
  const part = m.secoes[m.secoes.length - 1];
  assert.equal(part.cab[part.cab.length - 1], 'Contato');
  assert.equal(part.linhas.length, c.participantes.length);
  const sem = ccCursoPdf(c, { contato: false, cpf: false });
  assert.ok(!sem.secoes[sem.secoes.length - 1].cab.includes('Contato'));
  assert.ok(!sem.secoes[sem.secoes.length - 1].cab.includes('CPF / documento'));
  assert.deepEqual(part.cab.slice(0, 2), ['Nome', 'CPF / documento']);
  assert.ok(part.linhas.some((l) => /^\d{3}\.\d{3}\.\d{3}-\d{2}$/.test(l[1])), 'CPF formatado na tabela');
});

test('lista da busca: pessoas e cursos viram tabelas e abas; limite maior devolve a lista inteira', () => {
  const r = ccComando(ind, 'pereira');
  const m = ccListaPdf(r, {});
  assert.match(m.subtitulo, /Busca: "pereira"/);
  assert.equal(m.secoes[0].linhas.length, r.pessoas.length);
  const abas = ccListaAbas(r, { cpf: false });
  assert.ok(!abas[0].cab.includes('CPF / documento'));
  assert.ok(ccListaAbas(r, {})[0].cab.includes('CPF / documento'));
  assert.equal(ccListaPdf({ tipo: 'vazio', pessoas: [], cursos: [] }), null);
  assert.equal(ccComando(ind, 'pereira', 1).pessoas.length, 1);
  const c = ccComando(ind, 'cursos');
  assert.equal(ccListaAbas(c)[0].nome, 'Cursos');
});

test('PDF de verdade: gera arquivo válido e passa para outra página quando a tabela é grande', async () => {
  const js = readFileSync(new URL('../console/ferramentas.js', import.meta.url), 'utf8');
  const win = { jspdf: globalThis.jspdf }; const doc = { readyState: 'complete', getElementById: () => null, addEventListener() {} };
  vm.runInContext(js, vm.createContext({ window: win, document: doc, console }));
  const F = win.PaulusFerramentas._teste;
  const muitos = Array.from({ length: 120 }, (_, i) => ['Participante ' + i + ' da Silva Pereira', 'Cursando', 'Tarde', 'Feminino', 10 + (i % 7), 'Pricumã', 'Responsável ' + i, '95 99999-' + String(i).padStart(4, '0')]);
  const modelo = { titulo: 'Jiu-jitsu', subtitulo: 'Curso · 120 participante(s)', orientacao: 'paisagem', secoes: [
    { titulo: 'Resumo', tipo: 'pares', linhas: [['Participantes', '120'], ['Cursando', '120']] },
    { titulo: 'Participantes (120)', tipo: 'tabela', cab: ['Nome', 'Situação', 'Horário', 'Sexo', 'Idade', 'Bairro', 'Responsável', 'Contato'], linhas: muitos },
    { titulo: 'Nota', tipo: 'texto', texto: 'Texto com acentuação: ação, coração, “aspas” e ≥ 5 anos.' }] };
  const blob = await F.buPdfGerar(modelo);
  const bytes = new Uint8Array(await blob.arrayBuffer());
  assert.equal(new TextDecoder().decode(bytes.slice(0, 5)), '%PDF-');
  const paginas = new TextDecoder('latin1').decode(bytes).match(/\/Type\s*\/Page[^s]/g) || [];
  assert.ok(paginas.length >= 4, 'páginas: ' + paginas.length);
  const larg = F.buLarguras(['Nome', 'Idade'], [['Maria da Silva Pereira de Souza', 9]], 500);
  assert.ok(Math.abs(larg[0] + larg[1] - 500) < 0.001 && larg[0] > larg[1]);
});
