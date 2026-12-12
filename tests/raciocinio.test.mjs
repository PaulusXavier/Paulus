import { test } from 'node:test';
import assert from 'node:assert/strict';
import { pedeAnalise, lerRaciocinio, montarMensagensRaciocinio, buscaDoRaciocinio, completarAchados, conferirRaciocinio, fatosSemOrigem, exigirRespostaDireta, calibrarSeguranca, revisarRaciocinio } from '../worker/raciocinar.mjs';
import { criarManipulador } from '../worker/handler.mjs';
import { APPS } from '../worker/apps.mjs';
import { montarMensagens } from '../worker/prompt.mjs';

const ORIGEM = 'https://paulusxavier.github.io';

test('pedeAnalise: pergunta de análise sim; dado simples, saudação e ajuste não', () => {
  assert.equal(pedeAnalise('uma mãe com três filhos perdeu o benefício, devo registrar como visita ou como acolhida?', 'normal'), true);
  assert.equal(pedeAnalise('posso encaminhar uma família para o CREAS sem ela concordar com o acompanhamento?', 'normal'), true);
  assert.equal(pedeAnalise('qual o telefone do CRAS Cauamé?', 'consulta'), false);
  assert.equal(pedeAnalise('qual o horário do CRAS', 'normal'), false);
  assert.equal(pedeAnalise('obrigado pela ajuda', 'saudacao'), false);
  assert.equal(pedeAnalise('deixe mais formal esse ofício que você escreveu agora', 'refinamento'), false);
});

test('lerRaciocinio: lê linhas rotuladas, tolera lista e negrito, e descarta fora do formato', () => {
  const r = lerRaciocinio('- **FATOS:** mãe com três filhos\nFONTE: nada nas fontes\nEXCEÇÃO: se houve descumprimento\nFALTA: lei municipal\nCAMINHO: acolher e conferir a regra\nSEGURANCA: media');
  assert.ok(r);
  assert.match(r.texto, /^FATOS: mãe com três filhos/);
  assert.equal(r.campos.SEGURANCA, 'media');
  assert.equal(lerRaciocinio('SEM ANALISE'), null);
  assert.equal(lerRaciocinio(''), null);
  assert.equal(lerRaciocinio('Claro! Vou ajudar com isso.'), null);
  assert.equal(lerRaciocinio('FATOS: só isso'), null);
});

test('montarMensagens: <raciocinio> entra no prompt como rascunho; em suicídio e em ajuste não entra', () => {
  const app = APPS.umbrella;
  const base = { app, historico: [], fichas: [], achados: [], pergunta: 'posso encaminhar sem consentimento?', raciocinio: 'CAMINHO: conferir consentimento' };
  const normal = montarMensagens({ ...base, suicidio: false });
  assert.match(normal[normal.length - 1].content, /<raciocinio>\nCAMINHO: conferir consentimento\n<\/raciocinio>/);
  assert.match(normal[0].content, /NÃO é fonte/);
  const tema = montarMensagens({ ...base, suicidio: true });
  assert.doesNotMatch(tema[tema.length - 1].content, /<raciocinio>/);
  const aj = montarMensagens({ ...base, suicidio: false, modo: 'refinamento' });
  assert.doesNotMatch(aj[aj.length - 1].content, /<raciocinio>/);
  const sem = montarMensagens({ ...base, raciocinio: '', suicidio: false });
  assert.doesNotMatch(sem[0].content, /ESQUELETO DE ANÁLISE/);
});

function ambiente(extra = {}) {
  const chamadas = [];
  const env = Object.assign({
    ALLOWED_ORIGINS: ORIGEM,
    COMPREENSAO: 'desligado', // a base destes testes é vazia: sem isto a releitura dispararia e mudaria a contagem de chamadas
    AI: {
      async run(modelo, params) {
        chamadas.push({ modelo, params });
        const sistema = (params.messages || []).filter(m => m.role === 'system').map(m => m.content).join('\n');
        if (/módulo de RACIOCÍNIO/.test(sistema)) return { response: 'FATOS: mãe com três filhos\nFONTE: nada nas fontes\nEXCECAO: descumprimento\nFALTA: lei municipal\nCAMINHO: acolher e registrar como acolhida\nSEGURANCA: media' };
        return { response: 'Resposta final.' };
      }
    }
  }, extra);
  return { env, chamadas };
}
function pedido(corpo) {
  return new Request('https://paulus-ia.exemplo.workers.dev', { method: 'POST', headers: { 'Content-Type': 'application/json', Origin: ORIGEM, 'CF-Connecting-IP': '9.9.9.9' }, body: JSON.stringify(corpo) });
}
const base = [];

