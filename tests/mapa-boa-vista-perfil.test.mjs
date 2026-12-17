// Mapa 3D de Boa Vista: ao clicar no bairro, a ficha mostra o perfil dos "Meus dados": sexo, idade, benefício, nacionalidade
// e TODAS as outras colunas da tabela (categorias, números, datas, sim/não), com destaques contra a cidade.
import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFileSync } from 'node:fs';

const html = readFileSync(new URL('../modelos/mapa-boa-vista-3d-didatico-v1.html', import.meta.url), 'utf8');
const a = html.indexOf('// <<TABELA-PURA'), b = html.indexOf('// TABELA-PURA>>');
const ctx = {};
vm.runInNewContext(html.slice(a, b) + '\nthis.f = { lerTabela, perfilDoBairro, colunasDoPerfil, esquemaExtras, destaquesDoPerfil, contagemPorBairro, separadorMulti, lerData };', ctx);
const { lerTabela, perfilDoBairro, colunasDoPerfil, esquemaExtras, destaquesDoPerfil, contagemPorBairro, separadorMulti, lerData } = ctx.f;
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

// ---- perfil ampliado: as outras colunas ----
// 40 linhas em "norte" (renda baixa, muito Bolsa Família, 1/3 sem escolaridade) e 40 em "sul" (renda alta), mesma tabela.
function tabelaGrande() {
  const L = ['Nome;CPF;Telefone;Endereço;Bairro;Sexo;Renda;Escolaridade;Serviços;Deficiência;Cadastro;Moradores;UF;Observações;Profissão'];
  const ids = [];
  for (let i = 0; i < 80; i++) {
    const norte = i < 40, k = i % 40;
    L.push([`Pessoa ${i}`, String(12345678900 + i), `95 9${1000 + i}`, `Rua ${i}`, norte ? 'Norte' : 'Sul', k % 2 ? 'F' : 'M',
      norte ? String(200 + k * 3).replace('.', ',') : String(900 + k * 5), norte ? (k % 3 ? 'Fundamental' : 'Sem instrução') : 'Superior',
      norte ? (k % 4 ? '"Bolsa Família, BPC"' : 'Bolsa Família') : (k % 10 ? 'Nenhum' : 'BPC'), norte ? (k % 5 === 0 ? 'Sim' : 'Não') : 'Não',
      `${String(1 + (k % 28)).padStart(2, '0')}/0${1 + (k % 9)}/${norte ? 2025 : 2021 + (k % 3)}`, 1 + (k % 6), 'RR', k === 3 ? 'vive só' : '', k % 2 ? (k % 4 === 1 ? 'Diarista' : 'Pedreiro') : '',
    ].join(';'));
    ids.push(norte ? 'norte' : 'sul');
  }
  const t = lerTabela(L.join('\n'));
  return { t, loc: { ids, colB: 4, colN: -1, colU: -1, colE: [3] } };
}
const porNome = (p, rot) => p.extras.find((x) => x.rot === rot);

test('extras: reconhece o tipo de cada coluna e deixa de fora as que identificam pessoas', () => {
  const { t, loc } = tabelaGrande(), p = perfilDoBairro(t, loc, 'norte', { hoje: HOJE }), e = p.esq;
  const tipos = Object.fromEntries(e.campos.map((c) => [c.rot, c.tipo]));
  assert.deepEqual(tipos, { Renda: 'num', Escolaridade: 'cat', 'Serviços': 'multi', 'Deficiência': 'sn', Cadastro: 'data', Moradores: 'numcat', 'Profissão': 'cat' });
  assert.equal(JSON.stringify([...e.pessoal].sort()), JSON.stringify(['CPF', 'Endereço', 'Nome', 'Observações', 'Telefone']), 'nome, CPF, telefone, endereço e texto livre nunca viram perfil');
  assert.equal(JSON.stringify(e.constantes), JSON.stringify([['UF', 'RR']]));
  assert.ok(!e.campos.some((c) => /bairro/i.test(c.rot)), 'a coluna do bairro não é perfil');
  assert.ok(!JSON.stringify(p.extras).includes('Pessoa 1'), 'nenhum nome aparece no resultado');
});

test('extras: data com 8 dígitos (dd/mm/aaaa) não é confundida com CPF ou NIS', () => {
  const { t, loc } = tabelaGrande(); const e = esquemaExtras(t, colunasDoPerfil(t), loc);
  assert.equal(e.campos.find((c) => c.rot === 'Cadastro').tipo, 'data');
  assert.equal(lerData('31/02/2025'), null); assert.equal(lerData('2025-03-09').getDate(), 9); assert.equal(lerData('45000', true).getFullYear(), 2023); assert.equal(lerData('45000', false), null);
});

