// Notebook Acer Aspire Go 15 (o computador do Paulo): guia de apoio na base (fatos de fontes públicas, lacunas ditas)
// e seis roteiros aspire-go-*, chamados pela pergunta certa e por nenhuma pergunta do trabalho no SUAS nem da FZ15.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { escolherHabilidades, MAX_CORPO_HABILIDADE } from '../shared/habilidades.mjs';
import { lerTodas } from '../scripts/build-habilidades.mjs';
import { lerDocumentoCompleto } from '../scripts/build-knowledge.mjs';
import { MAX_TEXTO_TRECHO } from '../shared/busca.mjs';
import { temDadoPessoal } from '../shared/pii.mjs';
import { montarSistema } from '../worker/prompt.mjs';
import { APPS } from '../worker/apps.mjs';

const ARQ = new URL('../knowledge/documentos/acer-aspire-go-15-guia-apoio.md', import.meta.url);
const doc = lerDocumentoCompleto(readFileSync(ARQ, 'utf8'), 'acer-aspire-go-15-guia-apoio.md');
const lista = lerTodas();
const ag = lista.filter((h) => h.id.startsWith('aspire-go-'));
const ids = (q, ant = []) => escolherHabilidades(lista, q, ant, 'argo').map((h) => h.id);
const trecho = (ref) => doc.trechos.find((t) => t.referencia.startsWith(ref)).texto;

test('guia do Aspire Go 15: apoio, não conferido, cada seção cabe no que a IA recebe, sem dado pessoal nem marcação', () => {
  assert.equal(doc.meta.tipo, 'apoio');
  assert.equal(doc.meta.revisao, 'pendente');
  assert.ok(doc.trechos.length >= 15);
  for (const t of doc.trechos) {
    assert.ok(t.texto.length <= MAX_TEXTO_TRECHO, t.referencia + ' passa de ' + MAX_TEXTO_TRECHO);
    assert.equal(temDadoPessoal(t.texto), false, t.referencia);
    assert.ok(!/<\/?[a-z]/i.test(t.texto), t.referencia + ' tem marcação');
  }
});

test('guia do Aspire Go 15: dados das fontes (análise do AG15-31P)', () => {
  assert.match(trecho('AG15-31P: processador'), /N100.*N200.*i3-N305/);
  assert.match(trecho('AG15-31P: processador'), /soldada/i);
  assert.match(trecho('AG15-31P: tela'), /1920 x 1080/);
  assert.match(trecho('AG15-31P: tela'), /287 nits/);
  assert.match(trecho('AG15-31P: tela'), /51% do sRGB/);
  assert.match(trecho('AG15-31P: armazenamento'), /M\.2 2280 NVMe/);
  assert.match(trecho('AG15-31P: portas'), /USB-C 3\.2 Gen 2.*10 Gbps/);
  assert.match(trecho('AG15-31P: portas'), /HDMI 2\.1/);
  assert.match(trecho('AG15-31P: portas'), /Não tem Ethernet/);
  assert.match(trecho('AG15-31P: carregador'), /65 W/);
  assert.match(trecho('AG15-31P: carregador'), /AP23A8L.*4700 mAh.*11,2 V/);
  assert.match(trecho('AG15-31P: carregador'), /10 h 11 min/);
  assert.match(trecho('AG15-31P: rede'), /AX101NGW/);
  assert.match(trecho('AG15-31P: construção'), /362,9 x 239,6 x 18,9 mm.*1,75 kg/);
  assert.match(trecho('AG15-31P: abrir'), /10 parafusos Phillips \(PH0\)/);
});

test('guia do Aspire Go 15: a linha tem várias versões e o guia avisa que o modelo do Paulo não é conhecido', () => {
  const abre = trecho('Aspire Go 15: o que é');
  assert.match(abre, /AG15-31P/);
  assert.match(abre, /não é um modelo único/i);
  assert.match(trecho('Versões da linha'), /AG15-51P.*AG15-21P.*AG15-42P/s);
  assert.match(trecho('Como descobrir'), /Configurações, Sistema, Sobre/);
});

test('guia do Aspire Go 15: as lacunas estão ditas', () => {
  const lacunas = trecho('O que a base não tem');
  for (const termo of ['manual do usuário', 'modelo exato', 'preço e garantia no Brasil', 'versão de BIOS']) {
    assert.ok(lacunas.includes(termo), 'lacuna sem menção: ' + termo);
  }
  assert.match(lacunas, /não vale para AG15-51P/);
});

test('roteiros aspire-go: seis, dentro do teto, com o modelo e a fonte ditos', () => {
  assert.equal(ag.length, 6);
  for (const h of ag) {
    assert.ok(h.instrucoes.length <= MAX_CORPO_HABILIDADE, h.id);
    assert.ok(/acer-aspire-go-15-guia-apoio|aspire go 15/i.test(h.instrucoes), h.id + ' não cita o guia');
  }
  assert.match(ag.find((h) => h.id === 'aspire-go-visao-geral').instrucoes, /AG15-31P/);
});

test('roteiros aspire-go: a pergunta certa chama o roteiro certo', () => {
  assert.ok(ids('quais as especificações do meu Aspire Go 15?').includes('aspire-go-visao-geral'));
  assert.ok(ids('o aspire go 15 tem hdmi? e usb-c?').includes('aspire-go-portas-carga'));
  assert.ok(ids('qual o carregador do aspire go 15?').includes('aspire-go-portas-carga'));
  assert.ok(ids('meu aspire go está lento e travando').includes('aspire-go-lentidao-desempenho'));
  assert.ok(ids('dá para aumentar a memória ram do aspire go?').includes('aspire-go-lentidao-desempenho'));
  assert.ok(ids('como trocar o ssd do aspire go 15?').includes('aspire-go-abrir-trocar-pecas'));
  assert.ok(ids('o teclado do aspire go é retroiluminado?').includes('aspire-go-tela-teclado-webcam'));
  assert.ok(ids('meu aspire go não liga').includes('aspire-go-problemas'));
  assert.ok(ids('o wifi do aspire go não conecta').includes('aspire-go-problemas'));
});

test('roteiros aspire-go: não disparam em perguntas do SUAS, da FZ15 nem de outros assuntos', () => {
  for (const q of [
    'como fazer uma visita domiciliar?', 'o que é o PAIF?', 'condicionalidade de saúde do Bolsa Família', 'qual o horário do CRAS Cauamé?',
    'quais as revisões da fz15?', 'pressão dos pneus da fz15', 'abrir uma planilha de dados', 'como trocar a senha do cadastro único?'
  ]) {
    assert.deepEqual(ids(q).filter((i) => i.startsWith('aspire-go-')), [], q);
  }
});

test('o prompt libera o assunto e proíbe completar com dado de outro notebook', () => {
  const sistema = montarSistema({ app: APPS.argo || Object.values(APPS)[0], normas: [] });
  const texto = typeof sistema === 'string' ? sistema : JSON.stringify(sistema);
  assert.match(texto, /Aspire Go 15/);
  assert.match(texto, /acer-aspire-go-15-guia-apoio/);
  assert.match(texto, /Nunca complete com dado de outro notebook/);
});