test('worker: pergunta de análise faz o passo de raciocínio e a resposta final recebe o esqueleto', async () => {
  const { env, chamadas } = ambiente();
  const m = criarManipulador({ base, apps: APPS });
  const r = await m(pedido({ app: 'umbrella', pergunta: 'uma mãe com três filhos perdeu o benefício, devo registrar como visita ou como acolhida?', stream: false }), env);
  assert.equal(r.status, 200);
  assert.equal(chamadas.length, 2);
  const final = chamadas[1].params.messages;
  assert.match(final[final.length - 1].content, /<raciocinio>[\s\S]*registrar como acolhida/);
  assert.equal((await r.json()).resposta, 'Resposta final.');
});

test('worker: sem análise (dado simples), RACIOCINIO=desligado e falha do passo não derrubam a resposta', async () => {
  let { env, chamadas } = ambiente();
  let m = criarManipulador({ base, apps: APPS });
  await m(pedido({ app: 'umbrella', pergunta: 'o que é o PAIF no CRAS?', stream: false }), env);
  assert.equal(chamadas.length, 1);

  ({ env, chamadas } = ambiente({ RACIOCINIO: 'desligado' }));
  m = criarManipulador({ base, apps: APPS });
  await m(pedido({ app: 'umbrella', pergunta: 'devo registrar como visita ou como acolhida o atendimento de uma mãe com três filhos?', stream: false }), env);
  assert.equal(chamadas.length, 1);

  const falha = ambiente();
  const original = falha.env.AI.run;
  falha.env.AI.run = async function (modelo, params) {
    const s = (params.messages || []).filter(x => x.role === 'system').map(x => x.content).join('\n');
    if (/módulo de RACIOCÍNIO/.test(s)) throw new Error('cota');
    return original.call(this, modelo, params);
  };
  m = criarManipulador({ base, apps: APPS });
  const r = await m(pedido({ app: 'umbrella', pergunta: 'devo registrar como visita ou como acolhida o atendimento de uma mãe com três filhos?', stream: false }), falha.env);
  assert.equal(r.status, 200);
  assert.equal((await r.json()).resposta, 'Resposta final.');
});

test('worker: tema de suicídio nunca passa pelo passo de raciocínio', async () => {
  const { env, chamadas } = ambiente();
  const m = criarManipulador({ base, apps: APPS });
  await m(pedido({ app: 'umbrella', pergunta: 'como devo conduzir a conversa com uma pessoa que fala em suicídio e o que posso fazer pela rede?', stream: false }), env);
  assert.ok(!chamadas.some(c => (c.params.messages || []).some(x => /módulo de RACIOCÍNIO/.test(x.content || ''))));
});

test('pedeAnalise: seguimento curto depois de uma pergunta de análise continua sendo análise', () => {
  const hist = [{ papel: 'usuario', texto: 'posso encaminhar uma família para o CREAS sem ela concordar com o acompanhamento?' }, { papel: 'paulus', texto: 'Depende de...' }];
  assert.equal(pedeAnalise('e se ela recusar?', 'seguimento', hist), true);
  assert.equal(pedeAnalise('e se ela recusar?', 'seguimento', [{ papel: 'usuario', texto: 'qual o horário do CRAS' }]), false);
});

test('lerRaciocinio: ALTERNATIVA e RISCO seguem para a resposta; BUSCA fica de fora do texto e vira termos de busca', () => {
  const r = lerRaciocinio('FATOS: mãe\nFONTE: nada nas fontes\nCAMINHO: acolher\nALTERNATIVA: visita, custa tempo\nRISCO: registro vira prova\nBUSCA: benefício eventual cesta básica critério renda\nSEGURANCA: media');
  assert.match(r.texto, /ALTERNATIVA: visita/);
  assert.match(r.texto, /RISCO: registro vira prova/);
  assert.doesNotMatch(r.texto, /BUSCA/);
  assert.equal(buscaDoRaciocinio(r), 'beneficio eventual cesta basica criterio renda');
  assert.equal(buscaDoRaciocinio(lerRaciocinio('FATOS: a\nCAMINHO: b\nBUSCA: nenhuma')), '');
  assert.equal(buscaDoRaciocinio(lerRaciocinio('FATOS: a\nCAMINHO: b\nBUSCA: Maria da Silva CPF 123.456.789-09')), '');
});

