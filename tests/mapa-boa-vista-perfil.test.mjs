// Mapa 3D de Boa Vista: ao clicar no bairro, a ficha mostra o perfil dos "Meus dados" (sexo, idade, benefício, nacionalidade).
import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFileSync } from 'node:fs';

const html = readFileSync(new URL('../modelos/mapa-boa-vista-3d-didatico-v1.html', import.meta.url), 'utf8');
const a = html.indexOf('// <<TABELA-PURA'), b = html.indexOf('// TABELA-PURA>>');
const ctx = {};
vm.runInNewContext(html.slice(a, b) + '\nthis.f = { lerTabela, perfilDoBairro, colunasDoPerfil };', ctx);
const { lerTabela, perfilDoBairro, colunasDoPerfil } = ctx.f;
const HOJE = new Date(2026, 11, 17);

const csv = [
  'Responsável;Sexo;Idade;Nacionalidade;Recebe programa;Bolsa Família;BPC;Bairro',
  'A;Feminino;34;Brasileira;Sim;Sim;Não;Centro',
  'B;FEMININO;61;brasileira;Sim;Não;Sim;Centro',
  'C;Masculino;28;Venezuelana;Não;Não;Não;Centro',
  'D;F;40 ANOS;Venezuelano;Não;Não;Não;Centro',
  'E;Masculino;;Haitiana;;;;Centro',
  'F;Feminino;22;Brasileira;Sim;Sim;Não;Caimbé',
].join('\n');

test('perfil: acha as colunas pelo título (sem acento nem caixa)', () => {
  const t = lerTabela(csv), c = colunasDoPerfil(t);
  assert.equal(t.cabec[c.sexo], 'Sexo'); assert.equal(t.cabec[c.idade], 'Idade'); assert.equal(t.cabec[c.nacionalidade], 'Nacionalidade');
  assert.equal(t.cabec[c.recebe], 'Recebe programa'); assert.equal(c.programas.map((x) => x.rot).join('|'), 'Bolsa Família|BPC');
});

test('perfil: conta só as linhas do bairro clicado', () => {
  const t = lerTabela(csv), loc = { ids: t.linhas.map((r) => (r[7] === 'Centro' ? 'centro' : 'caimbe')) };
  const p = perfilDoBairro(t, loc, 'centro', { hoje: HOJE }), c = (id) => p.campos.find((x) => x.id === id);
  assert.equal(p.n, 5);
  assert.equal(c('sexo').itens.map((x) => x.r + ':' + x.n).join('|'), 'Feminino:3|Masculino:2');
  const idade = c('idade'); assert.equal(idade.total, 4); assert.equal(idade.sem, 1);
  assert.equal(idade.resumo.min, 28); assert.equal(idade.resumo.max, 61); assert.equal(idade.resumo.mediana, 37);
  assert.equal(idade.itens.map((x) => x.r + ':' + x.n).join('|'), '18 a 29 anos:1|30 a 59 anos:2|60 anos ou mais:1');
  const ben = c('beneficio'); assert.equal(ben.total, 4); assert.equal(ben.itens[0].n, 2); assert.equal(ben.itens[1].n, 2);
  assert.equal(ben.programas.map((x) => x.r + ':' + x.n).join('|'), 'Bolsa Família:1|BPC:1');
  assert.equal(c('nacionalidade').itens.map((x) => x.r + ':' + x.n).join('|'), 'Brasileira:2|Venezuelana:2|Haitiana:1', 'masculino/feminino da mesma nacionalidade se juntam');
});

test('perfil: respeita o filtro da camada e calcula idade pela data de nascimento', () => {
  const t = lerTabela('Sexo;Data de nascimento;Bairro\nFeminino;15/03/1990;Centro\nMasculino;2010-12-18;Centro\nFeminino;30/01/1960;Centro');
  const loc = { ids: ['centro', 'centro', 'centro'] };
  const p = perfilDoBairro(t, loc, 'centro', { hoje: HOJE, fCol: 0, fVal: 'Feminino' });
  assert.equal(p.n, 2); assert.equal(p.campos.find((x) => x.id === 'idade').resumo.min, 36);
  const q = perfilDoBairro(t, loc, 'centro', { hoje: HOJE }); assert.equal(q.campos.find((x) => x.id === 'idade').resumo.min, 15, 'nasceu amanhã de 2010: ainda 15');
});

test('perfil: tabela sem essas colunas não gera campos; a ficha chama o perfil ao clicar no bairro', () => {
  const t = lerTabela('Bairro;Qtd\nCentro;3'); assert.equal(perfilDoBairro(t, { ids: ['centro'] }, 'centro').campos.length, 0);
  assert.ok(html.includes('function htmlPerfil') && html.includes('h += htmlPerfil(m);'), 'ficha não mostra o perfil');
});
