// Conhecimento de moto para ajudar no modelo 3D (guia geral, guia de modelagem e roteiros moto-*):
// contas conferidas, números da FZ15 iguais aos dos guias do manual e da ficha, constantes iguais ao arquivo do modelo,
// roteiros dentro do teto e chamados pela pergunta certa (e por nenhuma pergunta do trabalho no SUAS).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { escolherHabilidades, MAX_CORPO_HABILIDADE } from '../shared/habilidades.mjs';
import { lerTodas } from '../scripts/build-habilidades.mjs';
import { lerDocumentoCompleto } from '../scripts/build-knowledge.mjs';
import { criarIndice, buscar, MAX_TEXTO_TRECHO } from '../shared/busca.mjs';
import { temDadoPessoal } from '../shared/pii.mjs';
import { montarSistema } from '../worker/prompt.mjs';
import { APPS } from '../worker/apps.mjs';

const ler = (nome) => lerDocumentoCompleto(readFileSync(new URL('../knowledge/documentos/' + nome, import.meta.url), 'utf8'), nome);
const geral = ler('moto-guia-apoio.md');
const guia3d = ler('moto-3d-modelagem-guia-apoio.md');
const manual = ler('yamaha-fz15-2023-manual-proprietario.md');
const ficha = ler('yamaha-fz15-2023-ficha-tecnica.md');
const html = readFileSync(new URL('../modelos/fz15-3d-didatico-v2.html', import.meta.url), 'utf8');
const textoDe = (d) => d.trechos.map((t) => t.texto).join(' ');
const secao = (d, parte) => d.trechos.find((t) => t.referencia.includes(parte)).texto;
const lista = lerTodas();
const moto = lista.filter((h) => h.id.startsWith('moto-'));
const ids = (q, ant = []) => escolherHabilidades(lista, q, ant, 'argo').map((h) => h.id);
const perto = (a, b, tol) => Math.abs(a - b) <= tol;

test('os dois guias: apoio pendente, seções dentro do que a IA recebe, sem dado pessoal nem marcação', () => {
  for (const [d, minimo] of [[geral, 25], [guia3d, 18]]) {
    assert.equal(d.meta.tipo, 'apoio');
    assert.equal(d.meta.revisao, 'pendente');
    assert.ok(d.trechos.length >= minimo, d.meta.doc + ' tem poucas seções');
    for (const t of d.trechos) {
      assert.ok(t.texto.length <= MAX_TEXTO_TRECHO, t.referencia + ' passa de ' + MAX_TEXTO_TRECHO);
      assert.equal(temDadoPessoal(t.texto), false, t.referencia);
      assert.ok(!/<\/?[a-z]/i.test(t.texto), t.referencia + ' tem marcação');
    }
  }
});

test('contas dos guias conferem', () => {
  const cil = Math.PI / 4 * 5.73 ** 2 * 5.79;
  assert.ok(perto(cil, 149.3, 0.1), String(cil));
  assert.match(secao(geral, 'Cilindrada'), /149,3 cm³/);
  assert.equal((57.3 / 57.9).toFixed(2), '0.99');
  // potência = torque x ω
  const kw = 12.7 * 2 * Math.PI * 6000 / 60 / 1000;
  assert.ok(perto(kw, 7.98, 0.01) && perto(kw / 0.7355, 10.85, 0.05));
  const tq = 12.2 * 735.5 / (2 * Math.PI * 7500 / 60);
  assert.ok(perto(tq, 11.4, 0.05));
  assert.match(secao(geral, 'Potência e torque'), /7,98 kW.*10,9 cv/);
  // relações do câmbio
  const marchas = [[38, 14, '2,714'], [34, 19, '1,789'], [29, 22, '1,318'], [23, 22, '1,045'], [21, 24, '0,875']];
  for (const [a, b, r] of marchas) assert.equal((a / b).toFixed(3).replace('.', ','), r === '1,045' ? '1,045' : r);
  assert.ok(perto(2.714 / 1.789, 1.52, 0.01));
  // diâmetro dos pneus
  const dd = 17 * 25.4 + 2 * (100 * 0.80), dt = 17 * 25.4 + 2 * (140 * 0.60);
  assert.ok(perto(dd, 591.8, 0.05) && perto(dt, 599.8, 0.05));
  assert.match(secao(geral, 'nomenclatura'), /591,8 mm.*599,8 mm/);
  assert.ok(perto(Math.PI * dd / 1000, 1.86, 0.005) && perto(Math.PI * dt / 1000, 1.88, 0.005));
  // proporções
  assert.equal((790 / 1330).toFixed(2), '0.59');
  assert.equal((1080 / 1330).toFixed(2), '0.81');
  assert.equal((2000 / 1330).toFixed(2), '1.50');
  assert.equal((1330 / dd).toFixed(2), '2.25');
  // trail de exemplo, transferência de carga, curva, giro da roda, escalas de impressão
  const eps = 26 * Math.PI / 180;
  assert.ok(perto((0.296 * Math.sin(eps) - 0.030) / Math.cos(eps), 0.111, 0.0005));
  assert.ok(perto(210 * 4.9 * 0.6 / 1.33, 464, 1));
  assert.ok(perto(Math.atan(15 ** 2 / (9.81 * 40)) * 180 / Math.PI, 29.8, 0.1));
  const w = 15 / (dd / 2000);
  assert.ok(perto(w, 50.7, 0.1) && perto(w * 60 / (2 * Math.PI), 484, 1));
  assert.ok(perto(2000 / 10, 200, 0) && perto(2000 / 12, 166.7, 0.1));
  assert.match(secao(geral, 'curva'), /29,8°/);
  assert.match(secao(geral, 'curva'), /484 rpm/);
});