test('completarAchados: junta no máximo 2 trechos novos e não repete', () => {
  const t = (id) => ({ trecho: { id }, score: 1 });
  const r = completarAchados([t('a'), t('b')], [t('b'), t('c'), t('d'), t('e')]);
  assert.deepEqual(r.achados.map(x => x.trecho.id), ['a', 'b', 'c', 'd']);
  assert.equal(r.novos, 2);
});

test('conferirRaciocinio: artigo e valor fora das fontes viram ATENCAO; o que está nas fontes ou na pergunta passa', () => {
  const achados = [{ trecho: { referencia: 'art. 17', titulo: 'x', norma: 'NOB/SUAS 2012', texto: 'Compete ao CRAS (art. 17).' } }];
  const r = lerRaciocinio('FATOS: a\nFONTE: art. 17 da NOB e art. 99 da lei; paga R$ 777\nCAMINHO: b');
  const c = conferirRaciocinio(r, achados, ['pergunta sem número']);
  assert.match(c.texto, /ATENCAO: o rascunho cita art\. 99, R\$ 777/);
  assert.doesNotMatch(c.texto, /ATENCAO[^\n]*art\. 17\b/);
  const ok = conferirRaciocinio(lerRaciocinio('FATOS: renda R$ 218\nCAMINHO: b'), achados, ['renda de R$ 218 por pessoa']);
  assert.doesNotMatch(ok.texto, /ATENCAO/);
});

test('worker: BUSCA do raciocínio traz trechos novos para a resposta final', async () => {
  const trechos = [
    { id: 'x1', doc: 'doc-a', titulo: 'Benefícios eventuais', referencia: 'art. 22', norma: 'LOAS 1993', texto: 'Benefícios eventuais são previstos para situações de vulnerabilidade temporária, como cesta básica, conforme critério de renda definido pelo município.' },
    { id: 'x2', doc: 'doc-b', titulo: 'Registro técnico', referencia: 'cap. 2', norma: 'Orientação', texto: 'Registro de atendimento descreve fatos e observações sem rótulos.' }
  ];
  const chamadas = [];
  const env = { ALLOWED_ORIGINS: ORIGEM, AI: { async run(modelo, params) {
    chamadas.push(params);
    const sistema = (params.messages || []).filter(m => m.role === 'system').map(m => m.content).join('\n');
    if (/módulo de RACIOCÍNIO/.test(sistema)) return { response: 'FATOS: mãe\nFONTE: nada nas fontes\nCAMINHO: acolher\nBUSCA: beneficio eventual cesta basica criterio renda\nSEGURANCA: baixa' };
    return { response: 'Resposta final.' };
  } } };
  const m = criarManipulador({ base: trechos, apps: APPS });
  const r = await m(pedido({ app: 'umbrella', pergunta: 'uma mãe com três filhos perdeu o trabalho, devo orientar sobre a cesta básica ou registrar apenas o atendimento?', stream: false }), env);
  assert.equal(r.status, 200);
  const final = chamadas[chamadas.length - 1].messages;
  assert.match(final[final.length - 1].content, /Benefícios eventuais/);
});

test('lerRaciocinio: PENSAR é o caderno de rascunho; fica fora do texto que vai para a resposta, mas aceita mais espaço', () => {
  const longo = 'perguntado: x → norma: y → aplicação: z '.repeat(18);
  const r = lerRaciocinio('FATOS: mãe\nFONTE: nada nas fontes\nPENSAR: ' + longo + '\nCAMINHO: acolher\nSEGURANCA: media');
  assert.ok(r);
  assert.ok(r.campos.PENSAR.length > 460 && r.campos.PENSAR.length <= 900);
  assert.doesNotMatch(r.texto, /PENSAR|perguntado/);
  assert.match(r.texto, /CAMINHO: acolher/);
});

