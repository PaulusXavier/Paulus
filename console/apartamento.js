/* Paulus — botão "Apartamento" (#ap2) do cabeçalho: acompanhamento das parcelas do autofinanciamento.
 *
 * Contrato: CNR Incorporadora Ltda · Residencial Parque do Rio Branco · Torre A, unidade A301 (Boa Vista/RR).
 * Mostra as parcelas mês a mês (vencimento, pago, pendente, em atraso), totais, próximos marcos e um resumo do contrato.
 * Guarda no aparelho (localStorage) e, com o login do Firebase, sincroniza entre aparelhos em
 * paulus_apto/{uid}/dados/contrato (veja docs/APARTAMENTO.md). Nada passa pelo Worker nem pela IA.
 * Sem innerHTML: todo texto entra por textContent. ES5 de propósito (Safari/Android antigos). */
(function () {
  'use strict';

  var CHAVE = 'paulus_apto_v1';
  var FS = 'https://firestore.googleapis.com/v1/projects/';

  // ---------------------------------------------------------------- dados do contrato (fixos)
  var CONTRATO = {
    empresa: 'CNR INCORPORADORA LTDA',
    empreendimento: 'Residencial Parque do Rio Branco',
    unidade: 'Torre A · apartamento A301',
    endereco: 'Av. Presidente Castelo Branco, nº 1212, Calungá, Boa Vista/RR',
    registro: 'R.07/43.749',
    composicao: '1 suíte, 1 quarto, banheiro social, sala de estar/jantar, cozinha, área de serviço, área técnica e varanda gourmet',
    areaPrivativa: '64,25 m²', areaTotal: '118,60 m²', fracaoIdeal: '0,01006', posicao: 'nascente',
    tipo: 'Tipo 1 (2 quartos, 56 unidades no empreendimento)', torre: 'A', andar: 3, final: '01',
    total: 422425.35, entrada: 100000, entradaEmpresa: 83102.99, entradaImobiliaria: 16897.01,
    auto: 147848.80, autoPct: 35, saldo: 274576.55, saldoPct: 65,
    assinatura: '2025-04-30', obraPrevista: '2028-04-30', tolerancia: 180
  };
  var PADRAO = { n: 24, valor: 1993.70, dia: 14, inicio: '2026-04', pag: {} };


  // ---------------------------------------------------------------- dados do site do empreendimento (parquedoriobranco.com.br, consultado em 03/12/2026)
  // Só o que serve ao morador: diferenciais, contatos e links. Vale o contrato; o site é material de venda e pode mudar.
  var SITE = {
    url: 'https://parquedoriobranco.com.br/', consulta: '03/12/2026',
    tour: 'https://tour.panoee.net/67335503a3d54890a3ccd8ef/67335557a3d5488a04ccd90a',
    video: 'https://www.youtube.com/watch?v=u14QadPJMcs',
    zap: 'https://wa.me/5595991568089', zapTxt: '(95) 99156-8089', fone: 'tel:+559532240000', foneTxt: '(95) 3224-0000',
    cliente: 'https://cliente-mrurbanizadora.zoki.com.br/login',
    diferenciais: [
      ['🛡️', 'Portaria 24h', 'Acesso controlado e atendimento a qualquer hora.'],
      ['🌳', 'Área verde', 'Natureza sem sair de casa, para lazer e bem-estar ao ar livre.'],
      ['♿', 'Elevador PNE', 'Elevadores pensados para pessoas com necessidades especiais.'],
      ['🙂', 'Reconhecimento facial', 'Entrada só de moradores autorizados.'],
      ['🔐', 'Fechadura digital', 'Portas do condomínio com fechadura digital, sem chaves.'],
      ['🌅', 'Vista privilegiada', 'Vista para o Rio Branco.']
    ]
  };

  // ---------------------------------------------------------------- memorial descritivo (acabamentos e instalações)
  var MEMORIAL = {
    geral: [
      ['Empreendimento', 'Residencial Parque do Rio Branco · residencial multifamiliar'],
      ['Estrutura', '5 torres de 4 pavimentos · 96 apartamentos tipo · 1 vaga de garagem coberta por apartamento'],
      ['Área total construída', '11.728,63 m²'],
      ['Local', 'Av. Presidente Castelo Branco, Calungá, Boa Vista/RR (o memorial cita o pórtico no nº 1.240; o contrato cita o lote no nº 1212)'],
      ['Construção', 'CNR Incorporadora Ltda · direção: Cláudio Nascimento Rodrigues'],
      ['Responsável técnico', 'Eng. civil Celino Juvêncio Ribeiro Pereira Jr.']
    ],
    unidade: [
      ['Tipo 01 (o seu, A301)', 'sala de estar/jantar, cozinha com lavanderia integrada, área técnica, 1 suíte, 1 quarto, 1 banheiro social e varanda gourmet · 64,25 m²'],
      ['Tipo 02', '1 suíte + 2 quartos · 73,99 m²'],
      ['Tipo 03', '1 suíte + 1 quarto · 62,05 m²'],
      ['Alvenaria', 'tijolo cerâmico vazado, parede de 13 cm (sem revestimentos)'],
      ['Paredes internas', 'emassadas com massa acrílica, seladas e pintadas com tinta PVA fosca, branco gelo (2 demãos)'],
      ['Cozinha, área de serviço e banheiros', 'paredes revestidas até o forro com cerâmica brilhosa, cor e tamanho definidos pelo arquiteto'],
      ['Piso: salas, suítes e cozinhas', 'porcelanato polido liso de 1ª linha, rejunte flexível na cor do piso'],
      ['Piso: lavanderia, banheiros, varanda e área técnica', 'porcelanato de 1ª linha antiderrapante (PEI 5, absorção de água < 0,5%)'],
      ['Rodapés', 'mesmo material do piso, 10 cm de altura'],
      ['Forro', 'gesso acartonado fixado na laje, com detalhe de dilatação 5×5 cm em todos os ambientes'],
      ['Impermeabilização', 'manta asfáltica nos banheiros e junto aos ralos das áreas molhadas (NBR 9574)'],
      ['Granito (Verde Pérola ou Preto, polido, mín. 2 cm)', 'bancadas de pia da cozinha e dos banheiros (exceto banheiro de serviço e lavanderia), soleiras, peitoris de janelas, balancins e guarda-corpos das varandas']
    ],
    esquadrias: [
      ['Porta de entrada', 'MDF ou similar, esmalte sintético branco'],
      ['Portas internas', 'MDF, esmalte sintético branco (nas áreas comuns: semi-oca laqueada, maçaneta de inox tipo alavanca)'],
      ['Porta da varanda', 'correr, vidro temperado ou laminado 8 mm fumê, perfil de alumínio'],
      ['Janelas', 'correr de duas folhas, vidro temperado 6 mm fumê, alumínio; calafetadas com silicone por dentro e por fora'],
      ['Balancins (banheiros)', 'basculantes, vidro temperado ou laminado 8 mm fumê'],
      ['Guarda-corpo da varanda', 'alumínio preto com vidro laminado fumê (ou ferro fundido), 1,20 m de altura']
    ],
    instalacoes: [
      ['Elevador', '1 por torre, 5 paradas, norma NBR 5665'],
      ['Antena e TV', 'infraestrutura e fiação de antena coletiva em quartos, sala e cozinha; tubulação para TV por assinatura'],
      ['Internet', 'cabeamento estruturado para dados em alta velocidade'],
      ['Telefonia', 'infraestrutura e fiação em quartos, sala e cozinha'],
      ['Ar-condicionado', 'infraestrutura hidráulica e elétrica para quartos e sala (aparelhos não inclusos)'],
      ['Água quente', 'não haverá sistema de água quente'],
      ['Hidráulica e elétrica', 'conforme projeto, exigências municipais, da concessionária e ABNT; medidores de energia individuais'],
      ['Segurança', 'combate a incêndio conforme normas e bombeiros · pára-raios · gerador para iluminação das áreas comuns · guarita com câmeras e interfone · portões eletrônicos nas garagens']
    ],
    comum: [
      ['Espaços', '5 halls sociais com elevador · área de lazer · 96 vagas abrigadas · pórtico de acesso · 2 vestiários (fem./masc.) · sala de administração · guarita com banheiro · subestação · depósito de lixo'],
      ['Hall dos elevadores', 'porcelanato natural PEI 5, mín. 60×60 cm'],
      ['Banheiros e vestiários', 'porcelanato antiderrapante PEI 5, meia parede de cerâmica esmaltada, forro de gesso'],
      ['Fachada', 'paredes rebocadas com impermeabilizante, pintura acrílica sobre massa PVA']
    ],
    construtora: [
      ['Fica com a construtora', 'louças (bacias sanitárias) · metais (torneiras, duchas higiênicas, chuveiros) · luminárias · espelhos de tomadas e interruptores'],
      ['Não fica com a construtora', 'box dos banheiros · mobiliário da administração, lazer e halls · TV, som · eletrodomésticos (geladeira, fogão, bebedouro) · também por conta do comprador, segundo o contrato: armários embutidos, espelho de banheiro, fogão, exaustor e ar-condicionado']
    ]
  };
  var MEMORIAL_TITULOS = [['geral', 'Dados gerais'], ['unidade', 'Seu apartamento (acabamentos)'], ['esquadrias', 'Portas e esquadrias'], ['instalacoes', 'Instalações e equipamentos'], ['comum', 'Áreas comuns'], ['construtora', 'O que a construtora entrega (e o que não)']];

  // ---------------------------------------------------------------- cálculo (puro, testável)
  function z(n) { return (n < 10 ? '0' : '') + n; }
  function chaveMes(ano, mes) { return ano + '-' + z(mes); }
  function dataIso(d) { return d.getFullYear() + '-' + z(d.getMonth() + 1) + '-' + z(d.getDate()); }
  function deIso(s) {
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(s || '')); if (!m) return null;
    var d = new Date(+m[1], +m[2] - 1, +m[3]);
    return d.getFullYear() === +m[1] && d.getMonth() === +m[2] - 1 && d.getDate() === +m[3] ? d : null;   // recusa 31/02, 30/02 etc. (o Date "rola" para o mês seguinte)
  }
  function br(s) { var d = typeof s === 'string' ? deIso(s) : s; return d ? z(d.getDate()) + '/' + z(d.getMonth() + 1) + '/' + d.getFullYear() : ''; }
  function moeda(v) { return 'R$ ' + (Math.round((+v || 0) * 100) / 100).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }
  function dias(a, b) { return Math.round((b.getTime() - a.getTime()) / 86400000); }   // a → b (meia-noite local, tolerante a horário de verão)
  function arred(v) { return Math.round(v * 100) / 100; }
  function mesAno(chave) { var m = /^(\d{4})-(\d{2})$/.exec(chave), N = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez']; return m ? N[+m[2] - 1] + '/' + m[1] : chave; }

  // Premissas do orçamento (reajuste estimado, financiamento do saldo, renda e custos extras). Tudo editável na aba Orçamento.
  var ORC_PADRAO = { incc: 0, proprios: 0, renda: 0, guardado: 0, poupanca: 0, rend: 0, extra: 0, fin: { ativo: false, prazo: 360, taxa: 11, sistema: 'sac' }, extras: [] };
  function num(v, min, max, padrao) { v = +v; if (!(v >= min)) return padrao; return v > max ? max : v; }
  function normalizarOrc(o) {
    o = o && typeof o === 'object' ? o : {}; var f = o.fin && typeof o.fin === 'object' ? o.fin : {};
    var extras = [];
    (Array.isArray(o.extras) ? o.extras : []).slice(0, 20).forEach(function (x) {
      if (!x || typeof x !== 'object') return;
      var n = String(x.n || '').trim().slice(0, 60), v = +x.v > 0 ? arred(Math.min(+x.v, 1e9)) : 0;
      if (n || v) extras.push({ n: n || 'Outro custo', v: v });
    });
    return {
      incc: arred(num(o.incc, 0, 30, ORC_PADRAO.incc)), proprios: arred(num(o.proprios, 0, 1e9, 0)), renda: arred(num(o.renda, 0, 1e9, 0)),
      extra: arred(num(o.extra, 0, 1e9, 0)), guardado: arred(num(o.guardado, 0, 1e9, 0)), poupanca: arred(num(o.poupanca, 0, 1e9, 0)), rend: arred(num(o.rend, 0, 30, 0)),
      fin: { ativo: f.ativo === undefined ? false : !!f.ativo, prazo: Math.round(num(f.prazo, 12, 420, ORC_PADRAO.fin.prazo)), taxa: arred(num(f.taxa, 0, 40, ORC_PADRAO.fin.taxa)), sistema: f.sistema === 'price' ? 'price' : 'sac' },
      extras: extras
    };
  }

  // Mobília da aba 3D: lista de peças {id, t, x, y, r, ...}. Aqui só confere o formato (a conferência de cada peça é do apartamento3d-mob.js, que carrega à parte).
  // null = ainda não mexeu: a aba mostra o layout de exemplo.
  function normalizarMob(m) {
    if (!m || typeof m !== 'object' || !Array.isArray(m.p)) return null;
    var p = [];
    m.p.slice(0, 150).forEach(function (o) {
      if (!o || typeof o !== 'object' || !/^[A-Za-z0-9]{1,24}$/.test(String(o.t)) || !isFinite(+o.x) || !isFinite(+o.y)) return;
      var q = { id: /^[\w-]{1,24}$/.test(String(o.id)) ? String(o.id) : 'm' + p.length + Math.floor(Math.random() * 1e6).toString(36), t: String(o.t), x: Math.round(+o.x * 1000) / 1000, y: Math.round(+o.y * 1000) / 1000, r: Math.round(+o.r) & 3 };
      ['w', 'd', 'h'].forEach(function (k) { if (+o[k] > 0 && +o[k] <= 6) q[k] = Math.round(+o[k] * 1000) / 1000; });
      if (o.z != null && isFinite(+o.z) && +o.z >= 0 && +o.z <= 2.6) q.z = Math.round(+o.z * 1000) / 1000;
      if (Array.isArray(o.c) && o.c.length === 3) q.c = o.c.map(function (v) { return Math.max(0, Math.min(255, Math.round(+v) || 0)); });
      if (+o.p > 0) q.p = arred(Math.min(+o.p, 1e7));
      p.push(q);
    });
    return { v: 1, p: p };
  }

  function normalizar(e) {
    e = e && typeof e === 'object' ? e : {};
    var n = Math.floor(+e.n); if (!(n >= 1 && n <= 120)) n = PADRAO.n;
    var valor = +e.valor; if (!(valor > 0)) valor = PADRAO.valor;
    var dia = Math.floor(+e.dia); if (!(dia >= 1 && dia <= 28)) dia = PADRAO.dia;
    var inicio = /^\d{4}-(0[1-9]|1[0-2])$/.test(e.inicio) ? e.inicio : PADRAO.inicio;
    var pag = {};
    Object.keys(e.pag || {}).forEach(function (k) {
      var p = e.pag[k]; if (!/^\d{4}-\d{2}$/.test(k) || !p || typeof p !== 'object') return;
      pag[k] = { d: deIso(p.d) ? p.d : '', v: +p.v > 0 ? arred(+p.v) : 0, o: String(p.o || '').slice(0, 300) };
    });
    var chk = {};
    Object.keys(e.chk && typeof e.chk === 'object' ? e.chk : {}).forEach(function (k) { if (CHECK_IDS[k] && e.chk[k] === true) chk[k] = true; });
    return { n: n, valor: arred(valor), dia: dia, inicio: inicio, pag: pag, orc: normalizarOrc(e.orc), chk: chk, obra: normalizarObra(e.obra), torres: normalizarTorres(e.torres), reg: normalizarReg(e.reg), bk: +e.bk > 0 ? Math.floor(+e.bk) : 0, mob: normalizarMob(e.mob), atualizado: +e.atualizado || 0 };
  }

  // Andamento da obra: o que a construtora informa (relatório, foto, boletim) vira um ponto {d: data, p: % concluído, o: nota}.
  function normalizarObra(l) {
    var o = [];
    (Array.isArray(l) ? l : []).slice(0, 200).forEach(function (x) {
      if (!x || typeof x !== 'object') return; var p = +x.p;
      if (!deIso(x.d) || !(p >= 0 && p <= 100)) return;
      o.push({ d: x.d, p: Math.round(p * 10) / 10, o: String(x.o || '').slice(0, 300) });
    });
    o.sort(function (a, b) { return a.d < b.d ? -1 : a.d > b.d ? 1 : a.p - b.p; });
    return o;
  }
  // Andamento por torre (A a E): um registro por torre e data. Fica à parte de "obra", que é o empreendimento inteiro.
  var TORRES = ['A', 'B', 'C', 'D', 'E'];
  function normalizarTorres(l) {
    var mapa = {};
    (Array.isArray(l) ? l : []).slice(-300).forEach(function (x) {
      if (!x || typeof x !== 'object' || TORRES.indexOf(x.t) < 0) return;
      var p = x.p === '' || x.p === null ? NaN : +x.p;
      if (!deIso(x.d) || !(p >= 0 && p <= 100)) return;
      mapa[x.t + x.d] = { t: x.t, d: x.d, p: Math.round(p * 10) / 10, o: String(x.o || '').slice(0, 300) };
    });
    return Object.keys(mapa).sort().map(function (k) { return mapa[k]; });
  }
  function ultimoPorTorre(l) {
    var u = {};
    normalizarTorres(l).forEach(function (x) { u[x.t] = x; });   // já vem em ordem de torre e data
    return u;
  }
  // Atraso só da vendedora, depois da tolerância: multa de 2% + 1% ao mês (proporcional aos dias) sobre o que foi pago a ela.
  // A corretagem da entrada (paga à imobiliária) fica fora da base, por cautela.
  function simularAtraso(estado, hoje, entregaIso) {
    var r = calcular(estado, hoje), entrega = deIso(entregaIso);
    if (!entrega) return null;
    var base = arred(CONTRATO.entradaEmpresa + r.totalPago), d = Math.max(0, dias(r.limiteTolerancia, entrega));
    var multa = d > 0 ? arred(base * 0.02) : 0, juros = arred(base * 0.01 * d / 30);
    return { dias: d, base: base, multa: multa, juros: juros, total: arred(multa + juros), porMes: arred(base * 0.01) };
  }
  // Diário de contatos com a construtora (protocolos, combinados): prova de que você pediu e o que responderam.
  var CANAIS = [['whatsapp', 'WhatsApp'], ['telefone', 'Telefone'], ['email', 'E-mail'], ['portal', 'Portal'], ['presencial', 'Presencial'], ['outro', 'Outro']];
  function normalizarReg(l) {
    var o = [], vistos = {};
    (Array.isArray(l) ? l : []).slice(0, 300).forEach(function (x) {
      if (!x || typeof x !== 'object' || !deIso(x.d)) return;
      var id = String(x.id || '').replace(/[^a-z0-9]/gi, '').slice(0, 24); if (!id || vistos[id]) id = novoId(); vistos[id] = true;
      var c = CANAIS.some(function (k) { return k[0] === x.c; }) ? x.c : 'outro', a = String(x.a || '').trim().slice(0, 140);
      if (!a) return;
      o.push({ id: id, d: x.d, c: c, a: a, p: String(x.p || '').trim().slice(0, 60), s: x.s === 'resolvido' ? 'resolvido' : 'aberto', o: String(x.o || '').slice(0, 600) });
    });
    o.sort(function (a, b) { return a.d < b.d ? 1 : a.d > b.d ? -1 : 0; });
    return o;
  }
  function novoId() { return Date.now().toString(36) + Math.floor(Math.random() * 46656).toString(36); }

  // Checklist até as chaves (documentos, vistoria de recebimento, mudança). Só o que o dono marca é guardado (estado.chk) e sincroniza junto.
  var CHECKLIST = [
    ['antes', 'Antes das chaves', [
      ['a1', 'Guardar boletos pagos, comprovantes e e-mails da construtora'],
      ['a2', 'Salvar no celular o contrato, o quadro de resumo e o memorial em PDF'],
      ['a3', 'Pedir à construtora o aviso formal da data de entrega e do habite-se'],
      ['a4', 'Decidir como pagar o saldo: recursos próprios, FGTS ou financiamento'],
      ['a5', 'Simular o financiamento em mais de um banco e pedir a aprovação de crédito com antecedência'],
      ['a6', 'Reservar dinheiro para ITBI, escritura e registro (veja a aba Orçamento)']
    ]],
    ['vistoria', 'Vistoria de recebimento', [
      ['v1', 'Levar o memorial e conferir cada acabamento (piso, pintura, granito, esquadrias)'],
      ['v2', 'Testar torneiras, descargas, chuveiros e ralos: vazamento e escoamento'],
      ['v3', 'Testar todas as tomadas e interruptores e olhar o quadro de luz'],
      ['v4', 'Abrir e fechar portas e janelas; conferir trincos, vedação e vidros'],
      ['v5', 'Olhar paredes, forro e piso: fissuras, umidade, porcelanato oco ou trincado'],
      ['v6', 'Conferir a infraestrutura de ar-condicionado, antena e internet'],
      ['v7', 'Fotografar cada defeito e listar por escrito no termo de vistoria'],
      ['v8', 'Só assinar o termo de recebimento depois de combinar por escrito o prazo dos reparos']
    ]],
    ['mudanca', 'Mudança e primeiros dias', [
      ['m1', 'Pedir a ligação de energia e de água em seu nome'],
      ['m2', 'Ler o regimento interno e as regras de mudança do condomínio'],
      ['m3', 'Guardar o manual do proprietário, as garantias e os laudos'],
      ['m4', 'Avaliar um seguro residencial (opcional)']
    ]]
  ];
  var CHECK_IDS = {};
  CHECKLIST.forEach(function (g) { g[2].forEach(function (i) { CHECK_IDS[i[0]] = true; }); });

  // Risco por atraso, a partir do resumo do contrato: rescisão com 3 parcelas em atraso ou 1 parcela com 60 dias (depois de notificação);
  // a mora pode ser purgada em até 90 dias do vencimento. É um aviso, não parecer jurídico: vale o texto do contrato.
  function risco(atrasadas, hoje) {
    var q = atrasadas.length;
    if (!q) return { nivel: 'nenhum', q: 0, maisAntiga: 0, diasPara60: 0, diasPurga: 0, purgaAte: null };
    var ant = atrasadas[0], h = new Date(hoje.getFullYear(), hoje.getMonth(), hoje.getDate()), idade = -ant.falta;
    var purga = new Date(ant.venc.getTime()); purga.setDate(purga.getDate() + 90);
    return { nivel: (q >= 3 || idade >= 60) ? 'alto' : 'atencao', q: q, maisAntiga: idade, diasPara60: Math.max(0, 60 - idade), diasPurga: dias(h, purga), purgaAte: purga };
  }

  // Parcelas e resumo para um estado e uma data "hoje".
  function calcular(estado, hoje) {
    var e = normalizar(estado), h = new Date(hoje.getFullYear(), hoje.getMonth(), hoje.getDate());
    var ano = +e.inicio.slice(0, 4), mes = +e.inicio.slice(5, 7), lista = [], i;
    for (i = 0; i < e.n; i++) {
      var k = chaveMes(ano, mes), venc = new Date(ano, mes - 1, e.dia), p = e.pag[k];
      var st = p ? 'paga' : (dias(h, venc) < 0 ? 'atrasada' : (dias(h, venc) === 0 ? 'hoje' : 'pendente'));
      lista.push({ num: i + 1, chave: k, venc: venc, vencIso: dataIso(venc), previsto: e.valor, pago: p ? (p.v || e.valor) : 0, dataPago: p ? p.d : '', obs: p ? p.o : '', status: st, falta: dias(h, venc) });
      mes++; if (mes > 12) { mes = 1; ano++; }
    }
    var pagas = lista.filter(function (x) { return x.status === 'paga'; });
    var abertas = lista.filter(function (x) { return x.status !== 'paga'; });
    var atrasadas = lista.filter(function (x) { return x.status === 'atrasada'; });
    var totalPago = pagas.reduce(function (s, x) { return s + x.pago; }, 0);
    var nominalPagas = pagas.length * e.valor;
    var r = {
      estado: e, lista: lista, pagas: pagas.length, abertas: abertas.length, atrasadas: atrasadas.length,
      totalPrevisto: arred(e.valor * e.n), totalPago: arred(totalPago), aPagarNominal: arred(abertas.length * e.valor),
      diferencaCorrecao: arred(totalPago - nominalPagas),   // quanto já pagou a mais (ou a menos) que o valor fixo, por reajuste
      proxima: abertas.length ? abertas[0] : null, ultima: lista[lista.length - 1]
    };
    r.pct = r.estado.n ? Math.round(r.pagas / r.estado.n * 100) : 0;
    r.atrasoNominal = arred(atrasadas.length * e.valor);
    // multa 2% + juros 1% ao mês pro rata die sobre o valor nominal (sem a correção INCC/IGP-M, que depende do índice do mês)
    function encargo(x) { return e.valor * 0.02 + e.valor * 0.01 * (-x.falta) / 30; }
    r.encargosEstimados = arred(atrasadas.reduce(function (s, x) { return s + encargo(x); }, 0));
    atrasadas.forEach(function (x) { x.encargos = arred(encargo(x)); x.devidoHoje = arred(x.previsto + encargo(x)); });   // estimativa por parcela atrasada
    r.devidoAtrasoHoje = arred(r.atrasoNominal + r.encargosEstimados);
    r.risco = risco(atrasadas, h);
    // marcos do contrato em ordem de data (para a linha do tempo)
    r.marcos = [
      { id: 'assina', rot: 'Assinatura do contrato', data: deIso(CONTRATO.assinatura) },
      { id: 'primeira', rot: '1ª parcela', data: lista[0].venc },
      { id: 'ultima', rot: 'Última parcela', data: lista[lista.length - 1].venc }
    ];
    // com a entrada: quanto do autofinanciamento (35%) já foi quitado
    r.autoPago = arred(CONTRATO.entrada + totalPago);
    r.autoPct = Math.min(100, Math.round(r.autoPago / CONTRATO.auto * 1000) / 10);
    r.totalPagoGeral = r.autoPago;
    r.totalPctContrato = Math.round(r.autoPago / CONTRATO.total * 1000) / 10;
    var obra = deIso(CONTRATO.obraPrevista), lim = new Date(obra.getTime()); lim.setDate(lim.getDate() + CONTRATO.tolerancia);
    r.obra = obra; r.limiteTolerancia = lim; r.diasObra = dias(h, obra); r.diasLimite = dias(h, lim);
    r.marcos.push({ id: 'obra', rot: 'Término da obra previsto (chaves)', data: obra }, { id: 'limite', rot: 'Limite com a tolerância de ' + CONTRATO.tolerancia + ' dias', data: lim });
    r.marcos.sort(function (a, b) { return a.data.getTime() - b.data.getTime(); });
    r.marcos.forEach(function (m) { m.falta = dias(h, m.data); m.passou = m.falta < 0; });
    return r;
  }
  function textoPrazo(f) { return f === 0 ? 'vence hoje' : f > 0 ? 'em ' + f + (f === 1 ? ' dia' : ' dias') : 'atrasada há ' + (-f) + (f === -1 ? ' dia' : ' dias'); }

  // Financiamento do saldo: SAC (amortização fixa, parcela cai) ou Price (parcela fixa). A taxa é efetiva ao ano; seguros e tarifas do banco ficam de fora.
  function financiar(P, taxaAno, n, sistema) {
    P = +P || 0; n = Math.max(1, Math.floor(+n) || 1);
    if (!(P > 0)) return { principal: 0, parcela1: 0, parcelaN: 0, juros: 0, total: 0 };
    var i = Math.pow(1 + (+taxaAno || 0) / 100, 1 / 12) - 1;
    if (!(i > 0)) { var a = arred(P / n); return { principal: arred(P), parcela1: a, parcelaN: a, juros: 0, total: arred(P) }; }
    if (sistema === 'price') { var pmt = P * i / (1 - Math.pow(1 + i, -n)); return { principal: arred(P), parcela1: arred(pmt), parcelaN: arred(pmt), juros: arred(pmt * n - P), total: arred(pmt * n) }; }
    var am = P / n, juros = i * P * (n + 1) / 2;
    return { principal: arred(P), parcela1: arred(am + P * i), parcelaN: arred(am + am * i), juros: arred(juros), total: arred(P + juros) };
  }

  // Quanto ainda se deve depois de k meses de financiamento (SAC: cai em linha reta; Price: cai devagar no começo).
  function saldoDevedor(P, taxaAno, n, sistema, k) {
    P = +P || 0; n = Math.max(1, Math.floor(+n) || 1); k = Math.min(n, Math.max(0, +k || 0));
    if (!(P > 0)) return 0;
    var i = Math.pow(1 + (+taxaAno || 0) / 100, 1 / 12) - 1;
    if (sistema !== 'price' || !(i > 0)) return arred(P * (1 - k / n));
    return arred(P * (Math.pow(1 + i, n) - Math.pow(1 + i, k)) / (Math.pow(1 + i, n) - 1));
  }

  // Financiamento com amortização extra todo mês: quantos meses leva, quanto paga de juros e quanto economiza em relação ao prazo normal.
  function financiarComExtra(P, taxaAno, n, sistema, extra) {
    P = +P || 0; n = Math.max(1, Math.floor(+n) || 1); extra = Math.max(0, +extra || 0);
    var base = financiar(P, taxaAno, n, sistema);
    if (!(P > 0) || !(extra > 0)) return { meses: P > 0 ? n : 0, juros: base.juros, economia: 0, mesesEconomizados: 0, parcela1: base.parcela1 };
    var i = Math.pow(1 + (+taxaAno || 0) / 100, 1 / 12) - 1, saldo = P, m = 0, juros = 0, pmt = base.parcela1;
    while (saldo > 0.005 && m < n) {
      var j = saldo * i, am = (sistema === 'price' ? pmt - j : P / n) + extra;
      if (am > saldo) am = saldo;
      saldo -= am; juros += j; m++;
    }
    return { meses: m, juros: arred(juros), economia: arred(Math.max(0, base.juros - juros)), mesesEconomizados: n - m, parcela1: arred(base.parcela1 + extra) };
  }

  // Planos para pagar o saldo na entrega das chaves: à vista, entrada + financiamento e financiamento total, lado a lado.
  // Seguros, tarifas e reajuste do banco ficam de fora; o resultado serve para comparar, não para decidir.
  function planosSaldo(estado, hoje) {
    var O = orcamento(estado, hoje), o = O.r.estado.orc, S = O.saldoCorrigido, renda = o.renda, taxa = o.fin.taxa, prazo = o.fin.prazo;
    var recursos = Math.min(S, Math.max(o.proprios, O.poup.fv)), lista = [], vistos = {};
    function plano(id, nome, aporte, sistema, pz) {
      aporte = Math.min(S, Math.max(0, aporte)); var fin = S - aporte, f = financiar(fin, taxa, pz, sistema), tem = fin > 0.005;
      var chave = [Math.round(aporte), tem ? sistema : '-', tem ? pz : 0].join('|'); if (vistos[chave]) return; vistos[chave] = true;
      lista.push({ id: id, nome: nome, aporte: arred(aporte), financiado: arred(fin), sistema: tem ? sistema : null, prazo: tem ? pz : 0, parcela1: tem ? f.parcela1 : 0, parcelaN: tem ? f.parcelaN : 0,
        juros: tem ? f.juros : 0, custo: arred(aporte + (tem ? f.total : 0)), pctRenda: renda > 0 && tem ? Math.round(f.parcela1 / renda * 1000) / 10 : 0, rendaMinima: tem ? arred(f.parcela1 / 0.3) : 0 });
    }
    plano('avista', 'Pagar tudo nas chaves (sem financiar)', S, 'sac', prazo);
    if (recursos > 0) { plano('rec-sac', 'Seus recursos + financiar o resto (SAC)', recursos, 'sac', prazo); plano('rec-price', 'Seus recursos + financiar o resto (Price)', recursos, 'price', prazo); }
    plano('e50', 'Entrada de 50% do saldo + financiar (SAC)', S * 0.5, 'sac', prazo);
    plano('e30', 'Entrada de 30% do saldo + financiar (SAC)', S * 0.3, 'sac', prazo);
    plano('tudo-sac', 'Financiar o saldo todo (SAC)', 0, 'sac', prazo);
    plano('tudo-price', 'Financiar o saldo todo (Price)', 0, 'price', prazo);
    plano('curto', 'Prazo curto de 10 anos (SAC, com seus recursos)', recursos, 'sac', 120);
    var fin = lista.filter(function (x) { return x.financiado > 0; });
    var menorCusto = lista.reduce(function (a, x) { return x.custo < a.custo ? x : a; }, lista[0]);
    var menorParcela = fin.length ? fin.reduce(function (a, x) { return x.parcela1 < a.parcela1 ? x : a; }, fin[0]) : null;
    lista.forEach(function (x) { x.menorCusto = x === menorCusto; x.menorParcela = x === menorParcela; });
    return { saldo: arred(S), recursos: arred(recursos), lista: lista, taxa: taxa, prazo: prazo };
  }

  // Quanto a renda permite financiar com a parcela limitada a 30% (regra comum dos bancos; confirme no seu).
  function capacidadeFinanciar(estado, hoje) {
    var O = orcamento(estado, hoje), o = O.r.estado.orc, S = O.saldoCorrigido;
    if (!(o.renda > 0)) return null;
    var pmax = o.renda * 0.3, n = o.fin.prazo, i = Math.pow(1 + o.fin.taxa / 100, 1 / 12) - 1;
    var sac = i > 0 ? pmax / (1 / n + i) : pmax * n, price = i > 0 ? pmax * (1 - Math.pow(1 + i, -n)) / i : pmax * n;
    return { pmax: arred(pmax), maxSac: arred(Math.min(sac, S)), maxPrice: arred(Math.min(price, S)), faltaSac: arred(Math.max(0, S - sac)), faltaPrice: arred(Math.max(0, S - price)), saldo: arred(S) };
  }

  // Visão de orçamento: quanto já foi pago (entrada + parcelas), o que falta, reajuste estimado, financiamento do saldo e custos extras.
  function orcamento(estado, hoje) {
    var r = calcular(estado, hoje), C = CONTRATO, o = r.estado.orc, i = o.incc / 100, o2 = {};
    var reajParcelas = 0;
    r.lista.forEach(function (x) { if (x.status !== 'paga') reajParcelas += r.estado.valor * (Math.pow(1 + i, Math.max(0, x.falta) / 365.25) - 1); });
    var reajSaldo = C.saldo * (Math.pow(1 + i, Math.max(0, r.diasObra) / 365.25) - 1);
    var extrasTotal = o.extras.reduce(function (s, x) { return s + x.v; }, 0);
    var saldoCorrigido = C.saldo + reajSaldo;
    var financiado = o.fin.ativo ? Math.max(0, saldoCorrigido - o.proprios) : 0;
    var simples = financiar(financiado, o.fin.taxa, o.fin.prazo, o.fin.sistema);
    var sac = financiar(financiado, o.fin.taxa, o.fin.prazo, 'sac'), price = financiar(financiado, o.fin.taxa, o.fin.prazo, 'price');
    var mesesObra = Math.max(1, Math.round(Math.max(0, r.diasObra) / 30.4375));
    var pago = r.autoPago, faltaContrato = arred(r.aPagarNominal + C.saldo), reaj = arred(reajParcelas + reajSaldo);
    // quanto se junta até as chaves guardando todo mês (com rendimento opcional) e quanto seria preciso guardar para cobrir o saldo
    var rm = Math.pow(1 + o.rend / 100, 1 / 12) - 1, serie = [], k2;
    function acumulado(k) { var c = Math.pow(1 + rm, k); return o.guardado * c + o.poupanca * (rm > 0 ? (c - 1) / rm : k); }
    for (k2 = 0; k2 <= mesesObra; k2++) serie.push(arred(acumulado(k2)));
    var cresc = Math.pow(1 + rm, mesesObra), anuid = rm > 0 ? (cresc - 1) / rm : mesesObra, fv = acumulado(mesesObra);
    var poup = { fv: arred(fv), meta: arred(saldoCorrigido), gap: arred(saldoCorrigido - fv), cobertura: saldoCorrigido > 0 ? Math.round(fv / saldoCorrigido * 1000) / 10 : 0,
      necessario: arred(Math.max(0, (saldoCorrigido - o.guardado * cresc) / anuid)), serie: serie };
    o2 = {
      r: r, total: C.total, pago: pago, pagoEntrada: C.entrada, pagoParcelas: r.totalPago, pctPago: r.totalPctContrato,
      parcelasRestantes: r.aPagarNominal, saldo: C.saldo, faltaContrato: faltaContrato, reajParcelas: arred(reajParcelas), reajSaldo: arred(reajSaldo), reaj: reaj,
      extrasTotal: arred(extrasTotal), saldoCorrigido: arred(saldoCorrigido), proprios: o.proprios, financiado: arred(financiado),
      fin: simples, sac: sac, price: price, juros: o.fin.ativo ? simples.juros : 0,
      custoTotal: arred(pago + faltaContrato + reaj + (o.fin.ativo ? simples.juros : 0) + extrasTotal),
      mesesObra: mesesObra, guardarMes: poup.necessario, poup: poup,
      comprometimento: o.renda > 0 && o.fin.ativo ? Math.round(simples.parcela1 / o.renda * 1000) / 10 : 0
    };
    return o2;
  }

  // Andamento da obra: compara o que a construtora informou com uma linha de referência (reta da assinatura até a entrega prevista)
  // e projeta a conclusão pelo ritmo recente. A reta é só régua: obra de verdade anda em curva (fundação lenta, acabamento rápido).
  function andamentoObra(estado, hoje) {
    var e = normalizar(estado), h = new Date(hoje.getFullYear(), hoje.getMonth(), hoje.getDate());
    var t0 = deIso(CONTRATO.assinatura), fim = deIso(CONTRATO.obraPrevista), lim = new Date(fim.getTime()); lim.setDate(lim.getDate() + CONTRATO.tolerancia);
    var total = Math.max(1, dias(t0, fim));
    function esperadoEm(d) { return Math.round(Math.min(100, Math.max(0, dias(t0, d) / total * 100)) * 10) / 10; }
    var reg = e.obra, n = reg.length, r = { n: n, reg: reg, esperadoHoje: esperadoEm(h), t0: t0, fim: fim, limite: lim, ultimo: null, ritmoMes: 0, projecao: null, estado: 'sem-dados' };
    if (!n) return r;
    var u = reg[n - 1], ref = null, k;
    for (k = 0; k < n - 1; k++) { if (dias(deIso(reg[k].d), deIso(u.d)) <= 120) { ref = reg[k]; break; } }
    if (!ref && n > 1) ref = reg[n - 2];
    r.ultimo = u; r.esperadoNoUltimo = esperadoEm(deIso(u.d)); r.diferenca = Math.round((u.p - r.esperadoNoUltimo) * 10) / 10; r.semRegistro = dias(deIso(u.d), h);
    var du = ref ? dias(deIso(ref.d), deIso(u.d)) : 0;
    r.ritmoMes = ref && du > 0 ? Math.round((u.p - ref.p) / du * 30.4375 * 10) / 10 : 0;
    if (u.p >= 100) { r.estado = 'concluida'; return r; }
    r.estado = r.diferenca >= 2 ? 'adiantada' : (r.diferenca <= -2 ? 'atrasada' : 'no-ritmo');
    if (r.ritmoMes > 0) {
      var falta = (100 - u.p) / (r.ritmoMes / 30.4375), proj = deIso(u.d); proj.setDate(proj.getDate() + Math.ceil(falta));
      r.projecao = proj; r.vsPrevisto = dias(fim, proj); r.vsLimite = dias(lim, proj);
    }
    return r;
  }

  // O que fazer agora: regras simples sobre o estado. Ordem: erro, aviso, informação.
  function proximosPassos(estado, hoje) {
    var r = calcular(estado, hoje), e = r.estado, o = e.orc, L = [], ob = andamentoObra(estado, hoje), bkDias = e.bk ? dias(new Date(e.bk), hoje) : null, abertos = e.reg.filter(function (x) { return x.s === 'aberto'; }).length;
    function add(nivel, texto, aba, rotulo) { L.push({ nivel: nivel, texto: texto, aba: aba, rotulo: rotulo }); }
    if (r.atrasadas) add('erro', r.atrasadas + (r.atrasadas === 1 ? ' parcela em atraso' : ' parcelas em atraso') + ': para quitar hoje, ≈ ' + moeda(r.devidoAtrasoHoje) + ' (multa e juros estimados).', 'parcelas', 'Ver parcelas');
    if (r.proxima && r.proxima.status !== 'atrasada' && r.proxima.falta <= 7) add('aviso', 'A ' + r.proxima.num + 'ª parcela (' + moeda(r.proxima.previsto) + ') ' + textoPrazo(r.proxima.falta) + '. Pegue o boleto no portal.', 'parcelas', 'Registrar pagamento');
    if (ob.projecao && ob.vsLimite > 0) add('aviso', 'Pelo ritmo registrado, a obra termina em ' + br(ob.projecao) + ', depois do limite com a tolerância (' + br(ob.limite) + ').', 'obra', 'Ver andamento');
    else if (ob.n && ob.estado === 'atrasada') add('aviso', 'A obra está ' + Math.abs(ob.diferenca).toString().replace('.', ',') + ' pontos abaixo da linha de referência. Guarde os registros: eles servem se o prazo estourar.', 'obra', 'Ver andamento');
    if (ob.n && ob.semRegistro > 60 && ob.estado !== 'concluida') add('info', 'O último registro da obra tem ' + ob.semRegistro + ' dias. Peça um relatório novo à construtora.', 'obra', 'Atualizar');
    if (!ob.n) add('info', 'Registre o andamento da obra (relatório ou fotos da construtora) para acompanhar o prazo.', 'obra', 'Registrar');
    if (abertos) add('info', abertos + (abertos === 1 ? ' pendência aberta' : ' pendências abertas') + ' no diário de contatos com a construtora.', 'diario', 'Abrir diário');
    if (!(o.incc > 0)) add('info', 'Sem INCC estimado, o saldo das chaves e o custo total aparecem sem reajuste. Informe uma estimativa.', 'orcamento', 'Informar INCC');
    if (!(o.proprios > 0) && !o.fin.ativo && !(o.guardado > 0) && !(o.poupanca > 0)) add('info', 'Ainda não há plano para os ' + moeda(CONTRATO.saldo) + ' do saldo nas chaves. Compare as formas de pagar.', 'orcamento', 'Montar plano');
    if (!Object.keys(e.chk).length) add('info', 'O checklist até as chaves ainda não foi começado.', 'condominio', 'Abrir checklist');
    if (r.pagas && (bkDias === null || bkDias > 45)) add('info', bkDias === null ? 'Você ainda não baixou uma cópia dos seus dados.' : 'A última cópia dos seus dados tem ' + bkDias + ' dias.', 'ajustes', 'Fazer cópia');
    var ordem = { erro: 0, aviso: 1, info: 2, ok: 3 };
    L.sort(function (a, b) { return ordem[a.nivel] - ordem[b.nivel]; });
    if (!L.some(function (x) { return x.nivel === 'erro' || x.nivel === 'aviso'; })) L.unshift({ nivel: 'ok', texto: 'Tudo em dia: nenhuma parcela atrasada nem vencendo na próxima semana.', aba: 'parcelas', rotulo: 'Ver parcelas' });
    return L;
  }

  // Extrato das parcelas em CSV (abre no Excel): vencimento, situação, previsto, pago, diferença (reajuste), data e observação.
  function csvParcelas(r) {
    function q(v) { v = String(v); if (/^[=+\-@\t\r]/.test(v)) v = "'" + v; return '"' + v.replace(/"/g, '""') + '"'; }
    function n2(v) { return (Math.round(v * 100) / 100).toFixed(2).replace('.', ','); }
    var L = [['Parcela', 'Vencimento', 'Situação', 'Previsto', 'Pago', 'Diferença', 'Pago em', 'Observação'].map(q).join(';')];
    r.lista.forEach(function (x) {
      var paga = x.status === 'paga';
      L.push([q(x.num), q(br(x.venc)), q(ROTULO[x.status]), n2(x.previsto), paga ? n2(x.pago) : '', paga ? n2(x.pago - x.previsto) : '', q(paga && x.dataPago ? br(x.dataPago) : ''), q(x.obs || '')].join(';'));
    });
    L.push([q('Total'), '', '', n2(r.totalPrevisto), n2(r.totalPago), n2(r.diferencaCorrecao), '', ''].join(';'));
    return '﻿' + L.join('\r\n');
  }
  function resumoZap(estado, hoje) {
    var r = calcular(estado, hoje), O = orcamento(estado, hoje), L = [];
    L.push('🏠 ' + CONTRATO.empreendimento + ' · ' + CONTRATO.unidade + ' (' + br(hoje) + ')');
    L.push('Parcelas: ' + r.pagas + ' de ' + r.estado.n + ' pagas (' + r.pct + '%)' + (r.atrasadas ? ' · ' + r.atrasadas + ' em atraso' : ''));
    if (r.proxima) L.push('Próxima: ' + br(r.proxima.venc) + ' · ' + moeda(r.proxima.previsto) + ' · ' + textoPrazo(r.proxima.falta));
    L.push('Já pago (entrada + parcelas): ' + moeda(O.pago) + ' (' + pc(O.pctPago) + ' do contrato)');
    L.push('Falta pagar: ' + moeda(O.faltaContrato) + ' (inclui ' + moeda(CONTRATO.saldo) + ' nas chaves)');
    L.push('Chaves: ' + br(r.obra) + (r.diasObra > 0 ? ' · faltam ' + r.diasObra + ' dias' : ' · prazo previsto passou') + ' · limite com tolerância ' + br(r.limiteTolerancia));
    var ob = andamentoObra(estado, hoje); if (ob.ultimo) L.push('Obra: ' + String(ob.ultimo.p).replace('.', ',') + '% em ' + br(ob.ultimo.d));
    return L.join('\n');
  }

  // ---------------------------------------------------------------- estado + armazenamento
  var histApto = false, estado = normalizar(null), aberto = false, painel = null, aba = 'resumo', editando = null, U = {}, voltarPara = null;
  // lembra a última aba e o último filtro neste aparelho (só conveniência; sem isso abre em Parcelas)
  var UI_CHAVE = 'paulus_apto_ui_v1', ABAS_OK = ['resumo', 'parcelas', 'orcamento', 'obra', 'contrato', 'condominio', 'diario', '3d', 'memorial', 'ajustes'], FILTROS_OK = ['abertas', 'atrasadas', 'pagas', 'todas'];
  function lerUi() { try { var u = JSON.parse(localStorage.getItem(UI_CHAVE) || '{}'); if (ABAS_OK.indexOf(u.aba) >= 0) aba = u.aba; if (FILTROS_OK.indexOf(u.filtro) >= 0) filtro = u.filtro; } catch (e) { /* sem memória: abre em Parcelas */ } }
  function gravarUi() { try { localStorage.setItem(UI_CHAVE, JSON.stringify({ aba: aba, filtro: filtro })); } catch (e) { /* ok */ } }
  var sync = { ligado: false, texto: 'Só neste aparelho', sujo: false, temporizador: null, carregando: false };

  function lerLocal() { try { var s = localStorage.getItem(CHAVE); var C = window.PaulusCofre; if (C && s) s = C.abrir(s); return s ? normalizar(JSON.parse(s)) : null; } catch (e) { return null; } }
  function gravarLocal() { try { var C = window.PaulusCofre, t = JSON.stringify(estado); if (C && !C.aberto()) return; localStorage.setItem(CHAVE, C ? C.selar(t) : t); } catch (e) { /* sem armazenamento: continua na memória */ } }

  function jwt(token) { try { var p = String(token).split('.')[1].replace(/-/g, '+').replace(/_/g, '/'); return JSON.parse(decodeURIComponent(escape(atob(p + '==='.slice((p.length + 3) % 4))))); } catch (e) { return null; } }
  function sessao() {
    var S = window.PaulusSessao;
    if (!S || !S.firebase || typeof S.token !== 'function') return Promise.reject(new Error('sem-login'));
    return Promise.resolve(S.token()).then(function (t) {
      var c = t && jwt(t);
      if (!c || !c.aud || !(c.user_id || c.sub)) throw new Error('sem-login');
      return { t: t, url: FS + encodeURIComponent(c.aud) + '/databases/(default)/documents/paulus_apto/' + encodeURIComponent(c.user_id || c.sub) + '/dados/contrato' };
    });
  }
  function chamar(metodo, corpo) {
    return sessao().then(function (s) {
      return fetch(s.url, { method: metodo, headers: { Authorization: 'Bearer ' + s.t, 'Content-Type': 'application/json' }, body: corpo ? JSON.stringify(corpo) : undefined }).then(function (r) {
        if (r.status === 404 && metodo === 'GET') return null;
        if (r.status === 403) throw new Error('regra');
        if (!r.ok) throw new Error('http-' + r.status);
        return r.json();
      });
    });
  }
  function dizer(texto, tipo) { sync.texto = texto; if (U.sync) { U.sync.textContent = texto; U.sync.className = 'ap-sync' + (tipo ? ' ' + tipo : ''); } }
  function erroSync(e) {
    var m = e && e.message;
    if (m === 'sem-login') dizer('Só neste aparelho (entre com o login do Firebase para sincronizar)', 'aviso');
    else if (m === 'regra') dizer('O Firebase recusou: falta publicar a regra (docs/APARTAMENTO.md). Salvo só neste aparelho.', 'erro');
    else dizer('Sem conexão com o Firebase. Salvo neste aparelho; tento de novo ao próximo ajuste.', 'aviso');
  }
  function enviar() {
    sync.temporizador = null; var C = window.PaulusCofre; if (C && !C.aberto()) return; var copia = JSON.stringify(estado), marca = estado.atualizado;
    dizer('Sincronizando…');
    chamar('PATCH', { fields: { json: { stringValue: C ? C.selar(copia) : copia }, atualizado: { integerValue: String(marca) } } }).then(function () { sync.ligado = true; sync.sujo = false; dizer('Sincronizado ' + new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }), 'ok'); }, erroSync);
  }
  function salvar() {
    estado.atualizado = Date.now(); gravarLocal(); sync.sujo = true;
    if (sync.temporizador) clearTimeout(sync.temporizador);
    sync.temporizador = setTimeout(enviar, 700);
  }
  function carregarNuvem() {
    if (sync.carregando) return; sync.carregando = true;
    var claro = false;
    chamar('GET').then(function (d) {
      var C = window.PaulusCofre, j = d && d.fields && d.fields.json;
      if (!C) return d;
      return C.abrirAsync(j && j.stringValue).then(function (t) { if (j) { claro = !C.cifrado(j.stringValue); j.stringValue = t; } return d; });
    }).then(function (d) {
      sync.carregando = false; sync.ligado = true;
      var f = d && d.fields, remoto = null;
      try { remoto = f && f.json ? normalizar(JSON.parse(f.json.stringValue)) : null; } catch (e) { remoto = null; }
      if (remoto && remoto.atualizado > estado.atualizado) { estado = remoto; gravarLocal(); desenhar(); dizer('Sincronizado (dados mais novos de outro aparelho)', 'ok'); try { if (window.PaulusApto && typeof window.PaulusApto.aoMudar === 'function') window.PaulusApto.aoMudar(); } catch (e) { /* ok */ } }
      else if (!remoto && !estado.atualizado) dizer('Nada salvo na nuvem ainda');   // aparelho sem dados não envia o padrão
      else if (!remoto || remoto.atualizado < estado.atualizado) { estado.atualizado = estado.atualizado || Date.now(); enviar(); }
      else dizer('Sincronizado', 'ok');
      if (claro && !sync.temporizador && remoto && remoto.atualizado >= estado.atualizado) enviar();   // regrava cifrado o que estava em claro
    }, function (e) { sync.carregando = false; erroSync(e); });
  }

  // ---------------------------------------------------------------- tela
  function h(tag, at, filhos) {
    var el = document.createElement(tag);
    Object.keys(at || {}).forEach(function (k) {
      if (k === 'text') el.textContent = at[k];
      else if (k === 'class') el.className = at[k];
      else if (k === 'on') Object.keys(at.on).forEach(function (v) { el.addEventListener(v, at.on[v]); });
      else if (at[k] === false || at[k] == null) { /* desligado */ }
      else el.setAttribute(k, at[k] === true ? '' : at[k]);
    });
    (filhos || []).forEach(function (f) { if (f) el.appendChild(typeof f === 'string' ? document.createTextNode(f) : f); });
    return el;
  }
  function cartao(rotulo, valor, nota, cls, icone) { return h('div', { class: 'ap-card' + (cls ? ' ' + cls : '') + (icone ? ' com-ic' : '') }, [icone ? h('i', { class: 'ap-ic', 'aria-hidden': 'true', text: icone }) : null, h('small', { text: rotulo }), h('b', { text: valor }), nota ? h('span', { text: nota }) : null]); }
  function linha(r, v) { return h('div', { class: 'ap-kv' }, [h('span', { text: r }), h('b', { text: v })]); }
  function hojeData() { var d = new Date(); return new Date(d.getFullYear(), d.getMonth(), d.getDate()); }   // meia-noite local: com horário, à tarde "amanhã" virava "hoje" em dias()

  var ROTULO = { paga: 'Paga', atrasada: 'Em atraso', hoje: 'Vence hoje', pendente: 'A vencer' };

  // ---- aba Parcelas: destaque da próxima parcela, números curtos, barras, filtros e lista
  var filtro = 'abertas', avisoLote = null;
  var FILTROS = [['abertas', 'A pagar'], ['atrasadas', 'Em atraso'], ['pagas', 'Pagas'], ['todas', 'Todas']];
  function dentroDoFiltro(x, f) { return f === 'todas' ? true : f === 'pagas' ? x.status === 'paga' : f === 'atrasadas' ? x.status === 'atrasada' : x.status !== 'paga'; }
  function filtrar(r) { return r.lista.filter(function (x) { return dentroDoFiltro(x, filtro); }); }

  function heroProxima(r) {
    var p = r.proxima;
    if (!p) return h('div', { class: 'ap-hero ok' }, [h('small', { text: 'Parcelas' }), h('b', { text: 'Todas pagas' }), h('span', { class: 'ap-hero-s', text: 'Autofinanciamento quitado nas parcelas.' })]);
    var cls = p.status === 'atrasada' ? 'erro' : (p.falta <= 5 ? 'aviso' : 'ok');
    var extra = r.atrasadas > 1 ? ' · mais ' + (r.atrasadas - 1) + ' em atraso' : '';
    return h('div', { class: 'ap-hero ' + cls }, [
      h('small', { text: 'Próxima parcela · ' + p.num + 'ª de ' + r.estado.n }),
      h('b', { text: br(p.venc) }),
      h('span', { class: 'ap-hero-s', text: moeda(p.previsto) + ' · ' + textoPrazo(p.falta) + extra }),
      h('div', { class: 'ap-hero-a' }, [
        h('a', { class: 'ap-btn pri', href: PORTAL_BOLETOS, target: '_blank', rel: 'noopener noreferrer', text: '🧾 Pegar boleto' }),
        h('button', { type: 'button', class: 'ap-btn', text: '✓ Registrar pagamento', on: { click: function () {
          editando = p.chave; if (filtro === 'pagas') filtro = 'abertas'; desenhar();
          try { var e = U.corpo.querySelector('.ap-edit'); if (e && e.scrollIntoView) e.scrollIntoView({ block: 'center' }); } catch (x) { /* ok */ }
        } } }),
        h('button', { type: 'button', class: 'ap-btn ap-ver', text: '↓ Ver todas as parcelas', on: { click: function () {
          try { var l = U.corpo.querySelector('.ap-col-d'); if (l && l.scrollIntoView) l.scrollIntoView({ block: 'start', behavior: 'smooth' }); } catch (x) { /* ok */ }
        } } })
      ])
    ]);
  }
  // Aviso de atraso: quanto custa quitar hoje e os prazos do contrato (60 dias para rescisão após notificação, 90 dias para purgar a mora).
  function blocoRisco(r) {
    var k = r.risco; if (!k || k.nivel === 'nenhum') return null;
    var l = [];
    l.push('Para quitar o atraso hoje: ≈ ' + moeda(r.devidoAtrasoHoje) + ' (' + moeda(r.atrasoNominal) + ' das parcelas + ≈ ' + moeda(r.encargosEstimados) + ' de multa e juros, sem a correção do índice). O valor certo é o do boleto atualizado.');
    if (k.q >= 3) l.push('São ' + k.q + ' parcelas em atraso: pelo contrato, 3 parcelas em atraso permitem à construtora pedir a rescisão se não houver pagamento depois de notificação.');
    l.push(k.maisAntiga >= 60 ? 'A parcela mais antiga está em atraso há ' + k.maisAntiga + ' dias: passou de 60 dias, outro motivo de rescisão previsto no contrato (também depois de notificação).'
      : 'A parcela mais antiga completa 60 dias de atraso ' + (k.diasPara60 === 0 ? 'hoje' : 'em ' + k.diasPara60 + (k.diasPara60 === 1 ? ' dia' : ' dias')) + '; com 60 dias a construtora pode pedir a rescisão (depois de notificação).');
    l.push(k.diasPurga >= 0 ? 'Prazo para purgar a mora (90 dias do vencimento mais antigo): até ' + br(k.purgaAte) + ' (' + (k.diasPurga === 0 ? 'termina hoje' : k.diasPurga + (k.diasPurga === 1 ? ' dia' : ' dias')) + ').' : 'O prazo de 90 dias para purgar a mora, contado do vencimento mais antigo, terminou em ' + br(k.purgaAte) + '. Fale com a construtora o quanto antes.');
    return h('section', { class: 'ap-alerta ' + k.nivel, role: 'alert' }, [
      h('b', { text: k.nivel === 'alto' ? '⚠ Atraso que pede ação agora' : 'Parcela em atraso' })
    ].concat(l.map(function (t) { return h('p', { text: t }); }), [
      h('p', { class: 'ap-nota', text: 'Resumo do contrato, sem valor de parecer jurídico: confirme os prazos no texto do contrato e converse com a construtora ou com um advogado.' }),
      h('a', { class: 'ap-btn pri', href: PORTAL_BOLETOS, target: '_blank', rel: 'noopener noreferrer', text: '🧾 Pegar boleto atualizado' })
    ]));
  }
  function mini(rotulo, valor, nota, cls) { return h('div', { class: 'ap-mini' + (cls ? ' ' + cls : '') }, [h('small', { text: rotulo }), h('b', { text: valor }), nota ? h('span', { text: nota }) : null]); }
  function miniStats(r) {
    var l = [mini('Pagas', r.pagas + ' de ' + r.estado.n, moeda(r.totalPago)), mini('Faltam', String(r.abertas), moeda(r.aPagarNominal))];
    if (r.atrasadas) l.push(mini('Em atraso', String(r.atrasadas), moeda(r.atrasoNominal), 'erro'));
    return h('div', { class: 'ap-minis' }, l);
  }
  function progressos(r) {
    var barra = h('div', { class: 'ap-barra', role: 'progressbar', 'aria-valuemin': '0', 'aria-valuemax': '100', 'aria-valuenow': String(r.pct), 'aria-label': 'Parcelas pagas' }, [h('i', { style: 'width:' + r.pct + '%' })]);
    var barra2 = h('div', { class: 'ap-barra dois', role: 'progressbar', 'aria-valuemin': '0', 'aria-valuemax': '100', 'aria-valuenow': String(r.autoPct), 'aria-label': 'Autofinanciamento quitado' }, [h('i', { style: 'width:' + r.autoPct + '%' })]);
    return h('div', {}, [
      h('div', { class: 'ap-prog' }, [h('div', { class: 'ap-prog-t' }, [h('span', { text: 'Parcelas pagas' }), h('b', { text: r.pct + '%' })]), barra]),
      h('div', { class: 'ap-prog' }, [h('div', { class: 'ap-prog-t' }, [h('span', { text: 'Autofinanciamento (entrada + parcelas) · ' + moeda(r.autoPago) + ' de ' + moeda(CONTRATO.auto) }), h('b', { text: String(r.autoPct).replace('.', ',') + '%' })]), barra2]),
      r.atrasadas ? h('p', { class: 'ap-nota', text: 'Multa e juros estimados do atraso: ≈ ' + moeda(r.encargosEstimados) + ' (2% + 1% ao mês, sem a correção do índice). O valor certo é o do boleto.' }) : null,
      r.diferencaCorrecao ? h('p', { class: 'ap-nota', text: 'Reajuste acumulado nas parcelas já pagas: ' + (r.diferencaCorrecao > 0 ? '+' : '−') + moeda(Math.abs(r.diferencaCorrecao)) + ' em relação ao valor fixo de ' + moeda(r.estado.valor) + '.' }) : null
    ]);
  }
  // "Já paguei até a 5ª": marca de uma vez as parcelas em aberto até a escolhida (valor fixo, data do vencimento). Dá para desfazer.
  function blocoLote(r) {
    var abertas = r.lista.filter(function (x) { return x.status !== 'paga'; });
    if (!abertas.length) return null;
    var sel = h('select', { 'aria-label': 'Marcar como pagas todas as parcelas até esta' });
    abertas.forEach(function (x) { sel.appendChild(h('option', { value: String(x.num), text: 'até a ' + x.num + 'ª · ' + br(x.venc) + (x.status === 'atrasada' ? ' (atrasada)' : '') })); });
    return h('details', { class: 'ap-lote' }, [
      h('summary', { text: 'Já paguei várias? Marcar de uma vez' }),
      h('div', { class: 'ap-lote-f' }, [sel, h('button', { type: 'button', class: 'ap-btn pri', text: 'Marcar como pagas', on: { click: function () {
        var ate = +sel.value, antes = JSON.parse(JSON.stringify(estado.pag)), n = 0;
        r.lista.forEach(function (x) { if (x.num <= ate && x.status !== 'paga') { estado.pag[x.chave] = { d: x.vencIso, v: x.previsto, o: 'marcada em lote' }; n++; } });
        if (!n) return;
        avisoLote = { texto: n + (n === 1 ? ' parcela marcada como paga.' : ' parcelas marcadas como pagas.'), antes: antes }; salvar(); desenhar();
      } } })]),
      h('p', { class: 'ap-nota', text: 'Usa o valor fixo e a data do vencimento. Se o boleto veio com reajuste, corrija o valor no ✎ de cada parcela.' })
    ]);
  }
  // Muda os pagamentos e guarda o estado anterior, para o botão Desfazer da faixa verde.
  function comDesfazer(texto, mudar) {
    var antes = JSON.parse(JSON.stringify(estado.pag)); mudar();
    avisoLote = { texto: texto, antes: antes }; salvar(); desenhar();
  }
  function barraLista(r) {
    var chips = h('div', { class: 'ap-chips', role: 'group', 'aria-label': 'Filtrar parcelas' }, FILTROS.map(function (f) {
      var n = r.lista.filter(function (x) { return dentroDoFiltro(x, f[0]); }).length;
      return h('button', { type: 'button', class: 'ap-chip' + (filtro === f[0] ? ' on' : ''), 'aria-pressed': String(filtro === f[0]), on: { click: function () { filtro = f[0]; editando = null; desenhar(); } } }, [f[1], h('b', { text: String(n) })]);
    }));
    var ext = h('button', { type: 'button', class: 'ap-chip', title: 'Baixar o extrato das parcelas (.csv) para abrir no Excel ou Google Planilhas.', text: '⬇ Extrato', on: { click: function () { baixarArquivo('parcelas-apartamento.csv', 'text/csv;charset=utf-8', csvParcelas(r)); dizer('Extrato baixado (' + r.lista.length + ' parcelas).', 'ok'); } } });
    var cal = h('button', { type: 'button', class: 'ap-chip', title: 'Baixar um arquivo .ics com o vencimento de cada parcela em aberto (alarmes 3 dias antes, 1 dia antes e no dia) e as datas da obra. Abre no Google Agenda / calendário do celular.', text: '📅 Calendário', on: { click: function () { baixarIcs(r); } } });
    var caixa = h('div', {}, []);
    if (avisoLote) caixa.appendChild(h('div', { class: 'ap-aviso', role: 'status' }, [
      h('span', { text: avisoLote.texto }),
      h('button', { type: 'button', class: 'ap-btn', text: 'Desfazer', on: { click: function () { estado.pag = avisoLote.antes; avisoLote = null; salvar(); desenhar(); } } })
    ]));
    caixa.appendChild(h('div', { class: 'ap-barra-l' }, [chips, ext, cal]));
    var lote = blocoLote(r); if (lote) caixa.appendChild(lote);
    return caixa;
  }
  // Calendário (.ics): um evento de dia inteiro por parcela em aberto, com alarmes 3 dias antes, 1 dia antes e no dia do vencimento.
  function icsTexto(t) { return String(t).replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\n/g, '\\n'); }
  function icsDobrar(l) { var o = []; while (l.length > 73) { o.push(l.slice(0, 73)); l = ' ' + l.slice(73); } o.push(l); return o.join('\r\n'); }
  function baixarIcs(r) {
    var d0 = new Date(), carimbo = d0.getUTCFullYear() + z(d0.getUTCMonth() + 1) + z(d0.getUTCDate()) + 'T' + z(d0.getUTCHours()) + z(d0.getUTCMinutes()) + z(d0.getUTCSeconds()) + 'Z';
    var L = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Paulus//Apartamento//PT-BR', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH', 'X-WR-CALNAME:Parcelas do apartamento'], n = 0;
    r.lista.forEach(function (x) {
      if (x.status === 'paga') return; n++;
      var fim = new Date(x.venc.getTime()); fim.setDate(fim.getDate() + 1);
      L.push('BEGIN:VEVENT', 'UID:apto-' + x.chave + '@paulus', 'DTSTAMP:' + carimbo, 'DTSTART;VALUE=DATE:' + x.vencIso.replace(/-/g, ''), 'DTEND;VALUE=DATE:' + dataIso(fim).replace(/-/g, ''),
        'SUMMARY:' + icsTexto('Parcela ' + x.num + '/' + r.estado.n + ' do apartamento · ' + moeda(x.previsto)),
        'DESCRIPTION:' + icsTexto('Pegue o boleto no portal Obra Prima: ' + PORTAL_BOLETOS + ' . O valor do boleto pode vir reajustado (INCC/IGP-M).'), 'TRANSP:TRANSPARENT',
        'BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:Parcela do apartamento vence em 3 dias', 'TRIGGER:-P2DT15H', 'END:VALARM',
        'BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:Parcela do apartamento vence amanha', 'TRIGGER:-PT15H', 'END:VALARM',
        'BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:Parcela do apartamento vence hoje', 'TRIGGER:PT8H', 'END:VALARM', 'END:VEVENT');
    });
    [['obra', 'Término da obra previsto (entrega das chaves)', r.obra], ['limite', 'Fim da tolerância de ' + CONTRATO.tolerancia + ' dias da obra', r.limiteTolerancia]].forEach(function (m) {
      if (dias(hojeData(), m[2]) < 0) return;
      var fim2 = new Date(m[2].getTime()); fim2.setDate(fim2.getDate() + 1);
      L.push('BEGIN:VEVENT', 'UID:apto-' + m[0] + '@paulus', 'DTSTAMP:' + carimbo, 'DTSTART;VALUE=DATE:' + dataIso(m[2]).replace(/-/g, ''), 'DTEND;VALUE=DATE:' + dataIso(fim2).replace(/-/g, ''),
        'SUMMARY:' + icsTexto('Apartamento · ' + m[1]), 'DESCRIPTION:' + icsTexto('Data do contrato. Confira o saldo das chaves e a vistoria de recebimento.'), 'TRANSP:TRANSPARENT',
        'BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:Falta 1 mes', 'TRIGGER:-P30DT15H', 'END:VALARM', 'END:VEVENT');
    });
    L.push('END:VCALENDAR');
    if (!n) { dizer('Não há parcelas em aberto para pôr no calendário.', 'aviso'); return; }
    baixarArquivo('parcelas-apartamento.ics', 'text/calendar;charset=utf-8', L.map(icsDobrar).join('\r\n') + '\r\n');
    dizer('Calendário baixado (' + n + (n === 1 ? ' parcela' : ' parcelas') + '). Abra o arquivo para importar na sua agenda.', 'ok');
  }

  function editor(x) {
    var p = estado.pag[x.chave] || {};
    var data = h('input', { type: 'date', value: p.d || dataIso(hojeData()), 'aria-label': 'Data do pagamento' });
    var valor = h('input', { type: 'text', inputmode: 'decimal', value: String((p.v || x.previsto).toFixed(2)).replace('.', ','), 'aria-label': 'Valor pago em reais' });
    var obs = h('input', { type: 'text', maxlength: '300', value: p.o || '', placeholder: 'Observação (ex.: boleto com INCC, pago pelo app)', 'aria-label': 'Observação' });
    function ler() { var v = lerDec(valor.value); return { d: deIso(data.value) ? data.value : dataIso(hojeData()), v: v > 0 ? arred(Math.min(v, 1e9)) : x.previsto, o: obs.value.trim() }; }
    function enterSalva(e) { if (e.key === 'Enter') { e.preventDefault(); var b = e.target.closest('.ap-edit').querySelector('button.pri'); if (b) b.click(); } }
    [data, valor, obs].forEach(function (c) { c.addEventListener('keydown', enterSalva); });
    return h('div', { class: 'ap-edit' }, [
      h('label', {}, [h('span', { text: 'Pago em' }), data]), h('label', {}, [h('span', { text: 'Valor pago (R$)' }), valor]), h('label', { class: 'larga' }, [h('span', { text: 'Observação' }), obs]),
      h('div', { class: 'ap-edit-b' }, [
        h('button', { type: 'button', class: 'pri', text: x.status === 'paga' ? 'Salvar' : 'Marcar como paga', on: { click: function () { var novo = ler(); editando = null; comDesfazer('Parcela ' + x.num + (x.status === 'paga' ? ' atualizada.' : ' marcada como paga.'), function () { estado.pag[x.chave] = novo; }); } } }),
        h('a', { class: 'ap-edit-link', href: PORTAL_BOLETOS, target: '_blank', rel: 'noopener noreferrer', text: '🧾 Obra Prima' }),
        x.status === 'paga' ? h('button', { type: 'button', text: 'Desmarcar pagamento', on: { click: function () { editando = null; comDesfazer('Pagamento da parcela ' + x.num + ' desmarcado.', function () { delete estado.pag[x.chave]; }); } } }) : null,
        h('button', { type: 'button', text: 'Cancelar', on: { click: function () { editando = null; desenhar(); } } })
      ])
    ]);
  }

  function tabelaParcelas(r) {
    var corpo = h('div', { class: 'ap-lista', role: 'list' });
    var itens = filtrar(r);
    if (!itens.length) corpo.appendChild(h('p', { class: 'ap-nota', text: filtro === 'pagas' ? 'Nenhuma parcela marcada como paga ainda.' : filtro === 'atrasadas' ? 'Nenhuma parcela em atraso. 👍' : 'Nenhuma parcela a pagar.' }));
    var anoAtual = '';
    itens.forEach(function (x) {
      var ano = x.chave.slice(0, 4);
      if (ano !== anoAtual) {
        anoAtual = ano; var doAno = itens.filter(function (y) { return y.chave.slice(0, 4) === ano; });
        corpo.appendChild(h('div', { class: 'ap-ano', role: 'presentation' }, [h('b', { text: ano }), h('span', { text: doAno.length + (doAno.length === 1 ? ' parcela · ' : ' parcelas · ') + moeda(doAno.reduce(function (t, y) { return t + (y.status === 'paga' ? y.pago : y.previsto); }, 0)) })]));
      }
      var marcado = x.status === 'paga';
      var cx = h('input', { type: 'checkbox', class: 'ap-ck', checked: marcado, 'aria-label': 'Parcela ' + x.num + ' (' + br(x.venc) + ') paga', on: { change: function () {
        var marcar = cx.checked;
        comDesfazer('Parcela ' + x.num + (marcar ? ' marcada como paga.' : ' desmarcada.'), function () { if (marcar) estado.pag[x.chave] = { d: dataIso(hojeData()), v: x.previsto, o: '' }; else delete estado.pag[x.chave]; });
      } } });
      if (marcado) cx.setAttribute('checked', '');
      var info = h('div', { class: 'ap-l-info' }, [
        h('b', { text: x.num + 'ª · ' + br(x.venc) }),
        h('small', { text: mesAno(x.chave) + (marcado ? ' · paga em ' + (x.dataPago ? br(x.dataPago) : '—') : ' · ' + textoPrazo(x.falta)) + (x.obs ? ' · ' + x.obs : '') })
      ]);
      var valorTxt = h('div', { class: 'ap-l-val' }, [h('b', { text: moeda(marcado ? x.pago : x.previsto) }), marcado && Math.abs(x.pago - x.previsto) > 0.004 ? h('small', { text: (x.pago > x.previsto ? '+' : '−') + moeda(Math.abs(x.pago - x.previsto)) }) : (x.status === 'atrasada' ? h('small', { class: 'ap-devido', title: 'Valor nominal + multa de 2% + juros de 1% ao mês até hoje, sem a correção do índice. O boleto é o valor certo.', text: '≈ ' + moeda(x.devidoHoje) + ' hoje' }) : null)]);
      var li = h('div', { class: 'ap-l ' + x.status, role: 'listitem' }, [cx, info, h('span', { class: 'ap-tag', text: ROTULO[x.status] }), valorTxt,
        h('button', { type: 'button', class: 'ap-det', 'aria-expanded': String(editando === x.chave), 'aria-label': 'Detalhes da parcela ' + x.num, text: '✎', on: { click: function () { editando = editando === x.chave ? null : x.chave; desenhar(); } } })]);
      corpo.appendChild(li);
      if (editando === x.chave) corpo.appendChild(editor(x));
    });
    return corpo;
  }

  // Linha do tempo: assinatura, 1ª e última parcela, obra e tolerância, com o que já passou e quanto falta para o resto.
  function linhaDoTempo(r) {
    var achou = false, itens = r.marcos.map(function (m) {
      var prox = !achou && !m.passou; if (prox) achou = true;
      var rel = m.falta === 0 ? 'hoje' : m.passou ? 'há ' + (-m.falta) + (m.falta === -1 ? ' dia' : ' dias') : 'em ' + m.falta + (m.falta === 1 ? ' dia' : ' dias');
      return h('li', { class: m.passou ? 'feito' : (prox ? 'prox' : '') }, [h('i', { 'aria-hidden': 'true', text: m.passou ? '✓' : '' }), h('div', {}, [h('b', { text: m.rot }), h('small', { text: br(m.data) + ' · ' + rel + (m.id === 'limite' ? ' · só vale se o atraso for da vendedora' : '') })])]);
    });
    return h('section', { class: 'ap-bloco' }, [h('h3', { text: 'Linha do tempo' }), h('ol', { class: 'ap-tl' }, itens)]);
  }
  function abaContrato(r) {
    var C = CONTRATO, f = h('div', { class: 'ap-sec' });
    function bloco(titulo, linhas) { return h('section', { class: 'ap-bloco' }, [h('h3', { text: titulo })].concat(linhas)); }
    f.appendChild(linhaDoTempo(r));
    f.appendChild(bloco('Imóvel', [
      linha('Empresa', C.empresa), linha('Empreendimento', C.empreendimento), linha('Unidade', C.unidade), linha('Endereço', C.endereco), linha('Registro imobiliário', C.registro),
      linha('Composição', C.composicao), linha('Área privativa / total', C.areaPrivativa + ' / ' + C.areaTotal), linha('Fração ideal', C.fracaoIdeal), linha('Posição', C.posicao)
    ]));
    f.appendChild(bloco('Valores', [
      linha('Valor total do contrato', moeda(C.total)),
      linha('Entrada (sinal)', moeda(C.entrada)), linha('  · à CNR Incorporadora', moeda(C.entradaEmpresa)), linha('  · à Reginaldo Lima Imóveis (corretagem)', moeda(C.entradaImobiliaria)),
      linha('Autofinanciamento (' + C.autoPct + '%)', moeda(C.auto)), linha('Parcelas', r.estado.n + ' × ' + moeda(r.estado.valor) + ' = ' + moeda(r.totalPrevisto)),
      linha('Saldo na entrega das chaves (' + C.saldoPct + '%)', moeda(C.saldo)), h('p', { class: 'ap-nota', text: 'O saldo é pago direto à vendedora ou por financiamento bancário (FGTS, carta de crédito).' })
    ]));
    f.appendChild(bloco('Prazos', [
      linha('Assinatura do contrato', br(C.assinatura)), linha('1ª parcela / última parcela', br(r.lista[0].venc) + ' / ' + br(r.ultima.venc)),
      linha('Término da obra (previsto)', br(r.obra) + (r.diasObra > 0 ? ' · faltam ' + r.diasObra + ' dias' : ' · prazo passado')),
      linha('Limite com tolerância de ' + C.tolerancia + ' dias', br(r.limiteTolerancia) + (r.diasLimite > 0 ? ' · faltam ' + r.diasLimite + ' dias' : ' · prazo passado')),
      h('p', { class: 'ap-nota', text: 'Depois do limite, se o atraso for só da vendedora, ela paga multa de 2% sobre o valor pago + 1% ao mês; o comprador pode manter o contrato ou rescindir com restituição integral atualizada.' })
    ]));
    f.appendChild(bloco('Reajuste das parcelas', [
      h('p', { class: 'ap-nota', text: 'Até o habite-se: INCC-FGV. Depois do habite-se: IGP-M. Por isso o boleto pode vir diferente do valor fixo; registre o valor realmente pago em cada parcela (botão ✎). O comprador pode amortizar o INCC antecipadamente nas parcelas; a diferença é acertada no saldo devedor quando o índice real sair.' }),
      h('p', { class: 'ap-nota', text: 'Parcela paga antes do vencimento leva atualização pro rata die.' })
    ]));
    f.appendChild(bloco('Atraso e rescisão', [
      h('p', { class: 'ap-nota', text: 'Atraso: correção pro rata die + juros de 1% ao mês + multa de 2% sobre o valor atualizado.' }),
      h('p', { class: 'ap-nota', text: 'Direito de purgar a mora em até 90 dias do vencimento. Rescisão de pleno direito com 3 parcelas em atraso, ou 1 parcela com 60 dias, se não houver pagamento após notificação.' }),
      h('p', { class: 'ap-nota', text: 'Arras: 5% do valor pago (perde quem desistir). Na rescisão, restituição = valor pago − 5% de comercialização − 20% administrativas e tributárias (excluídos juros, multa, taxa de administração e arras), em parcela única em até 30 dias úteis.' }),
      h('p', { class: 'ap-nota', text: 'Resumo informativo feito a partir do contrato; em caso de dúvida vale o texto do contrato e o Quadro de Resumo. Não substitui orientação jurídica.' })
    ]));
    return f;
  }


  // ---------------------------------------------------------------- aba Condomínio (o prédio, a entrega e os contatos)
  function atalho(texto, href, cls) { return h('a', { class: 'ap-btn' + (cls ? ' ' + cls : ''), href: href, target: href.indexOf('tel:') === 0 ? null : '_blank', rel: 'noopener noreferrer', text: texto }); }
  // Checklist até as chaves: marcar é salvo na hora (sem redesenhar, para os grupos abertos não fecharem).
  function blocoChecklist() {
    var total = 0, feitos = 0, pct = h('b'), barraI = h('i'), texto = h('span');
    CHECKLIST.forEach(function (g) { total += g[2].length; });
    function atualizar() {
      feitos = Object.keys(estado.chk).length; var p = Math.round(feitos / total * 100);
      pct.textContent = feitos + ' de ' + total; texto.textContent = 'Concluídos'; barraI.style.width = p + '%';
      barra.setAttribute('aria-valuenow', String(p));
      CHECKLIST.forEach(function (g, i) { var n = g[2].filter(function (x) { return estado.chk[x[0]]; }).length; grupos[i].resumo.textContent = g[1] + ' · ' + n + '/' + g[2].length; });
    }
    var barra = h('div', { class: 'ap-barra dois', role: 'progressbar', 'aria-valuemin': '0', 'aria-valuemax': '100', 'aria-valuenow': '0', 'aria-label': 'Itens do checklist concluídos' }, [barraI]);
    var grupos = CHECKLIST.map(function (g, i) {
      var resumo = h('summary'), d = h('details', { class: 'ap-chk-g', open: i === 0 }, [resumo]);
      g[2].forEach(function (x) {
        var cx = h('input', { type: 'checkbox', checked: !!estado.chk[x[0]], 'aria-label': x[1], on: { change: function () { if (cx.checked) estado.chk[x[0]] = true; else delete estado.chk[x[0]]; salvar(); atualizar(); } } });
        if (estado.chk[x[0]]) cx.setAttribute('checked', '');
        d.appendChild(h('label', { class: 'ap-chk-i' }, [cx, h('span', { text: x[1] })]));
      });
      return { el: d, resumo: resumo };
    });
    var bloco = h('section', { class: 'ap-bloco' }, [h('h3', { text: 'Checklist até as chaves' }),
      h('div', { class: 'ap-prog' }, [h('div', { class: 'ap-prog-t' }, [texto, pct]), barra])
    ].concat(grupos.map(function (g) { return g.el; }), [h('p', { class: 'ap-nota', text: 'Lista de apoio feita a partir do memorial e de boas práticas; não substitui o termo de vistoria nem a orientação de um engenheiro ou advogado.' })]));
    atualizar();
    return bloco;
  }
  // Mapa das unidades, copiado da foto do "Mapa de Disponibilidade" da CNR enviada em 28/12/2026: "unidade x y largura altura [alfinete]",
  // em pixels da foto. Alfinete: v = vermelho (vendido), a = amarelo (já com comprador), ? = encoberto. A foto não tem legenda: o significado das cores foi informado pelo Paulo.
  var FOTO_MAPA = '28/12/2026';
  var UNIDADES = ('A101 550 134 46 48 v;A102 495 232 104 52 v;A103 704 236 68 49 v;A104 702 129 69 56 v;A201 596 128 69 56 v;A202 598 232 69 51 v;A203 772 236 102 49 v;A204 772 136 46 49 v;A301 494 184 104 48 v;A302 554 283 45 46 a;A303 705 286 68 54 v;A304 703 186 70 50 v;A401 598 184 68 49 a;A402 600 284 67 54 a;A403 772 286 46 47 a;A404 772 186 101 50 v;B101 116 71 46 48;B102 62 170 105 49 v;B103 272 170 68 49;B104 268 64 70 56;B201 162 64 68 56 v;B202 168 170 68 49 v;B203 340 170 104 49 v;B204 338 72 46 48 v;B301 60 120 104 49 v;B302 124 220 45 48 v;B303 275 220 68 54 v;B304 270 120 69 50 v;B401 164 120 68 49 v;B402 169 220 68 54 a;B403 343 220 45 48 a;B404 339 120 104 50 v;C101 92 603 45 43 v;C102 185 603 50 98;C103 176 432 48 68;C104 75 432 54 68;C201 82 536 53 66 v;C202 182 536 46 66;C203 173 329 50 104;C204 78 387 50 44;C301 138 603 48 98 v;C302 230 603 45 43;C303 224 432 51 68 a;C304 129 432 46 68 v;C401 135 536 47 66 v;C402 227 536 54 66;C403 222 387 47 45 a;C404 125 329 48 102 v;D101 365 891 43 45;D102 362 801 98 46;D103 186 799 76 45 v;D104 192 892 76 43;D201 300 891 64 50;D202 296 801 66 46;D203 98 799 88 45 v;D204 118 892 74 43;D301 364 848 98 43;D302 360 755 44 46;D303 185 750 75 49 a;D304 190 845 76 46 ?;D401 299 848 65 43 v;D402 296 751 65 50 a;D403 110 757 75 42 v;D404 101 845 88 46 v;E101 546 588 78 42 v;E102 466 572 79 47;E103 463 474 79 49;E104 621 473 78 42 v;E105 818 474 76 41;E106 971 483 76 43;E107 972 574 89 48;E108 818 590 74 41 v;E201 624 588 76 42 v;E202 372 572 93 47;E203 384 480 79 43;E204 543 473 78 42;E205 741 474 76 41;E206 895 481 76 45 v;E207 894 574 78 48;E208 741 590 77 41;E301 546 630 78 40;E302 389 621 78 42 a;E303 371 524 94 47 v;E304 543 515 78 41 v;E305 741 515 76 41;E306 895 526 76 47 v;E307 894 621 78 50 a;E308 741 630 77 40;E401 624 630 76 40;E402 466 620 79 49 v;E403 464 524 78 47 a;E404 621 515 78 41 v;E405 818 515 76 41 v;E406 971 526 89 47 v;E407 972 621 75 43 a;E408 818 630 74 40').split(';').map(function (t) {
    var p = t.split(' '), n = p[0];
    return { id: n, torre: n.charAt(0), andar: Number(n.charAt(1)), final: n.slice(2), x: Number(p[1]), y: Number(p[2]), w: Number(p[3]), h: Number(p[4]), pino: p[5] || '' };
  });
  var COR_FINAL = { '01': '#f4d63a', '02': '#3d76b5', '03': '#e89a55', '04': '#1f7077', '05': '#c9cfd2', '06': '#96727f', '07': '#c4567a', '08': '#9fba5c' };
  var NOME_PINO = { v: 'vendido', a: 'com comprador', '?': 'alfinete encoberto na foto', '': 'sem alfinete' };
  function descreverUnidade(u) { return u.id + ' · Torre ' + u.torre + ' · ' + u.andar + 'º andar · final ' + u.final + ' · ' + NOME_PINO[u.pino] + (u.id === 'A301' ? ' · é o seu' : ''); }
  function contarPinos(torre) {
    var c = { total: 0, v: 0, a: 0, sem: 0, oculto: 0 };
    UNIDADES.forEach(function (u) { if (torre && u.torre !== torre) return; c.total++; c[u.pino === 'v' ? 'v' : u.pino === 'a' ? 'a' : u.pino === '?' ? 'oculto' : 'sem']++; });
    return c;
  }
  function mapaUnidades() {
    var NS = 'http://www.w3.org/2000/svg';
    function e(tag, at, txt) { var n = document.createElementNS(NS, tag); Object.keys(at || {}).forEach(function (k) { n.setAttribute(k, at[k]); }); if (txt) n.textContent = txt; return n; }
    var meu = UNIDADES.filter(function (u) { return u.id === 'A301'; })[0];
    var info = h('p', { class: 'ap-mapa-info', role: 'status', text: descreverUnidade(meu) });
    var svg = e('svg', { viewBox: '55 55 1015 885', role: 'group', 'aria-label': 'Mapa das unidades das torres A a E. O A301 está destacado.', class: 'ap-mapa' });
    var marcado = null;
    UNIDADES.forEach(function (u) {
      var g = e('g', { class: 'ap-un' + (u.id === 'A301' ? ' eu' : ''), tabindex: '0', role: 'button', 'aria-label': descreverUnidade(u) });
      g.appendChild(e('rect', { x: u.x, y: u.y, width: u.w, height: u.h, fill: COR_FINAL[u.final] }));
      g.appendChild(e('text', { x: u.x + u.w / 2, y: u.y + u.h / 2 + 5, 'text-anchor': 'middle', class: /^(02|04|06|07)$/.test(u.final) ? 'claro' : '' }, u.id));
      if (u.pino === 'v' || u.pino === 'a') g.appendChild(e('circle', { cx: u.x + u.w - 7, cy: u.y + 7, r: 5.5, class: 'ap-pino ' + u.pino }));
      function escolher() { if (marcado) marcado.classList.remove('sel'); marcado = g; g.classList.add('sel'); info.textContent = descreverUnidade(u); }
      g.addEventListener('click', escolher);
      g.addEventListener('keydown', function (ev) { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); escolher(); } });
      svg.appendChild(g);
    });
    // contorno do A301 por cima dos vizinhos, e os nomes das torres
    svg.appendChild(e('rect', { x: meu.x, y: meu.y, width: meu.w, height: meu.h, class: 'ap-meu' }));
    [['A', 690, 368], ['B', 253, 302], ['C', 180, 520], ['D', 245, 735], ['E', 722, 573]].forEach(function (t) { svg.appendChild(e('text', { x: t[1], y: t[2], 'text-anchor': 'middle', class: 'ap-torre-n' }, 'TORRE ' + t[0])); });
    // norte como na bússola da foto: aponta para a esquerda, um pouco para baixo (o nascente fica para cima)
    svg.appendChild(e('path', { d: 'M930 196 L996 162 L980 184 L1000 208 Z', class: 'ap-norte' }));
    svg.appendChild(e('text', { x: 1022, y: 188, 'text-anchor': 'middle', class: 'ap-torre-n' }, 'N'));
    var c = contarPinos(), a = contarPinos('A');
    return h('div', {}, [
      h('div', { class: 'ap-mapa-w', tabindex: '0', 'aria-label': 'Mapa das unidades (role para os lados)' }, [svg]),
      info,
      h('p', { class: 'ap-nota', text: 'Foto de ' + FOTO_MAPA + ', ' + c.total + ' unidades: ' + c.v + ' vendidas (alfinete vermelho), ' + c.a + ' já com comprador (amarelo), ' + c.sem + ' sem alfinete e ' + c.oculto + ' encoberta. Na Torre A, ' + a.v + ' vendidas e ' + a.a + ' com comprador, de ' + a.total + '. A cor do bloco indica o final do apartamento. Toque num bloco para ver andar e final.' }),
      h('p', { class: 'ap-nota', text: 'Pela bússola do mapa, o A301 fica no lado nascente (leste) da Torre A, o que combina com a posição "nascente" do contrato. Desenho sem escala.' })
    ]);
  }
  // Pesquisa na internet de 28/12/2026. É um retrato daquele dia: não se atualiza sozinho.
  function blocoPesquisa() {
    function sub(t) { return h('h4', { text: t }); }
    function nota(t) { return h('p', { class: 'ap-nota', text: t }); }
    var torres = ['A', 'B', 'C', 'D', 'E'].map(function (t) {
      var c = contarPinos(t);
      return linha('Torre ' + t + ' · ' + c.total + ' unidades', (c.v + c.a) + ' vendidas ou com comprador · ' + c.sem + ' sem alfinete' + (c.oculto ? ' · ' + c.oculto + ' encoberta' : ''));
    });
    return h('section', { class: 'ap-bloco' }, [h('h3', { text: 'O que se sabe do empreendimento' }),
      nota('Reunido em 28/12/2026 do memorial, do mapa da CNR, do anúncio e de buscas na internet.'),
      sub('Projeto'),
      linha('Tamanho', '5 torres de 4 pavimentos · 96 apartamentos · 11.728,63 m²'),
      linha('Plantas', '62,05 m² e 64,25 m² (suíte + 1 quarto) · 73,99 m² (suíte + 2 quartos)'),
      linha('Preço anunciado', 'a partir de R$ 408 mil (anúncio)'),
      linha('Água quente', 'não haverá'),
      sub('Incorporadora'),
      linha('Empresa', 'CNR Incorporadora Ltda'), linha('CNPJ', '43.542.338/0001-88'),
      linha('Cadastro', 'ativa desde 16/09/2021 · capital social R$ 300 mil · Av. Presidente Castelo Branco, 1240'),
      nota('Cadastro visto em site agregador: confirme na Receita Federal.'),
      sub('Vendas por torre')
    ].concat(torres, [
      sub('Justiça'),
      nota('Corregedoria do TJRR (novembro de 2025): decisão favorável à CNR sobre a cobrança do cartório para registrar uma incorporação. Não é queixa de comprador, e o trecho lido não confirma que seja este empreendimento.'),
      sub('Não encontrado nas buscas'),
      nota('Reclamações de compradores, notícias da obra, alvará, habite-se e percentual oficial. Não achar não garante que não exista.'),
      sub('A conferir'),
      nota('Certidão da matrícula 43.749 no 1º Registro de Imóveis, para ver se há patrimônio de afetação.'),
      nota('Alvará de construção e cronograma com o percentual de cada torre, pedidos por escrito à CNR.'),
      h('div', { class: 'ap-links' }, [
        atalho('Cadastro da CNR', 'https://www.econodata.com.br/consulta-empresa/43542338000188-cnr-incorporadora-ltda'),
        atalho('Diário do TJRR', 'https://diario.tjrr.jus.br/dpj/dpj-20251110.pdf')
      ])
    ]));
  }
  function abaCondominio(r) {
    var C = CONTRATO, hoje = hojeData(), t0 = deIso(C.assinatura), total = Math.max(1, dias(t0, r.obra)), passou = Math.min(total, Math.max(0, dias(t0, new Date(hoje.getFullYear(), hoje.getMonth(), hoje.getDate()))));
    var pct = Math.round(passou / total * 100), mesesF = Math.max(0, Math.round(r.diasObra / 30.4375));
    var prazo = r.diasObra > 0 ? 'faltam ' + r.diasObra + ' dias (cerca de ' + mesesF + (mesesF === 1 ? ' mês' : ' meses') + ')' : (r.diasLimite > 0 ? 'prazo previsto passou; vale a tolerância de ' + C.tolerancia + ' dias até ' + br(r.limiteTolerancia) : 'prazo e tolerância já passaram');
    var barra = h('div', { class: 'ap-barra dois', role: 'progressbar', 'aria-valuemin': '0', 'aria-valuemax': '100', 'aria-valuenow': String(pct), 'aria-label': 'Tempo decorrido até a entrega prevista' }, [h('i', { style: 'width:' + pct + '%' })]);
    var mapa = 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(C.endereco + ' ' + C.empreendimento);
    return h('div', { class: 'ap-sec' }, [
      h('section', { class: 'ap-bloco' }, [h('h3', { text: 'Entrega das chaves' }),
        h('div', { class: 'ap-hero ' + (r.diasObra > 0 ? 'ok' : 'aviso') }, [
          h('small', { text: 'Término da obra previsto' }), h('b', { text: br(r.obra) }), h('span', { class: 'ap-hero-s', text: prazo })
        ]),
        h('div', { class: 'ap-prog' }, [h('div', { class: 'ap-prog-t' }, [h('span', { text: 'Tempo decorrido (assinatura ' + br(C.assinatura) + ' até a entrega)' }), h('b', { text: pct + '%' })]), barra]),
        linha('Limite com a tolerância de ' + C.tolerancia + ' dias', br(r.limiteTolerancia)),
        h('p', { class: 'ap-nota', text: 'Datas do seu contrato. O site do empreendimento descreve apartamentos “prontos para morar”, mas para o seu apartamento vale o prazo de obra do contrato.' })
      ]),
      blocoChecklist(),
      h('section', { class: 'ap-bloco' }, [h('h3', { text: 'Seu apartamento' }),
        linha('Empreendimento', C.empreendimento), linha('Unidade', C.unidade), linha('Planta', C.tipo), linha('Torre e andar', 'Torre ' + C.torre + ' · ' + C.andar + 'º andar · final ' + C.final), linha('Posição', C.posicao), linha('Área privativa', C.areaPrivativa), linha('Área real total', C.areaTotal),
        linha('Endereço', C.endereco),
        h('div', { class: 'ap-links' }, [atalho('📍 Ver no mapa', mapa), h('button', { type: 'button', class: 'ap-btn', text: '🧭 Ver a planta em 3D', on: { click: function () { irPara('3d'); } } })]),
        h('p', { class: 'ap-nota', text: 'Área real total é a privativa mais a parte das áreas comuns que cabe à unidade (118,60 m² no folder do Tipo 1).' })
      ]),
      h('section', { class: 'ap-bloco' }, [h('h3', { text: 'Onde fica o A301' }), mapaUnidades()]),
      blocoPesquisa(),
      h('section', { class: 'ap-bloco' }, [h('h3', { text: 'Diferenciais do condomínio' }),
        h('div', { class: 'ap-dif' }, SITE.diferenciais.map(function (d) { return h('div', {}, [h('i', { 'aria-hidden': 'true', text: d[0] }), h('p', {}, [h('b', { text: d[1] }), h('span', { text: d[2] })])]); })),
        h('p', { class: 'ap-nota', text: 'Segundo o site do empreendimento (consultado em ' + SITE.consulta + '). Confira no memorial e no contrato o que está incluído na sua unidade.' })
      ]),
      h('section', { class: 'ap-bloco' }, [h('h3', { text: 'Contatos e links' }),
        h('div', { class: 'ap-links' }, [
          atalho('🧾 Obra Prima (boletos)', PORTAL_BOLETOS, 'pri'),
          atalho('💬 WhatsApp ' + SITE.zapTxt, SITE.zap),
          atalho('📞 ' + SITE.foneTxt, SITE.fone),
          atalho('🌐 Site do empreendimento', SITE.url),
          atalho('🕶️ Tour virtual', SITE.tour),
          atalho('▶ Vídeo do empreendimento', SITE.video)
        ]),
        h('p', { class: 'ap-nota', text: 'Os dois números do site são do plantão de vendas. Para boleto, segunda via e dúvidas do contrato, use o portal Obra Prima ou o contato que consta no seu contrato.' }),
        h('p', { class: 'ap-nota', text: 'O menu “Acesso do Cliente” do site aponta para o portal da MR Urbanizadora (' + SITE.cliente.replace('https://', '') + '). Seus boletos saem do Obra Prima; use esse outro só se a construtora indicar.' })
      ])
    ]);
  }

  // ---------------------------------------------------------------- aba Orçamento (base de cálculo + gráficos)
  var COR = { entrada: '#6ee7a8', pagas: '#38bdf8', abertas: '#ffb347', saldo: '#a78bfa', reaj: '#ff6b5e', juros: '#f472b6', extras: '#94a3b8' };
  function pc(v) { return (Math.round(v * 10) / 10).toString().replace('.', ',') + '%'; }
  function fmtNum(v, casas) { return v ? (casas ? (+v).toFixed(casas) : String(v)).replace('.', ',') : ''; }
  // Lê número digitado em qualquer estilo: 1993,70 · 1.993,70 · 1993.70 · 1,993.70 · 1.993 (= mil novecentos e noventa e três) · 38.5 · 'R$ 2.500,00' · '12%'. Devolve NaN se não for número.
  function lerDec(t) {
    t = String(t == null ? '' : t).replace(/\s|R\$|%/g, '');
    if (!/^\d[\d.,]*$/.test(t)) return NaN;
    var c = t.lastIndexOf(','), p = t.lastIndexOf('.'), nc = (t.match(/,/g) || []).length, np = (t.match(/\./g) || []).length;
    if (c >= 0 && p >= 0) t = c > p ? t.replace(/\./g, '').replace(',', '.') : t.replace(/,/g, '');
    else if (c >= 0) t = nc > 1 ? t.replace(/,/g, '') : t.replace(',', '.');
    else if (p >= 0 && (np > 1 || /^\d{1,3}\.\d{3}$/.test(t))) t = t.replace(/\./g, '');
    var v = parseFloat(t); return isFinite(v) ? v : NaN;
  }
  function lerNum(t) { var v = lerDec(t); return v > 0 ? v : 0; }
  var NS = 'http://www.w3.org/2000/svg';
  function sv(tag, at) { var el = document.createElementNS(NS, tag); Object.keys(at || {}).forEach(function (k) { el.setAttribute(k, at[k]); }); return el; }
  function legenda(itens, total) {
    var c = h('div', { class: 'ap-leg' });
    itens.forEach(function (x) { if (!(x.v > 0)) return; c.appendChild(h('div', {}, [h('i', { style: 'background:' + x.cor }), h('span', { text: x.rot }), h('b', { text: moeda(x.v) + (total ? ' · ' + pc(x.v / total * 100) : '') })])); });
    return c;
  }
  function barraEmpilhada(itens) {
    var tot = itens.reduce(function (s, x) { return s + Math.max(0, x.v); }, 0) || 1, b = h('div', { class: 'ap-emp', role: 'img', 'aria-label': 'Composição: ' + itens.filter(function (x) { return x.v > 0; }).map(function (x) { return x.rot + ' ' + moeda(x.v); }).join('; ') });
    itens.forEach(function (x) { if (x.v > 0) b.appendChild(h('span', { style: 'width:' + (x.v / tot * 100) + '%;background:' + x.cor, title: x.rot + ': ' + moeda(x.v) })); });
    return b;
  }
  function rosca(itens, centro, sub) {
    var tot = itens.reduce(function (s, x) { return s + Math.max(0, x.v); }, 0) || 1, svg = sv('svg', { viewBox: '0 0 42 42', 'aria-hidden': 'true' }), acum = 0;
    svg.appendChild(sv('circle', { cx: 21, cy: 21, r: 15.9155, fill: 'none', stroke: 'rgba(127,183,196,.2)', 'stroke-width': 6 }));
    itens.forEach(function (x) {
      if (!(x.v > 0)) return; var p = x.v / tot * 100;
      svg.appendChild(sv('circle', { cx: 21, cy: 21, r: 15.9155, fill: 'none', stroke: x.cor, 'stroke-width': 6, 'stroke-dasharray': p + ' ' + (100 - p), 'stroke-dashoffset': 25 - acum }));
      acum += p;
    });
    return h('div', { class: 'ap-rosca', role: 'img', 'aria-label': centro + ' ' + sub }, [svg, h('div', { class: 'ctr' }, [h('b', { text: centro }), h('small', { text: sub })])]);
  }
  function colunasParcelas(r) {
    var vals = r.lista.map(function (x) { return x.status === 'paga' ? x.pago : x.previsto; }), max = Math.max.apply(null, vals) || 1;
    var cols = h('div', { class: 'ap-cols', role: 'img', 'aria-label': 'Parcelas mês a mês: ' + r.pagas + ' pagas, ' + r.atrasadas + ' em atraso, ' + (r.abertas - r.atrasadas) + ' a vencer' }), eixo = h('div', { class: 'ap-eixo', 'aria-hidden': 'true' });
    r.lista.forEach(function (x, k) {
      cols.appendChild(h('div', { class: 'ap-col ' + x.status, title: x.num + 'ª · ' + br(x.venc) + ' · ' + moeda(vals[k]) + ' · ' + ROTULO[x.status] }, [h('i', { style: 'height:' + Math.max(6, vals[k] / max * 100) + '%' })]));
      eixo.appendChild(h('span', { text: k % 3 === 0 ? mesAno(x.chave).replace('/20', '/') : '' }));
    });
    var leg = h('div', { class: 'ap-leg linha' }, [['Paga', '#6ee7a8'], ['A vencer', '#38bdf8'], ['Em atraso', '#ff6b5e']].map(function (a) { return h('div', {}, [h('i', { style: 'background:' + a[1] }), h('span', { text: a[0] })]); }));
    return h('div', {}, [cols, eixo, leg]);
  }
  function linhaCaminho(O) {
    var r = O.r, C = CONTRATO, t0 = deIso(C.assinatura), t1 = deIso(C.obraPrevista), span = Math.max(1, dias(t0, t1)), acum = C.entrada, pts = [{ d: t0, y: C.entrada, real: true }];
    r.lista.forEach(function (x) { acum += x.status === 'paga' ? x.pago : x.previsto; pts.push({ d: x.venc, y: acum, real: x.status === 'paga' }); });
    var fim = acum + O.saldoCorrigido; pts.push({ d: t1, y: fim, real: false });
    var W = 600, H = 200, ymax = fim || 1;
    function X(d) { return Math.max(0, Math.min(1, dias(t0, d) / span)) * W; }
    function Y(v) { return H - v / ymax * (H - 6) - 3; }
    var svg = sv('svg', { viewBox: '0 0 ' + W + ' ' + H, preserveAspectRatio: 'none', role: 'img', 'aria-label': 'Valor acumulado pago ao longo do tempo, até ' + moeda(fim) + ' na entrega das chaves' });
    [0.25, 0.5, 0.75, 1].forEach(function (g) { svg.appendChild(sv('line', { x1: 0, x2: W, y1: Y(ymax * g), y2: Y(ymax * g), stroke: 'rgba(127,183,196,.25)', 'stroke-width': 1, 'vector-effect': 'non-scaling-stroke' })); });
    var ultimoReal = 0; pts.forEach(function (q, k) { if (q.real) ultimoReal = k; });
    var real = pts.slice(0, ultimoReal + 1), futuro = pts.slice(ultimoReal);
    function pontos(a) { return a.map(function (q) { return X(q.d).toFixed(1) + ',' + Y(q.y).toFixed(1); }).join(' '); }
    svg.appendChild(sv('polygon', { points: X(real[0].d) + ',' + H + ' ' + pontos(real) + ' ' + X(real[real.length - 1].d) + ',' + H, fill: 'rgba(110,231,168,.18)', stroke: 'none' }));
    svg.appendChild(sv('polyline', { points: pontos(futuro), fill: 'none', stroke: '#ffb347', 'stroke-width': 2.5, 'stroke-dasharray': '7 5', 'vector-effect': 'non-scaling-stroke', 'stroke-linejoin': 'round' }));
    svg.appendChild(sv('polyline', { points: pontos(real), fill: 'none', stroke: '#6ee7a8', 'stroke-width': 3, 'vector-effect': 'non-scaling-stroke', 'stroke-linejoin': 'round' }));
    var hj = hojeData(), xh = X(hj);
    if (dias(t0, hj) > 0 && dias(hj, t1) > 0) svg.appendChild(sv('line', { x1: xh, x2: xh, y1: 0, y2: H, stroke: '#37e6ff', 'stroke-width': 1.5, 'stroke-dasharray': '3 4', 'vector-effect': 'non-scaling-stroke' }));
    var yl = h('div', { class: 'ap-yl', 'aria-hidden': 'true' }, [1, 0.75, 0.5, 0.25, 0].map(function (g) { return h('span', { text: g ? 'R$ ' + Math.round(ymax * g / 1000) + ' mil' : '0' }); }));
    var xl = h('div', { class: 'ap-xl', 'aria-hidden': 'true' }, [h('span', { text: br(C.assinatura) + ' · entrada' }), h('span', { text: br(C.obraPrevista) + ' · chaves' })]);
    if (dias(t0, hj) > 0 && dias(hj, t1) > 0) xl.appendChild(h('span', { class: 'hj', style: 'left:' + Math.max(18, Math.min(82, xh / W * 100)) + '%', text: 'hoje' }));
    return h('div', { class: 'ap-linha' }, [yl, svg, xl]);
  }

  // gráfico de linhas simples (SVG sem texto; rótulos em HTML). series: [{ y: [...], cor, tracejado }]
  function linhasSimples(series, ymax, xEsq, xDir, desc) {
    var W = 600, H = 200, svg = sv('svg', { viewBox: '0 0 ' + W + ' ' + H, preserveAspectRatio: 'none', role: 'img', 'aria-label': desc });
    function Y(v) { return (H - Math.min(1, Math.max(0, v / ymax)) * (H - 6) - 3).toFixed(1); }
    [0.25, 0.5, 0.75, 1].forEach(function (g) { svg.appendChild(sv('line', { x1: 0, x2: W, y1: Y(ymax * g), y2: Y(ymax * g), stroke: 'rgba(127,183,196,.25)', 'stroke-width': 1, 'vector-effect': 'non-scaling-stroke' })); });
    series.forEach(function (sr) {
      var n = sr.y.length, pts = sr.y.map(function (v, k) { return (n > 1 ? k / (n - 1) * W : 0).toFixed(1) + ',' + Y(v); }).join(' ');
      var at = { points: pts, fill: 'none', stroke: sr.cor, 'stroke-width': 2.5, 'vector-effect': 'non-scaling-stroke', 'stroke-linejoin': 'round' };
      if (sr.tracejado) at['stroke-dasharray'] = '7 5';
      svg.appendChild(sv('polyline', at));
    });
    var yl = h('div', { class: 'ap-yl', 'aria-hidden': 'true' }, [1, 0.75, 0.5, 0.25, 0].map(function (g) { return h('span', { text: g ? 'R$ ' + Math.round(ymax * g / 1000) + ' mil' : '0' }); }));
    var xl = h('div', { class: 'ap-xl', 'aria-hidden': 'true' }, [h('span', { text: xEsq }), h('span', { text: xDir })]);
    var leg = h('div', { class: 'ap-leg linha', style: 'grid-column:2' }, series.map(function (sr) { return h('div', {}, [h('i', { style: 'background:' + sr.cor }), h('span', { text: sr.rot })]); }));
    return h('div', { class: 'ap-linha' }, [yl, svg, xl, leg]);
  }

  function leitura(O) {
    var r = O.r, o = estado.orc, P = O.poup, b = h('section', { class: 'ap-bloco ap-leitura' }, [h('h3', { text: 'Em resumo' })]);
    function p(t, cls) { b.appendChild(h('p', { class: cls || '', text: t })); }
    if (r.atrasadas) p('Atenção: ' + r.atrasadas + (r.atrasadas === 1 ? ' parcela está em atraso' : ' parcelas estão em atraso') + ' (' + moeda(r.atrasoNominal) + ' sem os encargos).', 'erro');
    p('Você já pagou ' + moeda(O.pago) + ', ' + pc(O.pctPago) + ' do valor do apartamento (entrada de ' + moeda(O.pagoEntrada) + ' mais ' + r.pagas + (r.pagas === 1 ? ' parcela' : ' parcelas') + ').');
    p(r.abertas ? 'Faltam ' + r.abertas + (r.abertas === 1 ? ' parcela' : ' parcelas') + ' de ' + moeda(r.estado.valor) + ', até ' + mesAno(r.ultima.chave) + ', e depois o saldo de ' + moeda(O.saldoCorrigido) + ' na entrega das chaves, prevista para ' + br(CONTRATO.obraPrevista) + '.' : 'As parcelas acabaram. Resta o saldo de ' + moeda(O.saldoCorrigido) + ' na entrega das chaves, prevista para ' + br(CONTRATO.obraPrevista) + '.');
    if (o.guardado > 0 || o.poupanca > 0) p(P.cobertura >= 100 ? 'Com o que você guarda, o saldo fica todo coberto até as chaves (sobram ' + moeda(-P.gap) + ').' : 'Com o que você guarda, junta ' + moeda(P.fv) + ' até as chaves: cobre ' + pc(P.cobertura) + ' do saldo e faltam ' + moeda(P.gap) + '.');
    else p('Para ter o saldo todo em dinheiro até as chaves, você precisaria guardar cerca de ' + moeda(P.necessario) + ' por mês.');
    if (o.fin.ativo && O.financiado > 0) p('Se financiar ' + moeda(O.financiado) + ' em ' + o.fin.prazo + ' meses, a primeira parcela seria de ' + moeda(O.fin.parcela1) + (o.renda > 0 ? ', ' + pc(O.comprometimento) + ' da sua renda' : '') + ', com ' + moeda(O.fin.juros) + ' de juros no total.');
    return b;
  }

  function blocoPoupanca(O) {
    var o = estado.orc, P = O.poup, b = h('section', { class: 'ap-bloco' }, [h('h3', { text: 'Plano para juntar o saldo até as chaves' })]);
    if (!(o.guardado > 0 || o.poupanca > 0)) {
      b.appendChild(h('p', { class: 'ap-nota', text: 'Informe nas premissas quanto você já guardou e quanto consegue guardar por mês. Eu mostro se dá para chegar às chaves com o saldo de ' + moeda(O.saldoCorrigido) + '.' }));
      b.appendChild(h('div', { class: 'ap-kv' }, [h('span', { text: 'Para juntar tudo em ' + O.mesesObra + ' meses' }), h('b', { text: moeda(P.necessario) + ' por mês' })]));
      return b;
    }
    var sobra = P.fv - P.meta;
    b.appendChild(h('div', { class: 'ap-resumo' }, [
      cartao('Você junta até as chaves', moeda(P.fv), (o.rend ? 'com ' + pc(o.rend) + ' ao ano de rendimento · ' : '') + O.mesesObra + ' meses'),
      cartao('Cobre do saldo', pc(Math.min(100, P.cobertura)), 'meta: ' + moeda(P.meta), P.cobertura >= 100 ? 'ok' : (P.cobertura >= 50 ? 'aviso' : 'erro')),
      cartao(sobra >= 0 ? 'Sobra' : 'Falta', moeda(Math.abs(sobra)), sobra >= 0 ? 'o saldo todo fica coberto, sem financiar' : 'teria de vir de financiamento, FGTS ou mais poupança', sobra >= 0 ? 'ok' : 'aviso'),
      cartao('Para cobrir tudo', moeda(P.necessario) + ' por mês', 'guardando isso por ' + O.mesesObra + ' meses')]));
    b.appendChild(linhasSimples([{ y: P.serie, cor: COR.entrada, rot: 'Quanto você junta' }, { y: P.serie.map(function () { return P.meta; }), cor: COR.saldo, tracejado: true, rot: 'Saldo a pagar nas chaves' }], Math.max(P.meta, P.fv) || 1, 'hoje', br(CONTRATO.obraPrevista) + ' · chaves', 'Poupança acumulada até as chaves em comparação com o saldo a pagar'));
    b.appendChild(h('div', { class: 'ap-edit-b' }, [h('button', { type: 'button', text: 'Usar ' + moeda(P.fv) + ' como recursos próprios na entrega', on: { click: function () { estado.orc = normalizarOrc({ incc: estado.orc.incc, proprios: P.fv, renda: estado.orc.renda, guardado: estado.orc.guardado, poupanca: estado.orc.poupanca, rend: estado.orc.rend, extra: estado.orc.extra, fin: estado.orc.fin, extras: estado.orc.extras }); salvar(); desenhar(); } } })]));
    b.appendChild(h('p', { class: 'ap-nota', text: 'O botão troca o valor de "recursos próprios / FGTS" nas premissas por este total. Rendimento informado é estimativa; não considera imposto.' }));
    return b;
  }

  function blocoPrazos(O) {
    var o = estado.orc, c = h('div', {});
    if (!(O.financiado > 0)) return c;
    var prazos = [120, 180, 240, 300, 360, 420]; if (prazos.indexOf(o.fin.prazo) < 0) { prazos.push(o.fin.prazo); prazos.sort(function (a, b) { return a - b; }); }
    var cab = ['Prazo', '1ª parcela', 'Juros totais'].concat(o.renda > 0 ? ['% da renda'] : []);
    var linhas = prazos.map(function (n) {
      var f = financiar(O.financiado, o.fin.taxa, n, o.fin.sistema);
      return h('tr', { class: n === o.fin.prazo ? 'atual' : '' }, [h('td', { text: n + ' meses (' + (n / 12).toString().replace('.', ',') + ' anos)' }), h('td', { text: moeda(f.parcela1) }), h('td', { text: moeda(f.juros) })].concat(o.renda > 0 ? [h('td', { text: pc(f.parcela1 / o.renda * 100) })] : []));
    });
    c.appendChild(h('h3', { text: 'Comparando prazos (' + (o.fin.sistema === 'sac' ? 'SAC' : 'Price') + ')' }));
    c.appendChild(h('div', { class: 'ap-rolar' }, [h('table', { class: 'ap-tab' }, [h('thead', {}, [h('tr', {}, cab.map(function (t) { return h('th', { text: t }); }))]), h('tbody', {}, linhas)])]));
    c.appendChild(h('p', { class: 'ap-nota', text: 'Prazo maior baixa a parcela, mas os juros crescem muito. A linha destacada é o prazo das premissas.' }));
    var n = o.fin.prazo, passo = Math.max(1, Math.round(n / 60)), ks = [], k;
    for (k = 0; k < n; k += passo) ks.push(k); ks.push(n);
    c.appendChild(h('h3', { text: 'Quanto você ainda deve ao longo do tempo' }));
    c.appendChild(linhasSimples([
      { y: ks.map(function (q) { return saldoDevedor(O.financiado, o.fin.taxa, n, 'sac', q); }), cor: COR.pagas, rot: 'SAC' },
      { y: ks.map(function (q) { return saldoDevedor(O.financiado, o.fin.taxa, n, 'price', q); }), cor: COR.juros, rot: 'Price' }], O.financiado, 'chaves', 'fim do prazo (' + n + ' meses)', 'Saldo devedor do financiamento ao longo do prazo, em SAC e em Price'));
    c.appendChild(h('p', { class: 'ap-nota', text: 'No Price a dívida cai devagar no começo (a parcela paga mais juros); no SAC cai em linha reta.' }));
    return c;
  }

  var SIS = { sac: 'SAC', price: 'Price' };
  function blocoPlanos() {
    var P = planosSaldo(estado, hojeData()), cap = capacidadeFinanciar(estado, hojeData()), o = estado.orc, usaRenda = o.renda > 0;
    var b = h('section', { class: 'ap-bloco' }, [h('h3', { text: 'Planos para pagar o saldo nas chaves' }),
      h('p', { class: 'ap-nota', text: 'O saldo estimado na entrega é de ' + moeda(P.saldo) + '. Aqui os caminhos possíveis lado a lado, com juros de ' + pc(P.taxa) + ' ao ano e prazo de ' + P.prazo + ' meses (mude nas premissas). O contrato prevê pagar direto à vendedora ou financiar no banco, com FGTS e carta de crédito.' })]);
    var cab = ['Plano', 'Paga nas chaves', 'Financia', '1ª parcela', 'Juros totais', 'Custo do saldo'].concat(usaRenda ? ['% da renda'] : ['Renda mínima*']).concat(['']);
    var linhas = P.lista.map(function (x) {
      var tags = [x.menorCusto ? 'menor custo' : '', x.menorParcela ? 'menor parcela' : ''].filter(Boolean).join(' · ');
      var ruim = usaRenda && x.pctRenda > 30;
      return h('tr', {}, [
        h('td', {}, [h('b', { text: x.nome }), x.financiado > 0 ? h('small', { class: 'ap-sub', text: x.prazo + ' meses · ' + SIS[x.sistema] }) : null, tags ? h('small', { class: 'ap-tagp', text: tags }) : null]),
        h('td', { text: moeda(x.aporte) }), h('td', { text: x.financiado > 0 ? moeda(x.financiado) : '—' }),
        h('td', { text: x.financiado > 0 ? moeda(x.parcela1) + (x.sistema === 'sac' ? ' (cai até ' + moeda(x.parcelaN) + ')' : '') : '—' }),
        h('td', { text: x.financiado > 0 ? moeda(x.juros) : '—' }), h('td', { text: moeda(x.custo) }),
        h('td', { class: ruim ? 'ap-ruim' : '', text: x.financiado > 0 ? (usaRenda ? pc(x.pctRenda) : moeda(x.rendaMinima)) : '—' }),
        h('td', {}, [h('button', { type: 'button', class: 'ap-det', title: 'Usar este plano nas premissas', 'aria-label': 'Usar o plano: ' + x.nome, text: '↳', on: { click: function () {
          estado.orc = normalizarOrc({ incc: o.incc, proprios: x.aporte, renda: o.renda, guardado: o.guardado, poupanca: o.poupanca, rend: o.rend, extra: o.extra, extras: o.extras,
            fin: { ativo: x.financiado > 0, prazo: x.prazo || o.fin.prazo, taxa: o.fin.taxa, sistema: x.sistema || o.fin.sistema } });
          salvar(); desenhar();
        } } })])
      ]);
    });
    b.appendChild(h('div', { class: 'ap-rolar' }, [h('table', { class: 'ap-tab ap-planos' }, [h('thead', {}, [h('tr', {}, cab.map(function (t) { return h('th', { text: t }); }))]), h('tbody', {}, linhas)])]));
    b.appendChild(h('p', { class: 'ap-nota', text: 'O botão ↳ leva o plano para as premissas (recursos próprios, prazo e sistema) e atualiza o resto da aba.' + (usaRenda ? ' Em vermelho: parcela acima de 30% da renda.' : ' *Renda mínima: a renda que deixaria a 1ª parcela em 30%; informe sua renda nas premissas para ver o percentual.') + ' Seguros, tarifas e reajuste do banco não entram: peça a simulação oficial.' }));
    if (cap) {
      b.appendChild(h('h3', { text: 'Quanto a sua renda permite financiar' }));
      b.appendChild(h('div', { class: 'ap-resumo' }, [
        cartao('Parcela máxima (30% da renda)', moeda(cap.pmax), 'renda de ' + moeda(o.renda)),
        cartao('Financia até (SAC)', moeda(cap.maxSac), cap.faltaSac > 0 ? 'faltam ' + moeda(cap.faltaSac) + ' de entrada própria' : 'cobre o saldo todo', cap.faltaSac > 0 ? 'aviso' : 'ok'),
        cartao('Financia até (Price)', moeda(cap.maxPrice), cap.faltaPrice > 0 ? 'faltam ' + moeda(cap.faltaPrice) + ' de entrada própria' : 'cobre o saldo todo', cap.faltaPrice > 0 ? 'aviso' : 'ok')]));
    }
    // amortização extra: pagar a mais todo mês encurta o prazo e corta juros
    var base = Math.max(0, P.saldo - o.proprios), campo = h('input', { type: 'text', inputmode: 'decimal', value: fmtNum(o.extra, 2), placeholder: '0,00', 'aria-label': 'Valor extra por mês para amortizar o financiamento em reais' });
    b.appendChild(h('h3', { text: 'E se eu pagar um valor a mais por mês?' }));
    if (!(base > 0)) b.appendChild(h('p', { class: 'ap-nota', text: 'Com os recursos informados o saldo já está coberto; não há financiamento para amortizar.' }));
    else {
      var X = financiarComExtra(base, o.fin.taxa, o.fin.prazo, o.fin.sistema, o.extra);
      b.appendChild(h('div', { class: 'ap-lote-f' }, [h('label', { class: 'ap-inline' }, [h('span', { text: 'Extra por mês (R$)' }), campo]),
        h('button', { type: 'button', class: 'ap-btn pri', text: 'Simular', on: { click: function () { estado.orc = normalizarOrc({ incc: o.incc, proprios: o.proprios, renda: o.renda, guardado: o.guardado, poupanca: o.poupanca, rend: o.rend, extra: lerNum(campo.value), extras: o.extras, fin: o.fin }); salvar(); desenhar(); } } })]));
      if (o.extra > 0) b.appendChild(h('div', { class: 'ap-resumo' }, [
        cartao('Quita em', X.meses + ' meses', 'em vez de ' + o.fin.prazo + (X.mesesEconomizados > 0 ? ' · ' + Math.floor(X.mesesEconomizados / 12) + ' anos e ' + (X.mesesEconomizados % 12) + ' meses a menos' : ''), 'ok'),
        cartao('Juros economizados', moeda(X.economia), 'financiando ' + moeda(base) + ' (' + SIS[o.fin.sistema] + ')', 'ok'),
        cartao('1ª parcela com o extra', moeda(X.parcela1), 'o extra vai todo para o principal')]));
      else b.appendChild(h('p', { class: 'ap-nota', text: 'Informe quanto sobra por mês depois da parcela. Considera o financiamento do saldo menos seus recursos próprios; o banco pode cobrar regras próprias para amortização.' }));
    }
    return b;
  }

  function resumoTexto(O) {
    var r = O.r, o = estado.orc, L = [];
    L.push('Meu apartamento · ' + CONTRATO.unidade + ' · resumo de ' + br(hojeData()));
    L.push('Valor total do contrato: ' + moeda(O.total));
    L.push('Já pago (entrada + parcelas): ' + moeda(O.pago) + ' (' + pc(O.pctPago) + ')');
    L.push('Parcelas restantes: ' + r.abertas + ' x ' + moeda(r.estado.valor) + ' = ' + moeda(O.parcelasRestantes));
    L.push('Saldo na entrega das chaves: ' + moeda(O.saldo) + (O.reajSaldo ? ' (estimado com reajuste: ' + moeda(O.saldoCorrigido) + ')' : ''));
    if (O.extrasTotal) L.push('Custos extras: ' + moeda(O.extrasTotal));
    if (o.fin.ativo && O.financiado > 0) L.push('Financiamento simulado: ' + moeda(O.financiado) + ' · 1ª parcela ' + moeda(O.fin.parcela1) + ' · juros totais ' + moeda(O.fin.juros));
    L.push('Custo total projetado: ' + moeda(O.custoTotal));
    L.push('Estimativas; vale o contrato e a simulação do banco.');
    return L.join('\n');
  }
  function csvOrcamento(O) {
    var r = O.r, L = [];
    function q(v) { v = String(v); if (/^[=+\-@]/.test(v)) v = "'" + v; return '"' + v.replace(/"/g, '""') + '"'; }
    function n2(v) { return (Math.round(v * 100) / 100).toFixed(2).replace('.', ','); }
    L.push([q('Resumo'), q('Valor')].join(';'));
    [['Valor total do contrato', O.total], ['Já pago (entrada + parcelas)', O.pago], ['Falta pagar (contrato)', O.faltaContrato], ['Reajuste estimado', O.reaj], ['Juros do financiamento (simulado)', O.juros], ['Custos extras', O.extrasTotal], ['Custo total projetado', O.custoTotal]].forEach(function (a) { L.push(q(a[0]) + ';' + n2(a[1])); });
    L.push(''); L.push(['Parcela', 'Vencimento', 'Previsto', 'Pago', 'Situação', 'Observação'].map(q).join(';'));
    r.lista.forEach(function (x) { L.push([q(x.num), q(br(x.venc)), n2(x.previsto), x.status === 'paga' ? n2(x.pago) : '', q(ROTULO[x.status]), q(x.obs || '')].join(';')); });
    return '\ufeff' + L.join('\r\n');
  }
  function baixarArquivo(nome, tipo, texto) {
    try {
      var b = new Blob([texto], { type: tipo }), a = document.createElement('a');
      a.href = URL.createObjectURL(b); a.download = nome; document.body.appendChild(a); a.click();
      setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 500);
    } catch (e) { /* sem download neste navegador */ }
  }
  function copiar(texto, btn) {
    var rot = btn.textContent;
    function ok() { btn.textContent = 'Copiado ✓'; setTimeout(function () { btn.textContent = rot; }, 1800); }
    function reserva() {
      try { var t = document.createElement('textarea'); t.value = texto; t.setAttribute('readonly', ''); t.style.position = 'fixed'; t.style.opacity = '0'; document.body.appendChild(t); t.select(); var feito = document.execCommand('copy'); t.remove(); if (feito) ok(); else btn.textContent = 'Não consegui copiar'; } catch (e) { btn.textContent = 'Não consegui copiar'; }
    }
    try { if (navigator.clipboard && navigator.clipboard.writeText) { navigator.clipboard.writeText(texto).then(ok, reserva); return; } } catch (e) { /* cai na reserva */ }
    reserva();
  }
  function blocoExportar(O) {
    var bc = h('button', { type: 'button', text: 'Copiar resumo', on: { click: function () { copiar(resumoTexto(O), bc); } } });
    return h('section', { class: 'ap-bloco' }, [h('h3', { text: 'Levar com você' }),
      h('div', { class: 'ap-edit-b' }, [bc, h('button', { type: 'button', text: 'Baixar planilha (.csv)', on: { click: function () { baixarArquivo('apartamento-orcamento.csv', 'text/csv;charset=utf-8', csvOrcamento(O)); } } })]),
      h('p', { class: 'ap-nota', text: 'O resumo vai para a área de transferência, pronto para colar numa conversa ou documento. A planilha abre no Excel e no Google Planilhas.' })]);
  }

  function blocoPremissas() {
    var o = estado.orc, F = {}, linhas = [];
    function campo(rot, el) { return h('label', {}, [h('span', { text: rot }), el]); }
    function txt(v, rot, ph) { return h('input', { type: 'text', inputmode: 'decimal', value: v, placeholder: ph || '', 'aria-label': rot }); }
    F.incc = txt(fmtNum(o.incc), 'Reajuste estimado ao ano em por cento', '0'); F.prop = txt(fmtNum(o.proprios, 2), 'Recursos próprios e FGTS na entrega em reais', '0,00');
    F.ativo = h('input', { type: 'checkbox', checked: o.fin.ativo, 'aria-label': 'Vou financiar o saldo no banco' });
    F.prazo = h('input', { type: 'number', min: '12', max: '420', value: String(o.fin.prazo), inputmode: 'numeric', 'aria-label': 'Prazo do financiamento em meses' });
    F.taxa = txt(fmtNum(o.fin.taxa), 'Taxa de juros efetiva ao ano em por cento', '11');
    F.sis = h('select', { 'aria-label': 'Sistema de amortização' }, [h('option', { value: 'sac', text: 'SAC (a parcela vai caindo)' }), h('option', { value: 'price', text: 'Price (parcela fixa)' })]); F.sis.value = o.fin.sistema;
    F.renda = txt(fmtNum(o.renda, 2), 'Renda mensal líquida em reais', 'opcional');
    F.guard = txt(fmtNum(o.guardado, 2), 'Quanto você já guardou para as chaves em reais', '0,00'); F.poup = txt(fmtNum(o.poupanca, 2), 'Quanto você guarda por mês em reais', '0,00'); F.rend = txt(fmtNum(o.rend), 'Rendimento da poupança ao ano em por cento', '0');
    var caixa = h('div', { class: 'ap-extras' });
    function addLinha(n, v) {
      var L = { n: h('input', { type: 'text', maxlength: '60', value: n || '', placeholder: 'Ex.: ITBI', 'aria-label': 'Nome do custo' }), v: txt(v ? fmtNum(v, 2) : '', 'Valor do custo em reais', '0,00') };
      L.rm = h('button', { type: 'button', class: 'ap-det', 'aria-label': 'Remover este custo', text: '✕', on: { click: function () { linhas.splice(linhas.indexOf(L), 1); caixa.removeChild(L.row); } } });
      L.row = h('div', { class: 'ap-extra' }, [L.n, L.v, L.rm]); linhas.push(L); caixa.appendChild(L.row);
    }
    o.extras.forEach(function (x) { addLinha(x.n, x.v); });
    function sugestao(nome) { return h('button', { type: 'button', text: '+ ' + nome, on: { click: function () { addLinha(nome, 0); } } }); }
    return h('section', { class: 'ap-bloco' }, [h('h3', { text: 'Premissas e custos extras' }),
      h('p', { class: 'ap-nota', text: 'Estes números são seus: troque pelos da simulação do banco e pelos custos reais. Nada aqui altera o contrato nem as parcelas.' }),
      h('div', { class: 'ap-form' }, [
        campo('Reajuste estimado ao ano, INCC (%)', F.incc), campo('Recursos próprios / FGTS na entrega (R$)', F.prop),
        h('label', { class: 'ap-chk larga' }, [F.ativo, h('span', { text: 'Vou financiar o saldo no banco' })]),
        campo('Prazo do financiamento (meses)', F.prazo), campo('Juros efetivos ao ano (%)', F.taxa), campo('Sistema', F.sis), campo('Renda mensal líquida (R$)', F.renda), campo('Já guardado para as chaves (R$)', F.guard), campo('Guardo por mês (R$)', F.poup), campo('Rendimento ao ano (%)', F.rend)
      ]),
      h('h3', { text: 'Custos extras (além do contrato)' }), caixa,
      h('div', { class: 'ap-edit-b' }, [sugestao('ITBI'), sugestao('Escritura e registro'), sugestao('Armários e móveis'), sugestao('Mudança'), sugestao('Outro')]),
      h('div', { class: 'ap-edit-b' }, [h('button', { type: 'button', class: 'pri', text: 'Salvar e atualizar gráficos', on: { click: function () {
        estado.orc = normalizarOrc({ incc: lerNum(F.incc.value), proprios: lerNum(F.prop.value), renda: lerNum(F.renda.value), guardado: lerNum(F.guard.value), poupanca: lerNum(F.poup.value), rend: lerNum(F.rend.value), extra: estado.orc.extra,
          fin: { ativo: F.ativo.checked, prazo: +F.prazo.value, taxa: lerNum(F.taxa.value), sistema: F.sis.value },
          extras: linhas.map(function (L) { return { n: L.n.value, v: lerNum(L.v.value) }; }) });
        salvar(); desenhar();
      } } })])
    ]);
  }

  // ---------------------------------------------------------------- desembolso por ano, cenários de INCC e navegação do Orçamento
  // Quanto sai do bolso em cada ano: entrada e parcelas já pagas, parcelas a pagar e o saldo nas chaves (com o reajuste estimado das premissas).
  function desembolsoAnual(O) {
    var C = CONTRATO, r = O.r, mapa = {};
    function ano(a) { return mapa[a] || (mapa[a] = { ano: a, pago: 0, abertas: 0, chaves: 0, np: 0, na: 0 }); }
    ano(+C.assinatura.slice(0, 4)).pago += C.entrada;
    r.lista.forEach(function (x) { var a = ano(x.venc.getFullYear()); if (x.status === 'paga') { a.pago += x.pago; a.np++; } else { a.abertas += x.previsto; a.na++; } });
    ano(+C.obraPrevista.slice(0, 4)).chaves += O.saldoCorrigido;
    return Object.keys(mapa).map(function (k) { var a = mapa[k]; a.total = a.pago + a.abertas + a.chaves; return a; }).sort(function (a, b) { return a.ano - b.ano; });
  }
  function blocoDesembolso(O) {
    var anos = desembolsoAnual(O), max = Math.max.apply(null, anos.map(function (a) { return a.total; })) || 1, hoje = hojeData().getFullYear();
    var det = h('p', { class: 'ap-nota ap-anos-d', 'aria-live': 'polite' }), cols = h('div', { class: 'ap-anos', role: 'group', 'aria-label': 'Desembolso por ano' }), botoes = [];
    function texto(a) {
      var t = [a.ano + ': ' + moeda(a.total) + ' no ano'];
      if (a.pago > 0) t.push(moeda(a.pago) + ' já pago' + (a.np ? ' (' + a.np + (a.np === 1 ? ' parcela' : ' parcelas') + ')' : ''));
      if (a.abertas > 0) t.push(moeda(a.abertas) + ' em ' + a.na + (a.na === 1 ? ' parcela a pagar' : ' parcelas a pagar'));
      if (a.chaves > 0) t.push(moeda(a.chaves) + ' de saldo nas chaves');
      return t.join(' · ') + '.';
    }
    function marcar(i) { botoes.forEach(function (b, k) { b.setAttribute('aria-pressed', String(k === i)); }); det.textContent = texto(anos[i]); }
    anos.forEach(function (a, i) {
      var seg = [['chaves', COR.saldo], ['abertas', COR.abertas], ['pago', COR.entrada]].filter(function (q) { return a[q[0]] > 0; }).map(function (q) { return h('span', { style: 'height:' + (a[q[0]] / max * 100).toFixed(2) + '%;background:' + q[1] }); });
      var b = h('button', { type: 'button', class: 'ap-ano' + (a.ano === hoje ? ' hoje' : ''), 'aria-pressed': 'false', 'aria-label': texto(a), on: { click: function () { marcar(i); } } }, [
        h('small', { text: a.total >= 1e6 ? (a.total / 1e6).toFixed(2).replace('.', ',') + ' mi' : Math.round(a.total / 1000) + ' mil' }),
        h('div', { class: 'ap-ano-c' }, seg), h('em', { text: String(a.ano) })]);
      botoes.push(b); cols.appendChild(b);
    });
    var ini = 0; anos.forEach(function (a, i) { if (a.ano === hoje) ini = i; }); marcar(ini);
    return h('section', { class: 'ap-bloco' }, [h('h3', { text: 'Desembolso por ano' }), cols,
      legendaCurta(), det,
      h('p', { class: 'ap-nota', text: 'Toque numa coluna para ver o detalhe do ano. O saldo das chaves entra no ano da entrega prevista, com o reajuste estimado nas premissas.' })]);
  }
  function legendaCurta() {
    return h('div', { class: 'ap-leg linha' }, [['Já pago', COR.entrada], ['Parcelas a pagar', COR.abertas], ['Saldo nas chaves', COR.saldo]].map(function (a) { return h('div', {}, [h('i', { style: 'background:' + a[1] }), h('span', { text: a[0] })]); }));
  }
  // E se o INCC for outro? Refaz a conta do orçamento com outra taxa anual, sem mexer nas premissas (a menos que o botão "usar" seja tocado).
  function cenarioIncc(taxa) {
    var e2 = JSON.parse(JSON.stringify(estado)); e2.orc = normalizarOrc(Object.assign({}, estado.orc, { incc: taxa })); return orcamento(e2, hojeData());
  }
  function blocoIncc(O) {
    var o = estado.orc, base = cenarioIncc(0), sl = h('input', { type: 'range', min: '0', max: '15', step: '0.5', value: String(Math.min(15, o.incc)), 'aria-label': 'Reajuste anual estimado (INCC), em porcentagem ao ano' });
    var vTaxa = h('b', { class: 'ap-incc-v' }), cSaldo = h('b'), cReaj = h('b'), cTotal = h('b'), nSaldo = h('span'), nReaj = h('span'), nTotal = h('span');
    function atualizar(t) {
      var c = cenarioIncc(t); vTaxa.textContent = pc(t) + ' ao ano';
      cSaldo.textContent = moeda(c.saldoCorrigido); nSaldo.textContent = t ? '+ ' + moeda(c.saldoCorrigido - base.saldoCorrigido) + ' sobre o saldo do contrato' : 'sem reajuste';
      cReaj.textContent = moeda(c.reaj); nReaj.textContent = 'parcelas ' + moeda(c.reajParcelas) + ' + saldo ' + moeda(c.reajSaldo);
      cTotal.textContent = moeda(c.custoTotal); nTotal.textContent = pc(c.custoTotal / c.total * 100) + ' do valor do contrato';
    }
    sl.addEventListener('input', function () { atualizar(+sl.value); });
    var usar = h('button', { type: 'button', class: 'ap-btn', text: 'Usar este valor nas premissas', on: { click: function () { estado.orc = normalizarOrc(Object.assign({}, estado.orc, { incc: +sl.value })); salvar(); desenhar(); } } });
    atualizar(+sl.value);
    var cen = [0, 3, 5, 7, 10, 12].map(function (t) { return { t: t, c: cenarioIncc(t) }; }), maxR = Math.max.apply(null, cen.map(function (x) { return x.c.reaj; })) || 1;
    var tab = h('table', { class: 'ap-tab ap-incc-t' }, [h('thead', {}, [h('tr', {}, ['INCC ao ano', 'Saldo nas chaves', 'Reajuste total', 'Custo total', ''].map(function (t) { return h('th', { text: t }); }))]),
      h('tbody', {}, cen.map(function (x) {
        return h('tr', { class: Math.abs(x.t - o.incc) < 0.01 ? 'atual' : '' }, [h('td', { text: pc(x.t) }), h('td', { text: moeda(x.c.saldoCorrigido) }),
          h('td', {}, [h('div', { class: 'ap-bar-mini' }, [h('i', { style: 'width:' + (x.c.reaj / maxR * 100).toFixed(1) + '%' })]), h('small', { text: moeda(x.c.reaj) })]),
          h('td', { text: moeda(x.c.custoTotal) }),
          h('td', {}, [h('button', { type: 'button', class: 'ap-det', title: 'Usar ' + pc(x.t) + ' nas premissas', 'aria-label': 'Usar INCC de ' + pc(x.t) + ' ao ano nas premissas', text: '↳', on: { click: function () { estado.orc = normalizarOrc(Object.assign({}, estado.orc, { incc: x.t })); salvar(); desenhar(); } } })])]);
      }))]);
    return h('section', { class: 'ap-bloco' }, [h('h3', { text: 'Cenários de reajuste (INCC)' }),
      h('p', { class: 'ap-nota', text: 'O contrato corrige parcelas e saldo pelo INCC até o habite-se. Ninguém sabe o índice dos próximos anos: arraste para ver quanto muda o saldo das chaves e o custo total.' }),
      h('div', { class: 'ap-incc' }, [h('div', { class: 'ap-incc-s' }, [sl, vTaxa]),
        h('div', { class: 'ap-resumo' }, [h('div', { class: 'ap-card com-ic' }, [h('i', { class: 'ap-ic', 'aria-hidden': 'true', text: '🔑' }), h('small', { text: 'Saldo nas chaves' }), cSaldo, nSaldo]),
          h('div', { class: 'ap-card aviso com-ic' }, [h('i', { class: 'ap-ic', 'aria-hidden': 'true', text: '📈' }), h('small', { text: 'Reajuste estimado' }), cReaj, nReaj]),
          h('div', { class: 'ap-card com-ic' }, [h('i', { class: 'ap-ic', 'aria-hidden': 'true', text: '🏠' }), h('small', { text: 'Custo total' }), cTotal, nTotal])]),
        usar]),
      h('div', { class: 'ap-rolar' }, [tab]),
      h('p', { class: 'ap-nota', text: 'Linha destacada: a taxa que está nas suas premissas. Estimativa simples (juros compostos sobre o valor fixo); vale o índice oficial do mês, no boleto.' })]);
  }
  var ROT_NAV = [['Em resumo', 'Resumo'], ['Para onde vai', 'Composição'], ['Desembolso', 'Por ano'], ['Parcelas mês', 'Parcelas'], ['Caminho', 'Caminho'], ['Plano para juntar', 'Poupança'], ['Custo total', 'Custo'], ['Cenários', 'INCC'], ['Simulador', 'Financiar'], ['Planos para pagar', 'Planos'], ['Levar', 'Exportar'], ['Premissas', 'Premissas']];
  function navegacao(f) {
    var nav = h('nav', { class: 'ap-nav', 'aria-label': 'Seções do orçamento' }), n = 0;
    Array.prototype.forEach.call(f.children, function (el) {
      var t = el.querySelector && el.querySelector('h3'); if (!t || !el.classList.contains('ap-bloco')) return;
      var rot = null; ROT_NAV.forEach(function (q) { if (!rot && t.textContent.indexOf(q[0]) === 0) rot = q[1]; }); if (!rot) return;
      n++; nav.appendChild(h('button', { type: 'button', text: rot, on: { click: function () { try { el.scrollIntoView({ behavior: 'smooth', block: 'start' }); } catch (e) { el.scrollIntoView(); } } } }));
    });
    return n > 3 ? nav : null;
  }

  function abaOrcamento() {
    var O = orcamento(estado, hojeData()), r = O.r, C = CONTRATO, o = estado.orc, f = h('div', { class: 'ap-sec' });
    f.appendChild(leitura(O));
    var grade = h('div', { class: 'ap-resumo tres' });
    grade.appendChild(cartao('Valor total do apartamento', moeda(O.total), 'contrato com a CNR · ' + moeda(O.total / 64.25) + ' por m² privativo', '', '🏠'));
    grade.appendChild(cartao('Já pago', moeda(O.pago), pc(O.pctPago) + ' do total · entrada ' + moeda(O.pagoEntrada) + ' + ' + r.pagas + ' parcela' + (r.pagas === 1 ? '' : 's') + ' (' + moeda(O.pagoParcelas) + ')', 'ok', '✅'));
    grade.appendChild(cartao('Falta pagar (contrato)', moeda(O.faltaContrato), r.abertas + ' parcelas (' + moeda(O.parcelasRestantes) + ') + saldo das chaves (' + moeda(O.saldo) + ')', r.atrasadas ? 'erro' : 'aviso', '⏳'));
    grade.appendChild(cartao('Saldo na entrega das chaves', moeda(O.saldoCorrigido), br(C.obraPrevista) + (o.incc ? ' · com ' + pc(o.incc) + ' ao ano de reajuste estimado' : ' · sem reajuste (preencha o INCC abaixo)'), '', '🔑'));
    grade.appendChild(cartao('Guardar por mês até as chaves', moeda(O.guardarMes), 'para ter o saldo todo em dinheiro em ' + O.mesesObra + ' meses (fora as parcelas)', '', '🐷'));
    grade.appendChild(cartao('Custo total projetado', moeda(O.custoTotal), 'contrato + reajuste' + (O.extrasTotal ? ' + extras' : '') + (O.juros ? ' + juros do financiamento' : ''), 'aviso', '📊'));
    f.appendChild(grade);

    f.appendChild(h('section', { class: 'ap-bloco' }, [h('h3', { text: 'Para onde vai o valor do contrato' }),
      h('div', { class: 'ap-duo' }, [rosca([{ v: O.pagoEntrada, cor: COR.entrada }, { v: O.pagoParcelas, cor: COR.pagas }, { v: O.parcelasRestantes, cor: COR.abertas }, { v: O.saldo, cor: COR.saldo }], pc(O.pctPago), 'já pago'),
        legenda([{ rot: 'Entrada (paga)', v: O.pagoEntrada, cor: COR.entrada }, { rot: 'Parcelas pagas', v: O.pagoParcelas, cor: COR.pagas }, { rot: 'Parcelas a pagar', v: O.parcelasRestantes, cor: COR.abertas }, { rot: 'Saldo na entrega das chaves', v: O.saldo, cor: COR.saldo }], O.total)]),
      r.diferencaCorrecao ? h('p', { class: 'ap-nota', text: 'As parcelas já pagas somam ' + (r.diferencaCorrecao > 0 ? moeda(r.diferencaCorrecao) + ' a mais' : moeda(-r.diferencaCorrecao) + ' a menos') + ' que o valor fixo, por reajuste. Isso não entra na conta acima.' }) : null]));

    f.appendChild(blocoDesembolso(O));
    f.appendChild(h('section', { class: 'ap-bloco' }, [h('h3', { text: 'Parcelas mês a mês' }), colunasParcelas(r)]));
    f.appendChild(h('section', { class: 'ap-bloco' }, [h('h3', { text: 'Caminho até o valor total' }), linhaCaminho(O),
      h('p', { class: 'ap-nota', text: 'Linha verde: o que você já pagou. Linha laranja: o que está previsto (parcelas e, no fim, o saldo das chaves).' })]));

    f.appendChild(blocoPoupanca(O));
    f.appendChild(h('section', { class: 'ap-bloco' }, [h('h3', { text: 'Custo total projetado' }),
      barraEmpilhada([{ rot: 'Já pago', v: O.pago, cor: COR.entrada }, { rot: 'Parcelas a pagar', v: O.parcelasRestantes, cor: COR.abertas }, { rot: 'Saldo das chaves', v: O.saldo, cor: COR.saldo }, { rot: 'Reajuste estimado', v: O.reaj, cor: COR.reaj }, { rot: 'Juros do financiamento', v: O.juros, cor: COR.juros }, { rot: 'Custos extras', v: O.extrasTotal, cor: COR.extras }]),
      legenda([{ rot: 'Já pago (entrada + parcelas)', v: O.pago, cor: COR.entrada }, { rot: 'Parcelas a pagar', v: O.parcelasRestantes, cor: COR.abertas }, { rot: 'Saldo das chaves', v: O.saldo, cor: COR.saldo }, { rot: 'Reajuste estimado (INCC)', v: O.reaj, cor: COR.reaj }, { rot: 'Juros do financiamento', v: O.juros, cor: COR.juros }, { rot: 'Custos extras', v: O.extrasTotal, cor: COR.extras }], O.custoTotal),
      h('div', { class: 'ap-kv' }, [h('span', { text: 'Total' }), h('b', { text: moeda(O.custoTotal) + ' (' + pc(O.custoTotal / O.total * 100) + ' do valor do contrato)' })])]));

    f.appendChild(blocoIncc(O));
    var sim = h('section', { class: 'ap-bloco' }, [h('h3', { text: 'Simulador do saldo na entrega das chaves' })]);
    if (!o.fin.ativo) sim.appendChild(h('p', { class: 'ap-nota', text: 'Para ver a parcela, os juros e o quanto da renda ela pede, marque "Vou financiar o saldo no banco" nas premissas lá embaixo. Sem financiar, o saldo de ' + moeda(O.saldoCorrigido) + ' é pago à vista na entrega das chaves.' }));
    else {
      sim.appendChild(h('div', { class: 'ap-resumo' }, [
        cartao('Saldo a pagar', moeda(O.saldoCorrigido), O.proprios ? 'menos ' + moeda(O.proprios) + ' de recursos próprios' : 'sem recursos próprios informados'),
        cartao('Valor financiado', moeda(O.financiado), o.fin.prazo + ' meses · ' + pc(o.fin.taxa) + ' ao ano · ' + (o.fin.sistema === 'sac' ? 'SAC' : 'Price')),
        cartao('1ª parcela', moeda(O.fin.parcela1), 'última: ' + moeda(O.fin.parcelaN)),
        cartao('Juros no total', moeda(O.fin.juros), 'você paga ' + moeda(O.fin.total) + ' ao banco', 'aviso')]));
      if (o.renda > 0) {
        var limite = o.renda * 0.3, folga = O.comprometimento <= 30 ? 'ok' : (O.comprometimento <= 35 ? 'aviso' : 'erro');
        sim.appendChild(h('div', { class: 'ap-prog' }, [h('div', { class: 'ap-prog-t' }, [h('span', { text: 'Parcela comprometendo a renda de ' + moeda(o.renda) }), h('b', { text: pc(O.comprometimento) })]),
          h('div', { class: 'ap-barra marca ' + folga, role: 'progressbar', 'aria-valuemin': '0', 'aria-valuemax': '100', 'aria-valuenow': String(Math.min(100, Math.round(O.comprometimento))), 'aria-label': 'Comprometimento da renda' }, [h('i', { style: 'width:' + Math.min(100, O.comprometimento) + '%' })]),
          h('p', { class: 'ap-nota', text: 'Os bancos costumam limitar a parcela a cerca de 30% da renda (' + moeda(limite) + '). Confirme a regra do seu banco.' })]));
      }
      var tab = h('table', { class: 'ap-tab' }, [h('thead', {}, [h('tr', {}, ['Sistema', '1ª parcela', 'Última', 'Juros totais'].map(function (t) { return h('th', { text: t }); }))]),
        h('tbody', {}, [['SAC', O.sac], ['Price', O.price]].map(function (a) { return h('tr', {}, [h('td', { text: a[0] }), h('td', { text: moeda(a[1].parcela1) }), h('td', { text: moeda(a[1].parcelaN) }), h('td', { text: moeda(a[1].juros) })]); }))]);
      sim.appendChild(h('div', { class: 'ap-rolar' }, [tab]));
      sim.appendChild(blocoPrazos(O));
      sim.appendChild(h('p', { class: 'ap-nota', text: 'Simulação simples: não inclui seguros, tarifas nem o reajuste do financiamento. Peça a simulação oficial ao banco antes de decidir. Não é orientação financeira.' }));
    }
    f.appendChild(sim);
    f.appendChild(blocoPlanos());
    f.appendChild(blocoExportar(O));
    f.appendChild(blocoPremissas());
    f.appendChild(h('p', { class: 'ap-nota', text: 'Estimativa: o contrato corrige as parcelas e o saldo pelo INCC até o habite-se e pelo IGP-M depois. O reajuste aqui é uma aproximação com a taxa que você informar.' }));
    var nav = navegacao(f); if (nav) f.insertBefore(nav, f.firstChild);
    return f;
  }

  // aba 3D: maquete do apartamento A301 (motor em apartamento3d.js, sem internet)
  // ---------------------------------------------------------------- aba Resumo (a situação inteira numa tela)
  function irPara(destino, chave) {
    aba = destino; editando = chave || null; if (chave) filtro = 'todas'; desenhar(); U.corpo.scrollTop = 0;
    if (chave) { try { var e = U.corpo.querySelector('.ap-edit'); if (e && e.scrollIntoView) e.scrollIntoView({ block: 'center' }); } catch (x) { /* ok */ } }
  }
  function mapaParcelas(r) {
    var g = h('div', { class: 'ap-mapa', role: 'group', 'aria-label': 'Mapa das ' + r.estado.n + ' parcelas' });
    r.lista.forEach(function (x) {
      g.appendChild(h('button', { type: 'button', class: 'ap-pq ' + x.status, title: x.num + 'ª · ' + br(x.venc) + ' · ' + moeda(x.status === 'paga' ? x.pago : x.previsto) + ' · ' + ROTULO[x.status], 'aria-label': 'Parcela ' + x.num + ', ' + br(x.venc) + ', ' + ROTULO[x.status], text: String(x.num), on: { click: function () { irPara('parcelas', x.chave); } } }));
    });
    var leg = h('div', { class: 'ap-leg linha' }, [['Paga', '#6ee7a8'], ['A vencer', '#38bdf8'], ['Vence hoje', '#ffb347'], ['Em atraso', '#ff6b5e']].map(function (a) { return h('div', {}, [h('i', { style: 'background:' + a[1] }), h('span', { text: a[0] })]); }));
    return h('section', { class: 'ap-bloco' }, [h('h3', { text: 'Mapa das parcelas' }), g, leg, h('p', { class: 'ap-nota', text: 'Toque numa parcela para registrar o pagamento ou ver os detalhes.' })]);
  }
  function abaResumo(r) {
    var C = CONTRATO, hoje = hojeData(), O = orcamento(estado, hoje), passos = proximosPassos(estado, hoje), ob = andamentoObra(estado, hoje), f = h('div', { class: 'ap-sec' });
    var topo = passos[0], cls = topo.nivel === 'erro' ? 'erro' : topo.nivel === 'aviso' ? 'aviso' : 'ok';
    var acoes = [atalho('🧾 Pegar boleto', PORTAL_BOLETOS, 'pri')];
    if (r.proxima) acoes.push(h('button', { type: 'button', class: 'ap-btn', text: '✓ Registrar pagamento', on: { click: function () { irPara('parcelas', r.proxima.chave); } } }));
    var anel = rosca([{ v: O.pago, cor: COR.entrada }, { v: O.faltaContrato, cor: 'rgba(127,183,196,.28)' }], pc(O.pctPago), 'pago');
    f.appendChild(h('div', { class: 'ap-hero dois ' + cls }, [
      h('div', { class: 'ap-hero-t' }, [
        h('small', { text: 'Situação de hoje · ' + br(hoje) }),
        h('b', { text: cls === 'erro' ? 'Atenção: há atraso' : cls === 'aviso' ? 'Algo pede atenção' : 'Tudo em dia' }),
        h('span', { class: 'ap-hero-s', text: topo.texto }),
        h('div', { class: 'ap-hero-a' }, acoes)]),
      h('div', { class: 'ap-hero-r' }, [anel])
    ]));
    var chaves = r.diasObra > 0 ? r.diasObra + ' dias' : (r.diasLimite > 0 ? 'na tolerância' : 'prazo passou');
    f.appendChild(h('div', { class: 'ap-resumo tres' }, [
      cartao('Já investido', moeda(O.pago), pc(O.pctPago) + ' do contrato · entrada + ' + r.pagas + ' parcelas', 'ok', '💰'),
      cartao('Falta pagar', moeda(O.faltaContrato), moeda(O.parcelasRestantes) + ' em parcelas + ' + moeda(C.saldo) + ' nas chaves', '', '⏳'),
      cartao('Próxima parcela', r.proxima ? br(r.proxima.venc) : 'Quitadas', r.proxima ? moeda(r.proxima.previsto) + ' · ' + textoPrazo(r.proxima.falta) : 'Todas as parcelas pagas', r.proxima && r.proxima.status === 'atrasada' ? 'erro' : (r.proxima && r.proxima.falta <= 5 ? 'aviso' : ''), '📅'),
      cartao('Chaves', chaves, br(r.obra) + ' · limite com tolerância ' + br(r.limiteTolerancia), '', '🔑'),
      cartao('Obra', ob.ultimo ? String(ob.ultimo.p).replace('.', ',') + '%' : 'Sem registro', ob.ultimo ? 'em ' + br(ob.ultimo.d) + ' · referência hoje ' + String(ob.esperadoHoje).replace('.', ',') + '%' : 'Registre o andamento na aba Obra', ob.estado === 'atrasada' ? 'aviso' : '', '🏗'),
      cartao('Parcelas pagas', r.pagas + ' de ' + r.estado.n, r.pct + '% · ' + moeda(r.totalPago), '', '✅')
    ]));
    var comp = [{ rot: 'Entrada', v: C.entrada, cor: COR.entrada }, { rot: 'Parcelas pagas', v: r.totalPago, cor: COR.pagas }, { rot: 'Parcelas a pagar', v: r.aPagarNominal, cor: COR.abertas }, { rot: 'Saldo nas chaves', v: C.saldo, cor: COR.saldo }];
    f.appendChild(h('section', { class: 'ap-bloco' }, [h('h3', { text: 'Onde está o dinheiro do contrato' }), barraEmpilhada(comp), legenda(comp, O.pago + O.faltaContrato)]));
    f.appendChild(blocoDesembolso(O));
    f.appendChild(h('section', { class: 'ap-bloco' }, [h('h3', { text: 'O que fazer agora' }), h('div', { class: 'ap-passos' }, passos.map(function (p) {
      return h('div', { class: 'ap-passo ' + p.nivel }, [h('i', { 'aria-hidden': 'true', text: p.nivel === 'erro' ? '⚠' : p.nivel === 'aviso' ? '!' : p.nivel === 'ok' ? '✓' : 'i' }), h('span', { text: p.texto }), h('button', { type: 'button', class: 'ap-btn', text: p.rotulo, on: { click: function () { irPara(p.aba, p.aba === 'parcelas' && r.proxima && p.nivel === 'aviso' ? r.proxima.chave : null); } } })]);
    }))]));
    f.appendChild(mapaParcelas(r));
    f.appendChild(linhaDoTempo(r));
    var temDados = r.pagas > 0 || estado.obra.length > 0 || estado.reg.length > 0;
    if (temDados && (!estado.bk || dias(new Date(estado.bk), hoje) > 30)) {
      f.appendChild(h('div', { class: 'ap-aviso', role: 'status' }, [
        h('span', { text: estado.bk ? 'Sua última cópia de segurança tem mais de 30 dias.' : 'Você ainda não guardou uma cópia de segurança dos seus dados.' }),
        h('button', { type: 'button', class: 'ap-btn', text: '⬇ Baixar cópia', on: { click: function () { baixar(); desenhar(); } } })
      ]));
    }
    var bz = h('button', { type: 'button', text: 'Copiar resumo para enviar', on: { click: function () { copiar(resumoZap(estado, hoje), bz); } } });
    f.appendChild(h('section', { class: 'ap-bloco' }, [h('h3', { text: 'Levar com você' }), h('div', { class: 'ap-edit-b' }, [bz,
      h('button', { type: 'button', text: '⬇ Extrato (.csv)', on: { click: function () { baixarArquivo('parcelas-apartamento.csv', 'text/csv;charset=utf-8', csvParcelas(r)); } } }),
      h('button', { type: 'button', text: '📅 Calendário (.ics)', on: { click: function () { baixarIcs(r); } } })
    ]), h('p', { class: 'ap-nota', text: 'O resumo é um texto curto para colar no WhatsApp ou e-mail; o extrato abre no Excel; o calendário leva os vencimentos e as datas da obra para a sua agenda.' })]));
    return f;
  }

  // ---------------------------------------------------------------- aba Obra (andamento informado pela construtora)
  function graficoObra(ob) {
    var W = 600, H = 200, t0 = ob.t0, fimX = ob.projecao && ob.projecao > ob.limite ? ob.projecao : ob.limite, fx = new Date(fimX.getTime()); fx.setDate(fx.getDate() + 20);
    var span = Math.max(1, dias(t0, fx));
    function X(d) { return Math.max(0, Math.min(1, dias(t0, d) / span)); }
    function Y(v) { return 1 - Math.max(0, Math.min(100, v)) / 100; }
    var svg = sv('svg', { viewBox: '0 0 ' + W + ' ' + H, preserveAspectRatio: 'none', role: 'img', 'aria-label': 'Andamento da obra: ' + (ob.ultimo ? ob.ultimo.p + '% em ' + br(ob.ultimo.d) : 'sem registros') + ', comparado com a linha de referência até a entrega prevista' });
    function px(d) { return (X(d) * W).toFixed(1); } function py(v) { return (Y(v) * (H - 6) + 3).toFixed(1); }
    [25, 50, 75, 100].forEach(function (g) { svg.appendChild(sv('line', { x1: 0, x2: W, y1: py(g), y2: py(g), stroke: 'rgba(127,183,196,.25)', 'stroke-width': 1, 'vector-effect': 'non-scaling-stroke' })); });
    [[ob.fim, '#6ee7a8'], [ob.limite, '#ff6b5e']].forEach(function (m) { svg.appendChild(sv('line', { x1: px(m[0]), x2: px(m[0]), y1: 0, y2: H, stroke: m[1], 'stroke-width': 1.5, 'stroke-dasharray': '2 5', 'vector-effect': 'non-scaling-stroke' })); });
    svg.appendChild(sv('line', { x1: px(t0), y1: py(0), x2: px(ob.fim), y2: py(100), stroke: '#94a3b8', 'stroke-width': 2, 'stroke-dasharray': '7 5', 'vector-effect': 'non-scaling-stroke' }));
    var hj = hojeData(); if (dias(t0, hj) > 0 && dias(hj, fx) > 0) svg.appendChild(sv('line', { x1: px(hj), x2: px(hj), y1: 0, y2: H, stroke: '#37e6ff', 'stroke-width': 1.5, 'stroke-dasharray': '3 4', 'vector-effect': 'non-scaling-stroke' }));
    if (ob.reg.length) {
      var pts = ob.reg.map(function (x) { return px(deIso(x.d)) + ',' + py(x.p); }).join(' ');
      if (ob.projecao) svg.appendChild(sv('line', { x1: px(deIso(ob.ultimo.d)), y1: py(ob.ultimo.p), x2: px(ob.projecao), y2: py(100), stroke: ob.vsLimite > 0 ? '#ff6b5e' : '#ffb347', 'stroke-width': 2.5, 'stroke-dasharray': '7 5', 'vector-effect': 'non-scaling-stroke' }));
      svg.appendChild(sv('polyline', { points: pts, fill: 'none', stroke: '#6ee7a8', 'stroke-width': 3, 'vector-effect': 'non-scaling-stroke', 'stroke-linejoin': 'round' }));
    }
    var caixa = h('div', { class: 'ap-og-c' }, [svg]);
    ob.reg.forEach(function (x) { caixa.appendChild(h('i', { class: 'ap-og-p', 'aria-hidden': 'true', title: br(x.d) + ' · ' + String(x.p).replace('.', ',') + '%', style: 'left:' + (X(deIso(x.d)) * 100).toFixed(2) + '%;top:calc(3px + (100% - 6px) * ' + Y(x.p).toFixed(4) + ')' })); });
    var yl = h('div', { class: 'ap-yl', 'aria-hidden': 'true' }, [100, 75, 50, 25, 0].map(function (g) { return h('span', { text: g + '%' }); }));
    var xl = h('div', { class: 'ap-xl ap-og-x', 'aria-hidden': 'true' }, [[ob.t0, 'início'], [ob.fim, 'chaves'], [ob.limite, 'limite']].map(function (m) { return h('span', { style: 'left:' + (X(m[0]) * 100).toFixed(2) + '%', text: m[1] }); }));
    var leg = h('div', { class: 'ap-leg linha' }, [['Registrado', '#6ee7a8'], ['Referência (reta)', '#94a3b8'], ['Projeção', '#ffb347']].map(function (a) { return h('div', {}, [h('i', { style: 'background:' + a[1] }), h('span', { text: a[0] })]); }));
    return h('div', {}, [h('div', { class: 'ap-linha' }, [yl, caixa, xl]), leg]);
  }
  var TXT_OBRA = { 'sem-dados': 'Sem registros', adiantada: 'Adiantada em relação à referência', 'no-ritmo': 'No ritmo da referência', atrasada: 'Abaixo da referência', concluida: 'Concluída' };
  function blocoTorres() {
    var ult = ultimoPorTorre(estado.torres);
    var linhas = TORRES.map(function (t) {
      var x = ult[t], nome = 'Torre ' + t + (t === CONTRATO.torre ? ' (a sua)' : '');
      return h('div', { class: 'ap-prog' }, [h('div', { class: 'ap-prog-t' }, [h('span', { text: nome + (x ? ' · ' + br(x.d) : '') }), h('b', { text: x ? String(x.p).replace('.', ',') + '%' : 'sem registro' })]),
        h('div', { class: 'ap-barra dois', role: 'progressbar', 'aria-valuemin': '0', 'aria-valuemax': '100', 'aria-valuenow': String(x ? x.p : 0), 'aria-label': 'Andamento da ' + nome }, [h('i', { style: 'width:' + (x ? x.p : 0) + '%' })])]);
    });
    var sel = h('select', { 'aria-label': 'Torre' }, TORRES.map(function (t) { return h('option', { value: t, text: 'Torre ' + t }); }));
    var inD = h('input', { type: 'date', value: dataIso(hojeData()), 'aria-label': 'Data do registro da torre' });
    var inP = h('input', { type: 'text', inputmode: 'decimal', placeholder: 'ex.: 10', 'aria-label': 'Percentual da torre' });
    var inO = h('input', { type: 'text', maxlength: '300', placeholder: 'Fonte (ex.: foto, relatório)', 'aria-label': 'Fonte do registro da torre' });
    var msg = h('p', { class: 'ap-nota', role: 'status' });
    var hist = estado.torres.slice().sort(function (a, b) { return a.d < b.d ? 1 : a.d > b.d ? -1 : 0; }).map(function (x) {
      return h('div', { class: 'ap-l ap-r', style: 'grid-template-columns:1fr auto' }, [h('div', { class: 'ap-l-info' }, [h('b', { text: 'Torre ' + x.t + ' · ' + String(x.p).replace('.', ',') + '% · ' + br(x.d) }), x.o ? h('small', { text: x.o }) : null]),
        h('button', { type: 'button', class: 'ap-det', 'aria-label': 'Excluir o registro da torre ' + x.t + ' de ' + br(x.d), text: '🗑', on: { click: function () { if (window.confirm('Excluir o registro da torre ' + x.t + ' de ' + br(x.d) + '?')) { estado.torres = estado.torres.filter(function (y) { return y !== x; }); salvar(); desenhar(); } } } })]);
    });
    return h('section', { class: 'ap-bloco' }, [h('h3', { text: 'Obra por torre' })].concat(linhas, [
      h('p', { class: 'ap-nota', text: 'Estimativa visual por fotos de 22/12/2026: cerca de 10% na 1ª torre em obra. Não é medição oficial, e a letra dessa torre não foi confirmada: registre abaixo na torre certa.' }),
      h('div', { class: 'ap-form' }, [h('label', {}, [h('span', { text: 'Torre' }), sel]), h('label', {}, [h('span', { text: 'Data' }), inD]), h('label', {}, [h('span', { text: '% concluído' }), inP]), h('label', { class: 'larga' }, [h('span', { text: 'Fonte' }), inO])]),
      h('div', { class: 'ap-edit-b' }, [h('button', { type: 'button', class: 'pri', text: 'Registrar torre', on: { click: function () {
        var v = lerDec(inP.value);
        if (!deIso(inD.value) || !(v >= 0 && v <= 100)) { msg.textContent = 'Informe uma data válida e um percentual entre 0 e 100.'; return; }
        if (dias(hojeData(), deIso(inD.value)) > 0) { msg.textContent = 'A data do registro não pode ser no futuro.'; return; }
        estado.torres = normalizarTorres(estado.torres.concat([{ t: sel.value, d: inD.value, p: v, o: inO.value.trim() }])); salvar(); desenhar();
      } } })]), msg
    ], hist.length ? [h('div', { class: 'ap-lista' }, hist)] : []));
  }
  function blocoAtraso() {
    var r = calcular(estado, hojeData()), sug = new Date(r.limiteTolerancia.getTime()); sug.setMonth(sug.getMonth() + 3);
    var inD = h('input', { type: 'date', value: dataIso(sug), 'aria-label': 'Data em que as chaves seriam entregues' });
    var saida = h('div', { role: 'status' });
    function mostrar() {
      var a = simularAtraso(estado, hojeData(), inD.value);
      saida.textContent = '';
      if (!a) return;
      if (!a.dias) { saida.appendChild(h('p', { class: 'ap-nota', text: 'Entrega até ' + br(r.limiteTolerancia) + ' está dentro da tolerância: não há multa.' })); return; }
      [['Dias além da tolerância', String(a.dias)], ['Base: pago à vendedora até hoje', moeda(a.base)], ['Multa de 2%', moeda(a.multa)], ['1% ao mês, proporcional', moeda(a.juros)], ['Total estimado', moeda(a.total)]].forEach(function (x) { saida.appendChild(linha(x[0], x[1])); });
    }
    inD.addEventListener('input', mostrar); inD.addEventListener('change', mostrar); mostrar();
    return h('section', { class: 'ap-bloco' }, [h('h3', { text: 'Se a obra atrasar' }),
      linha('Sem multa até', br(r.limiteTolerancia)),
      h('div', { class: 'ap-form' }, [h('label', { class: 'larga' }, [h('span', { text: 'Se as chaves saírem em' }), inD])]),
      saida,
      h('p', { class: 'ap-nota', text: 'Pela cláusula do contrato resumida na aba Contrato, para atraso só da vendedora. Não inclui correção; a base cresce a cada parcela paga. A contagem e o valor podem ser discutidos: confirme com advogado ou Defensoria.' })
    ]);
  }
  function abaObra() {
    var ob = andamentoObra(estado, hojeData()), f = h('div', { class: 'ap-sec' }), u = ob.ultimo;
    var cls = ob.estado === 'atrasada' || (ob.projecao && ob.vsLimite > 0) ? 'aviso' : 'ok';
    f.appendChild(h('div', { class: 'ap-hero ' + (u ? cls : 'aviso') }, [
      h('small', { text: 'Andamento da obra' }), h('b', { text: u ? String(u.p).replace('.', ',') + '%' : 'Sem registros' }),
      h('span', { class: 'ap-hero-s', text: u ? TXT_OBRA[ob.estado] + ' · último registro em ' + br(u.d) + ' · referência da data: ' + String(ob.esperadoNoUltimo).replace('.', ',') + '%' : 'Anote o percentual que a construtora informar (relatório mensal, boletim, grupo de clientes) e o Paulus mostra o ritmo e a previsão.' })
    ]));
    f.appendChild(blocoTorres());
    f.appendChild(blocoAtraso());
    if (u) f.appendChild(h('div', { class: 'ap-resumo' }, [
      cartao('Referência hoje', String(ob.esperadoHoje).replace('.', ',') + '%', 'reta da assinatura até ' + br(ob.fim)),
      cartao('Ritmo recente', ob.ritmoMes > 0 ? String(ob.ritmoMes).replace('.', ',') + ' pontos/mês' : (ob.n > 1 ? 'parado' : 'precisa de 2 registros'), ob.n > 1 ? 'entre os últimos registros' : 'registre de novo no próximo mês'),
      cartao('Conclusão pelo ritmo', ob.estado === 'concluida' ? 'Concluída' : ob.projecao ? br(ob.projecao) : '—', ob.projecao ? (ob.vsPrevisto > 0 ? ob.vsPrevisto + ' dias depois do previsto' : ob.vsPrevisto < 0 ? (-ob.vsPrevisto) + ' dias antes do previsto' : 'no dia previsto') + (ob.vsLimite > 0 ? ' · passa do limite' : '') : 'sem ritmo para projetar', ob.projecao && ob.vsLimite > 0 ? 'erro' : ''),
      cartao('Sem registro há', ob.semRegistro + (ob.semRegistro === 1 ? ' dia' : ' dias'), ob.semRegistro > 60 ? 'peça um relatório novo' : 'registro em dia', ob.semRegistro > 60 ? 'aviso' : '')
    ]));
    f.appendChild(h('section', { class: 'ap-bloco' }, [h('h3', { text: 'Obra ao longo do tempo' }), graficoObra(ob),
      h('p', { class: 'ap-nota', text: 'A reta cinza é só uma régua: obra de verdade anda em curva (começa devagar e acelera nos acabamentos), por isso a projeção só fica confiável com vários registros. O prazo que vale é o do contrato (' + br(ob.fim) + ', com tolerância até ' + br(ob.limite) + ').' })]));
    var inD = h('input', { type: 'date', value: dataIso(hojeData()), 'aria-label': 'Data do registro' });
    var inP = h('input', { type: 'text', inputmode: 'decimal', placeholder: 'ex.: 38,5', 'aria-label': 'Percentual da obra concluído' });
    var inO = h('input', { type: 'text', maxlength: '300', placeholder: 'Fonte ou nota (ex.: relatório de outubro)', 'aria-label': 'Nota do registro' });
    var msg = h('p', { class: 'ap-nota', role: 'status' });
    f.appendChild(h('section', { class: 'ap-bloco' }, [h('h3', { text: 'Novo registro' }),
      h('div', { class: 'ap-form' }, [h('label', {}, [h('span', { text: 'Data' }), inD]), h('label', {}, [h('span', { text: '% concluído' }), inP]), h('label', { class: 'larga' }, [h('span', { text: 'Fonte ou nota' }), inO])]),
      h('div', { class: 'ap-edit-b' }, [h('button', { type: 'button', class: 'pri', text: 'Registrar', on: { click: function () {
        var v = lerDec(inP.value);
        if (!deIso(inD.value) || !(v >= 0 && v <= 100)) { msg.textContent = 'Informe uma data válida e um percentual entre 0 e 100.'; return; }
        if (dias(hojeData(), deIso(inD.value)) > 0) { msg.textContent = 'A data do registro não pode ser no futuro.'; return; }
        estado.obra = estado.obra.filter(function (x) { return x.d !== inD.value; });
        estado.obra.push({ d: inD.value, p: Math.round(v * 10) / 10, o: inO.value.trim() });
        estado.obra = normalizarObra(estado.obra); salvar(); desenhar();
      } } })]), msg]));
    if (ob.n) {
      var corpo = h('div', { class: 'ap-lista', role: 'list' });
      ob.reg.slice().reverse().forEach(function (x, k, a) {
        var ant = a[k + 1], dif = ant ? Math.round((x.p - ant.p) * 10) / 10 : null;
        corpo.appendChild(h('div', { class: 'ap-l ap-r', role: 'listitem', style: 'grid-template-columns:1fr auto auto' }, [h('div', { class: 'ap-l-info' }, [h('b', { text: String(x.p).replace('.', ',') + '% · ' + br(x.d) }), h('small', { text: (dif === null ? 'primeiro registro' : (dif >= 0 ? '+' : '−') + String(Math.abs(dif)).replace('.', ',') + ' pontos desde o anterior') + (x.o ? ' · ' + x.o : '') })]),
          h('button', { type: 'button', class: 'ap-det', 'aria-label': 'Corrigir o registro de ' + br(x.d), title: 'Corrigir: leva os dados para o formulário acima', text: '✎', on: { click: function () {
            inD.value = x.d; inP.value = String(x.p).replace('.', ','); inO.value = x.o || ''; msg.textContent = 'Corrija os dados e toque em Registrar: o registro desta data é substituído.';
            try { inP.scrollIntoView({ block: 'center' }); inP.focus(); } catch (e) { /* ok */ }
          } } }),
          h('button', { type: 'button', class: 'ap-det', 'aria-label': 'Excluir o registro de ' + br(x.d), text: '🗑', on: { click: function () { if (window.confirm('Excluir o registro de ' + br(x.d) + ' (' + x.p + '%)?')) { estado.obra = estado.obra.filter(function (y) { return y !== x && !(y.d === x.d && y.p === x.p); }); salvar(); desenhar(); } } } })]));
      });
      f.appendChild(h('section', { class: 'ap-bloco' }, [h('h3', { text: 'Registros' }), corpo]));
    }
    return f;
  }

  // ---------------------------------------------------------------- aba Diário (contatos e protocolos com a construtora)
  var filtroReg = 'abertos';
  function textoReg(x) { var c = CANAIS.filter(function (k) { return k[0] === x.c; })[0]; return br(x.d) + ' · ' + (c ? c[1] : 'Outro') + (x.p ? ' · protocolo ' + x.p : '') + ' · ' + (x.s === 'resolvido' ? 'resolvido' : 'em aberto') + '\n' + x.a + (x.o ? '\n' + x.o : ''); }
  function abaDiario() {
    var f = h('div', { class: 'ap-sec' }), lista = estado.reg, abertos = lista.filter(function (x) { return x.s === 'aberto'; });
    f.appendChild(h('p', { class: 'ap-nota', text: 'Anote cada contato com a construtora: data, canal, assunto, número do protocolo e o que foi combinado. Se o prazo estourar ou houver discordância no boleto, este histórico é a sua prova.' }));
    var inD = h('input', { type: 'date', value: dataIso(hojeData()), 'aria-label': 'Data do contato' });
    var inC = h('select', { 'aria-label': 'Canal do contato' }, CANAIS.map(function (k) { return h('option', { value: k[0], text: k[1] }); }));
    var inA = h('input', { type: 'text', maxlength: '140', placeholder: 'Assunto (ex.: segunda via do boleto de dezembro)', 'aria-label': 'Assunto' });
    var inP = h('input', { type: 'text', maxlength: '60', placeholder: 'Protocolo, se houver', 'aria-label': 'Protocolo' });
    var inO = h('input', { type: 'text', maxlength: '600', placeholder: 'O que foi respondido ou combinado', 'aria-label': 'Anotação' });
    var msg = h('p', { class: 'ap-nota', role: 'status' });
    f.appendChild(h('section', { class: 'ap-bloco' }, [h('h3', { text: 'Novo contato' }),
      h('div', { class: 'ap-form' }, [h('label', {}, [h('span', { text: 'Data' }), inD]), h('label', {}, [h('span', { text: 'Canal' }), inC]), h('label', { class: 'larga' }, [h('span', { text: 'Assunto' }), inA]), h('label', {}, [h('span', { text: 'Protocolo' }), inP]), h('label', { class: 'larga' }, [h('span', { text: 'Resposta ou combinado' }), inO])]),
      h('div', { class: 'ap-edit-b' }, [h('button', { type: 'button', class: 'pri', text: 'Registrar contato', on: { click: function () {
        if (!deIso(inD.value) || !inA.value.trim()) { msg.textContent = 'Informe a data e o assunto.'; return; }
        estado.reg = normalizarReg(estado.reg.concat([{ id: novoId(), d: inD.value, c: inC.value, a: inA.value, p: inP.value, s: 'aberto', o: inO.value }])); filtroReg = 'abertos'; salvar(); desenhar();
      } } })]), msg]));
    var chips = h('div', { class: 'ap-chips', role: 'group', 'aria-label': 'Filtrar contatos' }, [['abertos', 'Em aberto'], ['resolvidos', 'Resolvidos'], ['todos', 'Todos']].map(function (c) {
      var n = lista.filter(function (x) { return c[0] === 'todos' || (c[0] === 'abertos') === (x.s === 'aberto'); }).length;
      return h('button', { type: 'button', class: 'ap-chip' + (filtroReg === c[0] ? ' on' : ''), 'aria-pressed': String(filtroReg === c[0]), on: { click: function () { filtroReg = c[0]; desenhar(); } } }, [c[1], h('b', { text: String(n) })]);
    }));
    var bc = h('button', { type: 'button', class: 'ap-chip', text: 'Copiar histórico', on: { click: function () { copiar(lista.length ? 'Histórico de contatos · ' + CONTRATO.unidade + '\n\n' + lista.map(textoReg).join('\n\n') : 'Sem contatos registrados.', bc); } } });
    var itens = lista.filter(function (x) { return filtroReg === 'todos' || (filtroReg === 'abertos') === (x.s === 'aberto'); });
    var corpo = h('div', { class: 'ap-lista', role: 'list' });
    if (!itens.length) corpo.appendChild(h('p', { class: 'ap-nota', text: lista.length ? 'Nenhum contato neste filtro.' : 'Nenhum contato registrado ainda.' }));
    itens.forEach(function (x) {
      var c = CANAIS.filter(function (k) { return k[0] === x.c; })[0], res = x.s === 'resolvido';
      corpo.appendChild(h('div', { class: 'ap-reg ' + (res ? 'resolvido' : 'aberto'), role: 'listitem' }, [
        h('div', { class: 'ap-reg-t' }, [h('b', { text: x.a }), h('span', { class: 'ap-tag', text: res ? 'Resolvido' : 'Em aberto' })]),
        h('small', { text: br(x.d) + ' · ' + (c ? c[1] : 'Outro') + (x.p ? ' · protocolo ' + x.p : '') }),
        x.o ? h('p', { text: x.o }) : null,
        h('div', { class: 'ap-edit-b' }, [
          h('button', { type: 'button', text: res ? 'Reabrir' : '✓ Marcar resolvido', on: { click: function () { x.s = res ? 'aberto' : 'resolvido'; salvar(); desenhar(); } } }),
          h('button', { type: 'button', class: 'perigo', text: 'Excluir', on: { click: function () { if (window.confirm('Excluir este contato do diário?')) { estado.reg = estado.reg.filter(function (y) { return y.id !== x.id; }); salvar(); desenhar(); } } } })
        ])
      ]));
    });
    f.appendChild(h('section', { class: 'ap-bloco' }, [h('h3', { text: 'Histórico' + (abertos.length ? ' · ' + abertos.length + ' em aberto' : '') }), h('div', { class: 'ap-barra-l' }, [chips, bc]), corpo]));
    return f;
  }

  function abaMaquete() {
    if (!window.PaulusApto3D || !window.PaulusApto3D.montar) return h('p', { class: 'ap-nota', text: 'A maquete 3D não carregou (apartamento3d.js). Atualize a página.' });
    try { return window.PaulusApto3D.montar({ tour: SITE.tour, mob: estado.mob, salvarMob: function (m) { estado.mob = normalizarMob(m); salvar(); } }); } catch (e) { return h('p', { class: 'ap-nota', text: 'Este aparelho não conseguiu desenhar a maquete 3D (canvas indisponível).' }); }
  }

  function abaMemorial() {
    var f = h('div', { class: 'ap-sec' });
    f.appendChild(h('p', { class: 'ap-nota', text: 'Resumo do memorial descritivo de acabamentos do Residencial Parque do Rio Branco. Vale o texto do memorial e do contrato; o construtor pode trocar material por equivalente ou superior se faltar no mercado.' }));
    MEMORIAL_TITULOS.forEach(function (t, i) {
      var d = h('details', { class: 'ap-bloco ap-det-b', open: i < 2 }, [h('summary', { text: t[1] })]);
      MEMORIAL[t[0]].forEach(function (l) { d.appendChild(linha(l[0], l[1])); });
      f.appendChild(d);
    });
    return f;
  }

  function abaAjustes() {
    var e = estado;
    var inN = h('input', { type: 'number', min: '1', max: '120', value: String(e.n), inputmode: 'numeric', 'aria-label': 'Quantidade de parcelas' });
    var inV = h('input', { type: 'text', inputmode: 'decimal', value: e.valor.toFixed(2).replace('.', ','), 'aria-label': 'Valor da parcela' });
    var inD = h('input', { type: 'number', min: '1', max: '28', value: String(e.dia), inputmode: 'numeric', 'aria-label': 'Dia do vencimento' });
    var inI = h('input', { type: 'month', value: e.inicio, 'aria-label': 'Mês da primeira parcela' });
    var msg = h('p', { class: 'ap-nota', role: 'status' });
    return h('div', { class: 'ap-sec' }, [
      h('section', { class: 'ap-bloco' }, [h('h3', { text: 'Parcelas' }),
        h('div', { class: 'ap-form' }, [
          h('label', {}, [h('span', { text: 'Quantidade' }), inN]), h('label', {}, [h('span', { text: 'Valor fixo (R$)' }), inV]),
          h('label', {}, [h('span', { text: 'Dia do vencimento' }), inD]), h('label', {}, [h('span', { text: '1ª parcela (mês)' }), inI])
        ]),
        h('p', { class: 'ap-nota', text: 'O contrato diz 24 parcelas de ' + moeda(PADRAO.valor) + ', a primeira em 15/04/2026 (24 parcelas de abril/2026 caem até março/2028). Aqui o dia está em 14, como você pediu. Se o seu boleto vai até abril/2028, mude a quantidade para 25.' }),
        h('div', { class: 'ap-edit-b' }, [h('button', { type: 'button', class: 'pri', text: 'Salvar ajustes', on: { click: function () {
          var v = lerDec(inV.value);
          var n = Math.floor(+inN.value), d = Math.floor(+inD.value);
          if (!(n >= 1 && n <= 120) || !(v > 0) || !(d >= 1 && d <= 28) || !inI.value) { msg.textContent = 'Confira os campos: parcelas de 1 a 120, valor maior que zero, dia de 1 a 28 e o mês da 1ª parcela.'; return; }
          estado.n = n; estado.valor = arred(v); estado.dia = d; estado.inicio = inI.value; salvar(); aba = 'parcelas'; desenhar();
        } } })]),
        msg
      ]),
      h('section', { class: 'ap-bloco' }, [h('h3', { text: 'Dados' }),
        h('p', { class: 'ap-nota', text: estado.bk ? 'Última cópia (.json) baixada em ' + br(new Date(estado.bk)) + ' (há ' + Math.max(0, dias(new Date(estado.bk), hojeData())) + ' dias).' : 'Nenhuma cópia (.json) baixada ainda. Guarde uma de vez em quando: ela leva pagamentos, orçamento, obra e diário.' }),
        h('div', { class: 'ap-edit-b' }, [
          h('button', { type: 'button', text: 'Baixar cópia (.json)', on: { click: baixar } }),
          restaurarBotao(),
          h('button', { type: 'button', class: 'perigo', text: 'Apagar pagamentos marcados', on: { click: function () { if (window.confirm('Apagar todos os pagamentos marcados? Os ajustes das parcelas ficam.')) { estado.pag = {}; salvar(); desenhar(); } } } })
        ])
      ])
    ]);
  }
  // Restaurar cópia: lê o .json baixado antes (ou de outro aparelho), confere o formato e só troca os dados depois de confirmar.
  function lerCopia(texto) {
    var o; try { o = JSON.parse(texto); } catch (e) { return null; }
    if (!o || typeof o !== 'object' || Array.isArray(o) || (o.pag === undefined && o.n === undefined && o.orc === undefined)) return null;
    return normalizar(o);
  }
  function restaurarBotao() {
    var campo = h('input', { type: 'file', accept: '.json,application/json', hidden: true, 'aria-label': 'Escolher a cópia .json para restaurar' });
    var b = h('button', { type: 'button', text: 'Restaurar cópia (.json)', title: 'Troca os dados deste aparelho pelos de uma cópia baixada antes', on: { click: function () { campo.click(); } } });
    campo.addEventListener('change', function () {
      var f = campo.files && campo.files[0]; if (!f) return;
      if (f.size > 2000000) { dizer('Arquivo grande demais para ser uma cópia do apartamento.', 'erro'); campo.value = ''; return; }
      var fr = new FileReader();
      fr.onload = function () {
        var novo = lerCopia(String(fr.result || '')); campo.value = '';
        if (!novo) { dizer('Esse arquivo não parece uma cópia do apartamento (.json baixado em Ajustes).', 'erro'); return; }
        var pagas = Object.keys(novo.pag).length;
        if (!window.confirm('Restaurar a cópia? Os dados atuais serão trocados por: ' + novo.n + ' parcelas de ' + moeda(novo.valor) + ', ' + pagas + (pagas === 1 ? ' paga' : ' pagas') + '.')) return;
        estado = novo; avisoLote = null; editando = null; salvar(); aba = 'resumo'; desenhar(); dizer('Cópia restaurada (' + pagas + (pagas === 1 ? ' parcela paga' : ' parcelas pagas') + ').', 'ok');
      };
      fr.onerror = function () { campo.value = ''; dizer('Não consegui ler o arquivo.', 'erro'); };
      fr.readAsText(f);
    });
    return h('span', {}, [b, campo]);
  }
  function baixar() {
    estado.bk = Date.now(); salvar();
    try {
      var b = new Blob([JSON.stringify(estado, null, 2)], { type: 'application/json' }), a = document.createElement('a');
      a.href = URL.createObjectURL(b); a.download = 'apartamento-parcelas.json'; document.body.appendChild(a); a.click();
      setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 500);
    } catch (e) { /* sem download neste navegador */ }
  }

  // Portal do cliente da construtora (Obra Prima Web): é de lá que saem os boletos. Só o endereço; login e senha ficam no próprio site.
  var PORTAL_BOLETOS = 'https://www.obraprimaweb.com.br/portalcliente/cnrinc';
  function desenhar() {
    if (!painel) return;
    var r = calcular(estado, hojeData());
    if (window.PaulusApto3D) window.PaulusApto3D.parar();   // para o laço de desenho da maquete ao trocar de aba
    U.corpo.textContent = '';
    U.abas.forEach(function (b) { var on = b.getAttribute('data-aba') === aba; b.setAttribute('aria-selected', String(on)); b.setAttribute('tabindex', on ? '0' : '-1'); b.classList.toggle('on', on); if (on) { try { b.scrollIntoView({ inline: 'center', block: 'nearest' }); } catch (e) { /* ok */ } } });
    U.corpo.classList.toggle('larga', aba === 'parcelas'); U.corpo.setAttribute('aria-labelledby', 'ap-tab-' + aba);
    if (aba === 'resumo') U.corpo.appendChild(abaResumo(r));
    else if (aba === 'obra') U.corpo.appendChild(abaObra());
    else if (aba === 'diario') U.corpo.appendChild(abaDiario());
    else if (aba === 'parcelas') {
      U.corpo.appendChild(h('div', { class: 'ap-2col' }, [
        h('div', { class: 'ap-col-e' }, [heroProxima(r), blocoRisco(r), miniStats(r), progressos(r)]),
        h('div', { class: 'ap-col-d' }, [barraLista(r), tabelaParcelas(r)])
      ]));
    }
    else if (aba === 'orcamento') U.corpo.appendChild(abaOrcamento());
    else if (aba === 'contrato') U.corpo.appendChild(abaContrato(r));
    else if (aba === 'condominio') U.corpo.appendChild(abaCondominio(r));
    else if (aba === '3d') U.corpo.appendChild(abaMaquete());
    else if (aba === 'memorial') U.corpo.appendChild(abaMemorial());
    else U.corpo.appendChild(abaAjustes());
    U.sub.textContent = CONTRATO.empresa + ' · ' + CONTRATO.unidade + ' · ' + CONTRATO.empreendimento; gravarUi();
    var b = document.getElementById('ap2'); if (b) { b.classList.toggle('has-alert', r.atrasadas > 0); }
  }

  var CSS = '' +
    '.ap-pn{position:fixed;inset:0;z-index:9300;display:flex;flex-direction:column;background:var(--bg,#02070c);color:var(--t,#d6f7ff);font-family:var(--hud,system-ui,sans-serif);padding-top:env(safe-area-inset-top,0px)}' +
    '.ap-pn[hidden]{display:none}' +
    '.ap-top{display:flex;align-items:center;gap:12px;padding:12px 16px;border-bottom:1px solid var(--bd2,#37e6ff55);background:var(--panel,#081c26)}' +
    '.ap-top h2{margin:0;font-size:18px;letter-spacing:.06em;text-transform:uppercase}.ap-top small{display:block;color:var(--mut,#7fb7c4);font-size:12px;margin-top:2px}' +
    '.ap-top .ap-x{margin-left:auto;min-width:44px;min-height:44px;border:1px solid var(--bd2,#37e6ff55);background:transparent;color:inherit;border-radius:10px;font-size:20px;cursor:pointer}' +
    '.ap-portal{display:flex;flex-wrap:wrap;align-items:center;gap:8px 12px;margin-bottom:12px}.ap-portal-b{display:inline-flex;align-items:center;min-height:44px;padding:0 16px;border-radius:10px;border:1px solid var(--c,#37e6ff);background:var(--panel2,#0e2938);color:var(--t,#d6f7ff);font-size:15px;font-weight:600;text-decoration:none}.ap-portal-b:hover,.ap-portal-b:focus-visible{background:var(--c,#37e6ff);color:var(--bg,#02070c)}.ap-portal small{color:var(--mut,#7fb7c4);font-size:13px}' +
    '.ap-abas{display:flex;gap:6px;padding:8px 16px;border-bottom:1px solid var(--bd,#37e6ff33);overflow-x:auto}' +
    '.ap-abas button{min-height:44px;padding:0 16px;border-radius:10px;border:1px solid var(--bd,#37e6ff33);background:transparent;color:var(--mut,#7fb7c4);font:inherit;font-size:15px;cursor:pointer;white-space:nowrap}' +
    '.ap-abas button.on{color:var(--t,#d6f7ff);border-color:var(--c,#37e6ff);background:var(--panel2,#0e2938)}' +
    '.ap-corpo{flex:1;overflow:auto;padding:14px 16px calc(24px + env(safe-area-inset-bottom,0px));max-width:980px;width:100%;margin:0 auto;box-sizing:border-box}' +
    '.ap-sync{font-size:12px;color:var(--mut,#7fb7c4);padding:6px 16px;border-top:1px solid var(--bd,#37e6ff33)}.ap-sync.ok{color:var(--ok,#6ee7a8)}.ap-sync.aviso{color:var(--a,#ffb347)}.ap-sync.erro{color:var(--red,#ff6b5e)}' +
    '.ap-resumo{display:grid;grid-template-columns:repeat(auto-fit,minmax(210px,1fr));gap:10px;margin-bottom:14px}' +
    '.ap-card{border:1px solid var(--bd,#37e6ff33);background:var(--panel,#081c26);border-radius:12px;padding:12px 14px;display:flex;flex-direction:column;gap:3px}' +
    '.ap-card small{color:var(--mut,#7fb7c4);font-size:12px;text-transform:uppercase;letter-spacing:.05em}.ap-card b{font-size:21px}.ap-card span{font-size:13px;color:var(--mut,#9cc3cd)}' +
    '.ap-card.ok{border-color:var(--ok,#6ee7a8)}.ap-card.aviso{border-color:var(--a,#ffb347)}.ap-card.erro{border-color:var(--red,#ff6b5e)}' +
    '.ap-prog{margin:0 0 12px}.ap-prog-t{display:flex;justify-content:space-between;gap:10px;font-size:13px;color:var(--mut,#9cc3cd);margin-bottom:5px}.ap-prog-t b{color:var(--t,#d6f7ff)}' +
    '.ap-barra{height:10px;border-radius:6px;background:var(--panel2,#0e2938);overflow:hidden}.ap-barra i{display:block;height:100%;background:var(--ok,#6ee7a8);border-radius:6px;transition:width .3s}.ap-barra.dois i{background:var(--c,#37e6ff)}' +
    '.ap-nota{font-size:13px;line-height:1.5;color:var(--mut,#9cc3cd);margin:8px 0}' +
    '.ap-lista{display:flex;flex-direction:column;gap:6px;margin-top:6px}' +
    '.ap-l{display:grid;grid-template-columns:auto 1fr auto auto auto;align-items:center;gap:10px;min-height:56px;padding:6px 10px;border:1px solid var(--bd,#37e6ff33);border-radius:12px;background:var(--panel,#081c26)}' +
    '.ap-l.paga{opacity:.82}.ap-l.paga .ap-l-info b{text-decoration:line-through;text-decoration-color:var(--ok,#6ee7a8)}' +
    '.ap-l.atrasada{border-color:var(--red,#ff6b5e)}.ap-l.hoje{border-color:var(--a,#ffb347)}' +
    '.ap-ck{width:26px;height:26px;accent-color:var(--ok,#6ee7a8);cursor:pointer}' +
    '.ap-l-info{display:flex;flex-direction:column;min-width:0}.ap-l-info small,.ap-l-val small{color:var(--mut,#9cc3cd);font-size:12px;overflow-wrap:anywhere}' +
    '.ap-l-val{text-align:right;display:flex;flex-direction:column}' +
    '.ap-tag{font-size:11px;padding:3px 8px;border-radius:99px;border:1px solid var(--bd2,#37e6ff55);white-space:nowrap}' +
    '.ap-l.paga .ap-tag{color:var(--ok,#6ee7a8);border-color:var(--ok,#6ee7a8)}.ap-l.atrasada .ap-tag{color:var(--red,#ff6b5e);border-color:var(--red,#ff6b5e)}.ap-l.hoje .ap-tag{color:var(--a,#ffb347);border-color:var(--a,#ffb347)}' +
    '.ap-det{min-width:44px;min-height:44px;border:1px solid var(--bd,#37e6ff33);background:transparent;color:inherit;border-radius:10px;font-size:17px;cursor:pointer}' +
    '.ap-edit,.ap-form{display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:10px;padding:10px 12px;border:1px dashed var(--bd2,#37e6ff55);border-radius:12px}' +
    '.ap-form{border:0;padding:0;margin-bottom:6px}' +
    '.ap-edit label,.ap-form label{display:flex;flex-direction:column;gap:4px;font-size:12px;color:var(--mut,#9cc3cd)}.ap-edit .larga{grid-column:1/-1}' +
    '.ap-edit input,.ap-form input{min-height:44px;box-sizing:border-box;padding:0 10px;font-size:16px;border-radius:10px;border:1px solid var(--bd2,#37e6ff55);background:var(--panel2,#0e2938);color:var(--t,#d6f7ff)}' +
    '.ap-edit-b{display:flex;flex-wrap:wrap;gap:8px;grid-column:1/-1;margin-top:6px}' +
    '.ap-edit-b button{min-height:44px;padding:0 16px;border-radius:10px;border:1px solid var(--bd2,#37e6ff55);background:transparent;color:inherit;font:inherit;font-size:15px;cursor:pointer}' +
    '.ap-edit-b .pri{background:var(--c,#37e6ff);color:#02141b;border-color:var(--c,#37e6ff);font-weight:700}.ap-edit-b .perigo{color:var(--red,#ff6b5e);border-color:var(--red,#ff6b5e)}' +
    '.ap-sec{display:flex;flex-direction:column;gap:12px}.ap-bloco{border:1px solid var(--bd,#37e6ff33);background:var(--panel,#081c26);border-radius:12px;padding:12px 14px}' +
    '.ap-bloco h3{margin:0 0 8px;font-size:14px;letter-spacing:.06em;text-transform:uppercase;color:var(--c,#37e6ff)}' +
    '.ap-kv{display:flex;justify-content:space-between;gap:14px;padding:6px 0;border-bottom:1px solid var(--bd,#37e6ff22);font-size:14px}.ap-kv:last-of-type{border-bottom:0}.ap-kv span{color:var(--mut,#9cc3cd);white-space:pre}.ap-kv b{text-align:right;font-weight:600;overflow-wrap:anywhere}' +
    '.ap-det-b summary{cursor:pointer;min-height:44px;display:flex;align-items:center;font-size:14px;letter-spacing:.06em;text-transform:uppercase;color:var(--c,#37e6ff)}.ap-det-b .ap-kv{flex-direction:column;gap:2px}.ap-det-b .ap-kv b{text-align:left;font-weight:500}' +
    '.ap-duo{display:flex;flex-wrap:wrap;gap:18px;align-items:center}.ap-rosca{position:relative;width:176px;height:176px;flex:none}.ap-rosca svg{width:100%;height:100%}' +
    '.ap-rosca .ctr{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center}.ap-rosca .ctr b{font-size:26px}.ap-rosca .ctr small{font-size:12px;color:var(--mut,#9cc3cd)}' +
    '.ap-leg{display:flex;flex-direction:column;gap:7px;flex:1;min-width:230px;margin-top:8px}.ap-duo .ap-leg{margin-top:0}.ap-leg div{display:grid;grid-template-columns:14px 1fr auto;gap:8px;align-items:center;font-size:13px}.ap-leg i{width:12px;height:12px;border-radius:3px;display:block}.ap-leg b{white-space:nowrap}' +
    '.ap-leg.linha{flex-direction:row;flex-wrap:wrap;gap:14px;min-width:0}.ap-leg.linha div{display:flex;gap:6px}' +
    '.ap-emp{display:flex;height:28px;border-radius:8px;overflow:hidden;background:var(--panel2,#0e2938);margin-bottom:6px}.ap-emp span{display:block;height:100%;min-width:2px}' +
    '.ap-cols{display:grid;grid-auto-flow:column;grid-auto-columns:1fr;gap:3px;align-items:end;height:130px}.ap-col{display:flex;align-items:flex-end;height:100%}.ap-col i{display:block;width:100%;border-radius:4px 4px 0 0;background:#38bdf855;border:1px solid #38bdf8}' +
    '.ap-col.paga i{background:#6ee7a8aa;border-color:#6ee7a8}.ap-col.atrasada i{background:#ff6b5eaa;border-color:#ff6b5e}.ap-col.hoje i{background:#ffb347aa;border-color:#ffb347}' +
    '.ap-eixo{display:grid;grid-auto-flow:column;grid-auto-columns:1fr;gap:3px;margin:4px 0 8px;font-size:10px;color:var(--mut,#9cc3cd)}.ap-eixo span{white-space:nowrap}' +
    '.ap-linha{display:grid;grid-template-columns:auto 1fr;gap:6px}.ap-yl{display:flex;flex-direction:column;justify-content:space-between;font-size:10px;color:var(--mut,#9cc3cd);text-align:right;height:200px}.ap-linha svg{width:100%;height:200px;display:block}.ap-xl{grid-column:2;display:flex;justify-content:space-between;gap:6px;font-size:11px;color:var(--mut,#9cc3cd)}' +
    '.ap-barra.marca.ok i{background:var(--ok,#6ee7a8)}.ap-barra.marca.aviso i{background:var(--a,#ffb347)}.ap-barra.marca.erro i{background:var(--red,#ff6b5e)}' +
    '.ap-rolar{overflow-x:auto}.ap-tab{width:100%;border-collapse:collapse;font-size:13px}.ap-tab th,.ap-tab td{text-align:left;padding:8px 10px;border-bottom:1px solid var(--bd,#37e6ff22);white-space:nowrap}.ap-tab th{color:var(--mut,#9cc3cd);font-weight:600}' +
    '.ap-extra{display:grid;grid-template-columns:1fr 150px auto;gap:8px;margin-bottom:8px}.ap-extra input,.ap-form select{min-height:44px;box-sizing:border-box;padding:0 10px;font-size:16px;border-radius:10px;border:1px solid var(--bd2,#37e6ff55);background:var(--panel2,#0e2938);color:var(--t,#d6f7ff);width:100%}' +
    '.ap-chk{flex-direction:row!important;align-items:center;gap:10px!important;font-size:14px!important;color:var(--t,#d6f7ff)!important;min-height:44px}.ap-chk input{width:24px;height:24px;min-height:0;accent-color:var(--c,#37e6ff)}.ap-form .larga{grid-column:1/-1}' +
    '@media (max-width:520px){.ap-eixo span:not(:nth-child(6n+1)){visibility:hidden}.ap-extra{grid-template-columns:1fr auto}.ap-extra input:nth-child(2){grid-column:1}.ap-rosca{margin:0 auto}}' +
    '.ap-xl{position:relative;min-height:16px}.ap-xl .hj{position:absolute;top:0;transform:translateX(-50%);color:#37e6ff;font-weight:700}' +
    '.ap-leitura p{margin:6px 0;font-size:14.5px;line-height:1.55}.ap-leitura p.erro{color:var(--red,#ff6b5e);font-weight:600}' +
    '.ap-tab tr.atual td{color:var(--c,#37e6ff);font-weight:700}.ap-bloco h3+.ap-rolar,.ap-bloco .ap-rolar+h3,.ap-bloco .ap-nota+h3{margin-top:14px}' +
    '#ap2.has-alert{box-shadow:0 0 0 2px var(--red,#ff6b5e) inset}' +
    '@media (max-width:560px){.ap-l{grid-template-columns:auto 1fr auto;grid-template-areas:"a b e" "a c d"}.ap-l .ap-ck{grid-area:a}.ap-l .ap-l-info{grid-area:b}.ap-l .ap-tag{grid-area:e;justify-self:end}.ap-l .ap-l-val{grid-area:c;text-align:left}.ap-l .ap-det{grid-area:d;justify-self:end;min-height:40px}.ap-kv{flex-direction:column;gap:2px}.ap-kv b{text-align:left}}';

  var CSS2 = '' +
    '.ap-top h2{font-size:17px}.ap-bol{display:inline-flex;align-items:center;min-height:44px;padding:0 14px;margin-left:auto;border:1px solid var(--c,#37e6ff);border-radius:10px;background:var(--panel2,#0e2938);color:var(--t,#d6f7ff);font-size:14px;font-weight:600;text-decoration:none;white-space:nowrap}' +
    '.ap-top .ap-x{margin-left:0}.ap-bol:hover,.ap-bol:focus-visible{background:var(--c,#37e6ff);color:var(--bg,#02070c)}' +
    '.ap-corpo.larga{max-width:1240px}.ap-2col{display:block}.ap-col-e>*+*{margin-top:12px}' +
    '@media (min-width:1000px){.ap-2col{display:grid;grid-template-columns:minmax(320px,380px) 1fr;gap:24px;align-items:start}.ap-col-e{position:sticky;top:0}}' +
    '.ap-hero{display:flex;flex-direction:column;gap:4px;padding:16px;border:1px solid var(--bd,#37e6ff33);border-radius:16px;background:var(--panel,#081c26)}' +
    '.ap-hero small{color:var(--mut,#7fb7c4);font-size:12px;text-transform:uppercase;letter-spacing:.06em}.ap-hero b{font-size:32px;line-height:1.1}.ap-hero-s{font-size:14px;color:var(--mut,#9cc3cd)}' +
    '.ap-hero.erro{border-color:var(--red,#ff6b5e)}.ap-hero.aviso{border-color:var(--a,#ffb347)}.ap-hero.ok{border-color:var(--ok,#6ee7a8)}' +
    '.ap-hero-a{display:flex;flex-wrap:wrap;gap:8px;margin-top:12px}' +
    '.ap-btn{display:inline-flex;align-items:center;justify-content:center;flex:1 1 auto;min-height:46px;padding:0 16px;border-radius:12px;border:1px solid var(--bd2,#37e6ff55);background:transparent;color:inherit;font:inherit;font-size:15px;font-weight:600;text-decoration:none;cursor:pointer}' +
    '.ap-btn.pri{background:var(--c,#37e6ff);border-color:var(--c,#37e6ff);color:#02141b}.ap-btn:not(.pri):hover{border-color:var(--c,#37e6ff)}' +
    '.ap-minis{display:grid;grid-template-columns:repeat(auto-fit,minmax(104px,1fr));gap:8px}' +
    '.ap-mini{display:flex;flex-direction:column;gap:2px;min-width:0;padding:10px 12px;border:1px solid var(--bd,#37e6ff33);border-radius:12px;background:var(--panel,#081c26)}' +
    '.ap-mini small{color:var(--mut,#7fb7c4);font-size:11px;text-transform:uppercase;letter-spacing:.05em}.ap-mini b{font-size:19px}.ap-mini span{font-size:12px;color:var(--mut,#9cc3cd);overflow-wrap:anywhere}.ap-mini.erro{border-color:var(--red,#ff6b5e)}' +
    '.ap-barra-l{display:flex;flex-wrap:wrap;align-items:center;gap:8px;margin-bottom:10px}.ap-chips{display:flex;flex-wrap:wrap;gap:6px;flex:1 1 auto}' +
    '.ap-chip{display:inline-flex;align-items:center;gap:6px;min-height:42px;padding:0 13px;border-radius:99px;border:1px solid var(--bd2,#37e6ff55);background:transparent;color:var(--mut,#9cc3cd);font:inherit;font-size:14px;cursor:pointer;white-space:nowrap}' +
    '.ap-chip.on{color:var(--t,#d6f7ff);border-color:var(--c,#37e6ff);background:var(--panel2,#0e2938)}.ap-chip b{font-weight:700}' +
    '.ap-lote{margin-bottom:10px;padding:0 12px;border:1px dashed var(--bd2,#37e6ff55);border-radius:12px}.ap-lote summary{display:flex;align-items:center;min-height:46px;cursor:pointer;font-size:14px;color:var(--c,#37e6ff)}' +
    '.ap-lote-f{display:flex;flex-wrap:wrap;gap:8px}.ap-lote select{flex:1 1 220px;min-height:46px;box-sizing:border-box;padding:0 10px;font-size:16px;border-radius:10px;border:1px solid var(--bd2,#37e6ff55);background:var(--panel2,#0e2938);color:var(--t,#d6f7ff)}' +
    '.ap-aviso{display:flex;flex-wrap:wrap;align-items:center;gap:10px;margin-bottom:10px;padding:8px 12px;border:1px solid var(--ok,#6ee7a8);border-radius:12px;font-size:14px}.ap-aviso .ap-btn{flex:0 0 auto;min-height:40px;margin-left:auto}' +
    '.ap-edit-link{display:inline-flex;align-items:center;min-height:44px;padding:0 16px;border-radius:10px;border:1px solid var(--bd2,#37e6ff55);color:inherit;font-size:15px;text-decoration:none}' +
    '.ap-abas{scrollbar-width:none}.ap-abas::-webkit-scrollbar{display:none}.ap-abas button[aria-selected=true]{font-weight:700}' +
    '.ap-pn a,.ap-pn button,.ap-pn summary{-webkit-tap-highlight-color:transparent;touch-action:manipulation}' +
    '@media (max-width:520px){.ap-abas{gap:4px;padding:8px}.ap-abas button{flex:1 1 auto;padding:0 9px;font-size:13.5px}.ap-top{padding:10px 12px;gap:8px}.ap-bol{padding:0 11px}.ap-corpo{padding-left:12px;padding-right:12px}.ap-hero b{font-size:28px}}' +
    '@media (prefers-reduced-motion:reduce){.ap-barra i{transition:none}}';

  var CSS3 = '' +
    '.ap-dif{display:grid;grid-template-columns:repeat(auto-fit,minmax(210px,1fr));gap:10px}.ap-dif>div{display:flex;gap:12px;align-items:flex-start;padding:12px;border:1px solid var(--bd,#37e6ff33);border-radius:12px;background:var(--panel2,#0e2938)}' +
    '.ap-dif i{font-style:normal;font-size:26px;line-height:1.1}.ap-dif p{margin:0;display:flex;flex-direction:column;gap:2px}.ap-dif b{font-size:15px}.ap-dif span{font-size:13px;line-height:1.4;color:var(--mut,#9cc3cd)}' +
    '.ap-links{display:flex;flex-wrap:wrap;gap:8px;margin-top:10px}.ap-links .ap-btn{flex:1 1 210px}' +
    '.ap-sec .ap-hero{margin-bottom:10px}' +
    '@media (max-width:520px){.ap-abas button{padding:0 6px;font-size:13px}.ap-abas button[aria-selected=true]{font-weight:600}}';

  var CSS4 = '' +
    '.ap-planos td:first-child{min-width:210px;white-space:normal}.ap-planos small{display:block;font-size:11.5px;color:var(--mut,#9cc3cd)}.ap-planos .ap-tagp{color:var(--ok,#6ee7a8);font-weight:700}.ap-ruim{color:var(--red,#ff6b5e);font-weight:700}' +
    '.ap-inline{display:flex;flex-direction:column;gap:4px;font-size:12px;color:var(--mut,#9cc3cd);flex:1 1 200px}.ap-inline input{min-height:46px;box-sizing:border-box;padding:0 10px;font-size:16px;border-radius:10px;border:1px solid var(--bd2,#37e6ff55);background:var(--panel2,#0e2938);color:var(--t,#d6f7ff)}' +
    '.ap-alerta{display:flex;flex-direction:column;gap:6px;padding:14px;border:1px solid var(--a,#ffb347);border-radius:16px;background:rgba(255,179,71,.08)}' +
    '.ap-alerta.alto{border-color:var(--red,#ff6b5e);background:rgba(255,107,94,.1)}.ap-alerta>b{font-size:15px}.ap-alerta.alto>b{color:var(--red,#ff6b5e)}' +
    '.ap-alerta p{margin:0;font-size:13.5px;line-height:1.5}.ap-alerta .ap-btn{flex:0 0 auto;align-self:flex-start;margin-top:4px}' +
    '.ap-devido{color:var(--red,#ff6b5e)!important;white-space:nowrap}' +
    '.ap-ver{display:none}@media (max-width:999px){.ap-ver{display:inline-flex}}' +
    '.ap-tl{list-style:none;margin:0;padding:0 0 0 4px}.ap-tl li{position:relative;display:flex;gap:12px;align-items:flex-start;padding:0 0 16px}' +
    '.ap-tl li:last-child{padding-bottom:0}.ap-tl li::before{content:"";position:absolute;left:10px;top:22px;bottom:0;width:2px;background:var(--bd,#37e6ff33)}.ap-tl li:last-child::before{display:none}' +
    '.ap-tl li.feito::before{background:var(--ok,#6ee7a8)}' +
    '.ap-tl i{flex:none;width:22px;height:22px;box-sizing:border-box;border-radius:50%;border:2px solid var(--bd2,#37e6ff55);background:var(--bg,#02070c);display:flex;align-items:center;justify-content:center;font-style:normal;font-size:12px;font-weight:700;color:#02141b;z-index:1}' +
    '.ap-tl li.feito i{background:var(--ok,#6ee7a8);border-color:var(--ok,#6ee7a8)}.ap-tl li.prox i{border-color:var(--c,#37e6ff);box-shadow:0 0 0 4px rgba(55,230,255,.18)}' +
    '.ap-tl div{display:flex;flex-direction:column;gap:2px;min-width:0}.ap-tl b{font-size:14px}.ap-tl li.prox b{color:var(--c,#37e6ff)}.ap-tl small{font-size:12.5px;color:var(--mut,#9cc3cd)}' +
    '.ap-chk-g{border-top:1px solid var(--bd,#37e6ff22);padding:0}.ap-chk-g summary{cursor:pointer;min-height:46px;display:flex;align-items:center;font-size:14px;font-weight:600}' +
    '.ap-chk-i{display:flex;align-items:flex-start;gap:12px;min-height:44px;padding:8px 2px;font-size:14px;line-height:1.45;cursor:pointer}' +
    '.ap-chk-i input{flex:none;width:24px;height:24px;margin-top:0;accent-color:var(--ok,#6ee7a8);cursor:pointer}.ap-chk-i input:checked+span{color:var(--mut,#9cc3cd);text-decoration:line-through}' +
    '.ap-pn :focus-visible{outline:2px solid var(--c,#37e6ff);outline-offset:2px}' +
    '@media print{.ap-pn{position:static!important;background:#fff!important;color:#000!important}.ap-abas,.ap-sync,.ap-x,.ap-bol,.ap-hero-a,.ap-lote,.ap-barra-l,.ap-ver{display:none!important}.ap-corpo{overflow:visible!important;max-width:none!important}}';
  var CSS5 = '' +
    '.ap-croqui-w{max-width:440px;margin:4px auto 2px}.ap-croqui{display:block;width:100%;height:auto}.ap-cq-terreno{fill:var(--panel2,#0e2938);stroke:var(--bd2,#37e6ff55);stroke-width:.5}' +
    '.ap-cq-ala{fill:var(--bd,#37e6ff22);stroke:var(--bd2,#37e6ff55);stroke-width:.4}.ap-cq-ala.alvo{fill:var(--c,#37e6ff);stroke:var(--c,#37e6ff)}.ap-cq-torre.eu .ap-cq-ala{stroke:var(--c,#37e6ff)}' +
    '.ap-cq-letra{font:700 5px system-ui,sans-serif;fill:var(--t,#d6f7ff)}.ap-cq-rot{font:700 3.6px system-ui,sans-serif;fill:var(--c,#37e6ff)}' +
    '.ap-ano{display:flex;justify-content:space-between;align-items:baseline;gap:10px;margin:10px 2px 0;padding:0 2px 4px;border-bottom:1px solid var(--bd2,#37e6ff55);color:var(--c,#37e6ff)}.ap-ano b{font-size:15px;letter-spacing:.06em}.ap-ano span{font-size:12px;color:var(--mut,#9cc3cd)}' +
    '.ap-mapa{display:grid;grid-template-columns:repeat(auto-fill,minmax(46px,1fr));gap:6px;margin:4px 0 10px}' +
    '.ap-pq{min-height:44px;border-radius:10px;border:1px solid #38bdf8;background:#38bdf822;color:var(--t,#d6f7ff);font:inherit;font-size:14px;font-weight:700;cursor:pointer}' +
    '.ap-pq.paga{border-color:#6ee7a8;background:#6ee7a833}.ap-pq.atrasada{border-color:#ff6b5e;background:#ff6b5e33}.ap-pq.hoje{border-color:#ffb347;background:#ffb34733}.ap-pq:hover{filter:brightness(1.25)}' +
    '.ap-passos{display:flex;flex-direction:column;gap:8px}.ap-passo{display:grid;grid-template-columns:28px 1fr auto;gap:10px;align-items:center;padding:10px 12px;border:1px solid var(--bd,#37e6ff33);border-radius:12px;background:var(--panel2,#0e2938);font-size:14px;line-height:1.45}' +
    '.ap-passo i{font-style:normal;width:26px;height:26px;border-radius:50%;display:flex;align-items:center;justify-content:center;font-weight:700;font-size:14px;border:1px solid var(--bd2,#37e6ff55)}' +
    '.ap-passo.erro{border-color:var(--red,#ff6b5e)}.ap-passo.erro i{color:var(--red,#ff6b5e);border-color:var(--red,#ff6b5e)}.ap-passo.aviso{border-color:var(--a,#ffb347)}.ap-passo.aviso i{color:var(--a,#ffb347);border-color:var(--a,#ffb347)}.ap-passo.ok i{color:var(--ok,#6ee7a8);border-color:var(--ok,#6ee7a8)}' +
    '.ap-passo .ap-btn{flex:none;min-height:40px;padding:0 12px;font-size:13.5px}' +
    '@media (max-width:520px){.ap-passo{grid-template-columns:28px 1fr}.ap-passo .ap-btn{grid-column:1/-1}}' +
    '.ap-og-c{position:relative;height:200px}.ap-og-c svg{width:100%;height:200px;display:block}.ap-og-p{position:absolute;width:10px;height:10px;margin:-5px 0 0 -5px;border-radius:50%;background:#6ee7a8;border:2px solid var(--bg,#02070c);pointer-events:auto}' +
    '.ap-og-x{position:relative;height:18px;display:block}.ap-og-x span{position:absolute;top:0;transform:translateX(-50%);white-space:nowrap}.ap-og-x span:first-child{transform:none}' +
    '.ap-r{grid-template-columns:1fr auto}' +
    '.ap-reg{display:flex;flex-direction:column;gap:4px;padding:10px 12px;border:1px solid var(--bd,#37e6ff33);border-radius:12px;background:var(--panel,#081c26)}.ap-reg.aberto{border-color:var(--a,#ffb347)}.ap-reg.resolvido{opacity:.8}' +
    '.ap-reg-t{display:flex;justify-content:space-between;align-items:flex-start;gap:10px}.ap-reg-t b{font-size:15px;overflow-wrap:anywhere}.ap-reg small{color:var(--mut,#9cc3cd);font-size:12.5px}.ap-reg p{margin:2px 0;font-size:14px;line-height:1.45;overflow-wrap:anywhere}' +
    '.ap-reg.resolvido .ap-tag{color:var(--ok,#6ee7a8);border-color:var(--ok,#6ee7a8)}.ap-reg.aberto .ap-tag{color:var(--a,#ffb347);border-color:var(--a,#ffb347)}' +
    '@media (max-width:560px){.ap-l.ap-r{grid-template-columns:1fr auto;grid-template-areas:none}.ap-l.ap-r .ap-l-info,.ap-l.ap-r .ap-det{grid-area:auto}}' +
    '@media print{.ap-passos .ap-btn,.ap-mapa{display:none!important}}';

  var CSS7 = '' +
    '.ap-mapa-w{overflow-x:auto;border:1px solid var(--bd,#37e6ff33);border-radius:10px;background:#20252a}.ap-mapa{display:block;width:100%;min-width:720px;height:auto}' +
    '.ap-un{cursor:pointer}.ap-un rect{stroke:#14181b;stroke-width:1.5}.ap-un text{font:700 14px system-ui,sans-serif;fill:#10161a;pointer-events:none}.ap-un text.claro{fill:#fff}.ap-un.sel rect,.ap-un:focus-visible rect{stroke:#fff;stroke-width:4}' +
    '.ap-pino{stroke:#fff;stroke-width:1.5}.ap-pino.v{fill:#c8102e}.ap-pino.a{fill:#ffd400}.ap-meu{fill:none;stroke:#37e6ff;stroke-width:6;pointer-events:none}' +
    '.ap-torre-n{font:700 17px system-ui,sans-serif;fill:#fff;pointer-events:none}.ap-norte{fill:#fff}.ap-mapa-info{margin:8px 0;font-weight:600}';
  var CSS6 = '' +
    '.ap-hero.dois{flex-direction:row;align-items:center;gap:18px;flex-wrap:wrap;background:linear-gradient(135deg,var(--panel,#081c26),var(--panel2,#0e2938))}' +
    '.ap-hero-t{display:flex;flex-direction:column;gap:4px;flex:1 1 300px;min-width:0}.ap-hero-r{flex:none;margin:0 auto}.ap-hero-r .ap-rosca{width:148px;height:148px}.ap-hero-r .ap-rosca .ctr b{font-size:24px}' +
    '.ap-resumo.tres{grid-template-columns:repeat(3,1fr)}@media (max-width:760px){.ap-resumo.tres{grid-template-columns:repeat(2,1fr)}}@media (max-width:430px){.ap-resumo.tres{grid-template-columns:1fr}}' +
    '.ap-card{position:relative;transition:transform .15s,border-color .15s}.ap-card:hover{transform:translateY(-1px);border-color:var(--bd2,#37e6ff88)}' +
    '.ap-card.com-ic{padding-right:48px}.ap-ic{position:absolute;right:12px;top:12px;width:30px;height:30px;border-radius:9px;display:flex;align-items:center;justify-content:center;font-style:normal;font-size:16px;background:var(--panel2,#0e2938);border:1px solid var(--bd,#37e6ff33)}' +
    '.ap-card.ok .ap-ic{background:#6ee7a822}.ap-card.aviso .ap-ic{background:#ffb34722}.ap-card.erro .ap-ic{background:#ff6b5e22}' +
    '.ap-anos{display:grid;grid-auto-flow:column;grid-auto-columns:1fr;gap:10px;align-items:end;margin:6px 0 10px}' +
    '.ap-ano{display:flex;flex-direction:column;align-items:center;gap:5px;min-height:44px;padding:6px 4px 4px;border-radius:12px;border:1px solid transparent;background:transparent;color:inherit;font:inherit;cursor:pointer}.ap-ano:hover{background:var(--panel2,#0e2938)}' +
    '.ap-ano[aria-pressed=true]{border-color:var(--c,#37e6ff);background:var(--panel2,#0e2938)}.ap-ano small{font-size:12px;color:var(--mut,#9cc3cd);font-variant-numeric:tabular-nums}.ap-ano em{font-style:normal;font-weight:700;font-size:14px}.ap-ano.hoje em::after{content:" · hoje";font-weight:500;font-size:11px;color:var(--c,#37e6ff)}' +
    '.ap-ano-c{display:flex;flex-direction:column;justify-content:flex-end;width:min(64px,80%);height:150px;border-radius:8px 8px 0 0;overflow:hidden;background:rgba(127,183,196,.1)}.ap-ano-c span{display:block;width:100%;min-height:3px}' +
    '.ap-anos-d{min-height:2.8em;font-size:13.5px;color:var(--t,#d6f7ff)}' +
    '.ap-incc{display:flex;flex-direction:column;gap:10px}.ap-incc-s{display:flex;align-items:center;gap:12px;flex-wrap:wrap}.ap-incc-s input{flex:1 1 220px;min-height:44px;accent-color:var(--c,#37e6ff)}.ap-incc-v{min-width:110px;font-size:18px;color:var(--c,#37e6ff);font-variant-numeric:tabular-nums}' +
    '.ap-incc .ap-resumo{margin-bottom:4px}.ap-incc .ap-btn{align-self:flex-start}' +
    '.ap-incc-t tr.atual td{background:rgba(55,230,255,.1);font-weight:600}.ap-bar-mini{height:6px;border-radius:4px;background:rgba(127,183,196,.18);overflow:hidden;margin-bottom:3px;min-width:70px}.ap-bar-mini i{display:block;height:100%;background:var(--a,#ffb347)}.ap-incc-t small{font-size:12px;color:var(--mut,#9cc3cd)}' +
    '.ap-nav{position:sticky;top:-14px;z-index:6;display:flex;gap:6px;overflow-x:auto;padding:8px 0;margin:-6px 0 4px;background:linear-gradient(var(--bg,#02070c) 80%,transparent);scrollbar-width:none}.ap-nav::-webkit-scrollbar{display:none}' +
    '.ap-nav button{flex:none;min-height:38px;padding:0 14px;border-radius:99px;border:1px solid var(--bd2,#37e6ff55);background:var(--panel,#081c26);color:var(--mut,#9cc3cd);font:inherit;font-size:13.5px;cursor:pointer;white-space:nowrap}.ap-nav button:hover,.ap-nav button:focus-visible{color:var(--t,#d6f7ff);border-color:var(--c,#37e6ff)}' +
    '.ap-sec>.ap-bloco{scroll-margin-top:54px}' +
    '.ap-bloco{border-radius:14px}.ap-barra{height:12px}' +
    '@media (max-width:520px){.ap-hero.dois{flex-direction:column-reverse;align-items:stretch}.ap-hero-r .ap-rosca{width:132px;height:132px}.ap-ano-c{height:120px}}';

  function criarPainel() {
    var st = document.createElement('style'); st.textContent = CSS + CSS2 + CSS3 + CSS4 + CSS5 + CSS6 + CSS7; document.head.appendChild(st);
    var abas = [['resumo', 'Resumo'], ['parcelas', 'Parcelas'], ['orcamento', 'Orçamento'], ['obra', 'Obra'], ['contrato', 'Contrato'], ['condominio', 'Condomínio'], ['diario', 'Diário'], ['3d', '3D'], ['memorial', 'Memorial'], ['ajustes', 'Ajustes']];
    U.abas = abas.map(function (a) { return h('button', { type: 'button', role: 'tab', id: 'ap-tab-' + a[0], 'aria-controls': 'ap-painel', 'data-aba': a[0], text: a[1], on: { click: function () { aba = a[0]; editando = null; avisoLote = null; desenhar(); U.corpo.scrollTop = 0; } } }); });
    U.sub = h('small'); U.corpo = h('div', { class: 'ap-corpo', id: 'ap-painel', role: 'tabpanel' }); U.sync = h('div', { class: 'ap-sync', role: 'status', 'aria-live': 'polite', text: sync.texto });
    painel = h('div', { class: 'ap-pn', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Apartamento: parcelas, obra, orçamento e contrato', hidden: true }, [
      h('div', { class: 'ap-top' }, [h('div', {}, [h('h2', { text: 'Meu apartamento' }), U.sub]), h('a', { class: 'ap-bol', href: PORTAL_BOLETOS, target: '_blank', rel: 'noopener noreferrer', title: 'Abrir o portal Obra Prima (boletos)', text: '🧾 Boletos' }), h('button', { type: 'button', class: 'ap-x', 'aria-label': 'Fechar', text: '✕', on: { click: function () { mostrar(false); } } })]),
      h('div', { class: 'ap-abas', role: 'tablist' }, U.abas), U.corpo, U.sync
    ]);
    document.body.appendChild(painel);
    // teclado: setas, Home e End trocam de aba
    painel.querySelector('.ap-abas').addEventListener('keydown', function (e) {
      var k = e.key; if (k !== 'ArrowRight' && k !== 'ArrowLeft' && k !== 'Home' && k !== 'End') return;
      var i = U.abas.indexOf(document.activeElement); if (i < 0) return;
      var j = k === 'Home' ? 0 : k === 'End' ? U.abas.length - 1 : (i + (k === 'ArrowRight' ? 1 : -1) + U.abas.length) % U.abas.length;
      e.preventDefault(); U.abas[j].focus(); U.abas[j].click();
    });
    document.addEventListener('keydown', function (e) {
      if (!aberto) return;
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); if (window.PaulusApto3D && window.PaulusApto3D.fechar && window.PaulusApto3D.fechar()) return; mostrar(false); return; }
      if (e.key !== 'Tab') return;
      // o painel é modal: o Tab dá a volta dentro dele em vez de ir para o chat atrás
      var f = Array.prototype.filter.call(painel.querySelectorAll('a[href],button:not([disabled]),input:not([disabled]):not([hidden]),select,textarea,summary,canvas[tabindex]'), function (x) { return x.offsetParent !== null && x.tabIndex >= 0; });
      if (!f.length) return;
      var i = f.indexOf(document.activeElement), ult = f.length - 1;
      if (e.shiftKey && i <= 0) { e.preventDefault(); f[ult].focus(); }
      else if (!e.shiftKey && (i === ult || i < 0)) { e.preventDefault(); f[0].focus(); }
    }, true);
  }
  function mostrar(v) {
    if (!painel) criarPainel();
    var antes = aberto;
    if (typeof v === 'string') { if (ABAS_OK.indexOf(v) >= 0) aba = v; aberto = true; } else aberto = typeof v === 'boolean' ? v : !aberto;
    painel.hidden = !aberto;
    // botão Voltar do celular fecha o painel (em vez de sair da página): abrir empilha um estado, fechar o desempilha
    try {
      if (aberto && !antes) { history.pushState({ paulusApto: 1 }, ''); histApto = true; }
      else if (!aberto && antes && histApto) { histApto = false; if (history.state && history.state.paulusApto) history.back(); }
    } catch (e) { /* sem History API: só o botão ✕ fecha */ }
    if (!aberto && window.PaulusApto3D) window.PaulusApto3D.parar();
    var b = document.getElementById('ap2'); if (b) { b.setAttribute('aria-expanded', String(aberto)); b.classList.toggle('on', aberto); }
    if (aberto) {
      if (!antes) voltarPara = document.activeElement;
      desenhar(); carregarNuvem();
      try { var sel = painel.querySelector('.ap-abas [aria-selected=true]'); if (sel && !antes) sel.focus(); } catch (e) { /* ok */ }
    } else if (antes) {
      try { var alvo = voltarPara && document.contains(voltarPara) ? voltarPara : b; if (alvo && alvo.focus) alvo.focus(); } catch (e) { /* ok */ }
      voltarPara = null;
    }
  }

  function iniciar() {
    if (window.PaulusCofre) window.PaulusCofre.aoAbrir(function () { var l = lerLocal(); if (l) { estado = l; gravarLocal(); } });
    var local = lerLocal(); if (local) estado = local;
    lerUi();
    var b = document.getElementById('ap2'); if (b) b.addEventListener('click', function () { mostrar(); });
    setTimeout(carregarNuvem, 3000);   // o chat lê estes dados sem a aba ter sido aberta
    window.addEventListener('popstate', function () { if (aberto && histApto) { histApto = false; mostrar(false); } });
    // marca no botão se há parcela em atraso, sem abrir o painel
    try { if (calcular(estado, hojeData()).atrasadas && b) b.classList.add('has-alert'); } catch (e) { /* ok */ }
  }

  // API para a aba Despesas (a parcela do apartamento aparece lá; este painel continua sendo a fonte dos dados)
  var ponteDespesas = {
    parcelas: function () { var e = normalizar(estado); return { n: e.n, valor: e.valor, dia: e.dia, inicio: e.inicio, pag: JSON.parse(JSON.stringify(e.pag)), portal: PORTAL_BOLETOS }; },
    definirPagamento: function (chave, p) {
      if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(String(chave))) return false;
      if (p == null) delete estado.pag[chave]; else estado.pag[chave] = { d: deIso(p.d) ? p.d : '', v: +p.v > 0 ? arred(+p.v) : 0, o: String(p.o || '').slice(0, 300) };
      salvar(); if (aberto) desenhar(); return true;
    },
    restaurarPag: function (pag) { estado.pag = normalizar({ n: estado.n, valor: estado.valor, dia: estado.dia, inicio: estado.inicio, pag: pag }).pag; salvar(); if (aberto) desenhar(); },
    sincronizar: function () { carregarNuvem(); },
    aoMudar: null
  };
  window.PaulusApto = { simularAtraso: simularAtraso, ultimoPorTorre: ultimoPorTorre, unidades: UNIDADES, contarPinos: contarPinos, dados: function () { var h = hojeData(); return { contrato: CONTRATO, memorial: MEMORIAL, site: SITE, portal: PORTAL_BOLETOS, checklist: CHECKLIST, r: calcular(estado, h), orc: orcamento(estado, h), obra: andamentoObra(estado, h), passos: proximosPassos(estado, h) }; }, abrir: mostrar, parcelas: ponteDespesas.parcelas, definirPagamento: ponteDespesas.definirPagamento, restaurarPag: ponteDespesas.restaurarPag, sincronizar: ponteDespesas.sincronizar, aoMudar: null, checklist: CHECKLIST, lerCopia: lerCopia, memorial: MEMORIAL, calcular: calcular, orcamento: orcamento, financiar: financiar, saldoDevedor: saldoDevedor, planosSaldo: planosSaldo, capacidadeFinanciar: capacidadeFinanciar, financiarComExtra: financiarComExtra, normalizar: normalizar, andamentoObra: andamentoObra, proximosPassos: proximosPassos, csvParcelas: csvParcelas, resumoZap: resumoZap, abrir: mostrar, contrato: CONTRATO, padrao: PADRAO };
  if (typeof document !== 'undefined') {
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', iniciar); else iniciar();
  }
})();