test('extras: números (média, quartis, faixas da cidade), categorias, várias respostas com vírgula, sim/não e datas', () => {
  const { t, loc } = tabelaGrande(), n = perfilDoBairro(t, loc, 'norte', { hoje: HOJE }), c = perfilDoBairro(t, loc, null, { hoje: HOJE });
  const renda = porNome(n, 'Renda'); assert.equal(renda.total, 40); assert.ok(Math.abs(renda.resumo.media - 258.5) < 0.01); assert.equal(renda.resumo.min, 200);
  assert.equal(renda.itens.reduce((a, x) => a + x.n, 0), 40, 'as faixas cobrem todas as linhas');
  assert.equal(renda.itens.length, 4); assert.equal(renda.itens[2].n + renda.itens[3].n, 0, 'o norte nunca chega às duas faixas de cima da cidade (quartis calculados na cidade toda)');
  assert.ok(Math.abs(porNome(c, 'Renda').itens[0].p - 25) < 6, 'na cidade, cada faixa pesa cerca de 25%');
  const esc = porNome(n, 'Escolaridade'); assert.equal(esc.itens[0].r, 'Fundamental'); assert.equal(esc.itens[0].n, 26); assert.equal(esc.pct['Sem instrução'], 35);
  const pr = porNome(n, 'Serviços'); assert.equal(pr.multi, true); assert.equal(pr.itens.map((x) => x.r + ':' + x.n).join('|'), 'Bolsa Família:40|BPC:30', 'a vírgula separa "Bolsa Família, BPC"');
  const de = porNome(n, 'Deficiência'); assert.equal(de.itens.find((x) => x.r === 'Sim').n, 8);
  const da = porNome(n, 'Cadastro'); assert.equal(da.itens.map((x) => x.r).join(), '2025'); assert.ok(da.resumo.min <= da.resumo.max);
  assert.equal(porNome(n, 'Moradores').itens.length, 6);
  assert.equal(porNome(n, 'Profissão').sem, 20, 'célula em branco conta como sem informação');
});

test('benefício: coluna com os NOMES dos programas também detalha quantos recebem cada um', () => {
  const t = lerTabela('Bairro;Programas\nA;"Bolsa Família, BPC"\nA;Bolsa Família\nA;Nenhum\nA;Não\nA;BPC'), p = perfilDoBairro(t, { ids: ['a', 'a', 'a', 'a', 'a'], colB: 0, colN: -1, colU: -1, colE: [] }, 'a', {});
  const b = p.campos.find((x) => x.id === 'beneficio'); assert.equal(b.itens[0].n, 3);
  assert.equal(b.programas.map((x) => x.r + ':' + x.n).join('|'), 'Bolsa Família:2|Bpc:2'.replace('Bpc', 'BPC'));
});

test('extras: rótulo com vírgula que não aparece sozinho não é cortado em dois', () => {
  assert.equal(separadorMulti(['Fundamental, incompleto', 'Fundamental, incompleto', 'Médio, completo', 'Médio, completo', 'Superior']), null);
  assert.ok(separadorMulti(['BPC', 'Bolsa Família', 'Bolsa Família, BPC', 'BPC', 'Bolsa Família, BPC']));
});

test('destaques: só o que se afasta da cidade de verdade; bairro com poucos registros não gera destaque', () => {
  const { t, loc } = tabelaGrande(), n = perfilDoBairro(t, loc, 'norte', { hoje: HOJE }), c = perfilDoBairro(t, loc, null, { hoje: HOJE });
  const ds = destaquesDoPerfil(n, c), ids = ds.map((x) => x.id), renda = ds.find((x) => x.rot === 'Renda');
  assert.ok(renda && renda.tipo === 'num' && renda.dir === -1, 'renda do norte bem abaixo da cidade');
  assert.ok(ds.some((x) => x.rot === 'Escolaridade' && x.dir !== 0));
  assert.equal(new Set(ids).size, ids.length, 'um destaque por coluna');
  for (let i = 1; i < ds.length; i++) assert.ok(ds[i - 1].forca >= ds[i].forca, 'os mais fortes vêm primeiro');
  assert.equal(destaquesDoPerfil(c, c).length, 0, 'a cidade comparada com ela mesma não tem destaque');
  const pouco = perfilDoBairro(t, { ids: loc.ids.map((x, i) => (i < 4 ? 'norte' : null)), colB: 4, colN: -1, colU: -1, colE: [3] }, 'norte', { hoje: HOJE });
  assert.equal(destaquesDoPerfil(pouco, c).length, 0, 'com 4 registros (< 8) não se compara');
});

test('registros por bairro respeitam o filtro da camada', () => {
  const { t, loc } = tabelaGrande(), m = contagemPorBairro(t, loc, {});
  assert.equal(m.get('norte'), 40); assert.equal(m.get('sul'), 40);
  const f = contagemPorBairro(t, loc, { fCol: t.cabec.indexOf('Deficiência'), fVal: 'Sim' }); assert.equal(f.get('norte'), 8); assert.equal(f.get('sul'), undefined);
});

test('a ficha usa o perfil ampliado e esconde detalhes de bairro com menos de 5 registros', () => {
  for (const f of ['destaquesDoPerfil(p, cid)', 'contagemPorBairro(t, TAB.loc, op)', 'O que mais chama atenção aqui', 'Tudo da sua tabela', 'O que ficou de fora e lacunas da tabela'])
    assert.ok(html.includes(f), 'falta na ficha: ' + f);
  assert.ok(/const pequeno = p\.n < 5/.test(html) && html.includes('ficam escondidos para não apontar para uma pessoa ou família'));
});