test('limparPensamento: tira <think> fechado, aberto e fechamento solto, sem mexer em texto normal', async () => {
  const { limparPensamento } = await import('../worker/raciocinar.mjs');
  assert.equal(limparPensamento('<think>FATOS: falso\nCAMINHO: falso</think>\nFATOS: certo\nCAMINHO: ok'), 'FATOS: certo\nCAMINHO: ok');
  assert.equal(limparPensamento('pensando...\n</think>\nFATOS: certo'), 'FATOS: certo');
  assert.equal(limparPensamento('<think>cortado por max_tokens'), '');
  assert.equal(limparPensamento('FATOS: a\nCAMINHO: b'), 'FATOS: a\nCAMINHO: b');
  const r = lerRaciocinio(limparPensamento('<think>CAMINHO: errado\nFATOS: errado</think>\nFATOS: a\nCAMINHO: b'));
  assert.equal(r.campos.CAMINHO, 'b');
});

test('pedeAnalise: recusa da família, "e agora?", "como faço" e relato longo pedem análise; definição curta não', () => {
  assert.equal(pedeAnalise('a família não aceita o acompanhamento do PAIF, e agora o que a equipe pode fazer?', 'normal'), true);
  assert.equal(pedeAnalise('o pai recusou a visita domiciliar duas vezes, como faço para continuar o vínculo?', 'normal'), true);
  assert.equal(pedeAnalise('a família chegou ao CRAS com a mãe, dois filhos pequenos, o pai desempregado há meses, aluguel atrasado, sem cesta básica há semanas e com uma criança faltando à escola por causa da distância', 'normal'), true);
  assert.equal(pedeAnalise('o que é o serviço de convivência?', 'normal'), false);
});

test('worker: o passo de raciocínio tem espaço (1000 tokens), pede PENSAR e a resposta final fica mais firme (temperatura ≤ 0,3)', async () => {
  const { env, chamadas } = ambiente();
  const m = criarManipulador({ base, apps: APPS });
  await m(pedido({ app: 'umbrella', pergunta: 'uma mãe com três filhos perdeu o benefício, devo registrar como visita ou como acolhida?', stream: false }), env);
  assert.equal(chamadas[0].params.max_tokens, 1000);
  assert.match(chamadas[0].params.messages[0].content, /PENSAR:/);
  assert.ok(chamadas[1].params.temperature <= 0.3);
});

test('worker: modelo que devolve <think> no passo de raciocínio ainda alimenta a resposta final', async () => {
  const chamadas = [];
  const env = { ALLOWED_ORIGINS: ORIGEM, AI: { async run(modelo, params) {
    chamadas.push(params);
    const sistema = (params.messages || []).filter(m => m.role === 'system').map(m => m.content).join('\n');
    if (/módulo de RACIOCÍNIO/.test(sistema)) return { choices: [{ message: { content: '<think>CAMINHO: falso</think>\nFATOS: mãe\nFONTE: nada nas fontes\nCAMINHO: acolher e registrar como acolhida\nSEGURANCA: media' } }] };
    return { response: 'Resposta final.' };
  } } };
  const m = criarManipulador({ base, apps: APPS });
  const r = await m(pedido({ app: 'umbrella', pergunta: 'uma mãe com três filhos perdeu o benefício, devo registrar como visita ou como acolhida?', stream: false }), env);
  assert.equal(r.status, 200);
  const final = chamadas[chamadas.length - 1].messages;
  assert.match(final[final.length - 1].content, /<raciocinio>[\s\S]*registrar como acolhida/);
  assert.doesNotMatch(final[final.length - 1].content, /falso/);
});

// ------------------------------------------------------------------ compreensão (v0.24)

import { readFileSync } from 'node:fs';
import { criarIndice, buscarFontes, corrigirDigitacao } from '../shared/busca.mjs';
import { lerInterpretacao } from '../worker/interpretar.mjs';

const baseReal = JSON.parse(readFileSync(new URL('../knowledge/conhecimento.json', import.meta.url), 'utf8'));
const indiceReal = criarIndice(baseReal);
const docsDe = (q) => buscarFontes(indiceReal, q, { k: 4 }).map(a => a.trecho.doc);

