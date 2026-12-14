// Yamaha FZ15 2023: guia técnico na base (fatos de fontes públicas, lacunas ditas) e nove roteiros de resposta.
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

const ARQ = new URL('../knowledge/documentos/yamaha-fz15-2023-ficha-tecnica.md', import.meta.url);
const doc = lerDocumentoCompleto(readFileSync(ARQ, 'utf8'), 'yamaha-fz15-2023-ficha-tecnica.md');
const lista = lerTodas();
const fz = lista.filter((h) => h.id.startsWith('fz15-'));
const ids = (q, ant = []) => escolherHabilidades(lista, q, ant, 'argo').map((h) => h.id);
const trecho = (ref) => doc.trechos.find((t) => t.referencia.startsWith(ref)).texto;

test('guia da FZ15: apoio, não conferido, cada seção cabe no que a IA recebe e sem dado pessoal', () => {
  assert.equal(doc.meta.tipo, 'apoio');
  assert.equal(doc.meta.revisao, 'pendente');
  assert.ok(doc.trechos.length >= 20);
  for (const t of doc.trechos) {
    assert.ok(t.texto.length <= MAX_TEXTO_TRECHO, t.referencia + ' passa de ' + MAX_TEXTO_TRECHO + ' caracteres e seria cortada');
    assert.equal(temDadoPessoal(t.texto), false, t.referencia);
    assert.ok(!/<\/?[a-z]/i.test(t.texto), t.referencia + ' tem marcação');
  }
});

test('guia da FZ15: dados das fontes (conferidos com a ficha técnica pública)', () => {
  assert.match(trecho('Motor'), /149 cc/);
  assert.match(trecho('Motor'), /57,3 x 57,9/);
  assert.match(trecho('Motor'), /9,6:1/);
  assert.match(trecho('Potência'), /12,2 cv.*gasolina.*12,4 cv.*etanol.*7\.500 rpm/);
  assert.match(trecho('Potência'), /1,3 kgf\.m.*6\.000 rpm/);
  assert.match(trecho('Freios'), /282 mm.*220 mm/);
  assert.match(trecho('Freios'), /apenas na dianteira/);
  assert.match(trecho('Pneus'), /100\/80-17 \(52H\).*140\/60-17 \(63H\)/);
  assert.match(trecho('Dimensões'), /2\.000 mm.*1\.330 mm.*170 mm.*790 mm.*135 kg/);
  assert.match(trecho('Tanque'), /11,9 litros/);
  assert.match(trecho('Chassi'), /130 mm.*120 mm/);
  assert.match(trecho('Garantia'), /3 anos/);
  assert.match(trecho('Revisões: o que a Yamaha'), /1\.000 km ou 6 meses.*5\.000 km ou 6 meses/);
  assert.match(trecho('Óleo'), /10W-40.*JASO MA2.*1,1 litro/);
  assert.match(trecho('Cores'), /R\$ 16\.990/);
});

test('guia da FZ15: autonomia citada bate com a conta (11,9 L x 40 km/l)', () => {
  assert.equal(Math.round(11.9 * 40), 476);
  assert.match(trecho('Tanque'), /cerca de 475 km/);
});

test('guia da FZ15: as lacunas estão ditas e nenhum valor sem fonte entrou', () => {
  const lacunas = trecho('O que a base não tem');
  for (const termo of ['torque de aperto', 'pressão dos pneus', 'folga da corrente', 'vela', 'plano de revisão', 'valores das revisões']) {
    assert.ok(lacunas.includes(termo), 'lacuna sem menção: ' + termo);
  }
  const tudo = doc.trechos.map((t) => t.texto).join(' ');
  assert.ok(!/\b\d+(?:,\d+)?\s*(?:N\.?m|psi|lbf)\b/i.test(tudo.replace(/12,7 N\.m/, '')), 'apareceu torque de aperto ou pressão sem fonte');
  assert.ok(!/\bpsi\b|\bkgf\/cm/i.test(tudo));
  assert.match(trecho('Anos-modelo posteriores'), /11,7 cv/);
});