test('números da FZ15 nos guias novos aparecem nos guias do manual e da ficha', () => {
  const fonte = textoDe(manual) + ' ' + textoDe(ficha);
  const nos = textoDe(geral) + ' ' + textoDe(guia3d);
  for (const n of ['57,3', '57,9', '149,3', '9,6:1', '12,2 cv', '12,7', '2.000 mm', '780 mm', '1.080 mm', '790 mm', '1.330 mm', '170 mm', '135 kg', '157 kg',
    '130 mm', '120 mm', '282 mm', '220 mm', 'DOT 4', '29 psi', '33 psi', 'XTZ6L', '15 A', '7,5 A', '25 a 35 mm', '10,0 a 15,0 mm', '79,4']) {
    assert.ok(nos.includes(n), 'guias novos não citam ' + n);
    assert.ok(fonte.includes(n), 'manual e ficha não têm ' + n);
  }
  for (const par of ['38/14', '34/19', '29/22', '23/22', '21/24']) assert.ok(nos.includes(par) && fonte.includes(par), par);
});

test('o que a base não tem está dito e não virou dado da FZ15', () => {
  const g = textoDe(geral), m = textoDe(guia3d);
  assert.match(g, /Caster e trail da FZ15 não constam/);
  assert.match(g, /NÃO constam da base/);
  assert.match(m, /Não constam: caster, trail/);
  assert.match(secao(geral, 'caster, trail e offset'), /NÃO da FZ15/);
  assert.ok(!/caster da FZ15 (?:é|de) \d/i.test(g + m), 'caster da FZ15 virou dado');
});