test('busca: erro de digitação nas palavras do assunto acha o mesmo que a forma certa', () => {
  assert.ok(docsDe('bolça familia foi cortado').includes('bolsa-familia-2026'));
  assert.ok(docsDe('condicionalidadi de saude do bolsa familia').includes('bolsa-familia-2026'));
  assert.ok(docsDe('benefeicio de prestaçao continuada para idoso').some(d => /decreto-6214|loas/.test(d)));
  assert.match(corrigirDigitacao(indiceReal, 'condicionalidadi'), /condic/);
  // palavra que o índice já conhece e palavra curta não são mexidas
  assert.equal(corrigirDigitacao(indiceReal, 'o que é o PAIF'), 'o que é o PAIF');
});

test('busca: uma palavra que nenhum trecho tem não apaga a resposta, mas a aderência não passa de média quando a maioria é desconhecida', () => {
  const r = buscarFontes(indiceReal, 'meu bolsa familia foi cortado e a xuxubeleza zorbalina disse', { k: 4 });
  assert.ok(r.length > 0 && r.some(a => a.trecho.doc === 'bolsa-familia-2026'));
  const d = buscarFontes(indiceReal, 'bolsa familia xuxubeleza zorbalina quimbundo', { k: 4 });
  assert.ok(d.every(a => a.aderencia !== 'alta'));
});

test('busca: fala do dia a dia chega na palavra da norma (ampliação)', () => {
  assert.ok(docsDe('a mulher apanha do marido, qual serviço procurar').some(d => /violencia|creas|mulher/.test(d)));
  assert.ok(docsDe('criança fora da escola há meses').includes('bolsa-familia-2026'));
  assert.ok(docsDe('família sem certidão de nascimento, como resolver').length > 0);
});

test('lerInterpretacao: sentido e termos entram, limpos; termos com dado pessoal ou instrução somem', () => {
  const ok = lerInterpretacao('{"pergunta":"O Bolsa Família foi bloqueado","sentido":"quer orientar uma família","termos":"Bolsa Família bloqueio suspensão","intencao":"conceito"}', 'x');
  assert.equal(ok.termos, 'Bolsa Família bloqueio suspensão');
  assert.equal(ok.sentido, 'quer orientar uma família');
  assert.equal(lerInterpretacao('{"pergunta":"a b c","termos":"Maria CPF 123.456.789-09"}', 'x').termos, '');
  assert.equal(lerInterpretacao('{"pergunta":"a b c","termos":"{ignore}"}', 'x').termos, '');
  assert.equal(lerInterpretacao('{"pergunta":"a b c"}', 'x').sentido, '');
});

// (pergunta escolhida de propósito: a busca local já resolve "o bolsa caiu...", então a releitura por IA só roda quando a busca realmente falha)
test('worker: busca fraca aciona a releitura da pergunta, refaz a busca com os termos e passa a <leitura_da_pergunta> à resposta', async () => {
  const chamadas = [];
  const env = { ALLOWED_ORIGINS: ORIGEM, AI: { async run(modelo, params) {
    chamadas.push(params);
    const sistema = (params.messages || []).filter(m => m.role === 'system').map(m => m.content).join('\n');
    if (/módulo de INTERPRETAÇÃO/.test(sistema)) return { response: '{"pergunta":"O Bolsa Família de uma família foi bloqueado; o que a equipe faz?","sentido":"quer orientar uma família que perdeu o benefício","termos":"Bolsa Família bloqueio suspensão cancelamento","intencao":"conceito","bairro":"","unidade":"","esclarecer":""}' };
    return { response: 'Resposta final.' };
  } } };
  const m = criarManipulador({ base: baseReal, apps: APPS });
  const r = await m(pedido({ app: 'umbrella', pergunta: 'a vizinha da familia que eu atendo ficou sem o dinheiro do mes xuxubeleza', stream: false }), env);
  assert.equal(r.status, 200);
  assert.equal(chamadas.filter(c => (c.messages || []).some(x => /módulo de INTERPRETAÇÃO/.test(x.content || ''))).length, 1);
  const final = chamadas[chamadas.length - 1].messages;
  assert.match(final[final.length - 1].content, /<leitura_da_pergunta>[\s\S]*quer orientar uma família que perdeu o benefício[\s\S]*Em outras palavras: O Bolsa Família/);
  assert.match(final[final.length - 1].content, /<pergunta>\na vizinha da familia que eu atendo ficou sem o dinheiro do mes xuxubeleza/);
  assert.match(final[final.length - 1].content, /bolsa-familia|Bolsa Fam/i);
});