test('a busca acha o trecho certo para perguntas sobre a FZ15', () => {
  const ind = criarIndice(doc.trechos);
  const topo = (q) => { const r = buscar(ind, q, { k: 3 }); return r.length ? r[0].trecho.referencia : ''; };
  assert.match(topo('qual a potência da FZ15 2023?'), /Potência/);
  assert.match(topo('qual o pneu da fz15'), /Pneus/);
  assert.match(topo('qual o óleo da FZ15'), /Óleo/);
  assert.match(topo('a fz15 tem abs nas duas rodas?'), /Freios/);
  assert.match(topo('quantos litros cabe no tanque da fz15'), /Tanque/);
  assert.match(topo('quanto de garantia tem a fz15'), /Garantia/);
});

test('nove roteiros fz15, dentro do teto, sem dado pessoal e sem marcação', () => {
  assert.equal(fz.length, 9);
  for (const h of fz) {
    assert.ok(h.instrucoes.length <= MAX_CORPO_HABILIDADE, h.id);
    assert.equal(h.texto, true, h.id);
    assert.equal(temDadoPessoal(h.instrucoes), false, h.id);
    assert.ok(!/<\/?[a-z]/i.test(h.instrucoes), h.id + ' tem marcação');
    assert.ok(/não constam|NÃO constam|não consta/i.test(h.instrucoes), h.id + ' precisa dizer o que a base não tem');
  }
});

test('cada pergunta chama o roteiro certo e nada dispara fora da FZ15', () => {
  const casos = [
    ['qual a ficha técnica da fz15?', 'fz15-visao-geral'],
    ['me conta tudo sobre a Yamaha FZ15 2023', 'fz15-visao-geral'],
    ['quando é a próxima revisão da FZ15?', 'fz15-revisoes-garantia'],
    ['a garantia da fz15 é de quantos anos', 'fz15-revisoes-garantia'],
    ['qual óleo usar na fz15?', 'fz15-oleo-combustivel'],
    ['fz15 anda com etanol sem problema?', 'fz15-oleo-combustivel'],
    ['qual o pneu da FZ15', 'fz15-pneus-freios-abs'],
    ['o abs da fz15 funciona nas duas rodas', 'fz15-pneus-freios-abs'],
    ['quanto a fz15 faz por litro? qual a autonomia', 'fz15-uso-consumo-viagem'],
    ['a fz15 aguenta viagem na estrada?', 'fz15-uso-consumo-viagem'],
    ['vale a pena comprar uma fz15 usada?', 'fz15-comprar-usada'],
    ['fz15 ou cg 160?', 'fz15-comprar-usada'],
    ['o que significa a luz do abs acesa na fz15', 'fz15-painel-partida'],
    ['como é o amaciamento da fz15', 'fz15-painel-partida'],
    ['qual a folga da embreagem da fz15', 'fz15-manutencao-caseira'],
    ['qual fusível da fz15 é do abs', 'fz15-manutencao-caseira'],
    ['quanto de carga a fz15 aguenta com bauleto', 'fz15-seguranca-limpeza'],
    ['como lavar a fz15', 'fz15-seguranca-limpeza'],
  ];
  for (const [q, esperado] of casos) assert.ok(ids(q).includes(esperado), q + ' -> ' + ids(q).join(','));
  for (const q of ['qual o horário do CRAS?', 'troca de óleo do carro', 'quando é a revisão do relatório técnico', 'qual a garantia do notebook', 'como calibrar pneu de bicicleta', 'consumo de energia do apartamento', '']) {
    assert.deepEqual(ids(q).filter((i) => i.startsWith('fz15-')), [], q);
  }
});

test('pergunta curta de seguimento herda o assunto da FZ15', () => {
  assert.ok(ids('e a revisão?', [{ papel: 'usuario', texto: 'quanto custa a FZ15 hoje' }]).some((i) => i.startsWith('fz15-')));
  assert.deepEqual(ids('e a revisão?', [{ papel: 'usuario', texto: 'qual o horário do CRAS' }]).filter((i) => i.startsWith('fz15-')), []);
});

test('o prompt libera o assunto da FZ15 sem soltar dado de outra moto', () => {
  const sistema = montarSistema(APPS.argo, '', false);
  assert.match(sistema, /FZ15/);
  assert.match(sistema, /assunto permitido/);
  assert.match(sistema, /Nunca complete com dado de outra moto/);
});