test('o guia de modelagem descreve o modelo v2 como ele está no arquivo', () => {
  assert.match(html, /const WY = \.30, FX = \.67, RX = -\.66, RAKE = \.4538/);
  assert.ok(perto(0.4538 * 180 / Math.PI, 26, 0.05));
  assert.ok(perto(0.67 - (-0.66), 1.33, 1e-9));
  const ids16 = ['motor', 'vela', 'tanque', 'banco', 'bateria', 'farol', 'guidao', 'garfo', 'rodaD', 'rodaT', 'discoD', 'discoT', 'quadro', 'balanca', 'corrente', 'escape'];
  const info = /const INFO = (\{.*\});/.exec(html);
  assert.ok(info);
  assert.deepEqual(Object.keys(JSON.parse(info[1])).sort(), ids16.slice().sort());
  assert.equal((html.match(/^ {2}\{ t: "/gm) || []).length, 8);
  assert.equal((html.match(/^ {2}\{ p: "/gm) || []).length, 12);
  assert.match(textoDe(guia3d), /16 conjuntos/);
  // o que o guia diz que falta realmente falta
  assert.ok(!/^\s*(?:add|rod|aco|tubo)\(.*pedal/im.test(html), 'o modelo já tem pedal: atualize os guias');
  assert.ok(!/placa de|suporte de placa/i.test(html.replace(/luz da placa/gi, '')), 'o modelo já tem suporte de placa: atualize os guias');
  assert.ok(/cavalete lateral/.test(html) && /retrovisor|vidro/.test(html));
  // a tolerância do tubo do garfo citada no guia
  assert.match(html, /cyl\(\.0215, \.0215, \.40, 18\)/);
  // tanque: 7 seções; banco: 8 seções
  const sec = /const SEC = (\[\[.*?\]\]);/.exec(html), sb = /const SB = (\[\[.*?\]\]);/.exec(html);
  const lit = (x) => new Function('return ' + x)();
  assert.equal(lit(sec[1]).length, 7);
  assert.equal(lit(sb[1]).length, 8);
});

test('roteiros moto: 21, dentro do teto, sem dado pessoal, sem marcação e com ids ligados entre si', () => {
  assert.equal(moto.length, 21);
  const todos = new Set(lista.map((h) => h.id));
  for (const h of moto) {
    assert.ok(h.instrucoes.length <= MAX_CORPO_HABILIDADE, h.id);
    assert.equal(temDadoPessoal(h.instrucoes), false, h.id);
    assert.ok(!/<\/?[a-z]/i.test(h.instrucoes), h.id + ' tem marcação');
    assert.equal(h.texto, true, h.id);
    for (const g of h.gatilhos) assert.ok(g.length >= 1);
  }
  const geralTxt = moto.find((h) => h.id === 'moto-visao-geral').instrucoes;
  for (const m of geralTxt.matchAll(/\((moto-[a-z0-9-]+)\)/g)) assert.ok(todos.has(m[1]), 'id inexistente: ' + m[1]);
  assert.equal([...geralTxt.matchAll(/\((moto-[a-z0-9-]+)\)/g)].length, 20);
});

test('cada pergunta chama o roteiro certo', () => {
  const casos = [
    ['quero aprender tudo sobre moto', 'moto-visao-geral'],
    ['quais são as peças da moto para o modelo 3d', 'moto-anatomia-pecas'],
    ['como funciona o motor de 4 tempos da moto', 'moto-motor-4-tempos'],
    ['como calcular a cilindrada da moto', 'moto-motor-4-tempos'],
    ['qual a relação das marchas da moto', 'moto-transmissao-final'],
    ['como é a embreagem da moto no modelo 3d', 'moto-transmissao-final'],
    ['como calcular o trail da moto', 'moto-chassi-geometria'],
    ['o que é caster na moto', 'moto-chassi-geometria'],
    ['como fazer o garfo da moto no modelo 3d', 'moto-suspensao'],
    ['como funciona o abs da moto', 'moto-freios-abs'],
    ['como calcular o diâmetro do pneu da moto 100/80-17', 'moto-rodas-pneus-conta'],
    ['como funciona a injeção eletrônica da moto', 'moto-eletrica-injecao-escape'],
    ['ergonomia da moto para o modelo 3d', 'moto-ergonomia-estilo'],
    ['como calcular a transferência de carga na frenagem da moto', 'moto-fisica-animacao'],
    ['como usar foto de referência para a escala da moto 3d', 'moto-3d-referencia-escala'],
    ['como modelar o tanque da moto em 3d', 'moto-3d-tecnicas-malha'],
    ['como modelar o pedal da moto em 3d', 'moto-3d-tecnicas-malha'],
    ['quais materiais usar na pintura da moto 3d', 'moto-3d-materiais-luz'],
    ['como animar o garfo da moto no modelo 3d', 'moto-3d-mecanismos'],
    ['como exportar a moto 3d para imprimir', 'moto-3d-exportar-imprimir'],
    ['o que falta no modelo atual da fz15 3d', 'moto-3d-modelo-fz15-atual'],
    ['medidas da fz15 para a escala do modelo', 'moto-3d-fz15-medidas'],
    ['checklist para revisar o modelo da moto', 'moto-3d-checklist'],
    ['quais os tipos de moto', 'moto-tipos-adaptar'],
    ['glossário de termos de moto', 'moto-glossario'],
  ];
  const erros = casos.filter(([q, esperado]) => !ids(q).includes(esperado)).map(([q, esperado]) => q + ' -> ' + ids(q).join(',') + ' (esperado ' + esperado + ')');
  assert.deepEqual(erros, []);
});

test('roteiros moto não disparam no trabalho do SUAS nem em rota de moto, e os da FZ15 continuam funcionando', () => {
  for (const q of ['qual o horário do CRAS?', 'rota de moto para a visita domiciliar', 'quando é a revisão do relatório técnico', 'como fazer um relatório técnico para o MP',
    'o motor de busca do aplicativo', 'preciso de uma moto para a busca ativa', 'o motorista do carro oficial', 'modelo 3d do sistema solar', 'mapa 3d de Boa Vista', 'quanto custa o benefício eventual', '']) {
    assert.deepEqual(ids(q).filter((i) => i.startsWith('moto-')), [], q);
  }
  assert.ok(ids('qual o pneu da FZ15').includes('fz15-pneus-freios-abs'));
  assert.ok(ids('qual óleo usar na fz15?').includes('fz15-oleo-combustivel'));
  assert.ok(ids('quando é a próxima revisão da FZ15?').includes('fz15-revisoes-garantia'));
  assert.ok(ids('qual a ficha técnica da fz15?').includes('fz15-visao-geral'));
});

test('a busca acha o guia certo para perguntas de moto em geral', () => {
  const ind = criarIndice(geral.trechos.concat(guia3d.trechos));
  const topo = (q) => { const r = buscar(ind, q, { k: 3 }); return r.length ? r[0].trecho.referencia : ''; };
  assert.match(topo('como calcular a cilindrada do motor'), /Cilindrada/);
  assert.match(topo('como funciona o abs'), /ABS/);
  assert.match(topo('o que é trail e caster na direção'), /Geometria da direção/);
  assert.match(topo('comprimento, largura e altura da fz15 para a escala do modelo'), /Medidas-chave/);
  assert.match(topo('como exportar o modelo para OBJ ou STL'), /Exportar/);
});

test('o prompt libera moto em geral e o modelo 3D sem soltar dado de outra moto', () => {
  const sistema = montarSistema(APPS.argo, '', false);
  assert.match(sistema, /modelo 3D dela/);
  assert.match(sistema, /moto-guia-apoio/);
  assert.match(sistema, /moto-3d-modelagem-guia-apoio/);
  assert.match(sistema, /caster, trail, dentes das coroas/);
  assert.match(sistema, /Nunca complete com dado de outra moto/);
});