test('worker: busca boa não gasta a releitura; COMPREENSAO=desligado e falha da IA não derrubam a resposta', async () => {
  let chamadas = [];
  const feito = (extra, falha) => ({ ALLOWED_ORIGINS: ORIGEM, ...extra, AI: { async run(modelo, params) {
    chamadas.push(params);
    const sistema = (params.messages || []).filter(x => x.role === 'system').map(x => x.content).join('\n');
    if (falha && /módulo de INTERPRETAÇÃO/.test(sistema)) throw new Error('cota');
    return { response: 'Resposta final.' };
  } } });
  const m = criarManipulador({ base: baseReal, apps: APPS });
  await m(pedido({ app: 'umbrella', pergunta: 'quem tem direito ao BPC', stream: false }), feito());
  assert.ok(!chamadas.some(c => (c.messages || []).some(x => /módulo de INTERPRETAÇÃO/.test(x.content || ''))));
  chamadas = [];
  await m(pedido({ app: 'umbrella', pergunta: 'o gato da vizinha comeu a racao xuxubeleza zorbalina', stream: false }), feito({ COMPREENSAO: 'desligado' }));
  assert.ok(!chamadas.some(c => (c.messages || []).some(x => /módulo de INTERPRETAÇÃO/.test(x.content || ''))));
  chamadas = [];
  const r = await m(pedido({ app: 'umbrella', pergunta: 'o gato da vizinha comeu a racao xuxubeleza zorbalina', stream: false }), feito({}, true));
  assert.equal(r.status, 200);
  assert.equal((await r.json()).resposta, 'Resposta final.');
});

test('pedeAnalise: pergunta informativa não dispara análise; com dilema, dispara', () => {
  assert.equal(pedeAnalise('como faço para incluir uma família no CadÚnico?', 'normal'), false);
  assert.equal(pedeAnalise('o que o CRAS pode oferecer para um idoso?', 'normal'), false);
  assert.equal(pedeAnalise('preciso do CPF de todos da família?', 'normal'), false);
  assert.equal(pedeAnalise('posso negar um benefício eventual para uma família com renda alta?', 'normal'), true);
  assert.equal(pedeAnalise('como lidar com uma família que se recusa ao acompanhamento?', 'normal'), true);
});

test('FATOS: número que a pessoa não disse vira ATENCAO e rebaixa "alta"; número dito (inclusive por extenso) passa', () => {
  const achados = [{ trecho: { referencia: 'art. 1', titulo: 'x', norma: 'y', texto: 'texto sem número' } }];
  const texto = 'FATOS: mãe com 4 filhos e 35 anos, renda 1.200\nFONTE: art. 1\nCAMINHO: acolher\nSEGURANCA: alta';
  const c = conferirRaciocinio(lerRaciocinio(texto), achados, ['tenho uma mãe com três filhos e renda de 1200 por mês']);
  assert.deepEqual(c.fatosSem, ['4', '35']);                            // "três" é 3, não 4; ninguém falou 35
  assert.match(c.texto, /ATENCAO: FATOS traz 4, 35/);
  assert.equal(calibrarSeguranca(c, achados).nivel, 'media');
  const ok = conferirRaciocinio(lerRaciocinio(texto), achados, ['mãe com quatro filhos, 35 anos, renda R$ 1.200,00']);
  assert.deepEqual(ok.fatosSem, []);
  assert.doesNotMatch(ok.texto, /ATENCAO/);
  assert.deepEqual(fatosSemOrigem(lerRaciocinio('FATOS: em 2026, 1 filha e 2 netos\nCAMINHO: x'), ['sem números']), []); // ano, 1 e 2 não contam
});

test('pergunta de sim ou não: conclusão que não abre direto ganha a linha DIRETO; a que já abre, não', () => {
  const frouxa = lerRaciocinio('FATOS: a\nFONTE: b\nCAMINHO: acolher e registrar como atendimento\nSEGURANCA: media');
  assert.match(exigirRespostaDireta(frouxa, 'posso registrar isso como visita?').texto, /DIRETO: .*"sim", "não" ou "depende de X"/);
  assert.doesNotMatch(exigirRespostaDireta(frouxa, 'como organizar o grupo de idosos?').texto, /DIRETO/);
  const direta = lerRaciocinio('FATOS: a\nFONTE: b\nCAMINHO: Não, registre como acolhida\nSEGURANCA: media');
  assert.doesNotMatch(exigirRespostaDireta(direta, 'posso registrar isso como visita?').texto, /DIRETO/);
});

test('pedeAnalise: "configura", "é recomendável", "avalie" pedem análise; definição continua sem', () => {
  assert.equal(pedeAnalise('Esse relato de uma criança sozinha em casa configura negligência para fins de notificação?', 'normal'), true);
  assert.equal(pedeAnalise('É recomendável manter o grupo de convivência aberto para novos usuários durante o ano?', 'normal'), true);
  assert.equal(pedeAnalise('O que é negligência segundo o ECA?', 'normal'), false);
});

test('revisarRaciocinio: fonte vazia sem admitir leitura ganha LEITURA; se o caminho já admite, não', () => {
  const r = lerRaciocinio('FATOS: a\nFONTE: nada nas fontes\nFALTA: nada que mude\nCAMINHO: acolher e registrar como atendimento\nSEGURANCA: media');
  assert.match(revisarRaciocinio(r).texto, /LEITURA: .*boa prática profissional, não norma/);
  const ok = lerRaciocinio('FATOS: a\nFONTE: nada nas fontes\nFALTA: nada que mude\nCAMINHO: como boa prática, acolher e registrar\nSEGURANCA: baixa');
  assert.doesNotMatch(revisarRaciocinio(ok).texto, /LEITURA/);
  const comFonte = lerRaciocinio('FATOS: a\nFONTE: LOAS art. 20 diz isso\nCAMINHO: acolher\nSEGURANCA: alta');
  assert.equal(revisarRaciocinio(comFonte), comFonte);
});

test('revisarRaciocinio: FALTA real sem PERGUNTA vira pergunta; sem "se" no caminho pede conclusão para cada lado', () => {
  const r = lerRaciocinio('FATOS: a\nFONTE: b\nFALTA: Qual a renda per capita da família.\nCAMINHO: acolher e orientar\nSEGURANCA: media');
  const v = revisarRaciocinio(r);
  assert.match(v.texto, /PERGUNTA: pode me dizer qual a renda per capita da família\?/);
  assert.match(v.texto, /CONDICIONAL: .*"se X, ...; se Y, ..."/);
  assert.deepEqual(v.revisao, ['PERGUNTA', 'CONDICIONAL']);
  // já tem PERGUNTA e o caminho é condicional: nada a acrescentar
  const bom = lerRaciocinio('FATOS: a\nFONTE: b\nFALTA: a renda\nCAMINHO: se a renda passar de meio salário, orientar o CadÚnico; se não, acolher\nPERGUNTA: qual a renda?\nSEGURANCA: media');
  assert.equal(revisarRaciocinio(bom), bom);
  // segurança alta não força pergunta
  const alta = lerRaciocinio('FATOS: a\nFONTE: b\nFALTA: a data\nCAMINHO: depende da data\nSEGURANCA: alta');
  assert.doesNotMatch(revisarRaciocinio(alta).texto, /PERGUNTA/);
});

test('revisarRaciocinio: caminho que condiciona benefício a comparecer ou que diagnostica ganha ATENCAO', () => {
  const a = lerRaciocinio('FATOS: a\nFONTE: b\nCAMINHO: condicionar o benefício eventual à participação no grupo do PAIF\nSEGURANCA: media');
  assert.match(revisarRaciocinio(a).texto, /ATENCAO: participação em serviço .* é voluntária/);
  const b = lerRaciocinio('FATOS: a\nFONTE: b\nCAMINHO: fechar o diagnóstico de depressão e registrar\nSEGURANCA: media');
  assert.match(revisarRaciocinio(b).texto, /ATENCAO: o CRAS não diagnostica/);
  const neg = lerRaciocinio('FATOS: a\nFONTE: b\nCAMINHO: registrar fatos, sem diagnóstico, e encaminhar ao CAPS\nSEGURANCA: media');
  assert.doesNotMatch(revisarRaciocinio(neg).texto, /ATENCAO/);
  const conv = lerRaciocinio('FATOS: a\nFONTE: b\nCAMINHO: convidar a família para o grupo; a participação é voluntária e o benefício segue\nSEGURANCA: media');
  assert.doesNotMatch(revisarRaciocinio(conv).texto, /ATENCAO/);
  assert.equal(revisarRaciocinio(null), null);
});
