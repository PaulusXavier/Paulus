/* Paulus — botão "Despesas" (#dp) do cabeçalho: contas fixas que se repetem todo mês.
 *
 * Padrão: Energia (dia 4, ~R$ 200, paga na agência virtual da Âmbar), Aluguel (dia 4, R$ 600), Telefone TIM (dia 6, R$ 84), Água e esgoto (dia 14, ~R$ 70) e Academia (dia 30, R$ 150).
 * Mostra o mês (próxima conta, pagas, faltam, em atraso, orçamento), deixa marcar como paga com data/valor/observação,
 * cadastrar outras despesas (fixas, com categoria, lembrete e dados de pagamento) e despesas avulsas de um mês só,
 * filtrar a lista, desfazer o último ajuste, ver o resumo (3, 6, 12 ou 24 meses, por categoria e por despesa),
 * copiar o resumo do mês, restaurar uma cópia (.json) e baixar um calendário (.ics) com lembretes mensais.
 * Também: busca e ordem da lista, calendário e categorias do mês, orçamento por categoria, parcelas, reajuste de valor,
 * estimativa pela média dos últimos pagamentos, pontualidade no resumo e impressão (PDF).
 * Guarda no aparelho (localStorage) e, com o login do Firebase, sincroniza entre aparelhos em
 * paulus_despesas/{uid}/dados/contas (veja docs/DESPESAS.md). Nada passa pelo Worker nem pela IA.
 * Sem innerHTML: todo texto entra por textContent. ES5 de propósito (Safari/Android antigos). */
(function () {
  'use strict';

  var CHAVE = 'paulus_despesas_v1';
  var FS = 'https://firestore.googleapis.com/v1/projects/';
  var AMBAR = 'https://agenciavirtual.ambarenergia-rr.com.br/';
  var DESDE = '2026-12';   // a partir de quando as contas do padrão passam a valer (dezembro/2026)

  var CATS = ['Moradia', 'Contas da casa', 'Assinaturas', 'Saúde', 'Transporte', 'Educação', 'Cartão e dívidas', 'Impostos', 'Outros'];
  var CAT_PADRAO = { agua: 'Contas da casa', internet: 'Contas da casa', energia: 'Contas da casa', aluguel: 'Moradia', tim: 'Contas da casa', academia: 'Saúde' };

  var PADRAO = [
    { id: 'agua', nome: 'Água e esgoto', dia: 14, valor: 70, link: '', desde: DESDE, ate: '', icone: '💧', cat: 'Contas da casa', nota: 'Valor médio. Informe o valor real ao pagar.', aviso: 1 },
    { id: 'energia', nome: 'Energia', dia: 4, valor: 200, link: AMBAR, desde: DESDE, ate: '', icone: '⚡', cat: 'Contas da casa', nota: 'Valor médio. Informe o valor real ao pagar.', aviso: 1 },
    { id: 'aluguel', nome: 'Aluguel', dia: 4, valor: 600, link: '', desde: DESDE, ate: '', icone: '🏠', cat: 'Moradia', nota: '', aviso: 1 }
  ];
  // Despesas acrescentadas depois: entram uma única vez em quem já tem dados salvos (se for excluída, não volta).
  var SEMEAR = [
    { id: 'tim', nome: 'Telefone (TIM)', dia: 6, valor: 84, link: '', desde: DESDE, ate: '', icone: '📱', cat: 'Contas da casa', nota: '', aviso: 1 },
    { id: 'academia', nome: 'Academia', dia: 30, valor: 150, link: '', desde: DESDE, ate: '', icone: '🏋️', cat: 'Saúde', nota: '', aviso: 1 },
    { id: 'ipva-moto', nome: 'IPVA da moto (Yamaha FZ15 ABS 2023)', dia: 27, valor: 0, link: 'https://www.detran.rr.gov.br/cidadao/financeiro', desde: '2027-02', ate: '', icone: '🏍️', cat: 'Impostos', nota: 'Anual. Data pelo padrão de 2026 (cota única com 10% de desconto até 27/02; parcelas a partir de 31/03). O calendário de 2027 ainda não saiu: confira e informe o valor (alíquota de moto 2% da Fipe) na consulta de débitos do Detran-RR.', aviso: 7, freq: 12 },
    { id: 'crp-anuidade', nome: 'Anuidade do CRP-20', dia: 31, valor: 519.21, link: '', desde: '2027-01', ate: '', icone: '🧠', cat: 'Impostos', nota: 'Anuidade 2027 (ata de 29/08/2026): R$ 610,83. Cota única com 15% de desconto até 31/01/2027 = R$ 519,21. Sem desconto: R$ 610,83 até 28/02 ou 31/03/2027, ou 5 parcelas de R$ 122,17 (último dia de jan a mai/2027).', aviso: 7, freq: 12 }
  ];
  // Ajuste único das contas fixas (14/12/2026): dia e valor novos para quem já tinha as contas salvas com os dias/valores antigos.
  // Vale uma vez (marca em "semeados"); depois disso o que você editar na aba Contas é respeitado. Pagamentos já registrados não mudam.
  var AJUSTE_FIXAS = 'ajuste-fixas-2026-12';
  var NOVAS_FIXAS = { agua: { dia: 14, valor: 70 }, energia: { dia: 4, valor: 200 }, aluguel: { dia: 4, valor: 600 }, tim: { nome: 'Telefone (TIM)', dia: 6, valor: 84 }, academia: { dia: 30, valor: 150 } };

  // ---------------------------------------------------------------- utilidades (puras)
  function z(n) { return (n < 10 ? '0' : '') + n; }
  function chaveMes(ano, mes) { return ano + '-' + z(mes); }
  function dataIso(d) { return d.getFullYear() + '-' + z(d.getMonth() + 1) + '-' + z(d.getDate()); }
  function deIso(s) { var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(s || '')); return m ? new Date(+m[1], +m[2] - 1, +m[3]) : null; }
  function br(d) { if (typeof d === 'string') d = deIso(d); return d ? z(d.getDate()) + '/' + z(d.getMonth() + 1) + '/' + d.getFullYear() : ''; }
  function moeda(v) { return 'R$ ' + (Math.round((+v || 0) * 100) / 100).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }
  function arred(v) { return Math.round(v * 100) / 100; }
  function dias(a, b) { return Math.round((b.getTime() - a.getTime()) / 86400000); }
  function limpa(d) { return new Date(d.getFullYear(), d.getMonth(), d.getDate()); }
  var MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
  var CURTO = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
  function ehMes(s) { return /^\d{4}-(0[1-9]|1[0-2])$/.test(String(s || '')); }
  function mesNome(k) { return ehMes(k) ? MESES[+k.slice(5, 7) - 1] + ' de ' + k.slice(0, 4) : String(k); }
  function mesCurto(k) { return ehMes(k) ? CURTO[+k.slice(5, 7) - 1] + '/' + k.slice(2, 4) : String(k); }
  function deslocar(k, n) { var t = (+k.slice(0, 4)) * 12 + (+k.slice(5, 7) - 1) + n; return chaveMes(Math.floor(t / 12), (t % 12) + 1); }
  function mesDe(d) { return chaveMes(d.getFullYear(), d.getMonth() + 1); }
  function ultimoDia(k) { return new Date(+k.slice(0, 4), +k.slice(5, 7), 0).getDate(); }
  function dataVenc(k, dia) { return new Date(+k.slice(0, 4), +k.slice(5, 7) - 1, Math.min(dia, ultimoDia(k))); }   // dia 29 a 31 em mês curto vence no último dia
  function textoPrazo(f) { return f === 0 ? 'vence hoje' : f > 0 ? 'em ' + f + (f === 1 ? ' dia' : ' dias') : 'atrasada há ' + (-f) + (f === -1 ? ' dia' : ' dias'); }
  function novoId() { return 'c' + Date.now().toString(36) + Math.floor(Math.random() * 1296).toString(36); }
  function compacto(v) { return v >= 1000 ? (Math.round(v / 100) / 10).toString().replace('.', ',') + 'k' : String(Math.round(v)); }
  function pctVar(novo, ant) { return ant > 0 ? Math.round((novo - ant) / ant * 100) : 0; }
  function maiuscula(t) { return t.charAt(0).toUpperCase() + t.slice(1); }

  var FREQS = [1, 2, 3, 4, 6, 12];
  var FREQ_ROTULO = { 1: 'Todo mês', 2: 'A cada 2 meses', 3: 'A cada 3 meses (trimestral)', 4: 'A cada 4 meses', 6: 'A cada 6 meses (semestral)', 12: 'Uma vez por ano (anual)' };
  function nMeses(a, b) { return (+b.slice(0, 4)) * 12 + (+b.slice(5, 7)) - ((+a.slice(0, 4)) * 12 + (+a.slice(5, 7))); }
  // A despesa vence neste mês? Respeita "desde", "até" e a periodicidade (o mês de "desde" é o primeiro vencimento).
  function ocorre(c, chave) {
    if (chave < c.desde || (c.ate && chave > c.ate)) return false;
    var f = c.freq || 1; return f === 1 || nMeses(c.desde, chave) % f === 0;
  }
  function textoFreq(c) { var f = c.freq || 1; return f === 1 ? '' : (f === 12 ? 'todo ano' : 'a cada ' + f + ' meses'); }

  function normalizarConta(c, usados) {
    if (!c || typeof c !== 'object') return null;
    var nome = String(c.nome || '').trim().slice(0, 60); if (!nome) return null;
    var dia = Math.floor(+c.dia); if (!(dia >= 1 && dia <= 31)) dia = 1;
    var valor = +c.valor > 0 ? arred(Math.min(+c.valor, 1e7)) : 0;
    var link = String(c.link || '').trim(); if (!/^https:\/\/[^\s]+$/.test(link) || link.length > 300) link = '';
    var desde = ehMes(c.desde) ? c.desde : DESDE;
    var ate = ehMes(c.ate) && c.ate >= desde ? c.ate : '';
    var parcelas = Math.floor(+c.parcelas); if (!(parcelas >= 2 && parcelas <= 360)) parcelas = 0;
    var freq = Math.floor(+c.freq); if (FREQS.indexOf(freq) < 0) freq = 1;   // a cada quantos meses vence (1 = todo mês)
    if (parcelas) ate = deslocar(desde, (parcelas - 1) * freq);   // despesa parcelada: o último mês sai do número de parcelas
    var reaj = [];
    (Array.isArray(c.reaj) ? c.reaj : []).slice(0, 12).forEach(function (r) { if (r && ehMes(r.de) && +r.v > 0) reaj.push({ de: r.de, v: arred(Math.min(+r.v, 1e7)) }); });
    reaj.sort(function (a, b) { return a.de < b.de ? -1 : (a.de > b.de ? 1 : 0); });
    var icone = String(c.icone || '').trim().slice(0, 4) || '💳';
    var cat = CATS.indexOf(c.cat) >= 0 ? c.cat : (CAT_PADRAO[c.id] || 'Outros');
    var nota = String(c.nota || '').trim().slice(0, 200);
    var aviso = Math.floor(+c.aviso); if (!(aviso >= 0 && aviso <= 7)) aviso = 1;
    var id = /^[a-z0-9_-]{1,40}$/i.test(String(c.id || '')) ? String(c.id) : novoId();
    while (usados[id]) id = novoId();
    usados[id] = 1;
    return { id: id, nome: nome, dia: dia, valor: valor, link: link, desde: desde, ate: ate, icone: icone, cat: cat, nota: nota, aviso: aviso, parcelas: parcelas, reaj: reaj, freq: freq };
  }

  // Despesa avulsa: vale só para um mês (ex.: IPTU, conserto, matrícula).
  function normalizarExtra(x, usados) {
    if (!x || typeof x !== 'object') return null;
    var nome = String(x.nome || '').trim().slice(0, 60); if (!nome) return null;
    var dia = Math.floor(+x.dia); if (!(dia >= 1 && dia <= 31)) dia = 1;
    var valor = +x.valor > 0 ? arred(Math.min(+x.valor, 1e7)) : 0;
    var icone = String(x.icone || '').trim().slice(0, 4) || '🧾';
    var cat = CATS.indexOf(x.cat) >= 0 ? x.cat : 'Outros';
    var id = /^[a-z0-9_-]{1,40}$/i.test(String(x.id || '')) ? String(x.id) : novoId();
    while (usados[id]) id = novoId();
    usados[id] = 1;
    return { id: id, nome: nome, dia: dia, valor: valor, icone: icone, cat: cat };
  }

  function normalizar(e) {
    e = e && typeof e === 'object' ? e : {};
    var usados = {}, contas = [], extras = {};
    (Array.isArray(e.contas) ? e.contas : JSON.parse(JSON.stringify(PADRAO))).slice(0, 40).forEach(function (c) { var n = normalizarConta(c, usados); if (n) contas.push(n); });
    var semeados = (Array.isArray(e.semeados) ? e.semeados : []).filter(function (i) { return /^[a-z0-9_-]{1,40}$/i.test(String(i)); }).slice(0, 40);

    var ex = e.extras && typeof e.extras === 'object' ? e.extras : {};
    Object.keys(ex).forEach(function (k) {
      if (!ehMes(k) || !Array.isArray(ex[k])) return;
      var l = []; ex[k].slice(0, 40).forEach(function (x) { var n = normalizarExtra(x, usados); if (n) l.push(n); });
      if (l.length) extras[k] = l;
    });
    var pag = {};
    Object.keys(e.pag || {}).forEach(function (k) {
      var mes = e.pag[k]; if (!ehMes(k) || !mes || typeof mes !== 'object') return;
      Object.keys(mes).forEach(function (id) {
        var p = mes[id]; if (!/^[a-z0-9_-]{1,40}$/i.test(id) || !p || typeof p !== 'object') return;
        (pag[k] = pag[k] || {})[id] = { d: deIso(p.d) ? p.d : '', v: +p.v > 0 ? arred(+p.v) : 0, o: String(p.o || '').slice(0, 300) };
      });
    });
    var orcamento = +e.orcamento > 0 ? arred(Math.min(+e.orcamento, 1e8)) : 0;
    var orcCat = {};
    if (e.orcCat && typeof e.orcCat === 'object') CATS.forEach(function (c) { var v = +e.orcCat[c]; if (v > 0) orcCat[c] = arred(Math.min(v, 1e8)); });
    var renda = +e.renda > 0 ? arred(Math.min(+e.renda, 1e9)) : 0, reserva = +e.reserva > 0 ? arred(Math.min(+e.reserva, 1e10)) : 0, meta = +e.meta > 0 ? arred(Math.min(+e.meta, 1e9)) : 0;
    return { contas: contas, semeados: semeados, pag: pag, extras: extras, orcamento: orcamento, orcCat: orcCat, renda: renda, reserva: reserva, meta: meta, atualizado: +e.atualizado || 0 };
  }

  // Acrescenta uma única vez as despesas de SEMEAR (TIM, academia, IPVA da moto, anuidade do CRP) a quem já tem dados; o que for excluído depois não volta.
  // Depois aplica, também uma única vez, o ajuste de dia e valor das contas fixas (NOVAS_FIXAS) e tira a "Internet" antiga
  // (dia 2, sem valor) quando ela nunca teve pagamento registrado: o TIM já cobre internet e telefone.
  function semear(e) {
    var usados = {}; e.contas.forEach(function (c) { usados[c.id] = 1; });
    SEMEAR.forEach(function (s0) {
      if (e.semeados.indexOf(s0.id) >= 0) return;
      e.semeados.push(s0.id);
      if (!usados[s0.id]) { var n = normalizarConta(JSON.parse(JSON.stringify(s0)), usados); if (n) e.contas.push(n); }
    });
    if (e.semeados.indexOf(AJUSTE_FIXAS) < 0) {
      e.semeados.push(AJUSTE_FIXAS);
      e.contas.forEach(function (c) {
        var n = NOVAS_FIXAS[c.id]; if (!n) return;
        c.dia = n.dia; c.valor = n.valor; if (n.nome) c.nome = n.nome;
        if (c.id === 'agua' || c.id === 'energia') { if (!c.nota) c.nota = 'Valor médio. Informe o valor real ao pagar.'; }
        c.reaj = [];   // reajustes antigos (se houver) sobrescreveriam o valor novo
      });
      var pagou = Object.keys(e.pag || {}).some(function (k) { return e.pag[k] && e.pag[k].internet; });
      if (!pagou) e.contas = e.contas.filter(function (c) { return !(c.id === 'internet' && !(c.valor > 0) && c.dia === 2); });
    }
    return e;
  }

  function contaDoExtra(x, chave) {
    return { id: x.id, nome: x.nome, dia: x.dia, valor: x.valor, link: '', desde: chave, ate: chave, icone: x.icone, cat: x.cat, nota: '', aviso: 1, extra: true };
  }

  // Valor padrão de uma despesa em um mês, considerando os reajustes (ex.: aluguel que sobe em março).
  function valorEm(c, chave) {
    var v = c.valor, l = c.reaj || [], i;
    for (i = 0; i < l.length; i++) { if (l[i].de <= chave) v = l[i].v; }
    return v;
  }
  // Estimativa para despesa de valor variável (água, energia): média dos últimos 3 valores pagos nos 12 meses anteriores.
  function estimativa(e, id, chave, lim) {
    var s = 0, n = 0, i, k, p;
    lim = lim || 12;   // despesa que não é mensal olha mais longe (3 anos)
    for (i = 1; i <= lim && n < 3; i++) { k = deslocar(chave, -i); p = (e.pag[k] || {})[id]; if (p && p.v > 0) { s += p.v; n++; } }
    return n ? arred(s / n) : 0;
  }

  // Parcela do apartamento: os dados moram no painel Apartamento (fonte única). Aqui ela entra como uma despesa a mais
  // (conta virtual, nunca gravada neste documento) e o pagamento marcado aqui é gravado lá, e vice-versa.
  var APTO_ID = 'apto-parcela';
  function aptoApi() {
    try { var A = typeof window !== 'undefined' ? window.PaulusApto : null; return A && typeof A.parcelas === 'function' && typeof A.definirPagamento === 'function' ? A : null; } catch (e) { return null; }
  }
  function comApto(e) {
    if (e.contas.some(function (c) { return c.id === APTO_ID; })) return e;
    var A = aptoApi(), a = null; if (!A) return e;
    try { a = A.parcelas(); } catch (x) { return e; }
    if (!a || !(a.n >= 1) || !(a.valor > 0) || !ehMes(a.inicio)) return e;
    var conta = { id: APTO_ID, nome: 'Parcela do apartamento', dia: a.dia, valor: a.valor, link: a.portal && /^https:\/\//.test(a.portal) ? a.portal : '', desde: a.inicio, ate: deslocar(a.inicio, a.n - 1), icone: '🏠', cat: 'Moradia', nota: '', aviso: 1, parcelas: a.n >= 2 ? a.n : 0, reaj: [] };
    var pag = {}; Object.keys(e.pag).forEach(function (k) { pag[k] = Object.assign({}, e.pag[k]); });
    Object.keys(a.pag || {}).forEach(function (k) { if (ehMes(k)) (pag[k] = pag[k] || {})[APTO_ID] = a.pag[k]; });
    return Object.assign({}, e, { contas: e.contas.concat([conta]), pag: pag });
  }

  // As despesas de um mês (fixas e avulsas), em ordem de dia, com a situação em relação a "hoje".
  function itensDoMes(estado, chave, hoje) {
    var e = comApto(normalizar(estado)), h = limpa(hoje), out = [];
    function montar(c0) {
      var c = c0.dia > ultimoDia(chave) ? Object.assign({}, c0, { dia: ultimoDia(chave) }) : c0;   // dia 30 em fevereiro vira 28/29
      var fr = c.freq || 1, mesAnt = deslocar(chave, -fr);   // o "mês anterior" de uma despesa trimestral é 3 meses atrás
      var venc = dataVenc(chave, c.dia), p = (e.pag[chave] || {})[c.id], f = dias(h, venc), pg = p && deIso(p.d), a = (e.pag[mesAnt] || {})[c.id];
      var prev = valorEm(c, chave), prevAnt = valorEm(c, mesAnt), parc = 0;
      if (c.parcelas > 0) parc = Math.floor(nMeses(c.desde, chave) / fr) + 1;
      return {
        conta: c, id: c.id, chave: chave, venc: venc, vencIso: dataIso(venc), previsto: prev, pago: p ? (p.v > 0 ? p.v : prev) : 0,
        estimado: (!p && !(prev > 0)) ? estimativa(e, c.id, chave, fr > 1 ? 36 : 12) : 0,   // média dos últimos pagamentos, só para quem não tem valor padrão
        parcela: parc, parcelas: c.parcelas || 0,
        dataPago: p ? p.d : '', obs: p ? p.o : '', status: p ? 'paga' : (f < 0 ? 'atrasada' : (f === 0 ? 'hoje' : 'pendente')), falta: f,
        atraso: pg ? Math.max(0, dias(venc, pg)) : 0,   // dias de atraso com que foi paga
        ant: a ? (a.v > 0 ? a.v : prevAnt) : 0,         // quanto foi pago no mês anterior (para comparar)
        extra: !!c.extra, cat: c.cat
      };
    }
    e.contas.forEach(function (c) {
      if (!ocorre(c, chave)) return;
      out.push(montar(c));
    });
    (e.extras[chave] || []).forEach(function (x) { out.push(montar(contaDoExtra(x, chave))); });
    out.sort(function (a, b) { return (a.conta.dia - b.conta.dia) || (a.conta.nome < b.conta.nome ? -1 : a.conta.nome > b.conta.nome ? 1 : 0); });
    return out;
  }

  function resumoMes(itens) {
    var abertas = itens.filter(function (x) { return x.status !== 'paga'; }), pagas = itens.filter(function (x) { return x.status === 'paga'; });
    var atrasadas = itens.filter(function (x) { return x.status === 'atrasada'; });
    var soma = function (l, f) { return arred(l.reduce(function (s, x) { return s + f(x); }, 0)); };
    var pago = soma(pagas, function (x) { return x.pago; }), aPagar = soma(abertas, function (x) { return x.previsto; });
    return {
      n: itens.length, pagas: pagas.length, abertas: abertas.length, atrasadas: atrasadas.length,
      pago: pago, aPagar: aPagar, total: arred(pago + aPagar),
      semValor: abertas.filter(function (x) { return !(x.previsto > 0); }).length,
      estimado: soma(abertas, function (x) { return x.previsto > 0 ? 0 : x.estimado; }),   // soma das estimativas (não entra em aPagar nem em total)
      semEstimativa: abertas.filter(function (x) { return !(x.previsto > 0) && !(x.estimado > 0); }).length,
      proxima: abertas.length ? abertas[0] : null, pct: itens.length ? Math.round(pagas.length / itens.length * 100) : 0
    };
  }

  // O primeiro mês em que existe alguma despesa (fixa ou avulsa).
  function primeiroMes(e) {
    var ks = e.contas.map(function (c) { return c.desde; }).concat(Object.keys(e.extras || {}));
    return ks.length ? ks.sort()[0] : '';
  }

  // Tudo o que venceu e não foi marcado como pago, de todos os meses (do mais antigo ao mais novo).
  function atrasadasGeral(estado, hoje) {
    var e = comApto(normalizar(estado)), lista = [], fim = mesDe(hoje), k = primeiroMes(e), i = 0;
    if (!k) return lista;
    while (k <= fim && i < 240) { itensDoMes(e, k, hoje).forEach(function (x) { if (x.status === 'atrasada') lista.push(x); }); k = deslocar(k, 1); i++; }
    return lista;
  }

  // Últimos n meses (terminando no mês de "hoje"): quanto foi pago e quanto ainda se espera pagar.
  function historico(estado, hoje, n) {
    var e = comApto(normalizar(estado)), fim = mesDe(hoje), out = [], i;
    for (i = n - 1; i >= 0; i--) {
      var k = deslocar(fim, -i), itens = itensDoMes(e, k, hoje), r = resumoMes(itens), por = {}, cat = {}, av = 0;
      itens.forEach(function (x) {
        if (x.status !== 'paga') return;
        por[x.id] = x.pago; cat[x.cat] = arred((cat[x.cat] || 0) + x.pago);
        if (x.extra) av = arred(av + x.pago);
      });
      out.push({ chave: k, itens: itens, n: r.n, pagas: r.pagas, pago: r.pago, aPagar: r.aPagar, porConta: por, porCat: cat, avulsas: av });
    }
    return out;
  }

  // O último valor realmente pago de uma despesa antes do mês dado (procura até 12 meses para trás).
  function ultimoPago(estado, id, chave) {
    var e = comApto(normalizar(estado)), i, k, p, c = e.contas.filter(function (x) { return x.id === id; })[0], lim = c && (c.freq || 1) > 1 ? 36 : 12;
    for (i = 1; i <= lim; i++) { k = deslocar(chave, -i); p = (e.pag[k] || {})[id]; if (p && p.v > 0) return { valor: p.v, mes: k }; }
    return null;
  }

  // Média dos últimos pagamentos de uma despesa antes do mês dado (0 se não houver).
  function mediaPaga(estado, id, chave) { var e = normalizar(estado), c = e.contas.filter(function (x) { return x.id === id; })[0]; return estimativa(e, id, chave, c && (c.freq || 1) > 1 ? 36 : 12); }

  // O mês por categoria: quanto já foi pago, quanto falta (valor padrão) e quanto se estima para as de valor variável.
  function categoriasDoMes(itens) {
    var m = {}, out = [];
    itens.forEach(function (x) {
      var c = m[x.cat] = m[x.cat] || { cat: x.cat, n: 0, pago: 0, aPagar: 0, estimado: 0 };
      c.n++;
      if (x.status === 'paga') c.pago = arred(c.pago + x.pago);
      else if (x.previsto > 0) c.aPagar = arred(c.aPagar + x.previsto);
      else c.estimado = arred(c.estimado + x.estimado);
    });
    Object.keys(m).forEach(function (k) { m[k].total = arred(m[k].pago + m[k].aPagar + m[k].estimado); out.push(m[k]); });
    out.sort(function (a, b) { return (b.total - a.total) || (a.cat < b.cat ? -1 : 1); });
    return out;
  }

  // Quantas despesas do período foram pagas até o vencimento e quanto foi o atraso das outras.
  function pontualidade(hist) {
    var pagas = 0, emDia = 0, soma = 0, atrasadas = 0, maior = 0;
    hist.forEach(function (m) {
      m.itens.forEach(function (x) {
        if (x.status !== 'paga' || !x.dataPago) return;
        pagas++;
        if (x.atraso > 0) { atrasadas++; soma += x.atraso; if (x.atraso > maior) maior = x.atraso; } else emDia++;
      });
    });
    return { pagas: pagas, emDia: emDia, atrasadas: atrasadas, pct: pagas ? Math.round(emDia / pagas * 100) : 0, mediaAtraso: atrasadas ? Math.round(soma / atrasadas) : 0, maior: maior };
  }

  // Texto pronto para colar no WhatsApp ou em notas: o mês, despesa por despesa, e os totais.
  function montarTexto(estado, chave, hoje) {
    var itens = itensDoMes(estado, chave, hoje), r = resumoMes(itens), e = normalizar(estado);
    var L = ['Despesas de ' + mesNome(chave)];
    if (!itens.length) L.push('Nenhuma despesa neste mês.');
    itens.forEach(function (x) {
      var v = x.status === 'paga' ? (x.pago > 0 ? ' — ' + moeda(x.pago) : '') : (x.previsto > 0 ? ' — ' + moeda(x.previsto) : '');
      var nomeT = x.conta.nome + (x.parcelas ? ' (' + x.parcela + '/' + x.parcelas + ')' : '');
      var s = x.status === 'paga' ? '✅ ' + nomeT + v + ' (paga' + (x.dataPago ? ' em ' + br(x.dataPago) : '') + ')'
        : (x.status === 'atrasada' ? '⚠️ ' : '⏳ ') + nomeT + v + ' (' + (x.status === 'atrasada' ? 'venceu' : 'vence') + ' ' + z(x.venc.getDate()) + '/' + z(x.venc.getMonth() + 1) + ')';
      L.push(s);
    });
    if (itens.length) {
      L.push('');
      L.push('Pago: ' + moeda(r.pago) + ' (' + r.pagas + ' de ' + r.n + ')');
      if (r.abertas) L.push('A pagar: ' + (r.aPagar > 0 ? moeda(r.aPagar) : 'valores a informar') + (r.aPagar > 0 && r.semValor ? ' (+ ' + r.semValor + ' sem valor)' : ''));
      if (e.orcamento > 0) L.push('Orçamento: ' + moeda(e.orcamento) + ' · previsto no mês: ' + moeda(r.total));
    }
    return L.join('\n');
  }

  // Despesas que ainda vão vencer nos próximos n dias (a partir de hoje), de qualquer mês, em ordem de data, com faixas de 7, 14 e n dias.
  function proximosDias(estado, hoje, n) {
    n = n || 30; var h = limpa(hoje), fim = new Date(h.getTime()); fim.setDate(fim.getDate() + n);
    var e = comApto(normalizar(estado)), k = mesDe(h), ultimo = mesDe(fim), lista = [], i = 0;
    while (k <= ultimo && i < 4) {
      itensDoMes(e, k, hoje).forEach(function (x) { var f = dias(h, x.venc); if (x.status !== 'paga' && f >= 0 && f <= n) lista.push(x); });
      k = deslocar(k, 1); i++;
    }
    lista.sort(function (a, b) { return a.venc.getTime() - b.venc.getTime() || (a.conta.nome < b.conta.nome ? -1 : 1); });
    function valor(x) { return x.previsto > 0 ? x.previsto : x.estimado; }
    function faixa(rot, de, ate) {
      var l = lista.filter(function (x) { return x.falta >= de && x.falta <= ate; });
      return { rot: rot, de: de, ate: ate, itens: l, total: arred(l.reduce(function (t, x) { return t + valor(x); }, 0)), semValor: l.filter(function (x) { return !(valor(x) > 0); }).length };
    }
    var faixas = [faixa('Esta semana (até 7 dias)', 0, 7), faixa('Semana seguinte (8 a 14 dias)', 8, 14), faixa('Resto do período (15 a ' + n + ' dias)', 15, n)].filter(function (f) { return f.itens.length; });
    return { n: n, itens: lista, total: arred(lista.reduce(function (t, x) { return t + valor(x); }, 0)), semValor: lista.filter(function (x) { return !(valor(x) > 0); }).length, faixas: faixas };
  }

  // Projeção dos próximos n meses (a partir do atual): o que já está comprometido, mês a mês, pelo valor padrão ou pela média.
  function projecao(estado, hoje, n) {
    n = n || 12; var e = comApto(normalizar(estado)), k0 = mesDe(hoje), out = [], i;
    for (i = 0; i < n; i++) {
      var k = deslocar(k0, i), itens = itensDoMes(e, k, hoje), tot = 0, sem = 0;
      itens.forEach(function (x) { var v = x.status === 'paga' ? x.pago : (x.previsto > 0 ? x.previsto : x.estimado); tot += v; if (!(v > 0)) sem++; });
      out.push({ chave: k, total: arred(tot), n: itens.length, semValor: sem });
    }
    var total = arred(out.reduce(function (t, m) { return t + m.total; }, 0)), caro = out.reduce(function (a, m) { return m.total > a.total ? m : a; }, out[0]);
    return { meses: out, total: total, media: arred(total / n), maisCaro: caro };
  }

  // O que muda nos próximos n meses: despesa que termina (alívio), que começa e reajuste de valor.
  function eventosFuturos(estado, hoje, n) {
    n = n || 12; var e = comApto(normalizar(estado)), k0 = mesDe(hoje), kf = deslocar(k0, n - 1), ev = [];
    e.contas.forEach(function (c) {
      var fr = c.freq || 1;
      if (c.ate && c.ate >= k0 && c.ate <= kf) { var fimMes = deslocar(c.ate, 1); if (fimMes <= kf) ev.push({ tipo: 'termina', mes: fimMes, nome: c.nome, valor: valorEm(c, c.ate), freq: fr }); }
      if (c.desde > k0 && c.desde <= kf) ev.push({ tipo: 'comeca', mes: c.desde, nome: c.nome, valor: valorEm(c, c.desde), freq: fr });
      (c.reaj || []).forEach(function (r) { if (r.de > k0 && r.de <= kf) { var ant = valorEm(c, deslocar(r.de, -1)); ev.push({ tipo: 'reajuste', mes: r.de, nome: c.nome, valor: r.v, antes: ant, freq: fr }); } });
    });
    ev.sort(function (a, b) { return a.mes < b.mes ? -1 : a.mes > b.mes ? 1 : 0; });
    return ev;
  }

  // Contas que não vencem todo mês (IPVA, anuidade do conselho, IPTU, seguro…): o próximo vencimento de cada uma,
  // o valor esperado (padrão, média ou último pago) e quanto separar por mês para não ser pego de surpresa.
  // porMes = valor ÷ intervalo (quanto custa por mês no ano); guardar = valor ÷ meses que faltam até o vencimento.
  function periodicas(estado, hoje) {
    var e = comApto(normalizar(estado)), h = limpa(hoje), k0 = mesDe(h), out = [];
    e.contas.forEach(function (c) {
      var fr = c.freq || 1; if (fr < 2) return;
      var i, k, it = null;
      for (i = 0; i < 36 && !it; i++) {
        k = deslocar(k0, i); if (!ocorre(c, k)) continue;
        var x = itensDoMes(e, k, hoje).filter(function (y) { return y.id === c.id && !y.extra; })[0];
        if (x && x.status !== 'paga') it = x;
      }
      if (!it) return;
      var ult = ultimoPago(e, c.id, it.chave);
      var valor = it.previsto > 0 ? it.previsto : (it.estimado > 0 ? it.estimado : (ult ? ult.valor : 0));
      var fonte = it.previsto > 0 ? 'padrao' : (it.estimado > 0 ? 'media' : (ult ? 'ultimo' : 'sem'));
      var falta = dias(h, it.venc), meses = Math.max(1, nMeses(k0, it.chave));
      out.push({ id: c.id, nome: c.nome, icone: c.icone, cat: c.cat, freq: fr, chave: it.chave, venc: it.venc, vencIso: it.vencIso, falta: falta, status: it.status,
        valor: valor, fonte: fonte, porMes: arred(valor / fr), guardar: falta < 0 ? arred(valor) : arred(valor / meses), meses: meses });
    });
    out.sort(function (a, b) { return a.venc.getTime() - b.venc.getTime() || (a.nome < b.nome ? -1 : 1); });
    var porMes = arred(out.reduce(function (t, x) { return t + x.porMes; }, 0)), guardar = arred(out.reduce(function (t, x) { return t + x.guardar; }, 0));
    return { itens: out, porMes: porMes, guardar: guardar, semValor: out.filter(function (x) { return !(x.valor > 0); }).length };
  }

  // Renda e reserva: quanto do mês já está comprometido, quanto sobra e por quantos meses a reserva cobre as despesas.
  function planejamento(estado, hoje) {
    var e = normalizar(estado), r = resumoMes(itensDoMes(e, mesDe(hoje), hoje)), comp = arred(r.total + r.estimado), pr = projecao(e, hoje, 12);
    return {
      renda: e.renda, reserva: e.reserva, meta: e.meta, comprometido: comp, sobra: e.renda > 0 ? arred(e.renda - comp) : 0, pct: e.renda > 0 ? Math.round(comp / e.renda * 100) : 0,
      mediaMensal: pr.media, mesesReserva: e.reserva > 0 && pr.media > 0 ? Math.round(e.reserva / pr.media * 10) / 10 : 0
    };
  }

  // ---------------------------------------------------------------- estado + armazenamento
  var estado = semear(normalizar(null)), aberto = false, painel = null, aba = 'mes', mes = mesDe(new Date()), editando = null, contaEd = null, confirmaExcluir = null, erroForm = '', U = {};
  var filtro = 'todas', periodo = 12, avulsaForm = null, recente = null, restaurar = null;
  var busca = '', ordem = 'dia', catFiltro = '', diaSel = 0, detAberto = {};
  var sync = { ligado: false, texto: 'Só neste aparelho', sujo: false, temporizador: null, carregando: false };

  function lerLocal() { try { var s = localStorage.getItem(CHAVE); var C = window.PaulusCofre; if (C && s) s = C.abrir(s); return s ? semear(normalizar(JSON.parse(s))) : null; } catch (e) { return null; } }
  function gravarLocal() { try { var C = window.PaulusCofre, t = JSON.stringify(estado); if (C && !C.aberto()) return; localStorage.setItem(CHAVE, C ? C.selar(t) : t); } catch (e) { /* sem armazenamento: continua na memória */ } }

  function jwt(token) { try { var p = String(token).split('.')[1].replace(/-/g, '+').replace(/_/g, '/'); return JSON.parse(decodeURIComponent(escape(atob(p + '==='.slice((p.length + 3) % 4))))); } catch (e) { return null; } }
  function sessao() {
    var S = window.PaulusSessao;
    if (!S || !S.firebase || typeof S.token !== 'function') return Promise.reject(new Error('sem-login'));
    return Promise.resolve(S.token()).then(function (t) {
      var c = t && jwt(t);
      if (!c || !c.aud || !(c.user_id || c.sub)) throw new Error('sem-login');
      return { t: t, url: FS + encodeURIComponent(c.aud) + '/databases/(default)/documents/paulus_despesas/' + encodeURIComponent(c.user_id || c.sub) + '/dados/contas' };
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
  function dizer(texto, tipo) { sync.texto = texto; if (U.sync) { U.sync.textContent = texto; U.sync.className = 'dp-sync' + (tipo ? ' ' + tipo : ''); } }
  function erroSync(e) {
    var m = e && e.message;
    if (m === 'sem-login') dizer('Só neste aparelho (entre com o login do Firebase para sincronizar)', 'aviso');
    else if (m === 'regra') dizer('O Firebase recusou: falta publicar a regra (docs/DESPESAS.md). Salvo só neste aparelho.', 'erro');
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
    marcarBotao();
    try { if (window.PaulusAgenda && window.PaulusAgenda.avisosMudaram) window.PaulusAgenda.avisosMudaram(); } catch (e) { /* sem agenda */ }   // reagenda os avisos de vencimento
  }
  function carregarNuvem(silencioso) {
    if (sync.carregando || sync.temporizador) return; sync.carregando = true;
    var claro = false;
    chamar('GET').then(function (d) {
      var C = window.PaulusCofre, j = d && d.fields && d.fields.json;
      if (!C) return d;
      return C.abrirAsync(j && j.stringValue).then(function (t) { if (j) { claro = !C.cifrado(j.stringValue); j.stringValue = t; } return d; });
    }).then(function (d) {
      sync.carregando = false; sync.ligado = true;
      var f = d && d.fields, remoto = null;
      try { remoto = f && f.json ? semear(normalizar(JSON.parse(f.json.stringValue))) : null; } catch (e) { remoto = null; }
      if (remoto && remoto.atualizado > estado.atualizado) {
        if (silencioso === true && (editando || contaEd || avulsaForm || restaurar)) return;   // em segundo plano, não apaga o que está sendo digitado
        estado = remoto; gravarLocal(); desenhar(); marcarBotao(); dizer('Sincronizado (dados mais novos de outro aparelho)', 'ok'); }
      else if (!remoto || remoto.atualizado < estado.atualizado) { estado.atualizado = estado.atualizado || Date.now(); enviar(); }
      else dizer('Sincronizado', 'ok');
      if (claro && !sync.temporizador && remoto && remoto.atualizado >= estado.atualizado) enviar();   // regrava cifrado o que estava em claro
    }, function (e) { sync.carregando = false; if (silencioso !== true) erroSync(e); });
  }

  // ---------------------------------------------------------------- tela (peças)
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
  function hojeData() { return new Date(); }
  function fmtNum(v) { return v > 0 ? String(v.toFixed(2)).replace('.', ',') : ''; }
  function lerNum(t) {
    t = String(t || '').trim().replace(/[^\d.,-]/g, ''); if (!t) return 0;
    if (t.indexOf(',') >= 0) t = t.replace(/\./g, '').replace(',', '.');
    else if (!/^\d+\.\d{1,2}$/.test(t)) t = t.replace(/\./g, '');
    var v = parseFloat(t); return v > 0 ? v : 0;
  }
  function rotuloLink(c) { return c.id === APTO_ID ? '🧾 Pegar boleto (Obra Prima)' : c.link === AMBAR ? '⚡ Abrir a Âmbar' : '🔗 Abrir o site'; }
  function marcarBotao() {
    if (typeof document === 'undefined') return;
    var b = document.getElementById('dp'); if (!b) return;
    try { b.classList.toggle('has-alert', atrasadasGeral(estado, hojeData()).length > 0); } catch (e) { /* ok */ }
  }
  function baixarArquivo(nome, tipo, texto) {
    try {
      var b = new Blob([texto], { type: tipo }), a = document.createElement('a');
      a.href = URL.createObjectURL(b); a.download = nome; document.body.appendChild(a); a.click();
      setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 500);
    } catch (e) { avisar('Este navegador não deixou baixar o arquivo.'); }
  }
  function copiar(texto, ok) {
    function plano() {
      try {
        var t = document.createElement('textarea'); t.value = texto; t.setAttribute('readonly', ''); t.style.cssText = 'position:fixed;top:0;left:0;opacity:0';
        document.body.appendChild(t); t.select(); var r = document.execCommand('copy'); t.remove();
        avisar(r ? ok : 'Não consegui copiar neste navegador.');
      } catch (e) { avisar('Não consegui copiar neste navegador.'); }
    }
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(texto).then(function () { avisar(ok); }, plano); else plano();
  }

  // Aviso curto no pé da tela, com "Desfazer" quando há uma cópia do estado anterior.
  function avisar(msg, snap, snapApto) {
    if (!U.toast) return;
    clearTimeout(U.tt); U.toast.textContent = '';
    U.toast.appendChild(h('span', { text: msg }));
    if (snap) U.toast.appendChild(h('button', { type: 'button', text: 'Desfazer', on: { click: function () {
      var antes; try { antes = normalizar(JSON.parse(snap)); } catch (e) { return; }
      estado = antes; salvar(); if (snapApto && aptoApi()) { try { aptoApi().restaurarPag(JSON.parse(snapApto)); } catch (e2) { /* ok */ } } U.toast.hidden = true; editando = null; contaEd = null; avulsaForm = null; desenhar();
    } } }));
    U.toast.hidden = false;
    U.tt = setTimeout(function () { U.toast.hidden = true; }, snap ? 8000 : 4000);
  }
  // Faz uma mudança, salva, redesenha e oferece desfazer.
  function mudar(msg, fn) {
    var snap = JSON.stringify(estado), A = aptoApi(), sa = '';
    try { sa = A ? JSON.stringify(A.parcelas().pag) : ''; } catch (e) { sa = ''; }
    fn(); salvar(); desenhar();
    if (msg) avisar(msg, snap, sa);
  }
  function gravaPag(chave, id, v) {
    if (id === APTO_ID) { var A = aptoApi(); if (A) A.definirPagamento(chave, v); return; }
    (estado.pag[chave] = estado.pag[chave] || {})[id] = v;
  }
  function tirarPag(chave, id) {
    if (id === APTO_ID) { var A = aptoApi(); if (A) A.definirPagamento(chave, null); return; }
    if (!estado.pag[chave]) return;
    delete estado.pag[chave][id];
    if (!Object.keys(estado.pag[chave]).length) delete estado.pag[chave];
  }
  function idsUsados(menos) {
    var u = {}; estado.contas.forEach(function (x) { if (x.id !== menos) u[x.id] = 1; });
    Object.keys(estado.extras).forEach(function (k) { estado.extras[k].forEach(function (x) { if (x.id !== menos) u[x.id] = 1; }); });
    return u;
  }
  function seletorCat(valor) {
    var s = h('select', { 'aria-label': 'Categoria' }, CATS.map(function (c) { return h('option', { value: c, text: c }); }));
    s.value = CATS.indexOf(valor) >= 0 ? valor : 'Outros';
    return s;
  }

  var ROTULO = { paga: 'Paga', atrasada: 'Em atraso', hoje: 'Vence hoje', pendente: 'A vencer' };
  function ico(c, grande) { return h('span', { class: 'dp-ico' + (grande ? ' g' : ''), 'aria-hidden': 'true', text: c.icone }); }
  function anel(pct, centro, sub) {
    var NS = 'http://www.w3.org/2000/svg', svg = document.createElementNS(NS, 'svg'), a = document.createElementNS(NS, 'circle'), b = document.createElementNS(NS, 'circle');
    svg.setAttribute('viewBox', '0 0 42 42'); svg.setAttribute('aria-hidden', 'true');
    [a, b].forEach(function (c) { c.setAttribute('cx', 21); c.setAttribute('cy', 21); c.setAttribute('r', 15.9155); c.setAttribute('fill', 'none'); c.setAttribute('stroke-width', 4.6); svg.appendChild(c); });
    a.setAttribute('stroke', 'rgba(127,183,196,.22)'); b.setAttribute('stroke', 'currentColor'); b.setAttribute('stroke-linecap', 'round'); b.setAttribute('stroke-dasharray', pct + ' ' + (100 - pct)); b.setAttribute('stroke-dashoffset', 25);
    return h('div', { class: 'dp-anel', role: 'img', 'aria-label': sub + ': ' + centro }, [svg, h('div', { class: 'ctr' }, [h('b', { text: centro })])]);
  }
  function mini(rotulo, valor, nota, cls) { return h('div', { class: 'dp-mini' + (cls ? ' ' + cls : '') }, [h('small', { text: rotulo }), h('b', { text: valor }), nota ? h('span', { text: nota }) : null]); }
  function chipsDe(lista, atual, aoEscolher) {
    return h('div', { class: 'dp-filtros', role: 'group' }, lista.map(function (f) {
      return h('button', { type: 'button', class: 'dp-fc' + (atual === f[0] ? ' on' : ''), 'aria-pressed': String(atual === f[0]), on: { click: function () { aoEscolher(f[0]); } } },
        [f[1], f[2] != null ? h('b', { text: String(f[2]) }) : null]);
    }));
  }
  function variacao(x) {
    if (!(x.status === 'paga' && x.ant > 0 && x.pago > 0)) return null;
    var p = pctVar(x.pago, x.ant); if (!p) return null;
    return h('small', { class: 'dp-var ' + (p > 0 ? 'up' : 'down'), title: 'Em relação ao mês anterior (' + moeda(x.ant) + ')', text: (p > 0 ? '▲ ' : '▼ ') + Math.abs(p) + '% vs mês anterior' });
  }

  // ---------------------------------------------------------------- aba Mês
  function trocarMes(k) { mes = k; editando = null; avulsaForm = null; diaSel = 0; desenhar(true); }
  function navMes() {
    var atual = mesDe(hojeData());
    function ir(k) { trocarMes(k); }
    var pick = h('input', { type: 'month', class: 'dp-mespick', value: mes, 'aria-label': 'Escolher o mês', on: {
      change: function () { if (ehMes(pick.value)) ir(pick.value); },
      click: function () { try { if (pick.showPicker) pick.showPicker(); } catch (e) { /* o navegador abre sozinho */ } }
    } });
    return h('div', { class: 'dp-nav' }, [
      h('button', { type: 'button', class: 'dp-btn', 'aria-label': 'Mês anterior', text: '‹', on: { click: function () { ir(deslocar(mes, -1)); } } }),
      h('div', { class: 'dp-nav-t' }, [h('b', { text: maiuscula(mesNome(mes)) }), mes === atual ? h('small', { text: 'mês atual' }) : h('small', { text: 'toque para escolher' }), pick]),
      h('button', { type: 'button', class: 'dp-btn', 'aria-label': 'Próximo mês', text: '›', on: { click: function () { ir(deslocar(mes, 1)); } } }),
      mes !== atual ? h('button', { type: 'button', class: 'dp-btn pri dp-hoje', text: 'Hoje', on: { click: function () { ir(atual); } } }) : null
    ]);
  }
  function hero(itens, r) {
    var p = r.proxima;
    if (!itens.length) return h('div', { class: 'dp-hero' }, [h('small', { text: mesNome(mes) }), h('b', { text: 'Sem despesas' }), h('span', { class: 'dp-hero-s', text: 'Nenhuma despesa vale para este mês. Veja a aba Contas ou adicione uma despesa avulsa.' })]);
    if (!p) return h('div', { class: 'dp-hero ok' }, [h('div', { class: 'dp-hero-top' }, [h('span', { class: 'dp-ico g', 'aria-hidden': 'true', text: '✅' }), h('div', { class: 'dp-hero-t' }, [h('small', { text: mesNome(mes) }), h('b', { text: 'Tudo pago' }), h('span', { class: 'dp-hero-s', text: r.n + (r.n === 1 ? ' despesa paga' : ' despesas pagas') + (r.pago > 0 ? ' · ' + moeda(r.pago) : '') })])])]);
    var cls = p.status === 'atrasada' ? 'erro' : (p.falta <= 2 ? 'aviso' : 'ok');
    var extra = r.atrasadas > 1 ? ' · mais ' + (r.atrasadas - 1) + ' em atraso' : '';
    var botoes = [];
    if (p.conta.link) botoes.push(h('a', { class: 'dp-btn pri', href: p.conta.link, target: '_blank', rel: 'noopener noreferrer', text: rotuloLink(p.conta) }));
    botoes.push(h('button', { type: 'button', class: 'dp-btn', text: '✓ Registrar pagamento', on: { click: function () {
      editando = p.id; desenhar();
      try { var e = U.corpo.querySelector('.dp-edit'); if (e && e.scrollIntoView) e.scrollIntoView({ block: 'center' }); } catch (x) { /* ok */ }
    } } }));
    if (p.conta.nota) botoes.push(h('button', { type: 'button', class: 'dp-btn', text: '📋 Copiar dados', title: 'Copia Pix, código de barras ou número do cliente', on: { click: function () { copiar(p.conta.nota, 'Dados de pagamento copiados.'); } } }));
    return h('div', { class: 'dp-hero ' + cls }, [
      h('div', { class: 'dp-hero-top' }, [ico(p.conta, true), h('div', { class: 'dp-hero-t' }, [
        h('small', { text: (p.status === 'atrasada' ? 'Em atraso' : 'Próxima despesa') }),
        h('b', { text: p.conta.nome }),
        h('span', { class: 'dp-pill ' + cls, text: textoPrazo(p.falta) + extra })
      ])]),
      h('div', { class: 'dp-hero-v' }, [h('span', { text: 'dia ' + br(p.venc) + (p.parcelas ? ' · parcela ' + p.parcela + '/' + p.parcelas : '') }), h('b', { title: p.previsto > 0 || !(p.estimado > 0) ? null : 'Estimativa: média dos últimos pagamentos', text: p.previsto > 0 ? moeda(p.previsto) : (p.estimado > 0 ? '≈ ' + moeda(p.estimado) : 'valor a informar') })]),
      h('div', { class: 'dp-hero-a' }, botoes)
    ]);
  }
  function orcBarra(r) {
    var o = estado.orcamento; if (!(o > 0) || !r.n) return null;
    var usado = arred(r.total + r.estimado), pct = Math.round(usado / o * 100), cls = pct > 100 ? 'erro' : (pct >= 85 ? 'aviso' : 'ok');
    return h('div', { class: 'dp-orc ' + cls }, [
      h('div', { class: 'dp-prog-t' }, [h('span', { text: 'Orçamento do mês' }), h('b', { text: moeda(usado) + ' de ' + moeda(o) })]),
      h('div', { class: 'dp-barra', role: 'img', 'aria-label': 'Previsto no mês: ' + pct + '% do orçamento' }, [h('i', { style: 'width:' + Math.min(100, pct) + '%' })]),
      h('small', { text: (pct > 100 ? 'Passou ' + moeda(usado - o) + ' do orçamento.' : 'Ainda cabem ' + moeda(o - usado) + '.') + (r.estimado > 0 ? ' Inclui ≈ ' + moeda(r.estimado) + ' estimados pela média dos últimos pagamentos.' : '') + (r.semEstimativa ? ' Valores a informar (sem histórico) não entram na conta.' : '') })
    ]);
  }

  function editor(x) {
    var p = (comApto(estado).pag[x.chave] || {})[x.id] || {}, ult = ultimoPago(estado, x.id, x.chave);
    var data = h('input', { type: 'date', value: p.d || dataIso(hojeData()), 'aria-label': 'Data do pagamento' });
    var valor = h('input', { type: 'text', inputmode: 'decimal', value: fmtNum(p.v || x.previsto), placeholder: 'ex.: 189,90', 'aria-label': 'Valor pago em reais' });
    var obs = h('input', { type: 'text', maxlength: '300', value: p.o || '', placeholder: 'Observação (ex.: pago no PIX, 2ª via)', 'aria-label': 'Observação' });
    function ler() { var v = lerNum(valor.value); return { d: data.value, v: v > 0 ? arred(v) : x.previsto, o: obs.value.trim() }; }
    function gravar() {
      var v = ler();
      mudar('Pagamento de ' + x.conta.nome + ' registrado.', function () { gravaPag(x.chave, x.id, v); editando = null; recente = null; });
    }
    function cancelar() {
      if (recente === x.chave + ':' + x.id) { tirarPag(x.chave, x.id); salvar(); }   // marcou a caixa e desistiu de informar o valor
      editando = null; recente = null; desenhar();
    }
    [data, valor, obs].forEach(function (i) { i.addEventListener('keydown', function (ev) { if (ev.key === 'Enter') { ev.preventDefault(); gravar(); } else if (ev.key === 'Escape') { ev.stopPropagation(); cancelar(); } }); });
    var media = mediaPaga(estado, x.id, x.chave), base = media > 0 ? media : (ult ? ult.valor : 0);
    var alertaV = h('div', { class: 'larga dp-dica dp-alerta-v', role: 'status', 'aria-live': 'polite' });
    function conferirValor() {
      var v = lerNum(valor.value), pctv = base > 0 && v > 0 ? Math.round((v - base) / base * 100) : 0;
      alertaV.textContent = pctv >= 25 ? '⚠ ' + pctv + '% acima do usual (' + moeda(base) + '). Confira a conta antes de pagar: pode ser consumo alto, multa, juros ou cobrança indevida.' : (pctv <= -40 ? 'ℹ ' + Math.abs(pctv) + '% abaixo do usual (' + moeda(base) + '). Confira se é o valor certo.' : '');
      alertaV.style.display = alertaV.textContent ? '' : 'none';
    }
    valor.addEventListener('input', conferirValor); conferirValor();
    function atalhoData(t, v) { return h('button', { type: 'button', text: t, on: { click: function () { data.value = v; data.focus(); } } }); }
    var ontem = hojeData(); ontem.setDate(ontem.getDate() - 1);
    return h('div', { class: 'dp-edit' }, [
      h('label', {}, [h('span', { text: 'Pago em' }), data]), h('label', {}, [h('span', { text: 'Valor pago (R$)' }), valor]), h('label', { class: 'larga' }, [h('span', { text: 'Observação' }), obs]),
      h('div', { class: 'larga dp-dica' }, [h('span', { text: 'Pago em:' }), atalhoData('Hoje', dataIso(hojeData())), atalhoData('No vencimento', x.vencIso), atalhoData('Ontem', dataIso(ontem))]),
      alertaV,
      ult ? h('div', { class: 'larga dp-dica' }, [h('span', { text: 'Último valor pago: ' + moeda(ult.valor) + ' (' + mesCurto(ult.mes) + ')' }), h('button', { type: 'button', text: 'Usar este valor', on: { click: function () { valor.value = fmtNum(ult.valor); valor.focus(); } } })]) : null,
      media > 0 && (!ult || Math.abs(media - ult.valor) >= 0.01) ? h('div', { class: 'larga dp-dica' }, [h('span', { text: 'Média dos últimos pagamentos: ' + moeda(media) }), h('button', { type: 'button', text: 'Usar a média', on: { click: function () { valor.value = fmtNum(media); valor.focus(); } } })]) : null,
      h('div', { class: 'dp-edit-b' }, [
        h('button', { type: 'button', class: 'pri', text: x.status === 'paga' ? 'Salvar' : 'Marcar como paga', on: { click: gravar } }),
        x.conta.link ? h('a', { class: 'dp-edit-link', href: x.conta.link, target: '_blank', rel: 'noopener noreferrer', text: rotuloLink(x.conta) }) : null,
        x.conta.nota ? h('button', { type: 'button', text: '📋 Copiar dados', on: { click: function () { copiar(x.conta.nota, 'Dados de pagamento copiados.'); } } }) : null,
        x.status === 'paga' ? h('button', { type: 'button', text: 'Desmarcar pagamento', on: { click: function () { mudar('Pagamento de ' + x.conta.nome + ' desmarcado.', function () { tirarPag(x.chave, x.id); editando = null; }); } } }) : null,
        x.extra ? h('button', { type: 'button', text: 'Alterar despesa', on: { click: function () { editando = null; avulsaForm = x.id; desenhar(); } } }) : null,
        h('button', { type: 'button', text: 'Cancelar', on: { click: cancelar } })
      ])
    ]);
  }

  // Despesa avulsa (vale só para o mês que está na tela).
  function formAvulsa(c, nova) {
    var nome = h('input', { type: 'text', maxlength: '60', value: c.nome, placeholder: 'ex.: IPTU, conserto da geladeira', 'aria-label': 'Nome da despesa avulsa' });
    var icone = h('input', { type: 'text', maxlength: '4', value: c.icone, 'aria-label': 'Ícone (emoji)' });
    var dia = h('input', { type: 'number', min: '1', max: '31', inputmode: 'numeric', value: String(c.dia), 'aria-label': 'Dia do vencimento' });
    var valor = h('input', { type: 'text', inputmode: 'decimal', value: fmtNum(c.valor), placeholder: 'opcional', 'aria-label': 'Valor em reais' });
    var cat = seletorCat(c.cat), msg = h('p', { class: 'dp-erro', role: 'alert', text: erroForm });
    var jaPaga = nova ? h('input', { type: 'checkbox', 'aria-label': 'Já paguei esta conta' }) : null;
    function gravar() {
      var d = { id: c.id, nome: nome.value.trim(), dia: Math.floor(+dia.value), valor: lerNum(valor.value), icone: icone.value.trim(), cat: cat.value };
      if (!d.nome) { erroForm = 'Escreva o nome da despesa.'; msg.textContent = erroForm; nome.focus(); return; }
      if (!(d.dia >= 1 && d.dia <= 31)) { erroForm = 'O dia do vencimento vai de 1 a 31.'; msg.textContent = erroForm; dia.focus(); return; }
      var n = normalizarExtra(d, idsUsados(c.id)), k = mes;
      if (!n) { erroForm = 'Não consegui salvar essa despesa.'; msg.textContent = erroForm; return; }
      mudar(nova ? 'Despesa avulsa adicionada.' : 'Despesa avulsa alterada.', function () {
        var l = estado.extras[k] = estado.extras[k] || [];
        if (nova) l.push(n); else estado.extras[k] = l.map(function (y) { return y.id === c.id ? n : y; });
        if (nova && jaPaga && jaPaga.checked && n.valor > 0) {   // "já paguei": registra o pagamento na data do vencimento, com o valor informado
          var dv = dataVenc(k, n.dia), hj = hojeData(); if (dv > hj) dv = hj;
          gravaPag(k, n.id, { d: dataIso(dv), v: n.valor, o: '' });
        }
        avulsaForm = null; erroForm = '';
      });
    }
    [nome, dia, valor, icone].forEach(function (i) { i.addEventListener('keydown', function (ev) { if (ev.key === 'Enter') { ev.preventDefault(); gravar(); } }); });
    return h('div', { class: 'dp-form' }, [
      h('label', { class: 'larga' }, [h('span', { text: 'Despesa avulsa em ' + mesNome(mes) }), nome]),
      h('label', {}, [h('span', { text: 'Dia (1 a 31)' }), dia]), h('label', {}, [h('span', { text: 'Valor (R$)' }), valor]),
      h('label', {}, [h('span', { text: 'Categoria' }), cat]), h('label', {}, [h('span', { text: 'Ícone' }), icone]),
      jaPaga ? h('label', { class: 'larga dp-ja' }, [jaPaga, h('span', { text: ' Já paguei (precisa de valor)' })]) : null,
      msg,
      h('div', { class: 'dp-edit-b' }, [
        h('button', { type: 'button', class: 'pri', text: nova ? 'Adicionar' : 'Salvar', on: { click: gravar } }),
        h('button', { type: 'button', text: 'Cancelar', on: { click: function () { avulsaForm = null; erroForm = ''; desenhar(); } } }),
        nova ? null : h('button', { type: 'button', class: 'perigo', text: 'Excluir', on: { click: function () {
          var k = mes;
          mudar('Despesa avulsa excluída.', function () {
            estado.extras[k] = (estado.extras[k] || []).filter(function (y) { return y.id !== c.id; });
            if (!estado.extras[k].length) delete estado.extras[k];
            tirarPag(k, c.id); avulsaForm = null; editando = null;
          });
        } } })
      ])
    ]);
  }

  function listaMes(itens, total) {
    var corpo = h('div', { class: 'dp-lista', role: 'list' });
    if (!total) corpo.appendChild(h('p', { class: 'dp-nota', text: 'Nenhuma despesa cadastrada para este mês.' }));
    else if (!itens.length) corpo.appendChild(h('p', { class: 'dp-nota', text: 'Nenhuma despesa nesta situação.' }));
    itens.forEach(function (x) {
      var marcado = x.status === 'paga';
      var cx = h('input', { type: 'checkbox', class: 'dp-ck', 'data-foco': 'ck:' + x.id, checked: marcado, 'aria-label': x.conta.nome + ' (' + br(x.venc) + ') paga', on: { change: function () {
        if (cx.checked) {
          mudar(x.conta.nome + ' marcada como paga.', function () {
            gravaPag(x.chave, x.id, { d: dataIso(hojeData()), v: x.previsto, o: '' });
            if (x.previsto > 0) { editando = null; recente = null; } else { editando = x.id; recente = x.chave + ':' + x.id; }
          });
        } else mudar('Pagamento de ' + x.conta.nome + ' desmarcado.', function () { tirarPag(x.chave, x.id); editando = null; });
      } } });
      var partes = [];
      if (x.extra) partes.push('avulsa');
      if (x.parcelas) partes.push('parcela ' + x.parcela + '/' + x.parcelas);
      partes.push('dia ' + z(x.conta.dia) + '/' + x.chave.slice(5, 7));
      partes.push(marcado ? 'paga em ' + (x.dataPago ? br(x.dataPago) : '—') + (x.atraso > 0 ? ' (' + x.atraso + (x.atraso === 1 ? ' dia' : ' dias') + ' depois do vencimento)' : '') : textoPrazo(x.falta));
      if (x.obs) partes.push(x.obs);
      var info = h('div', { class: 'dp-l-info' }, [h('b', { text: x.conta.nome }), h('small', { text: partes.join(' · ') })]);
      var valorTxt = h('div', { class: 'dp-l-val' }, [h('b', { title: marcado || x.previsto > 0 || !(x.estimado > 0) ? null : 'Estimativa: média dos últimos pagamentos', text: marcado ? (x.pago > 0 ? moeda(x.pago) : '—') : (x.previsto > 0 ? moeda(x.previsto) : (x.estimado > 0 ? '≈ ' + moeda(x.estimado) : 'a informar')) }), variacao(x)]);
      var acoes = h('div', { class: 'dp-l-a' }, [
        x.conta.nota ? h('button', { type: 'button', class: 'dp-det', title: 'Copiar dados de pagamento (Pix, código de barras…)', 'aria-label': 'Copiar dados de pagamento de ' + x.conta.nome, text: '📋', on: { click: function () { copiar(x.conta.nota, 'Dados de pagamento copiados.'); } } }) : null,
        x.conta.link ? h('a', { class: 'dp-det', href: x.conta.link, target: '_blank', rel: 'noopener noreferrer', title: rotuloLink(x.conta), 'aria-label': rotuloLink(x.conta) + ' (' + x.conta.nome + ')', text: '↗' }) : null,
        h('button', { type: 'button', class: 'dp-det', 'data-foco': 'ed:' + x.id, 'aria-expanded': String(editando === x.id), 'aria-label': 'Detalhes de ' + x.conta.nome, text: '✎', on: { click: function () { editando = editando === x.id ? null : x.id; recente = null; avulsaForm = null; desenhar(); } } })
      ]);
      corpo.appendChild(h('div', { class: 'dp-l ' + x.status + (x.status === 'pendente' && x.falta <= 2 ? ' perto' : ''), role: 'listitem' }, [cx, h('div', { class: 'dp-l-main' }, [ico(x.conta), info]), h('span', { class: 'dp-tag', text: ROTULO[x.status] }), valorTxt, acoes]));
      if (editando === x.id) corpo.appendChild(editor(x));
      if (avulsaForm === x.id) corpo.appendChild(formAvulsa(x.conta, false));
    });
    return corpo;
  }

  function semAcento(t) {
    t = String(t || '').toLowerCase();
    try { if (t.normalize) t = t.normalize('NFD').replace(/[\u0300-\u036f]/g, ''); } catch (e) { /* sem normalize: compara como está */ }
    return t;
  }
  function pesoSituacao(x) { return x.status === 'atrasada' ? 0 : (x.status === 'hoje' ? 1 : (x.status === 'pendente' ? 2 : 3)); }
  function valorDe(x) { return x.status === 'paga' ? x.pago : (x.previsto > 0 ? x.previsto : x.estimado); }
  function ordenar(l) {
    var o = l.slice();
    o.sort(function (a, b) {
      var r = 0, na = semAcento(a.conta.nome), nb = semAcento(b.conta.nome);
      if (ordem === 'valor') r = valorDe(b) - valorDe(a);
      else if (ordem === 'nome') r = na < nb ? -1 : (na > nb ? 1 : 0);
      else if (ordem === 'situacao') r = pesoSituacao(a) - pesoSituacao(b);
      return r || (a.conta.dia - b.conta.dia) || (na < nb ? -1 : (na > nb ? 1 : 0));
    });
    return o;
  }
  // Bloco recolhível que lembra se estava aberto (a tela é redesenhada a cada toque; sem isso ele fecharia sozinho no celular).
  function detalhes(chave, padrao, filhos, extra) {
    var d = h('details', { class: 'dp-bloco dp-det-bloco' + (extra ? ' ' + extra : ''), open: detAberto[chave] != null ? detAberto[chave] : padrao }, filhos);
    d.addEventListener('toggle', function () { detAberto[chave] = d.open; });
    return d;
  }
  function imprimir() { try { window.print(); } catch (e) { avisar('Este navegador não abriu a impressão.'); } }

  // Mini calendário do mês: dias com despesa viram botões coloridos pela pior situação do dia; tocar filtra a lista.
  function calendarioMes(itens) {
    var ano = +mes.slice(0, 4), m = +mes.slice(5, 7) - 1, inicio = new Date(ano, m, 1).getDay(), nd = new Date(ano, m + 1, 0).getDate(), hoje = hojeData(), porDia = {}, i, d;
    var grade = h('div', { class: 'dp-cal', role: 'group', 'aria-label': 'Calendário de ' + mesNome(mes) + '. Toque num dia com despesa para filtrar a lista.' });
    itens.forEach(function (x) { (porDia[x.conta.dia] = porDia[x.conta.dia] || []).push(x); });
    ['D', 'S', 'T', 'Q', 'Q', 'S', 'S'].forEach(function (t) { grade.appendChild(h('span', { class: 'dp-cal-h', 'aria-hidden': 'true', text: t })); });
    for (i = 0; i < inicio; i++) grade.appendChild(h('span', { class: 'dp-cal-v', 'aria-hidden': 'true' }));
    function dia(n) {
      var l = porDia[n], agora = mes === mesDe(hoje) && n === hoje.getDate(), st = 'paga', nomes;
      if (!l) { grade.appendChild(h('span', { class: 'dp-cal-d' + (agora ? ' agora' : ''), text: String(n) })); return; }
      l.forEach(function (x) { if (pesoSituacao(x) < pesoSituacao({ status: st })) st = x.status; });
      nomes = l.map(function (x) { return x.conta.nome; }).join(', ');
      grade.appendChild(h('button', { type: 'button', class: 'dp-cal-d tem ' + st + (agora ? ' agora' : '') + (diaSel === n ? ' sel' : ''), 'data-foco': 'cal:' + n, 'aria-pressed': String(diaSel === n), title: 'Dia ' + n + ': ' + nomes, 'aria-label': 'Dia ' + n + ': ' + nomes + '. ' + ROTULO[st] + '.', on: { click: function () { diaSel = diaSel === n ? 0 : n; editando = null; desenhar(); } } }, [String(n), l.length > 1 ? h('i', { text: String(l.length) }) : null]));
    }
    for (d = 1; d <= nd; d++) dia(d);
    return grade;
  }
  function blocoCalendario(itens) {
    if (!itens.length) return null;
    return detalhes('cal', window.innerWidth >= 1000, [
      h('summary', { text: 'Calendário do mês' }), calendarioMes(itens),
      h('p', { class: 'dp-nota', text: 'Vermelho: em atraso. Laranja: vence hoje. Azul: a vencer. Verde: paga. Toque num dia para ver só as despesas dele.' })
    ], 'dp-sem-print');
  }
  // O mês por categoria, com barra contra o orçamento da categoria (se houver); tocar filtra a lista.
  function blocoCategorias(itens) {
    var cs = categoriasDoMes(itens), temOrc = false, totalMes;
    if (!cs.length) return null;
    cs.forEach(function (c) { if (estado.orcCat[c.cat] > 0) temOrc = true; });
    if (cs.length < 2 && !temOrc) return null;
    totalMes = cs.reduce(function (t, c) { return t + c.total; }, 0) || 1;
    return detalhes('cat', temOrc || window.innerWidth >= 1000, [h('summary', { text: 'Por categoria neste mês' })].concat(cs.map(function (c) {
      var o = estado.orcCat[c.cat] || 0, base = o > 0 ? o : totalMes, pct = Math.round(c.total / base * 100), cls = o > 0 ? (pct > 100 ? 'erro' : (pct >= 85 ? 'aviso' : 'ok')) : 'ok', ativo = catFiltro === c.cat;
      return h('button', { type: 'button', class: 'dp-cat dp-cat-b ' + cls + (ativo ? ' on' : ''), 'data-foco': 'cat:' + c.cat, 'aria-pressed': String(ativo), title: ativo ? 'Mostrar todas as categorias' : 'Mostrar só ' + c.cat, on: { click: function () { catFiltro = ativo ? '' : c.cat; editando = null; desenhar(); } } }, [
        h('span', { text: c.cat + (c.n > 1 ? ' (' + c.n + ')' : '') }),
        h('b', { text: moeda(c.total) + (o > 0 ? ' de ' + moeda(o) : ' · ' + pct + '%') }),
        h('div', { class: 'dp-barra', role: 'img', 'aria-label': c.cat + ': ' + pct + (o > 0 ? '% do orçamento da categoria' : '% do mês') }, [h('i', { style: 'width:' + Math.min(100, pct) + '%' })])
      ]);
    })));
  }

  // Renda: quanto do mês já está comprometido e quanto sobra.
  function blocoRenda() {
    var pl = planejamento(estado, hojeData()); if (!(pl.renda > 0)) return null;
    var cls = pl.pct > 100 ? 'erro' : (pl.pct >= 70 ? 'aviso' : 'ok');
    return h('div', { class: 'dp-orc ' + cls }, [
      h('div', { class: 'dp-prog-t' }, [h('span', { text: 'Renda do mês' }), h('b', { text: moeda(pl.comprometido) + ' de ' + moeda(pl.renda) })]),
      h('div', { class: 'dp-barra', role: 'img', 'aria-label': 'Despesas fixas comprometem ' + pl.pct + '% da renda' }, [h('i', { style: 'width:' + Math.min(100, pl.pct) + '%' })]),
      h('small', { text: pl.pct + '% da renda já está comprometido. ' + (pl.sobra >= 0 ? 'Sobram ' + moeda(pl.sobra) + ' para o resto do mês.' : 'Faltam ' + moeda(-pl.sobra) + ': as despesas passam da renda.') }),
      pl.meta > 0 ? h('small', { text: pl.sobra >= pl.meta ? 'Meta de guardar ' + moeda(pl.meta) + ': dá para cumprir e ainda sobram ' + moeda(pl.sobra - pl.meta) + '.' : 'Meta de guardar ' + moeda(pl.meta) + ': faltam ' + moeda(pl.meta - Math.max(0, pl.sobra)) + ' para chegar lá.' }) : null
    ]);
  }
  // Próximos 30 dias: o que vence daqui para a frente, de qualquer mês, por semana.
  var INS_ICO = { erro: '!', aviso: '▲', info: 'i', ok: '✓' };
  function blocoAtencao() {
    var l = insights(estado, hojeData());
    return h('section', { class: 'dp-bloco dp-ins', 'aria-label': 'Atenção' }, [
      h('h3', { text: 'Atenção' }),
      h('ul', { class: 'dp-ev' }, l.map(function (x) { return h('li', { class: 'ins-' + x.nivel }, [h('i', { 'aria-hidden': 'true', text: INS_ICO[x.nivel] }), h('span', { text: x.texto })]); }))
    ]);
  }
  function blocoProximos() {
    var hoje = hojeData(); if (mes !== mesDe(hoje)) return null;
    var pr = proximosDias(estado, hoje, 30); if (!pr.itens.length) return null;
    var filhos = [h('summary', { text: 'Próximos 30 dias · ' + (pr.total > 0 ? moeda(pr.total) : 'valores a informar') + ' · ' + pr.itens.length + (pr.itens.length === 1 ? ' despesa' : ' despesas') })];
    pr.faixas.forEach(function (fx) {
      filhos.push(h('div', { class: 'dp-px-f' }, [h('b', { text: fx.rot }), h('span', { text: fx.total > 0 ? moeda(fx.total) : '—' })]));
      fx.itens.forEach(function (x) {
        filhos.push(h('div', { class: 'dp-px' }, [ico(x.conta), h('span', { text: z(x.venc.getDate()) + '/' + z(x.venc.getMonth() + 1) + ' · ' + x.conta.nome }), h('b', { text: x.previsto > 0 ? moeda(x.previsto) : (x.estimado > 0 ? '≈ ' + moeda(x.estimado) : 'a informar') })]));
      });
    });
    filhos.push(h('p', { class: 'dp-nota', text: 'Vale para qualquer mês: no fim do mês já aparecem as despesas do começo do próximo. Estimativas (≈) vêm da média dos últimos pagamentos.' }));
    return detalhes('prox30', true, filhos);
  }
  // Resumo: quanto já está comprometido nos próximos 12 meses e o que muda (parcela que acaba, despesa nova, reajuste).
  function blocoProjecao() {
    var hoje = hojeData(), pj = projecao(estado, hoje, 12), ev = eventosFuturos(estado, hoje, 12), pl = planejamento(estado, hoje);
    if (!(pj.total > 0)) return null;
    var max = pj.meses.reduce(function (m, x) { return Math.max(m, x.total); }, 0) || 1, atual = mesDe(hoje);
    var cols = h('div', { class: 'dp-cols', role: 'group', 'aria-label': 'Compromissos previstos nos próximos 12 meses. Toque em uma coluna para abrir o mês.' }), eixo = h('div', { class: 'dp-eixo' });
    pj.meses.forEach(function (m) {
      cols.appendChild(h('button', { type: 'button', class: 'dp-col' + (m.chave === atual ? ' atual' : ''), title: mesNome(m.chave) + ': ≈ ' + moeda(m.total) + (m.semValor ? ' (+ ' + m.semValor + ' sem valor)' : ''), 'aria-label': mesNome(m.chave) + ': cerca de ' + moeda(m.total) + '. Abrir o mês.', on: { click: function () { aba = 'mes'; filtro = 'todas'; trocarMes(m.chave); U.corpo.scrollTop = 0; } } }, [h('i', { class: 'f', style: 'height:' + Math.round(m.total / max * 100) + '%' })]));
      eixo.appendChild(h('span', { text: CURTO[+m.chave.slice(5, 7) - 1] }));
    });
    var minis = [mini('Média por mês', moeda(pj.media), 'compromissos dos próximos 12 meses'), mini('Mês mais pesado', moeda(pj.maisCaro.total), mesCurto(pj.maisCaro.chave)), mini('Total em 12 meses', moeda(pj.total), 'valores padrão e médias')];
    if (pl.mesesReserva > 0) minis.push(mini('Reserva cobre', String(pl.mesesReserva).replace('.', ',') + (pl.mesesReserva === 1 ? ' mês' : ' meses'), moeda(pl.reserva) + ' ÷ ' + moeda(pl.mediaMensal), pl.mesesReserva < 3 ? 'aviso' : ''));
    var lista = ev.map(function (x) {
      var f = x.freq > 1 ? ' (' + textoFreq({ freq: x.freq }) + ')' : '';
      var txt = x.tipo === 'termina' ? 'termina em ' + mesCurto(x.mes) + ': ' + x.nome + f + ' deixa de pesar ' + moeda(x.valor) + '.'
        : x.tipo === 'comeca' ? 'começa em ' + mesCurto(x.mes) + ': ' + x.nome + f + (x.valor > 0 ? ' (' + moeda(x.valor) + ')' : '') + '.'
        : 'reajuste em ' + mesCurto(x.mes) + ': ' + x.nome + ' de ' + moeda(x.antes) + ' para ' + moeda(x.valor) + ' (' + (x.valor >= x.antes ? '+' : '−') + moeda(Math.abs(x.valor - x.antes)) + ').';
      return h('li', { class: x.tipo }, [h('i', { 'aria-hidden': 'true', text: x.tipo === 'termina' ? '↓' : x.tipo === 'comeca' ? '↑' : '±' }), h('span', { text: txt })]);
    });
    return h('section', { class: 'dp-bloco' }, [h('h3', { text: 'Próximos 12 meses' }), h('div', { class: 'dp-minis' }, minis), cols, eixo,
      lista.length ? h('ul', { class: 'dp-ev' }, lista) : null,
      h('p', { class: 'dp-nota', text: 'Só conta o que já está cadastrado (valor padrão, reajustes, parcelas e médias de valor variável). Despesas avulsas futuras e gastos fora da lista não entram. Colunas altas costumam ser IPTU, seguro ou anuidade.' })]);
  }

  // Resumo: contas anuais e periódicas (IPVA, anuidade do CRP…), com o próximo vencimento e quanto separar por mês.
  function blocoAnuais() {
    var pe = periodicas(estado, hojeData()); if (!pe.itens.length) return null;
    var FONTE = { padrao: '', media: ' (média dos pagos)', ultimo: ' (último pago)', sem: '' };
    var linhas = pe.itens.map(function (x) {
      var quando = x.falta < 0 ? 'atrasada há ' + plural(-x.falta, 'dia', 'dias') : (x.falta === 0 ? 'vence hoje' : 'em ' + plural(x.falta, 'dia', 'dias'));
      return h('button', { type: 'button', class: 'dp-px dp-anual' + (x.falta < 0 ? ' atraso' : ''), title: 'Abrir ' + mesNome(x.chave), 'aria-label': x.nome + ', vence ' + br(x.venc) + ', ' + quando + '. Abrir o mês.', on: { click: function () { aba = 'mes'; filtro = 'todas'; trocarMes(x.chave); U.corpo.scrollTop = 0; } } }, [
        ico({ icone: x.icone }),
        h('span', { text: x.nome + ' · ' + br(x.venc) + ' (' + quando + ') · ' + textoFreq({ freq: x.freq }) }),
        h('b', { text: x.valor > 0 ? moeda(x.valor) + FONTE[x.fonte] : 'informar valor' })
      ]);
    });
    var minis = [mini('Separar por mês', pe.guardar > 0 ? moeda(pe.guardar) : '—', 'para pagar cada uma no vencimento'), mini('Custo médio por mês', pe.porMes > 0 ? moeda(pe.porMes) : '—', 'valor ÷ intervalo de cada conta')];
    return h('section', { class: 'dp-bloco', 'aria-label': 'Contas anuais e periódicas' }, [h('h3', { text: 'Contas anuais e periódicas' }), h('div', { class: 'dp-minis' }, minis), h('div', {}, linhas),
      h('p', { class: 'dp-nota', text: 'Separar por mês = valor ÷ meses até o vencimento, para não ser pego de surpresa.' + (pe.semValor ? ' ' + plural(pe.semValor, 'conta está', 'contas estão') + ' sem valor: edite na aba Contas assim que souber o valor (IPVA, anuidade).' : '') })]);
  }

  function abaMes() {
    var hoje = hojeData(), itens = itensDoMes(estado, mes, hoje), r = resumoMes(itens), geral = atrasadasGeral(estado, hoje), fora = geral.filter(function (x) { return x.chave !== mes; });
    if (filtro === 'atrasadas' && !r.atrasadas) filtro = 'todas';
    if (catFiltro && !itens.some(function (x) { return x.cat === catFiltro; })) catFiltro = '';
    var minis = [mini('Pago', r.pago > 0 ? moeda(r.pago) : '—', r.pagas + (r.pagas === 1 ? ' despesa' : ' despesas')),
      mini('A pagar', r.aPagar > 0 ? moeda(r.aPagar) : (r.estimado > 0 ? '≈ ' + moeda(r.estimado) : (r.abertas ? 'a informar' : '—')),
        r.abertas + (r.abertas === 1 ? ' despesa' : ' despesas') + (r.aPagar > 0 && r.estimado > 0 ? ' (+ ≈ ' + moeda(r.estimado) + ' estimado)' : (r.aPagar > 0 && r.semValor ? ' (+ valor a informar)' : '')))];
    var outras = itens.filter(function (x) { return x.extra; });
    if (outras.length) { var vOut = arred(outras.reduce(function (t, x) { return t + (x.status === 'paga' ? x.pago : x.previsto); }, 0)); minis.push(mini('Outras contas', vOut > 0 ? moeda(vOut) : '—', outras.length + (outras.length === 1 ? ' avulsa' : ' avulsas') + ' neste mês')); }
    if (r.atrasadas) minis.push(mini('Em atraso', String(r.atrasadas), r.atrasadas === 1 ? 'despesa' : 'despesas', 'erro'));
    var prog = h('div', { class: 'dp-prog' }, [anel(r.pct, r.pct + '%', 'Despesas pagas no mês'), h('div', {}, [h('b', { text: r.pagas + ' de ' + r.n + ' pagas' }), h('small', { text: mesNome(mes) })])]);
    var acoes = h('div', { class: 'dp-acoes2' }, [
      h('button', { type: 'button', class: 'dp-chip', title: 'Baixar um arquivo .ics com o lembrete de cada despesa, repetindo todo mês. Abre no Google Agenda e no calendário do celular.', text: '📅 Calendário', on: { click: baixarIcs } }),
      h('button', { type: 'button', class: 'dp-chip', title: 'Copia o resumo do mês para colar no WhatsApp ou em notas', text: '📋 Copiar resumo', on: { click: function () { copiar(montarTexto(estado, mes, hojeData()), 'Resumo de ' + mesNome(mes) + ' copiado.'); } } }),
      h('button', { type: 'button', class: 'dp-chip', title: 'Abre a impressão do navegador: escolha Salvar como PDF para guardar o mês', text: '🖨️ Imprimir / PDF', on: { click: imprimir } })
    ]);
    var aviso = fora.length ? h('div', { class: 'dp-aviso', role: 'status' }, [
      h('span', { text: fora.length + (fora.length === 1 ? ' despesa em atraso' : ' despesas em atraso') + ' em outros meses (a mais antiga: ' + mesNome(fora[0].chave) + ').' }),
      h('button', { type: 'button', class: 'dp-btn', text: 'Ver', on: { click: function () { filtro = 'atrasadas'; busca = ''; catFiltro = ''; trocarMes(fora[0].chave); } } })
    ]) : null;
    function passa(x) {
      if (!(filtro === 'todas' || (filtro === 'abertas' && x.status !== 'paga') || (filtro === 'pagas' && x.status === 'paga') || (filtro === 'atrasadas' && x.status === 'atrasada'))) return false;
      if (catFiltro && x.cat !== catFiltro) return false;
      if (diaSel && x.conta.dia !== diaSel) return false;
      if (busca.trim() && semAcento(x.conta.nome + ' ' + x.cat + ' ' + x.obs + (x.extra ? ' avulsa' : '')).indexOf(semAcento(busca.trim())) < 0) return false;
      return true;
    }
    var chips = null;
    if (itens.length > 1) {
      var fl = [['todas', 'Todas', itens.length], ['abertas', 'A pagar', r.abertas], ['pagas', 'Pagas', r.pagas]];
      if (r.atrasadas) fl.push(['atrasadas', 'Em atraso', r.atrasadas]);
      chips = chipsDe(fl, filtro, function (k) { filtro = k; editando = null; desenhar(); });
    }
    // Busca e ordenação: digitar repinta só a lista, para o campo não perder o foco.
    var areaLista = h('div', { class: 'dp-area' });
    function pintarLista() {
      var vis = itens.filter(passa), ativo = busca.trim() || catFiltro || diaSel;
      areaLista.textContent = '';
      if (ativo && itens.length) {
        areaLista.appendChild(h('div', { class: 'dp-res', role: 'status' }, [
          h('span', { text: vis.length + ' de ' + itens.length + (itens.length === 1 ? ' despesa' : ' despesas') + (diaSel ? ' · dia ' + diaSel : '') + (catFiltro ? ' · ' + catFiltro : '') }),
          h('button', { type: 'button', text: 'Limpar filtros', on: { click: function () { busca = ''; catFiltro = ''; diaSel = 0; editando = null; desenhar(); } } })
        ]));
      }
      areaLista.appendChild(listaMes(ordenar(vis), itens.length));
    }
    pintarLista();
    var barra = null;
    if (itens.length >= 4) {
      var campo = h('input', { type: 'search', class: 'dp-busca', value: busca, placeholder: 'Buscar despesa…', 'aria-label': 'Buscar despesa por nome, categoria ou observação', on: { input: function () { busca = campo.value; pintarLista(); } } });
      var ord = h('select', { class: 'dp-ord', 'aria-label': 'Ordenar a lista' }, [['dia', 'Por vencimento'], ['situacao', 'Pendentes primeiro'], ['valor', 'Maior valor'], ['nome', 'A–Z']].map(function (o) { return h('option', { value: o[0], text: o[1] }); }));
      ord.value = ordem; ord.addEventListener('change', function () { ordem = ord.value; pintarLista(); });
      barra = h('div', { class: 'dp-tools' }, [campo, ord]);
    }
    var avulsa = avulsaForm === '__nova'
      ? formAvulsa({ id: novoId(), nome: '', dia: mes === mesDe(hoje) ? Math.min(31, hoje.getDate()) : 10, valor: 0, icone: '🧾', cat: 'Outros' }, true)
      : h('button', { type: 'button', class: 'dp-btn dp-add', text: '＋ Outra conta neste mês (avulsa)', title: 'Uma conta que vale só para este mês, além das fixas (IPTU, conserto, matrícula, compra parcelada…)', on: { click: function () { avulsaForm = '__nova'; editando = null; erroForm = ''; desenhar(); } } });
    return h('div', { class: 'dp-2col' }, [
      h('div', { class: 'dp-col-e' }, [navMes(), hero(itens, r), prog, mes === mesDe(hoje) ? blocoAtencao() : null, orcBarra(r), blocoRenda(), h('div', { class: 'dp-minis' }, minis), blocoProximos(), blocoCalendario(itens), blocoCategorias(itens), acoes]),
      h('div', { class: 'dp-col-d' }, [aviso, chips, barra, areaLista, avulsa])
    ]);
  }

  // ---- calendário (.ics): um evento por despesa fixa, repetindo todo mês, com alarme N dias antes e no dia
  function icsTexto(t) { return String(t).replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\n/g, '\\n'); }
  function icsDobrar(l) { var o = []; while (l.length > 73) { o.push(l.slice(0, 73)); l = ' ' + l.slice(73); } o.push(l); return o.join('\r\n'); }
  function montarIcs(e, agora) {
    var carimbo = agora.getUTCFullYear() + z(agora.getUTCMonth() + 1) + z(agora.getUTCDate()) + 'T' + z(agora.getUTCHours()) + z(agora.getUTCMinutes()) + z(agora.getUTCSeconds()) + 'Z';
    var L = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Paulus//Despesas//PT-BR', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH', 'X-WR-CALNAME:Despesas mensais'];
    e.contas.forEach(function (c) {
      var d0 = dataVenc(c.desde, c.dia), fim = new Date(d0.getTime()); fim.setDate(fim.getDate() + 1);
      var rr = 'RRULE:FREQ=MONTHLY' + ((c.freq || 1) > 1 ? ';INTERVAL=' + c.freq : '') + ';BYMONTHDAY=' + (c.dia > 28 ? [28, 29, 30, 31].filter(function (n) { return n <= c.dia; }).join(',') + ';BYSETPOS=-1' : c.dia) + (c.ate ? ';UNTIL=' + dataIso(dataVenc(c.ate, c.dia)).replace(/-/g, '') : '');
      var aviso = c.aviso == null ? 1 : c.aviso;
      L.push('BEGIN:VEVENT', 'UID:despesa-' + c.id + '@paulus', 'DTSTAMP:' + carimbo, 'DTSTART;VALUE=DATE:' + dataIso(d0).replace(/-/g, ''), 'DTEND;VALUE=DATE:' + dataIso(fim).replace(/-/g, ''), rr,
        'SUMMARY:' + icsTexto(c.nome + ' vence hoje' + (c.valor > 0 ? ' · ' + moeda(c.valor) : '')),
        'DESCRIPTION:' + icsTexto((c.freq > 1 ? 'Despesa que vence ' + textoFreq(c) + ': ' : 'Despesa mensal: ') + c.nome + ', dia ' + c.dia + '.' + (c.link ? ' Pagar em: ' + c.link : '') + (c.nota ? ' Dados: ' + c.nota : '')), 'TRANSP:TRANSPARENT');
      if (aviso >= 1) L.push('BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:' + icsTexto(c.nome + (aviso === 1 ? ' vence amanha' : ' vence em ' + aviso + ' dias')), 'TRIGGER:' + (aviso === 1 ? '-PT15H' : '-P' + (aviso - 1) + 'DT15H'), 'END:VALARM');
      L.push('BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:' + icsTexto(c.nome + ' vence hoje'), 'TRIGGER:PT8H', 'END:VALARM', 'END:VEVENT');
    });
    L.push('END:VCALENDAR');
    return L.map(icsDobrar).join('\r\n') + '\r\n';
  }
  function baixarIcs() {
    if (!estado.contas.length) { avisar('Não há despesas fixas cadastradas para pôr no calendário.'); return; }
    baixarArquivo('despesas-mensais.ics', 'text/calendar;charset=utf-8', montarIcs(estado, new Date()));
    avisar('Calendário baixado (' + estado.contas.length + (estado.contas.length === 1 ? ' despesa' : ' despesas') + ', repetindo todo mês). Abra o arquivo para importar na sua agenda.');
  }

  // ---- planilha (.csv) de todos os meses cadastrados, com vírgula decimal e ; como separador (abre direto no Excel em português)
  function montarCsv(e, hoje) {
    var fim = mesDe(hoje), k = primeiroMes(e) || fim, i = 0;
    var L = [['Mês', 'Despesa', 'Vencimento', 'Situação', 'Valor previsto', 'Valor pago', 'Pago em', 'Observação', 'Categoria', 'Tipo'].join(';')];
    function cel(t) { t = String(t); return /[;"\n]/.test(t) ? '"' + t.replace(/"/g, '""') + '"' : t; }
    function n2(v) { return v > 0 ? v.toFixed(2).replace('.', ',') : ''; }
    while (k <= fim && i < 240) {
      itensDoMes(e, k, hoje).forEach(function (x) { L.push([mesNome(k), x.conta.nome, br(x.venc), ROTULO[x.status], n2(x.previsto), x.status === 'paga' ? n2(x.pago) : '', x.dataPago ? br(x.dataPago) : '', x.obs, x.cat, x.extra ? 'Avulsa' : 'Fixa'].map(cel).join(';')); });
      k = deslocar(k, 1); i++;
    }
    return L.join('\r\n') + '\r\n';
  }

  // ---------------------------------------------------------------- aba Contas (cadastro)
  function formConta(c, nova) {
    var nome = h('input', { type: 'text', maxlength: '60', value: c.nome, placeholder: 'ex.: Condomínio', 'aria-label': 'Nome da despesa' });
    var icone = h('input', { type: 'text', maxlength: '4', value: c.icone, 'aria-label': 'Ícone (emoji)' });
    var dia = h('input', { type: 'number', min: '1', max: '31', inputmode: 'numeric', value: String(c.dia), 'aria-label': 'Dia do vencimento' });
    var valor = h('input', { type: 'text', inputmode: 'decimal', value: fmtNum(c.valor), placeholder: 'opcional', 'aria-label': 'Valor padrão em reais' });
    var link = h('input', { type: 'url', maxlength: '300', value: c.link, placeholder: 'https://… (site onde se paga)', 'aria-label': 'Site para pagar' });
    var nota = h('input', { type: 'text', maxlength: '200', value: c.nota || '', placeholder: 'Pix, código de barras, nº do cliente…', 'aria-label': 'Dados para pagamento' });
    var desde = h('input', { type: 'month', value: c.desde, 'aria-label': 'Vale desde o mês' });
    var ate = h('input', { type: 'month', value: c.ate, 'aria-label': 'Vale até o mês (opcional)' });
    var cat = seletorCat(c.cat);
    var freq = h('select', { 'aria-label': 'Com que frequência vence' }, FREQS.map(function (f) { return h('option', { value: String(f), text: FREQ_ROTULO[f] }); })); freq.value = String(c.freq || 1);
    var parcelas = h('input', { type: 'number', min: '2', max: '360', inputmode: 'numeric', value: c.parcelas > 0 ? String(c.parcelas) : '', placeholder: 'sem parcelas', 'aria-label': 'Número de parcelas (opcional)' });
    var reaj = (c.reaj || []).map(function (x) { return { de: x.de, v: x.v }; });
    var listaReaj = h('div', { class: 'dp-reaj', 'aria-live': 'polite' });
    var reajMes = h('input', { type: 'month', 'aria-label': 'Reajuste a partir do mês' });
    var reajVal = h('input', { type: 'text', inputmode: 'decimal', placeholder: 'novo valor', 'aria-label': 'Novo valor a partir desse mês, em reais' });
    var aviso = h('input', { type: 'number', min: '0', max: '7', inputmode: 'numeric', value: String(c.aviso == null ? 1 : c.aviso), 'aria-label': 'Lembrar quantos dias antes (0 a 7)' });
    var msg = h('p', { class: 'dp-erro', role: 'alert', text: erroForm });
    function ler() {
      var l = link.value.trim(); if (l && !/^https?:\/\//i.test(l)) l = 'https://' + l; l = l.replace(/^http:\/\//i, 'https://');
      return { id: c.id, nome: nome.value.trim(), dia: Math.floor(+dia.value), valor: lerNum(valor.value), link: l, desde: desde.value || c.desde, ate: ate.value || '', icone: icone.value.trim(), cat: cat.value, nota: nota.value.trim(), aviso: aviso.value === '' ? 1 : Math.floor(+aviso.value), parcelas: parcelas.value === '' ? 0 : Math.floor(+parcelas.value), reaj: reaj, freq: +freq.value || 1 };
    }
    function pintarReaj() {
      listaReaj.textContent = '';
      if (!reaj.length) { listaReaj.appendChild(h('small', { text: 'Nenhum reajuste cadastrado.' })); return; }
      reaj.forEach(function (x, i) {
        listaReaj.appendChild(h('span', { class: 'dp-rj' }, [mesCurto(x.de) + ': ' + moeda(x.v), h('button', { type: 'button', 'aria-label': 'Remover o reajuste de ' + mesCurto(x.de), text: '✕', on: { click: function () { reaj.splice(i, 1); pintarReaj(); } } })]));
      });
    }
    function addReaj() {
      var v = lerNum(reajVal.value);
      if (!ehMes(reajMes.value) || !(v > 0)) { erroForm = 'Para o reajuste, informe o mês e o novo valor.'; msg.textContent = erroForm; (ehMes(reajMes.value) ? reajVal : reajMes).focus(); return; }
      if (reaj.length >= 12 && !reaj.some(function (x) { return x.de === reajMes.value; })) { erroForm = 'No máximo 12 reajustes por despesa.'; msg.textContent = erroForm; return; }
      reaj = reaj.filter(function (x) { return x.de !== reajMes.value; }); reaj.push({ de: reajMes.value, v: arred(v) });
      reaj.sort(function (a, b) { return a.de < b.de ? -1 : (a.de > b.de ? 1 : 0); });
      reajMes.value = ''; reajVal.value = ''; erroForm = ''; msg.textContent = ''; pintarReaj();
    }
    function gravar() {
      var d = ler();
      if (!d.nome) { erroForm = 'Escreva o nome da despesa.'; msg.textContent = erroForm; nome.focus(); return; }
      if (!(d.dia >= 1 && d.dia <= 31)) { erroForm = 'O dia do vencimento vai de 1 a 31.'; msg.textContent = erroForm; dia.focus(); return; }
      if (parcelas.value !== '' && !(d.parcelas >= 2 && d.parcelas <= 360)) { erroForm = 'Parcelas: de 2 a 360 (ou deixe em branco).'; msg.textContent = erroForm; parcelas.focus(); return; }
      if (d.parcelas >= 2) d.ate = '';   // com parcelas, o último mês é calculado
      if (d.ate && d.ate < d.desde) { erroForm = '“Vale até” não pode ser antes de “Vale desde”.'; msg.textContent = erroForm; ate.focus(); return; }
      if (!(d.aviso >= 0 && d.aviso <= 7)) { erroForm = 'O lembrete vai de 0 a 7 dias antes (0 = só no dia).'; msg.textContent = erroForm; aviso.focus(); return; }
      var n = normalizarConta(d, idsUsados(c.id));
      if (!n) { erroForm = 'Não consegui salvar essa despesa.'; msg.textContent = erroForm; return; }
      mudar(nova ? n.nome + ' adicionada.' : n.nome + ' salva.', function () {
        if (nova) estado.contas.push(n); else estado.contas = estado.contas.map(function (x) { return x.id === c.id ? n : x; });
        contaEd = null; erroForm = '';
      });
    }
    [nome, dia, valor, icone, aviso, nota, parcelas].forEach(function (i) { i.addEventListener('keydown', function (ev) { if (ev.key === 'Enter') { ev.preventDefault(); gravar(); } }); });
    [reajMes, reajVal].forEach(function (i) { i.addEventListener('keydown', function (ev) { if (ev.key === 'Enter') { ev.preventDefault(); addReaj(); } }); });
    pintarReaj();
    var atualMes = mesDe(hojeData()), podeEncerrar = !nova && (!c.ate || c.ate > atualMes) && c.desde <= atualMes;
    return h('div', { class: 'dp-form' }, [
      h('label', { class: 'larga' }, [h('span', { text: 'Nome' }), nome]),
      h('label', {}, [h('span', { text: 'Dia (1 a 31)' }), dia]), h('label', {}, [h('span', { text: 'Valor padrão (R$)' }), valor]),
      h('label', {}, [h('span', { text: 'Categoria' }), cat]), h('label', {}, [h('span', { text: 'Ícone' }), icone]),
      h('label', { class: 'larga' }, [h('span', { text: 'Site para pagar (opcional)' }), link]),
      h('label', { class: 'larga' }, [h('span', { text: 'Dados para pagamento (opcional, com botão de copiar)' }), nota]),
      h('label', { class: 'larga' }, [h('span', { text: 'Repete' }), freq]),
      h('label', {}, [h('span', { text: 'Vale desde (1º vencimento)' }), desde]), h('label', {}, [h('span', { text: 'Vale até (opcional)' }), ate]),
      h('label', {}, [h('span', { text: 'Lembrete (dias antes)' }), aviso]),
      h('label', {}, [h('span', { text: 'Parcelas (opcional)' }), parcelas]),
      h('div', { class: 'larga dp-reaj-bloco' }, [
        h('span', { class: 'dp-reaj-t', text: 'Reajuste do valor (ex.: aluguel que sobe em março)' }), listaReaj,
        h('div', { class: 'dp-reaj-add' }, [h('label', {}, [h('span', { text: 'A partir de' }), reajMes]), h('label', {}, [h('span', { text: 'Novo valor (R$)' }), reajVal]), h('button', { type: 'button', text: 'Adicionar reajuste', on: { click: addReaj } })])
      ]),
      h('p', { class: 'larga dp-nota', text: 'Para IPTU, seguro, anuidade e outras que não são mensais, escolha “Repete” (a cada 3 ou 6 meses, ou uma vez por ano): o mês de “Vale desde” é o primeiro vencimento e as repetições seguem dali. Com parcelas, a despesa termina sozinha na última parcela e “Vale até” é ignorado. O reajuste vale do mês escolhido em diante e muda só o valor padrão: o que você já pagou não muda.' }),
      msg,
      h('div', { class: 'dp-edit-b' }, [
        h('button', { type: 'button', class: 'pri', text: nova ? 'Adicionar' : 'Salvar', on: { click: gravar } }),
        h('button', { type: 'button', text: 'Cancelar', on: { click: function () { contaEd = null; erroForm = ''; confirmaExcluir = null; desenhar(); } } }),
        nova ? null : h('button', { type: 'button', text: 'Duplicar', title: 'Cria uma cópia desta despesa para você ajustar', on: { click: function () {
          var cp = JSON.parse(JSON.stringify(c)); cp.id = novoId(); cp.nome = (c.nome + ' (cópia)').slice(0, 60);
          var n = normalizarConta(cp, idsUsados(''));
          mudar('Cópia de ' + c.nome + ' criada.', function () { estado.contas.push(n); contaEd = n.id; confirmaExcluir = null; });
        } } }),
        podeEncerrar ? h('button', { type: 'button', text: 'Encerrar depois de ' + mesCurto(atualMes), title: 'A despesa para de aparecer nos meses seguintes. Os pagamentos já registrados ficam.', on: { click: function () {
          mudar(c.nome + ' encerrada (último mês: ' + mesCurto(atualMes) + ').', function () { estado.contas = estado.contas.map(function (x) { if (x.id === c.id) { x.ate = atualMes > x.desde ? atualMes : x.desde; x.parcelas = 0; } return x; }); contaEd = null; });
        } } }) : null,
        nova ? null : h('button', { type: 'button', class: 'perigo', text: confirmaExcluir === c.id ? 'Confirmar: excluir e apagar os pagamentos' : 'Excluir', on: { click: function () {
          if (confirmaExcluir !== c.id) { confirmaExcluir = c.id; desenhar(); return; }
          mudar(c.nome + ' excluída com os pagamentos.', function () {
            estado.contas = estado.contas.filter(function (x) { return x.id !== c.id; });
            Object.keys(estado.pag).forEach(function (k) { delete estado.pag[k][c.id]; if (!Object.keys(estado.pag[k]).length) delete estado.pag[k]; });
            contaEd = null; confirmaExcluir = null;
          });
        } } })
      ])
    ]);
  }
  function abaContas() {
    var hoje = hojeData(), atualMes = mesDe(hoje), f = h('div', { class: 'dp-sec' });
    var ordem = estado.contas.slice().sort(function (a, b) { return (a.dia - b.dia) || (a.nome < b.nome ? -1 : 1); }), ativas = [], outras = [];
    ordem.forEach(function (c) { if ((c.ate && c.ate < atualMes) || c.desde > atualMes) outras.push(c); else ativas.push(c); });
    var previsto = arred(ativas.reduce(function (s, c) { return s + valorEm(c, atualMes) / (c.freq || 1); }, 0)), semValor = ativas.filter(function (c) { return !(valorEm(c, atualMes) > 0); }).length;
    f.appendChild(h('div', { class: 'dp-minis' }, [
      mini('Despesas ativas', String(ativas.length), ativas.length === 1 ? 'fixa este mês' : 'fixas este mês'),
      mini('Previsto por mês', previsto > 0 ? moeda(previsto) : '—', (semValor ? semValor + (semValor === 1 ? ' despesa com valor variável' : ' despesas com valor variável') : 'só valores padrão') + (ativas.some(function (c) { return (c.freq || 1) > 1; }) ? ' · periódicas rateadas por mês' : ''))
    ]));

    var ap = aptoApi(), apDados = null; try { apDados = ap ? ap.parcelas() : null; } catch (e) { apDados = null; }
    if (apDados) f.appendChild(h('section', { class: 'dp-bloco' }, [h('h3', { text: 'Vem do painel Apartamento' }),
      h('div', { class: 'dp-conta' }, [
        h('span', { class: 'dp-ico', 'aria-hidden': 'true', text: '🏠' }),
        h('div', { class: 'dp-conta-i' }, [h('b', { text: 'Parcela do apartamento' }), h('small', { text: 'dia ' + apDados.dia + ' · ' + moeda(apDados.valor) + ' · Moradia · ' + apDados.n + ' parcelas, de ' + mesCurto(apDados.inicio) + ' a ' + mesCurto(deslocar(apDados.inicio, apDados.n - 1)) })]),
        h('button', { type: 'button', class: 'dp-det', title: 'Abrir o painel Apartamento (valor, dia, boletos)', 'aria-label': 'Abrir o painel Apartamento para ajustar a parcela', text: '✎', on: { click: function () { mostrar(false); try { window.PaulusApto.abrir('parcelas'); } catch (e) { /* ok */ } } } })
      ]),
      h('p', { class: 'dp-nota', text: 'Valor, dia e número de parcelas se ajustam no painel Apartamento. Marcar como paga aqui ou lá vale para os dois.' })]));
    function bloco(titulo, lista, vazio, extraFim) {
      var b = h('section', { class: 'dp-bloco' }, [h('h3', { text: titulo })]);
      if (!lista.length && vazio) b.appendChild(h('p', { class: 'dp-nota', text: vazio }));
      lista.forEach(function (c) {
        var enc = c.ate && c.ate < atualMes, fut = c.desde > atualMes;
        var vm = valorEm(c, fut ? c.desde : (enc ? c.ate : atualMes));
        var det = 'dia ' + c.dia + (c.freq > 1 ? ' · ' + textoFreq(c) : '') + ' · ' + (vm > 0 ? moeda(vm) : 'valor varia') + ' · ' + c.cat + ' · ' + (fut ? 'começa em ' : 'desde ') + mesCurto(c.desde) + (c.ate ? ' · até ' + mesCurto(c.ate) : '') + (c.parcelas ? ' · ' + c.parcelas + ' parcelas' : '') + (c.reaj && c.reaj.length ? ' · ' + c.reaj.length + (c.reaj.length === 1 ? ' reajuste' : ' reajustes') : '') + (enc ? ' · encerrada' : '');
        b.appendChild(h('div', { class: 'dp-conta' + (enc || fut ? ' enc' : '') }, [
          ico(c), h('div', { class: 'dp-conta-i' }, [h('b', { text: c.nome }), h('small', { text: det })]),
          c.nota ? h('button', { type: 'button', class: 'dp-det', title: 'Copiar dados de pagamento', 'aria-label': 'Copiar dados de pagamento de ' + c.nome, text: '📋', on: { click: function () { copiar(c.nota, 'Dados de pagamento copiados.'); } } }) : null,
          c.link ? h('a', { class: 'dp-det', href: c.link, target: '_blank', rel: 'noopener noreferrer', title: rotuloLink(c), 'aria-label': rotuloLink(c) + ' (' + c.nome + ')', text: '↗' }) : null,
          h('button', { type: 'button', class: 'dp-det', 'aria-expanded': String(contaEd === c.id), 'aria-label': 'Editar ' + c.nome, text: '✎', on: { click: function () { contaEd = contaEd === c.id ? null : c.id; erroForm = ''; confirmaExcluir = null; desenhar(); } } })
        ]));
        if (contaEd === c.id) b.appendChild(formConta(c, false));
      });
      if (extraFim) b.appendChild(extraFim);
      return b;
    }
    var novo = contaEd === '__nova'
      ? formConta({ id: novoId(), nome: '', dia: 10, valor: 0, link: '', desde: atualMes, ate: '', icone: '💳', cat: 'Outros', nota: '', aviso: 1 }, true)
      : h('button', { type: 'button', class: 'dp-btn pri dp-add', text: '＋ Nova despesa', on: { click: function () { contaEd = '__nova'; erroForm = ''; desenhar(); } } });
    f.appendChild(bloco('Despesas fixas (mensais e periódicas)', ativas, 'Nenhuma despesa ativa. Use o botão abaixo.', novo));
    if (outras.length) f.appendChild(bloco('Encerradas e futuras', outras));

    var inRenda = h('input', { type: 'text', inputmode: 'decimal', value: fmtNum(estado.renda), placeholder: 'ex.: 6500,00', 'aria-label': 'Renda líquida mensal em reais' });
    var inReserva = h('input', { type: 'text', inputmode: 'decimal', value: fmtNum(estado.reserva), placeholder: 'ex.: 12000,00', 'aria-label': 'Reserva de emergência em reais' });
    var inMeta = h('input', { type: 'text', inputmode: 'decimal', value: fmtNum(estado.meta), placeholder: 'ex.: 500,00', 'aria-label': 'Meta de economia por mês em reais' });
    function gravarRenda() { var a = lerNum(inRenda.value), b = lerNum(inReserva.value), m = lerNum(inMeta.value); mudar(a > 0 || b > 0 || m > 0 ? 'Renda, reserva e meta salvas.' : 'Renda, reserva e meta removidas.', function () { estado.renda = a > 0 ? arred(a) : 0; estado.reserva = b > 0 ? arred(b) : 0; estado.meta = m > 0 ? arred(m) : 0; }); }
    [inRenda, inReserva, inMeta].forEach(function (i) { i.addEventListener('keydown', function (ev) { if (ev.key === 'Enter') { ev.preventDefault(); gravarRenda(); } }); });
    f.appendChild(h('section', { class: 'dp-bloco' }, [
      h('h3', { text: 'Renda, reserva e meta (opcional)' }),
      h('div', { class: 'dp-form' }, [h('label', {}, [h('span', { text: 'Renda líquida mensal (R$)' }), inRenda]), h('label', {}, [h('span', { text: 'Reserva de emergência (R$)' }), inReserva]), h('label', {}, [h('span', { text: 'Meta de guardar por mês (R$)' }), inMeta])]),
      h('div', { class: 'dp-edit-b' }, [h('button', { type: 'button', class: 'dp-btn pri', text: 'Salvar', on: { click: gravarRenda } })]),
      h('p', { class: 'dp-nota', text: 'Com a renda, a aba Mês mostra quanto dela já está comprometido e quanto sobra. Com a meta, a aba Mês mostra se dá para guardar esse valor. Com a reserva, o Resumo mostra por quantos meses ela cobre as despesas. Os valores ficam só no seu aparelho e na sua conta do Firebase; nada vai para a IA.' })
    ]));
    var orc = h('input', { type: 'text', inputmode: 'decimal', value: fmtNum(estado.orcamento), placeholder: 'ex.: 3500,00', 'aria-label': 'Orçamento mensal em reais' });
    function gravarOrc() { var v = lerNum(orc.value); mudar(v > 0 ? 'Orçamento definido em ' + moeda(v) + '.' : 'Orçamento removido.', function () { estado.orcamento = v > 0 ? arred(v) : 0; }); }
    orc.addEventListener('keydown', function (ev) { if (ev.key === 'Enter') { ev.preventDefault(); gravarOrc(); } });
    f.appendChild(h('section', { class: 'dp-bloco' }, [
      h('h3', { text: 'Orçamento do mês' }),
      h('div', { class: 'dp-orc-f' }, [h('label', {}, [h('span', { text: 'Quanto você quer gastar por mês, no máximo (R$)' }), orc]), h('button', { type: 'button', class: 'dp-btn pri', text: 'Salvar', on: { click: gravarOrc } })]),
      h('p', { class: 'dp-nota', text: 'Na aba Mês aparece uma barra com o previsto (pago + a pagar) em relação a este valor. Deixe em branco para desligar.' })
    ]));
    var ocIn = {}, grade = h('div', { class: 'dp-orc-cat' });
    function gravarOrcCat() {
      var novo = {}; CATS.forEach(function (cn) { var v = lerNum(ocIn[cn].value); if (v > 0) novo[cn] = arred(v); });
      mudar(Object.keys(novo).length ? 'Orçamentos por categoria salvos.' : 'Orçamentos por categoria removidos.', function () { estado.orcCat = novo; });
    }
    CATS.forEach(function (cn) {
      var inp = h('input', { type: 'text', inputmode: 'decimal', value: fmtNum(estado.orcCat[cn] || 0), placeholder: 'sem limite', 'aria-label': 'Orçamento mensal de ' + cn + ', em reais' });
      inp.addEventListener('keydown', function (ev) { if (ev.key === 'Enter') { ev.preventDefault(); gravarOrcCat(); } });
      ocIn[cn] = inp; grade.appendChild(h('label', {}, [h('span', { text: cn }), inp]));
    });
    f.appendChild(h('section', { class: 'dp-bloco' }, [
      h('h3', { text: 'Orçamento por categoria' }), grade,
      h('div', { class: 'dp-edit-b' }, [h('button', { type: 'button', class: 'dp-btn pri', text: 'Salvar orçamentos', on: { click: gravarOrcCat } })]),
      h('p', { class: 'dp-nota', text: 'Opcional. Na aba Mês, o bloco “Por categoria neste mês” compara o previsto de cada categoria com o limite daqui (âmbar a partir de 85%, vermelho acima de 100%). Deixe em branco as que não quer limitar.' })
    ]));
    f.appendChild(h('p', { class: 'dp-nota', text: 'Cada despesa vale de “desde” até “até” (em branco = sem fim) e aparece em todos os meses desse intervalo. Se o valor muda a cada mês (água, energia), deixe o valor padrão em branco e informe o valor ao marcar como paga. Para algo que acontece uma vez só (IPTU, conserto), use “Despesa avulsa” na aba Mês.' }));
    return f;
  }

  // ---------------------------------------------------------------- aba Resumo
  function abaResumo() {
    var hoje = hojeData(), atual = mesDe(hoje), hist = historico(estado, hoje, periodo), f = h('div', { class: 'dp-sec' });
    var max = hist.reduce(function (m, x) { return Math.max(m, x.pago + x.aPagar); }, 0) || 1;
    var totalPago = arred(hist.reduce(function (s, x) { return s + x.pago; }, 0)), comDado = hist.filter(function (x) { return x.pago > 0; }).length, media = comDado ? totalPago / comDado : 0;
    var caro = null; hist.forEach(function (x) { if (x.pago > 0 && (!caro || x.pago > caro.pago)) caro = x; });
    var temGrafico = totalPago > 0 || hist.some(function (x) { return x.aPagar > 0; });

    if (restaurar) {
      f.appendChild(h('div', { class: 'dp-aviso', role: 'alert' }, [
        h('span', { text: 'Substituir os dados atuais por esta cópia (' + restaurar.contas.length + (restaurar.contas.length === 1 ? ' despesa fixa' : ' despesas fixas') + ', ' + Object.keys(restaurar.pag).length + ' meses com pagamentos)? Dá para desfazer logo em seguida.' }),
        h('button', { type: 'button', class: 'dp-btn pri', text: 'Restaurar', on: { click: function () { var novo = restaurar; mudar('Cópia restaurada.', function () { estado = novo; restaurar = null; }); } } }),
        h('button', { type: 'button', class: 'dp-btn', text: 'Cancelar', on: { click: function () { restaurar = null; desenhar(); } } })
      ]));
    }

    var cols = h('div', { class: 'dp-cols', role: 'group', 'aria-label': 'Gasto por mês nos últimos ' + periodo + ' meses. Toque em uma coluna para abrir o mês.' }), eixo = h('div', { class: 'dp-eixo' });
    hist.forEach(function (x) {
      var tot = x.pago + x.aPagar, hp = Math.round(x.pago / max * 100), hf = Math.round(x.aPagar / max * 100);
      cols.appendChild(h('button', { type: 'button', class: 'dp-col' + (x.chave === atual ? ' atual' : ''), title: mesNome(x.chave) + ': pago ' + moeda(x.pago) + (x.aPagar > 0 ? ' · a pagar ≈ ' + moeda(x.aPagar) : ''), 'aria-label': mesNome(x.chave) + ': pago ' + moeda(x.pago) + (x.aPagar > 0 ? ', a pagar cerca de ' + moeda(x.aPagar) : '') + '. Abrir o mês.', on: { click: function () { aba = 'mes'; filtro = 'todas'; trocarMes(x.chave); U.corpo.scrollTop = 0; } } }, [
        periodo <= 6 && tot > 0 ? h('span', { class: 'dp-colv', style: 'bottom:calc(' + Math.round(tot / max * 100) + '% + 2px)', text: compacto(tot) }) : null,
        h('i', { class: 'f', style: 'height:' + hf + '%' }), h('i', { class: 'p', style: 'height:' + hp + '%' })]));
      var m = +x.chave.slice(5, 7);
      eixo.appendChild(h('span', { text: periodo > 12 ? (m === 1 || m === 7 ? CURTO[m - 1] : '') : CURTO[m - 1] }));
    });
    if (media > 0 && temGrafico) cols.appendChild(h('div', { class: 'dp-media', style: 'bottom:' + Math.round(media / max * 140) + 'px', 'aria-hidden': 'true' }, [h('span', { text: 'média ' + compacto(media) })]));

    var anu = blocoAnuais(); if (anu) f.appendChild(anu);
    var proj = blocoProjecao(); if (proj) f.appendChild(proj);
    var chipsPeriodo = chipsDe([['3', '3 meses'], ['6', '6 meses'], ['12', '12 meses'], ['24', '24 meses']], String(periodo), function (k) { periodo = +k; desenhar(); });
    chipsPeriodo.classList.add('quebra');
    f.appendChild(h('section', { class: 'dp-bloco' }, [
      h('h3', { text: 'Evolução' }),
      chipsPeriodo,
      h('div', { class: 'dp-minis' }, [
        mini('Total pago', moeda(totalPago), 'em ' + periodo + ' meses'),
        mini('Média por mês', comDado ? moeda(media) : '—', comDado ? 'meses com pagamento: ' + comDado : 'sem valores informados'),
        mini('Projeção anual', comDado >= 3 ? moeda(media * 12) : '—', comDado >= 3 ? 'média × 12' : 'precisa de 3 meses com valores'),
        mini('Mês mais caro', caro ? moeda(caro.pago) : '—', caro ? mesCurto(caro.chave) : '')
      ]),
      temGrafico ? cols : h('div', { class: 'dp-vazio' }, [h('i', { 'aria-hidden': 'true', text: '📊' }), h('p', { text: 'O gráfico aparece quando houver valores. Informe o valor ao marcar uma despesa como paga (ou defina um valor padrão em Contas).' })]),
      temGrafico ? eixo : null,
      h('p', { class: 'dp-nota', text: 'Parte cheia: já pago. Parte tracejada: ainda a pagar (pelo valor padrão). Linha laranja: média dos meses com pagamento. Toque numa coluna para abrir o mês.' })
    ]));

    var pt = pontualidade(hist), atu = hist[hist.length - 1], ant = hist.length > 1 ? hist[hist.length - 2] : null;
    var totAtu = arred(atu.pago + atu.aPagar), totAnt = ant ? arred(ant.pago + ant.aPagar) : 0, varMes = pctVar(totAtu, totAnt);
    if (pt.pagas || totAnt > 0) {
      f.appendChild(h('section', { class: 'dp-bloco' }, [h('h3', { text: 'Hábitos' }), h('div', { class: 'dp-minis' }, [
        mini('Pagas em dia', pt.pagas ? pt.pct + '%' : '—', pt.pagas ? pt.emDia + ' de ' + pt.pagas + (pt.pagas === 1 ? ' pagamento' : ' pagamentos') : 'sem pagamentos no período'),
        mini('Atraso médio', pt.atrasadas ? pt.mediaAtraso + (pt.mediaAtraso === 1 ? ' dia' : ' dias') : (pt.pagas ? 'nenhum' : '—'), pt.atrasadas ? pt.atrasadas + (pt.atrasadas === 1 ? ' paga fora do prazo' : ' pagas fora do prazo') + ' (maior: ' + pt.maior + (pt.maior === 1 ? ' dia)' : ' dias)') : ''),
        mini('Este mês vs anterior', totAnt > 0 && totAtu > 0 ? (varMes > 0 ? '▲ ' : (varMes < 0 ? '▼ ' : '')) + Math.abs(varMes) + '%' : '—', totAnt > 0 ? mesCurto(ant.chave) + ': ' + moeda(totAnt) : 'sem mês anterior para comparar')
      ]), h('p', { class: 'dp-nota', text: 'Pagas em dia: pagamentos feitos até o vencimento. A comparação soma o que foi pago e o que falta pagar pelo valor padrão.' })]));
    }

    var sobem = contasQueSubiram(estado, hoje, 15);
    if (sobem.length) {
      f.appendChild(h('section', { class: 'dp-bloco' }, [h('h3', { text: 'Contas que subiram' })].concat(sobem.slice(0, 6).map(function (x) {
        return h('div', { class: 'dp-cat' }, [h('span', { text: x.nome }), h('b', { text: moeda(x.ultimo) + ' · ▲ ' + x.pct + '%' }), h('small', { text: mesCurto(x.mes) + ': ' + moeda(x.ultimo) + ' contra a média de ' + moeda(x.media) + ' dos pagamentos anteriores (+' + moeda(x.extra) + ').' })]);
      })).concat([h('p', { class: 'dp-nota', text: 'Mostra despesas cujo último pagamento ficou 15% ou mais acima da média dos até 3 anteriores. Confira se houve consumo maior, multa ou cobrança indevida.' })])));
    }
    var aa = anoAAno(estado, hoje);
    if (aa.meses.length) {
      f.appendChild(h('section', { class: 'dp-bloco' }, [h('h3', { text: aa.ano + ' contra ' + (aa.ano - 1) }), h('div', { class: 'dp-minis' }, [
        mini('Este ano', moeda(aa.totalAtual), aa.meses.length + (aa.meses.length === 1 ? ' mês fechado' : ' meses fechados')),
        mini('Ano passado', moeda(aa.totalAnterior), 'mesmos meses'),
        mini('Diferença', (aa.pct > 0 ? '▲ ' : (aa.pct < 0 ? '▼ ' : '')) + Math.abs(aa.pct) + '%', moeda(Math.abs(arred(aa.totalAtual - aa.totalAnterior))) + (aa.totalAtual >= aa.totalAnterior ? ' a mais' : ' a menos'), aa.pct > 0 ? 'erro' : (aa.pct < 0 ? 'ok' : ''))
      ]), h('p', { class: 'dp-nota', text: 'Compara só os meses em que todas as despesas estão pagas, nos dois anos.' })]));
    }

    var cats = {}; hist.forEach(function (x) { Object.keys(x.porCat).forEach(function (c) { cats[c] = arred((cats[c] || 0) + x.porCat[c]); }); });
    var listaCat = Object.keys(cats).filter(function (c) { return cats[c] > 0; }).sort(function (a, b) { return cats[b] - cats[a]; });
    if (listaCat.length > 1) {
      f.appendChild(h('section', { class: 'dp-bloco' }, [h('h3', { text: 'Por categoria' })].concat(listaCat.map(function (c) {
        var p = Math.round(cats[c] / totalPago * 100);
        return h('div', { class: 'dp-cat' }, [h('span', { text: c }), h('b', { text: moeda(cats[c]) + ' · ' + p + '%' }), h('div', { class: 'dp-barra', role: 'img', 'aria-label': c + ': ' + p + '%' }, [h('i', { style: 'width:' + p + '%' })])]);
      }))));
    }

    var tab = h('table', { class: 'dp-tab' }), cab = h('tr', {}, [h('th', { text: 'Despesa' }), h('th', { text: 'Total' }), h('th', { text: 'Média/mês' }), h('th', { text: 'Último' })]);
    tab.appendChild(h('thead', {}, [cab]));
    var tb = h('tbody');
    function celUltimo(v, ant) { var p = pctVar(v, ant); return h('td', {}, [moeda(v), p ? h('small', { class: 'dp-var ' + (p > 0 ? 'up' : 'down'), text: ' ' + (p > 0 ? '▲' : '▼') + Math.abs(p) + '%', title: 'Em relação ao pagamento anterior (' + moeda(ant) + ')' }) : null]); }
    estado.contas.slice().sort(function (a, b) { return (a.dia - b.dia) || (a.nome < b.nome ? -1 : 1); }).forEach(function (c) {
      var soma = 0, n = 0, vs = []; hist.forEach(function (x) { if (x.porConta[c.id] > 0) { soma += x.porConta[c.id]; n++; vs.push(x.porConta[c.id]); } });
      tb.appendChild(h('tr', {}, [h('td', {}, [ico(c), ' ' + c.nome]), h('td', { text: soma > 0 ? moeda(soma) : '—' }), h('td', { text: n ? moeda(soma / n) : '—' }), vs.length ? celUltimo(vs[vs.length - 1], vs.length > 1 ? vs[vs.length - 2] : 0) : h('td', { text: '—' })]));
    });
    var av = arred(hist.reduce(function (s, x) { return s + x.avulsas; }, 0));
    if (av > 0) tb.appendChild(h('tr', {}, [h('td', {}, [h('span', { class: 'dp-ico', 'aria-hidden': 'true', text: '🧾' }), ' Avulsas']), h('td', { text: moeda(av) }), h('td', { text: '—' }), h('td', { text: '—' })]));
    tab.appendChild(tb);
    f.appendChild(h('section', { class: 'dp-bloco' }, [h('h3', { text: 'Por despesa' }), h('div', { class: 'dp-rolar' }, [tab])]));

    var arq = h('input', { type: 'file', accept: '.json,application/json', class: 'dp-oculto', 'aria-label': 'Escolher o arquivo de cópia (.json)', on: { change: function () {
      var fl = arq.files && arq.files[0]; if (!fl) return;
      if (fl.size > 2000000) { avisar('Esse arquivo é grande demais para ser uma cópia das despesas.'); return; }
      var rd = new FileReader();
      rd.onload = function () {
        try { var o = JSON.parse(String(rd.result)); if (!o || typeof o !== 'object' || (!Array.isArray(o.contas) && !o.pag)) throw new Error('formato'); restaurar = normalizar(o); }
        catch (er) { restaurar = null; avisar('Esse arquivo não parece uma cópia das despesas.'); }
        desenhar(); try { U.corpo.scrollTop = 0; } catch (x) { /* ok */ }
      };
      rd.onerror = function () { avisar('Não consegui ler o arquivo.'); };
      rd.readAsText(fl);
    } } });
    f.appendChild(h('section', { class: 'dp-bloco' }, [h('h3', { text: 'Levar com você' }), h('div', { class: 'dp-links' }, [
      h('button', { type: 'button', class: 'dp-btn', text: '📊 Planilha (.csv)', on: { click: function () { baixarArquivo('despesas-mensais.csv', 'text/csv;charset=utf-8', '\ufeff' + montarCsv(estado, hojeData())); } } }),
      h('button', { type: 'button', class: 'dp-btn', text: '💾 Cópia (.json)', on: { click: function () { baixarArquivo('despesas-mensais.json', 'application/json', JSON.stringify(estado, null, 2)); avisar('Cópia baixada. Guarde o arquivo: dá para restaurar aqui mesmo.'); } } }),
      h('button', { type: 'button', class: 'dp-btn', text: '📥 Restaurar cópia (.json)', on: { click: function () { arq.value = ''; arq.click(); } } }),
      h('button', { type: 'button', class: 'dp-btn', text: '📅 Calendário (.ics)', on: { click: baixarIcs } }),
      h('button', { type: 'button', class: 'dp-btn', text: '🖨️ Imprimir / PDF', title: 'Abre a impressão do navegador: escolha Salvar como PDF', on: { click: imprimir } }),
      h('button', { type: 'button', class: 'dp-btn', text: '📋 Copiar resumo do mês', on: { click: function () { copiar(montarTexto(estado, atual, hojeData()), 'Resumo de ' + mesNome(atual) + ' copiado.'); } } }),
      arq
    ])]));
    return f;
  }

  // ---------------------------------------------------------------- gráficos (dados puros + desenho em SVG)
  function valorDoItem(x) { return x.status === 'paga' ? x.pago : (x.previsto > 0 ? x.previsto : (x.estimado || 0)); }

  // Mês a mês, de "passado" meses atrás até "futuro" meses à frente: o que já foi pago e o que ainda se espera pagar
  // (valor padrão ou média), separando as despesas avulsas.
  function serieMensal(estado, hoje, passado, futuro) {
    var e = comApto(normalizar(estado)), k0 = mesDe(hoje), out = [], i;
    for (i = -passado; i <= futuro; i++) {
      var k = deslocar(k0, i), itens = itensDoMes(e, k, hoje), pago = 0, aPagar = 0, av = 0;
      itens.forEach(function (x) { var v = valorDoItem(x); if (x.status === 'paga') pago += v; else aPagar += v; if (x.extra) av += v; });
      out.push({ chave: k, pago: arred(pago), aPagar: arred(aPagar), avulsas: arred(av), total: arred(pago + aPagar), n: itens.length, atual: k === k0, futuro: k > k0 });
    }
    return out;
  }

  // O mês dividido por despesa ou por categoria (as menores se juntam em "Outras").
  function fatiasDoMes(estado, chave, hoje, por, max) {
    var e = comApto(normalizar(estado)), m = {}, lista = [], tot = 0;
    itensDoMes(e, chave, hoje).forEach(function (x) {
      var v = valorDoItem(x); if (!(v > 0)) return;
      var nome = por === 'cat' ? x.cat : x.conta.nome, icone = por === 'cat' ? '' : x.conta.icone;
      var f = m[nome] = m[nome] || { nome: nome, icone: icone, valor: 0 }; f.valor = arred(f.valor + v); tot += v;
    });
    Object.keys(m).forEach(function (k) { lista.push(m[k]); });
    lista.sort(function (a, b) { return b.valor - a.valor; });
    max = max || 7;
    if (lista.length > max) { var resto = lista.slice(max - 1), soma = arred(resto.reduce(function (s, f) { return s + f.valor; }, 0)); lista = lista.slice(0, max - 1); lista.push({ nome: 'Outras', icone: '', valor: soma }); }
    lista.forEach(function (f) { f.pct = tot > 0 ? Math.round(f.valor / tot * 100) : 0; });
    return { fatias: lista, total: arred(tot) };
  }

  // Quanto já está comprometido dia a dia no mês (valor pago, padrão ou média, no dia do vencimento), somando.
  function acumuladoDoMes(estado, chave, hoje) {
    var e = comApto(normalizar(estado)), n = ultimoDia(chave), por = {}, dias = [], acum = 0, i;
    itensDoMes(e, chave, hoje).forEach(function (x) { var d = +x.vencIso.slice(8, 10); por[d] = (por[d] || 0) + valorDoItem(x); });
    for (i = 1; i <= n; i++) { acum += por[i] || 0; dias.push({ dia: i, valor: arred(por[i] || 0), acum: arred(acum) }); }
    return { dias: dias, total: arred(acum), orcamento: e.orcamento, renda: e.renda };
  }

  // O valor pago de uma despesa nos últimos n meses (null = sem pagamento naquele mês), com a média e o valor padrão.
  function evolucaoDaConta(estado, id, hoje, n) {
    var e = comApto(normalizar(estado)), c = e.contas.filter(function (x) { return x.id === id; })[0], k0 = mesDe(hoje), pts = [], i, soma = 0, q = 0;
    if (!c) return null;
    for (i = n - 1; i >= 0; i--) {
      var k = deslocar(k0, -i), p = (e.pag[k] || {})[id], v = null;
      if (p) { v = p.v > 0 ? p.v : valorEm(c, k); if (!(v > 0)) v = null; }
      if (v != null) { soma += v; q++; }
      pts.push({ chave: k, valor: v });
    }
    return { conta: c, pontos: pts, media: q ? arred(soma / q) : 0, padrao: valorEm(c, k0), pagamentos: q };
  }

  var CORES = ['#37e6ff', '#6ee7a8', '#ffb347', '#ff6b5e', '#b48cff', '#f2d85b', '#5aa9ff', '#ff8fd1'];
  var SVGNS = 'http://www.w3.org/2000/svg';
  function sv(tag, at, filhos) {
    var el = document.createElementNS(SVGNS, tag), k;
    at = at || {}; for (k in at) { if (Object.prototype.hasOwnProperty.call(at, k)) el.setAttribute(k, String(at[k])); }
    (filhos || []).forEach(function (c) { if (c) el.appendChild(c); });
    return el;
  }
  function svTxt(x, y, t, at) { var el = sv('text', Object.assign({ x: x, y: y }, at || {})); el.textContent = t; return el; }
  function svTitulo(t) { var el = document.createElementNS(SVGNS, 'title'); el.textContent = t; return el; }
  function moedaCurta(v) { return v >= 1000 ? (Math.round(v / 100) / 10).toString().replace('.', ',') + 'k' : String(Math.round(v)); }

  function graficoRosca(g, rotuloTotal) {
    var svg = sv('svg', { viewBox: '0 0 42 42', class: 'dp-g-rosca', role: 'img', 'aria-label': 'Divisão de ' + moeda(g.total) + ': ' + g.fatias.map(function (f) { return f.nome + ' ' + f.pct + '%'; }).join(', ') });
    svg.appendChild(sv('circle', { cx: 21, cy: 21, r: 15.9155, fill: 'none', stroke: 'currentColor', 'stroke-opacity': '.12', 'stroke-width': 6 }));
    var acum = 0;
    g.fatias.forEach(function (f, i) {
      var p = g.total > 0 ? f.valor / g.total * 100 : 0;
      svg.appendChild(sv('circle', { cx: 21, cy: 21, r: 15.9155, fill: 'none', stroke: CORES[i % CORES.length], 'stroke-width': 6, 'stroke-dasharray': Math.max(p - 0.6, 0.1).toFixed(2) + ' ' + (100 - Math.max(p - 0.6, 0.1)).toFixed(2), 'stroke-dashoffset': (25 - acum).toFixed(2) }, [svTitulo(f.nome + ': ' + moeda(f.valor) + ' (' + f.pct + '%)')]));
      acum += p;
    });
    svg.appendChild(svTxt(21, 20.5, moedaCurta(g.total), { 'text-anchor': 'middle', 'font-size': 6.2, 'font-weight': 700, fill: 'currentColor' }));
    svg.appendChild(svTxt(21, 26, rotuloTotal, { 'text-anchor': 'middle', 'font-size': 3.2, fill: 'currentColor', opacity: '.65' }));
    return svg;
  }

  function graficoColunas(serie, orcamento, aoAbrir) {
    var W = 360, H = 200, ml = 8, mr = 8, mt = 22, mb = 26, n = serie.length, max = orcamento || 0;
    serie.forEach(function (m) { if (m.total > max) max = m.total; });
    max = max > 0 ? max * 1.1 : 1;
    var area = H - mt - mb, bw = (W - ml - mr) / n, larg = Math.min(bw * 0.68, 34);
    var svg = sv('svg', { viewBox: '0 0 ' + W + ' ' + H, class: 'dp-g', role: 'img', 'aria-label': 'Despesas mês a mês: ' + serie.map(function (m) { return mesCurto(m.chave) + ' ' + moeda(m.total); }).join('; ') });
    svg.appendChild(sv('line', { x1: ml, y1: H - mb, x2: W - mr, y2: H - mb, stroke: 'currentColor', 'stroke-opacity': '.25' }));
    serie.forEach(function (m, idx) {
      var cx = ml + bw * idx + bw / 2, x = cx - larg / 2, hp = m.pago / max * area, ha = m.aPagar / max * area, yb = H - mb;
      var grupo = sv('g', { class: 'dp-g-col' + (m.atual ? ' atual' : ''), tabindex: '0', role: 'button', 'aria-label': mesNome(m.chave) + ': ' + moeda(m.total) + ' (pago ' + moeda(m.pago) + ', a pagar ' + moeda(m.aPagar) + '). Abrir o mês.' }, [svTitulo(mesNome(m.chave) + ' — pago ' + moeda(m.pago) + ' · a pagar ' + moeda(m.aPagar))]);
      if (hp > 0) grupo.appendChild(sv('rect', { x: x, y: yb - hp, width: larg, height: hp, rx: 3, fill: 'var(--ok,#6ee7a8)' }));
      if (ha > 0) grupo.appendChild(sv('rect', { x: x, y: yb - hp - ha, width: larg, height: ha, rx: 3, fill: m.futuro ? 'none' : 'var(--c,#37e6ff)', 'fill-opacity': m.futuro ? 0 : '.55', stroke: 'var(--c,#37e6ff)', 'stroke-dasharray': m.futuro ? '3 2' : '0', 'stroke-width': m.futuro ? 1.2 : 0 }));
      if (m.total > 0) grupo.appendChild(svTxt(cx, yb - hp - ha - 4, moedaCurta(m.total), { 'text-anchor': 'middle', 'font-size': 9.5, fill: 'currentColor' }));
      grupo.appendChild(sv('rect', { x: ml + bw * idx, y: mt - 14, width: bw, height: H - mt - mb + 14, fill: 'transparent' }));
      grupo.addEventListener('click', function () { aoAbrir(m.chave); });
      grupo.addEventListener('keydown', function (ev) { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); aoAbrir(m.chave); } });
      svg.appendChild(grupo);
      svg.appendChild(svTxt(cx, H - 10, CURTO[+m.chave.slice(5, 7) - 1] + (m.chave.slice(5, 7) === '01' || idx === 0 ? ' ' + m.chave.slice(2, 4) : ''), { 'text-anchor': 'middle', 'font-size': 9.5, fill: 'currentColor', 'font-weight': m.atual ? 700 : 400, opacity: m.atual ? 1 : 0.7 }));
    });
    if (orcamento > 0) {
      var yo = H - mb - orcamento / max * area;
      svg.appendChild(sv('line', { x1: ml, y1: yo, x2: W - mr, y2: yo, stroke: 'var(--a,#ffb347)', 'stroke-dasharray': '5 3', 'stroke-width': 1.3 }));
      svg.appendChild(svTxt(W - mr, yo - 3, 'orçamento ' + moedaCurta(orcamento), { 'text-anchor': 'end', 'font-size': 9, fill: 'var(--a,#ffb347)' }));
    }
    return svg;
  }

  function graficoAcumulado(a, diaHoje) {
    var W = 360, H = 180, ml = 36, mr = 10, mt = 14, mb = 24, n = a.dias.length, max = Math.max(a.total, a.orcamento || 0, a.renda || 0) * 1.08 || 1, area = H - mt - mb, larg = W - ml - mr;
    function X(d) { return ml + (d - 1) / Math.max(n - 1, 1) * larg; }
    function Y(v) { return mt + area * (1 - v / max); }
    var svg = sv('svg', { viewBox: '0 0 ' + W + ' ' + H, class: 'dp-g', role: 'img', 'aria-label': 'Acumulado do mês: chega a ' + moeda(a.total) + ' no fim do mês' });
    [0, 0.5, 1].forEach(function (f) {
      var v = max / 1.08 * f, y = Y(v);
      svg.appendChild(sv('line', { x1: ml, y1: y, x2: W - mr, y2: y, stroke: 'currentColor', 'stroke-opacity': '.14' }));
      svg.appendChild(svTxt(ml - 4, y + 3, moedaCurta(v), { 'text-anchor': 'end', 'font-size': 9, fill: 'currentColor', opacity: '.65' }));
    });
    var pts = [];
    a.dias.forEach(function (p, i) {
      var prev = i ? a.dias[i - 1].acum : 0;
      pts.push(X(p.dia).toFixed(1) + ' ' + Y(prev).toFixed(1)); pts.push(X(p.dia).toFixed(1) + ' ' + Y(p.acum).toFixed(1));   // degrau no dia do vencimento
    });
    svg.appendChild(sv('path', { d: 'M' + X(1).toFixed(1) + ' ' + Y(0).toFixed(1) + ' L' + pts.join(' L') + ' L' + X(n).toFixed(1) + ' ' + Y(0).toFixed(1) + ' Z', fill: 'var(--c,#37e6ff)', 'fill-opacity': '.16' }));
    svg.appendChild(sv('path', { d: 'M' + pts.join(' L'), fill: 'none', stroke: 'var(--c,#37e6ff)', 'stroke-width': 2, 'stroke-linejoin': 'round' }));
    a.dias.forEach(function (p) { if (p.valor > 0) svg.appendChild(sv('circle', { cx: X(p.dia), cy: Y(p.acum), r: 3.2, fill: 'var(--c,#37e6ff)' }, [svTitulo('Dia ' + p.dia + ': +' + moeda(p.valor) + ' (acumulado ' + moeda(p.acum) + ')')])); });
    if (a.orcamento > 0) { svg.appendChild(sv('line', { x1: ml, y1: Y(a.orcamento), x2: W - mr, y2: Y(a.orcamento), stroke: 'var(--a,#ffb347)', 'stroke-dasharray': '5 3' })); svg.appendChild(svTxt(W - mr, Y(a.orcamento) - 3, 'orçamento', { 'text-anchor': 'end', 'font-size': 9, fill: 'var(--a,#ffb347)' })); }
    if (a.renda > 0) { svg.appendChild(sv('line', { x1: ml, y1: Y(a.renda), x2: W - mr, y2: Y(a.renda), stroke: 'var(--ok,#6ee7a8)', 'stroke-dasharray': '2 3' })); svg.appendChild(svTxt(W - mr, Y(a.renda) - 3, 'renda', { 'text-anchor': 'end', 'font-size': 9, fill: 'var(--ok,#6ee7a8)' })); }
    if (diaHoje >= 1 && diaHoje <= n) { svg.appendChild(sv('line', { x1: X(diaHoje), y1: mt, x2: X(diaHoje), y2: H - mb, stroke: 'var(--red,#ff6b5e)', 'stroke-width': 1.3 })); svg.appendChild(svTxt(X(diaHoje), mt - 3, 'hoje', { 'text-anchor': 'middle', 'font-size': 9, fill: 'var(--red,#ff6b5e)' })); }
    [1, 10, 20, n].forEach(function (d) { if (d <= n) svg.appendChild(svTxt(X(d), H - 8, String(d), { 'text-anchor': 'middle', 'font-size': 9.5, fill: 'currentColor', opacity: '.7' })); });
    return svg;
  }

  function graficoLinhaConta(ev) {
    var W = 360, H = 170, ml = 36, mr = 10, mt = 16, mb = 24, n = ev.pontos.length, max = 0, area = H - mt - mb, larg = W - ml - mr;
    ev.pontos.forEach(function (p) { if (p.valor > max) max = p.valor; });
    max = Math.max(max, ev.padrao || 0, ev.media || 0) * 1.15 || 1;
    function X(i) { return ml + (n > 1 ? i / (n - 1) : 0.5) * larg; }
    function Y(v) { return mt + area * (1 - v / max); }
    var svg = sv('svg', { viewBox: '0 0 ' + W + ' ' + H, class: 'dp-g', role: 'img', 'aria-label': ev.conta.nome + ' nos últimos ' + n + ' meses: ' + ev.pontos.filter(function (p) { return p.valor != null; }).map(function (p) { return mesCurto(p.chave) + ' ' + moeda(p.valor); }).join('; ') });
    [0, 0.5, 1].forEach(function (f) {
      var v = max / 1.15 * f, y = Y(v);
      svg.appendChild(sv('line', { x1: ml, y1: y, x2: W - mr, y2: y, stroke: 'currentColor', 'stroke-opacity': '.14' }));
      svg.appendChild(svTxt(ml - 4, y + 3, moedaCurta(v), { 'text-anchor': 'end', 'font-size': 9, fill: 'currentColor', opacity: '.65' }));
    });
    if (ev.padrao > 0) { svg.appendChild(sv('line', { x1: ml, y1: Y(ev.padrao), x2: W - mr, y2: Y(ev.padrao), stroke: 'var(--a,#ffb347)', 'stroke-dasharray': '5 3' })); svg.appendChild(svTxt(W - mr, Y(ev.padrao) - 3, 'padrão ' + moedaCurta(ev.padrao), { 'text-anchor': 'end', 'font-size': 9, fill: 'var(--a,#ffb347)' })); }
    if (ev.media > 0 && ev.pagamentos > 1) { svg.appendChild(sv('line', { x1: ml, y1: Y(ev.media), x2: W - mr, y2: Y(ev.media), stroke: 'var(--ok,#6ee7a8)', 'stroke-dasharray': '2 3' })); svg.appendChild(svTxt(ml + 2, Y(ev.media) - 3, 'média ' + moedaCurta(ev.media), { 'font-size': 9, fill: 'var(--ok,#6ee7a8)' })); }
    var seg = [];
    ev.pontos.forEach(function (p, i) { if (p.valor != null) seg.push(X(i).toFixed(1) + ' ' + Y(p.valor).toFixed(1)); });
    if (seg.length > 1) svg.appendChild(sv('path', { d: 'M' + seg.join(' L'), fill: 'none', stroke: 'var(--c,#37e6ff)', 'stroke-width': 2, 'stroke-linejoin': 'round' }));
    ev.pontos.forEach(function (p, i) {
      if (p.valor != null) {
        svg.appendChild(sv('circle', { cx: X(i), cy: Y(p.valor), r: 3.6, fill: 'var(--c,#37e6ff)' }, [svTitulo(mesNome(p.chave) + ': ' + moeda(p.valor))]));
        if (n <= 8 || i === n - 1) svg.appendChild(svTxt(X(i), Y(p.valor) - 7, moedaCurta(p.valor), { 'text-anchor': 'middle', 'font-size': 9, fill: 'currentColor' }));
      }
      if (n <= 8 || i % 2 === (n - 1) % 2) svg.appendChild(svTxt(X(i), H - 8, CURTO[+p.chave.slice(5, 7) - 1], { 'text-anchor': 'middle', 'font-size': 9.5, fill: 'currentColor', opacity: '.7' }));
    });
    return svg;
  }

  var grafPor = 'conta', grafPeriodo = '6+6', grafConta = '';
  function abaGraficos() {
    var hoje = hojeData(), atual = mesDe(hoje), f = h('div', { class: 'dp-sec dp-graficos' });
    f.appendChild(navMes());

    // 1) para onde vai o dinheiro do mês
    var fat = fatiasDoMes(estado, mes, hoje, grafPor, 7);
    var chPor = chipsDe([['conta', 'Por despesa'], ['cat', 'Por categoria']], grafPor, function (k) { grafPor = k; desenhar(); }); chPor.classList.add('quebra');
    var sec1 = h('section', { class: 'dp-bloco' }, [h('h3', { text: 'Para onde vai o dinheiro · ' + mesNome(mes) }), chPor]);
    if (!fat.fatias.length) sec1.appendChild(h('div', { class: 'dp-vazio' }, [h('i', { 'aria-hidden': 'true', text: '🍩' }), h('p', { text: 'Sem valores neste mês. Defina um valor padrão em Contas ou informe o valor ao pagar.' })]));
    else {
      sec1.appendChild(h('div', { class: 'dp-g-flex' }, [graficoRosca(fat, 'no mês'), h('ul', { class: 'dp-g-leg' }, fat.fatias.map(function (x, i) {
        return h('li', {}, [h('i', { class: 'dp-g-sw', style: 'background:' + CORES[i % CORES.length], 'aria-hidden': 'true' }), h('span', { text: (x.icone ? x.icone + ' ' : '') + x.nome }), h('b', { text: moeda(x.valor) }), h('small', { text: x.pct + '%' })]);
      }))]));
      sec1.appendChild(h('p', { class: 'dp-nota', text: 'Usa o valor pago e, no que falta pagar, o valor padrão ou a média dos últimos pagamentos.' }));
    }
    f.appendChild(sec1);

    // 2) mês a mês
    var cfg = { '6+6': [5, 6], 'ult': [11, 0], 'prox': [0, 11] }[grafPeriodo] || [5, 6];
    var serie = serieMensal(estado, hoje, cfg[0], cfg[1]);
    var chPer = chipsDe([['6+6', '6 antes e 6 depois'], ['ult', 'Últimos 12'], ['prox', 'Próximos 12']], grafPeriodo, function (k) { grafPeriodo = k; desenhar(); }); chPer.classList.add('quebra');
    var sec2 = h('section', { class: 'dp-bloco' }, [h('h3', { text: 'Mês a mês' }), chPer]);
    if (!serie.some(function (m) { return m.total > 0; })) sec2.appendChild(h('div', { class: 'dp-vazio' }, [h('i', { 'aria-hidden': 'true', text: '📊' }), h('p', { text: 'O gráfico aparece quando houver valores.' })]));
    else {
      var totS = arred(serie.reduce(function (s, m) { return s + m.total; }, 0)), comV = serie.filter(function (m) { return m.total > 0; });
      sec2.appendChild(h('div', { class: 'dp-minis' }, [mini('Média por mês', moeda(totS / comV.length), comV.length + (comV.length === 1 ? ' mês' : ' meses') + ' com valores'), mini('Mês mais pesado', moeda(comV.reduce(function (a, m) { return m.total > a.total ? m : a; }, comV[0]).total), mesCurto(comV.reduce(function (a, m) { return m.total > a.total ? m : a; }, comV[0]).chave))]));
      sec2.appendChild(graficoColunas(serie, estado.orcamento, function (k) { mes = k; aba = 'mes'; editando = null; avulsaForm = null; diaSel = 0; desenhar(true); U.corpo.scrollTop = 0; }));
      sec2.appendChild(h('ul', { class: 'dp-g-leg h' }, [
        h('li', {}, [h('i', { class: 'dp-g-sw', style: 'background:var(--ok,#6ee7a8)', 'aria-hidden': 'true' }), h('span', { text: 'Pago' })]),
        h('li', {}, [h('i', { class: 'dp-g-sw', style: 'background:var(--c,#37e6ff);opacity:.55', 'aria-hidden': 'true' }), h('span', { text: 'A pagar' })]),
        h('li', {}, [h('i', { class: 'dp-g-sw tr', 'aria-hidden': 'true' }), h('span', { text: 'Previsto (meses futuros)' })])
      ]));
      sec2.appendChild(h('p', { class: 'dp-nota', text: 'Toque numa coluna para abrir o mês. Meses futuros usam o valor padrão (ou a média) e não incluem avulsas ainda não cadastradas.' }));
      var tab = h('table', { class: 'dp-tab' }, [h('thead', {}, [h('tr', {}, [h('th', { text: 'Mês' }), h('th', { text: 'Pago' }), h('th', { text: 'A pagar' }), h('th', { text: 'Total' })])]), h('tbody', {}, serie.map(function (m) { return h('tr', {}, [h('td', { text: mesCurto(m.chave) + (m.atual ? ' (atual)' : '') }), h('td', { text: m.pago > 0 ? moeda(m.pago) : '—' }), h('td', { text: m.aPagar > 0 ? moeda(m.aPagar) : '—' }), h('td', { text: m.total > 0 ? moeda(m.total) : '—' })]); }))]);
      sec2.appendChild(detalhes('graf-tab', false, [h('summary', { text: 'Ver os valores em tabela' }), h('div', { class: 'dp-rolar' }, [tab])], ''));
    }
    f.appendChild(sec2);

    // 3) acumulado do mês
    var ac = acumuladoDoMes(estado, mes, hoje);
    var sec3 = h('section', { class: 'dp-bloco' }, [h('h3', { text: 'Acumulado do mês · ' + mesNome(mes) })]);
    if (!(ac.total > 0)) sec3.appendChild(h('div', { class: 'dp-vazio' }, [h('i', { 'aria-hidden': 'true', text: '📈' }), h('p', { text: 'Sem valores neste mês.' })]));
    else {
      sec3.appendChild(graficoAcumulado(ac, mes === atual ? hoje.getDate() : 0));
      var folga = ac.renda > 0 ? arred(ac.renda - ac.total) : null;
      sec3.appendChild(h('p', { class: 'dp-nota', text: 'Cada degrau é uma conta no dia do vencimento; no fim do mês soma ' + moeda(ac.total) + '.' + (ac.orcamento > 0 ? ' Linha laranja: orçamento de ' + moeda(ac.orcamento) + '.' : '') + (folga != null ? ' Renda cadastrada: ' + (folga >= 0 ? 'sobram ' + moeda(folga) : 'faltam ' + moeda(-folga)) + '.' : '') }));
    }
    f.appendChild(sec3);

    // 4) uma conta ao longo do tempo
    var candidatas = estado.contas.filter(function (c) { return Object.keys(estado.pag).some(function (k) { return estado.pag[k] && estado.pag[k][c.id]; }) || c.valor > 0; });
    var sec4 = h('section', { class: 'dp-bloco' }, [h('h3', { text: 'Uma conta ao longo do tempo' })]);
    if (!candidatas.length) sec4.appendChild(h('div', { class: 'dp-vazio' }, [h('i', { 'aria-hidden': 'true', text: '💡' }), h('p', { text: 'Cadastre contas na aba Contas.' })]));
    else {
      if (!candidatas.some(function (c) { return c.id === grafConta; })) grafConta = (candidatas.filter(function (c) { return c.id === 'energia'; })[0] || candidatas[0]).id;
      var sel = h('select', { class: 'dp-ord', 'aria-label': 'Escolher a conta do gráfico' }, candidatas.map(function (c) { return h('option', { value: c.id, text: c.nome }); }));
      sel.value = grafConta; sel.addEventListener('change', function () { grafConta = sel.value; desenhar(); });
      sec4.appendChild(h('div', { class: 'dp-tools' }, [sel]));
      var ev = evolucaoDaConta(estado, grafConta, hoje, 12);
      if (ev && ev.pagamentos) {
        sec4.appendChild(graficoLinhaConta(ev));
        sec4.appendChild(h('p', { class: 'dp-nota', text: ev.pagamentos + (ev.pagamentos === 1 ? ' pagamento' : ' pagamentos') + ' nos últimos 12 meses' + (ev.media > 0 ? ', média de ' + moeda(ev.media) : '') + (ev.padrao > 0 ? '. Valor padrão: ' + moeda(ev.padrao) + '.' : '.') }));
      } else sec4.appendChild(h('div', { class: 'dp-vazio' }, [h('i', { 'aria-hidden': 'true', text: '🧾' }), h('p', { text: 'Ainda não há pagamentos dessa conta. O gráfico aparece quando você marcar como paga.' })]));
    }
    f.appendChild(sec4);
    return f;
  }

  function desenhar(animar) {
    if (!painel) return;
    var topo = animar === true ? 0 : U.corpo.scrollTop, foco = null;
    try { var at = document.activeElement; if (at && at.getAttribute && U.corpo.contains(at)) foco = at.getAttribute('data-foco'); } catch (e0) { foco = null; }
    U.corpo.textContent = '';
    U.abas.forEach(function (b) { var on = b.getAttribute('data-aba') === aba; b.setAttribute('aria-selected', String(on)); b.setAttribute('tabindex', on ? '0' : '-1'); b.classList.toggle('on', on); });
    U.corpo.classList.toggle('larga', aba === 'mes'); U.corpo.classList.toggle('anim', animar === true); U.corpo.setAttribute('aria-labelledby', 'dp-tab-' + aba);
    if (aba === 'mes') U.corpo.appendChild(abaMes());
    else if (aba === 'graficos') U.corpo.appendChild(abaGraficos());
    else if (aba === 'contas') U.corpo.appendChild(abaContas());
    else U.corpo.appendChild(abaResumo());
    U.corpo.scrollTop = topo;
    if (foco) { try { var alvo = U.corpo.querySelector('[data-foco="' + foco + '"]'); if (alvo) alvo.focus(); } catch (e1) { /* sem foco a restaurar */ } }
    U.sub.textContent = estado.contas.length + (estado.contas.length === 1 ? ' despesa fixa por mês' : ' despesas fixas por mês');
  }

  var CSS = '' +
    '.dp-pn{position:fixed;inset:0;z-index:9300;display:flex;flex-direction:column;background:var(--bg,#02070c);color:var(--t,#d6f7ff);font-family:var(--hud,system-ui,sans-serif);padding-top:env(safe-area-inset-top,0px)}' +
    '.dp-pn[hidden]{display:none}' +
    '.dp-top{display:flex;align-items:center;gap:12px;padding:12px 16px;border-bottom:1px solid var(--bd2,#37e6ff55);background:var(--panel,#081c26)}' +
    '.dp-top h2{margin:0;font-size:17px;letter-spacing:.06em;text-transform:uppercase}.dp-top small{display:block;color:var(--mut,#7fb7c4);font-size:12px;margin-top:2px}' +
    '.dp-top .dp-x{min-width:44px;min-height:44px;border:1px solid var(--bd2,#37e6ff55);background:transparent;color:inherit;border-radius:10px;font-size:20px;cursor:pointer}' +
    '.dp-top .dp-ico{flex:none}' +
    '.dp-amb{display:inline-flex;align-items:center;min-height:44px;padding:0 14px;margin-left:auto;border:1px solid var(--c,#37e6ff);border-radius:10px;background:var(--panel2,#0e2938);color:var(--t,#d6f7ff);font-size:14px;font-weight:600;text-decoration:none;white-space:nowrap}.dp-amb:hover,.dp-amb:focus-visible{background:var(--c,#37e6ff);color:var(--bg,#02070c)}' +
    '.dp-abas{display:flex;gap:6px;padding:8px 16px;border-bottom:1px solid var(--bd,#37e6ff33);overflow-x:auto;scrollbar-width:none}.dp-abas::-webkit-scrollbar{display:none}' +
    '.dp-abas button{flex:1 1 auto;min-height:44px;padding:0 16px;border-radius:10px;border:1px solid var(--bd,#37e6ff33);background:transparent;color:var(--mut,#7fb7c4);font:inherit;font-size:15px;cursor:pointer;white-space:nowrap}' +
    '.dp-abas button.on{color:var(--t,#d6f7ff);border-color:var(--c,#37e6ff);background:var(--panel2,#0e2938);font-weight:700}' +
    '.dp-corpo{flex:1;overflow:auto;padding:14px 16px calc(24px + env(safe-area-inset-bottom,0px));max-width:980px;width:100%;margin:0 auto;box-sizing:border-box}.dp-corpo.larga{max-width:1240px}' +
    '.dp-sync{font-size:12px;color:var(--mut,#7fb7c4);padding:6px 16px;border-top:1px solid var(--bd,#37e6ff33)}.dp-sync.ok{color:var(--ok,#6ee7a8)}.dp-sync.aviso{color:var(--a,#ffb347)}.dp-sync.erro{color:var(--red,#ff6b5e)}' +
    '.dp-2col{display:block}.dp-col-e>*+*{margin-top:12px}.dp-col-d{margin-top:12px}' +
    '@media (min-width:1000px){.dp-2col{display:grid;grid-template-columns:minmax(320px,380px) 1fr;gap:24px;align-items:start}.dp-col-e{position:sticky;top:0}.dp-col-d{margin-top:0}}' +
    '.dp-btn{display:inline-flex;align-items:center;justify-content:center;flex:0 0 auto;min-height:46px;min-width:46px;padding:0 16px;border-radius:12px;border:1px solid var(--bd2,#37e6ff55);background:transparent;color:inherit;font:inherit;font-size:15px;font-weight:600;text-decoration:none;cursor:pointer}' +
    '.dp-btn.pri{background:var(--c,#37e6ff);border-color:var(--c,#37e6ff);color:#02141b}.dp-btn:not(.pri):hover{border-color:var(--c,#37e6ff)}' +
    '.dp-nav{display:flex;align-items:center;gap:8px}.dp-nav-t{flex:1;text-align:center;display:flex;flex-direction:column}.dp-nav-t b{font-size:18px}.dp-nav-t small{font-size:11px;color:var(--mut,#7fb7c4);text-transform:uppercase;letter-spacing:.06em}.dp-hoje{min-width:0}' +
    '.dp-hero{display:flex;flex-direction:column;gap:4px;padding:16px;border:1px solid var(--bd,#37e6ff33);border-radius:16px;background:var(--panel,#081c26)}' +
    '.dp-hero small{color:var(--mut,#7fb7c4);font-size:12px;text-transform:uppercase;letter-spacing:.06em}.dp-hero b{font-size:28px;line-height:1.15}.dp-hero-s{font-size:14px;color:var(--mut,#9cc3cd)}' +
    '.dp-hero.erro{border-color:var(--red,#ff6b5e)}.dp-hero.aviso{border-color:var(--a,#ffb347)}.dp-hero.ok{border-color:var(--ok,#6ee7a8)}.dp-hero-a{display:flex;flex-wrap:wrap;gap:8px;margin-top:12px}.dp-hero-a .dp-btn{flex:1 1 auto}' +
    '.dp-minis{display:grid;grid-template-columns:repeat(auto-fit,minmax(104px,1fr));gap:8px}.dp-mini{display:flex;flex-direction:column;gap:2px;min-width:0;padding:10px 12px;border:1px solid var(--bd,#37e6ff33);border-radius:12px;background:var(--panel,#081c26)}' +
    '.dp-mini small{color:var(--mut,#7fb7c4);font-size:11px;text-transform:uppercase;letter-spacing:.05em}.dp-mini b{font-size:19px}.dp-mini span{font-size:12px;color:var(--mut,#9cc3cd);overflow-wrap:anywhere}.dp-mini.erro{border-color:var(--red,#ff6b5e)}' +
    '.dp-prog-t{display:flex;justify-content:space-between;gap:10px;font-size:13px;color:var(--mut,#9cc3cd);margin-bottom:5px}.dp-prog-t b{color:var(--t,#d6f7ff)}' +
    '.dp-barra{height:10px;border-radius:6px;background:var(--panel2,#0e2938);overflow:hidden}.dp-barra i{display:block;height:100%;background:var(--ok,#6ee7a8);border-radius:6px;transition:width .3s}' +
    '.dp-chip{display:inline-flex;align-items:center;justify-content:center;gap:6px;width:100%;min-height:46px;padding:0 13px;border-radius:99px;border:1px solid var(--bd2,#37e6ff55);background:transparent;color:var(--t,#d6f7ff);font:inherit;font-size:14px;cursor:pointer}.dp-chip:hover{border-color:var(--c,#37e6ff)}' +
    '.dp-aviso{display:flex;flex-wrap:wrap;align-items:center;gap:10px;margin-bottom:10px;padding:8px 12px;border:1px solid var(--red,#ff6b5e);border-radius:12px;font-size:14px}.dp-aviso .dp-btn{min-height:40px;margin-left:auto}' +
    '.dp-nota{font-size:13px;line-height:1.5;color:var(--mut,#9cc3cd);margin:8px 0}.dp-erro{grid-column:1/-1;margin:0;font-size:13px;color:var(--red,#ff6b5e);font-weight:600}.dp-erro:empty{display:none}' +
    '.dp-lista{display:flex;flex-direction:column;gap:6px}' +
    '.dp-l{display:grid;grid-template-columns:auto 1fr auto auto auto;align-items:center;gap:10px;min-height:56px;padding:6px 10px;border:1px solid var(--bd,#37e6ff33);border-radius:12px;background:var(--panel,#081c26)}' +
    '.dp-l.paga{opacity:.82}.dp-l.paga .dp-l-info b{text-decoration:line-through;text-decoration-color:var(--ok,#6ee7a8)}.dp-l.atrasada{border-color:var(--red,#ff6b5e)}.dp-l.hoje{border-color:var(--a,#ffb347)}' +
    '.dp-ck{width:26px;height:26px;accent-color:var(--ok,#6ee7a8);cursor:pointer}' +
    '.dp-l-info{display:flex;flex-direction:column;min-width:0}.dp-l-info small{color:var(--mut,#9cc3cd);font-size:12px;overflow-wrap:anywhere}.dp-l-val{text-align:right}.dp-l-a{display:flex;gap:6px}' +
    '.dp-tag{font-size:11px;padding:3px 8px;border-radius:99px;border:1px solid var(--bd2,#37e6ff55);white-space:nowrap}' +
    '.dp-l.paga .dp-tag{color:var(--ok,#6ee7a8);border-color:var(--ok,#6ee7a8)}.dp-l.atrasada .dp-tag{color:var(--red,#ff6b5e);border-color:var(--red,#ff6b5e)}.dp-l.hoje .dp-tag{color:var(--a,#ffb347);border-color:var(--a,#ffb347)}' +
    '.dp-det{display:inline-flex;align-items:center;justify-content:center;min-width:44px;min-height:44px;border:1px solid var(--bd,#37e6ff33);background:transparent;color:inherit;border-radius:10px;font-size:17px;text-decoration:none;cursor:pointer}' +
    '.dp-edit,.dp-form{display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:10px;padding:10px 12px;border:1px dashed var(--bd2,#37e6ff55);border-radius:12px}' +
    '.dp-edit label,.dp-form label{display:flex;flex-direction:column;gap:4px;font-size:12px;color:var(--mut,#9cc3cd)}.dp-edit .larga,.dp-form .larga{grid-column:1/-1}' +
    '.dp-edit input,.dp-form input{min-height:44px;box-sizing:border-box;padding:0 10px;font-size:16px;border-radius:10px;border:1px solid var(--bd2,#37e6ff55);background:var(--panel2,#0e2938);color:var(--t,#d6f7ff);width:100%}' +
    '.dp-edit-b{display:flex;flex-wrap:wrap;gap:8px;grid-column:1/-1;margin-top:6px}' +
    '.dp-edit-b button,.dp-edit-link{display:inline-flex;align-items:center;min-height:44px;padding:0 16px;border-radius:10px;border:1px solid var(--bd2,#37e6ff55);background:transparent;color:inherit;font:inherit;font-size:15px;text-decoration:none;cursor:pointer}' +
    '.dp-edit-b .pri{background:var(--c,#37e6ff);color:#02141b;border-color:var(--c,#37e6ff);font-weight:700}.dp-edit-b .perigo{color:var(--red,#ff6b5e);border-color:var(--red,#ff6b5e)}' +
    '.dp-sec{display:flex;flex-direction:column;gap:12px}.dp-bloco{border:1px solid var(--bd,#37e6ff33);background:var(--panel,#081c26);border-radius:12px;padding:12px 14px}' +
    '.dp-bloco h3{margin:0 0 10px;font-size:14px;letter-spacing:.06em;text-transform:uppercase;color:var(--c,#37e6ff)}' +
    '.dp-conta{display:flex;align-items:center;gap:8px;padding:6px 0;border-bottom:1px solid var(--bd,#37e6ff22)}.dp-conta-i{flex:1;min-width:0;display:flex;flex-direction:column}.dp-conta-i small{color:var(--mut,#9cc3cd);font-size:12px}' +
    '.dp-add{margin-top:12px;width:100%}.dp-links{display:flex;flex-wrap:wrap;gap:8px}.dp-links .dp-btn{flex:1 1 200px}' +
    '.dp-cols{display:grid;grid-auto-flow:column;grid-auto-columns:1fr;gap:5px;align-items:end;height:140px;margin-top:12px}.dp-col{display:flex;flex-direction:column;justify-content:flex-end;height:100%}' +
    '.dp-col i{display:block;width:100%}.dp-col i.f{background:#38bdf822;border:1px dashed #38bdf8;border-bottom:0;border-radius:4px 4px 0 0}.dp-col i.p{background:#6ee7a8aa;border:1px solid #6ee7a8;border-radius:4px 4px 0 0}.dp-col.atual i.p{background:var(--c,#37e6ff);border-color:var(--c,#37e6ff)}' +
    '.dp-eixo{display:grid;grid-auto-flow:column;grid-auto-columns:1fr;gap:5px;margin:4px 0 8px;font-size:10px;color:var(--mut,#9cc3cd);text-align:center}' +
    '.dp-rolar{overflow-x:auto}.dp-tab{width:100%;border-collapse:collapse;font-size:13px}.dp-tab th,.dp-tab td{text-align:left;padding:8px 10px;border-bottom:1px solid var(--bd,#37e6ff22);white-space:nowrap}.dp-tab th{color:var(--mut,#9cc3cd);font-weight:600}' +
    '.dp-pn a,.dp-pn button,.dp-pn summary{-webkit-tap-highlight-color:transparent;touch-action:manipulation}' +
    '#dp.has-alert{box-shadow:0 0 0 2px var(--red,#ff6b5e) inset}' +
    '@media (max-width:560px){.dp-l{grid-template-columns:auto 1fr auto;grid-template-areas:"a b e" "a c d"}.dp-l .dp-ck{grid-area:a}.dp-l .dp-l-info{grid-area:b}.dp-l .dp-tag{grid-area:e;justify-self:end}.dp-l .dp-l-val{grid-area:c;text-align:left}.dp-l .dp-l-a{grid-area:d;justify-self:end}.dp-l .dp-det{min-height:40px}}' +
    '@media (max-width:520px){.dp-abas{gap:4px;padding:8px}.dp-abas button{padding:0 9px;font-size:13.5px}.dp-top{padding:10px 12px;gap:8px}.dp-amb{padding:0 11px}.dp-corpo{padding-left:12px;padding-right:12px}.dp-hero b{font-size:25px}}' +
    '.dp-ico{display:inline-flex;align-items:center;justify-content:center;flex:none;width:38px;height:38px;border-radius:12px;background:linear-gradient(145deg,var(--panel2,#0e2938),var(--panel,#081c26));border:1px solid var(--bd2,#37e6ff55);font-size:19px;line-height:1}.dp-ico.g{width:52px;height:52px;border-radius:16px;font-size:26px}' +
    '.dp-l-main{display:flex;align-items:center;gap:10px;min-width:0}' +
    '.dp-l{position:relative;overflow:hidden;transition:transform .12s,border-color .2s}.dp-l:active{transform:scale(.99)}' +
    '.dp-l::before{content:"";position:absolute;left:0;top:0;bottom:0;width:4px;background:var(--bd2,#37e6ff55)}.dp-l.paga::before{background:var(--ok,#6ee7a8)}.dp-l.atrasada::before{background:var(--red,#ff6b5e)}.dp-l.hoje::before,.dp-l.pendente.perto::before{background:var(--a,#ffb347)}.dp-l{padding-left:16px}' +
    '.dp-l-val b{font-size:17px;font-variant-numeric:tabular-nums}' +
    '.dp-hero{position:relative;overflow:hidden;background:radial-gradient(120% 140% at 0 0,color-mix(in srgb,var(--c,#37e6ff) 16%,transparent),transparent 60%),var(--panel,#081c26)}' +
    '.dp-hero.erro{background:radial-gradient(120% 140% at 0 0,color-mix(in srgb,var(--red,#ff6b5e) 20%,transparent),transparent 60%),var(--panel,#081c26)}.dp-hero.aviso{background:radial-gradient(120% 140% at 0 0,color-mix(in srgb,var(--a,#ffb347) 20%,transparent),transparent 60%),var(--panel,#081c26)}.dp-hero.ok{background:radial-gradient(120% 140% at 0 0,color-mix(in srgb,var(--ok,#6ee7a8) 16%,transparent),transparent 60%),var(--panel,#081c26)}' +
    '.dp-hero-top{display:flex;align-items:center;gap:14px}.dp-hero-t{display:flex;flex-direction:column;gap:4px;min-width:0;align-items:flex-start}.dp-hero-t b{font-size:24px}' +
    '.dp-pill{display:inline-flex;align-items:center;padding:3px 10px;border-radius:99px;font-size:12px;font-weight:700;border:1px solid var(--ok,#6ee7a8);color:var(--ok,#6ee7a8)}.dp-pill.erro{border-color:var(--red,#ff6b5e);color:var(--red,#ff6b5e)}.dp-pill.aviso{border-color:var(--a,#ffb347);color:var(--a,#ffb347)}' +
    '.dp-hero-v{display:flex;justify-content:space-between;align-items:baseline;gap:10px;margin-top:10px;padding-top:10px;border-top:1px solid var(--bd,#37e6ff33)}.dp-hero-v span{font-size:14px;color:var(--mut,#9cc3cd)}.dp-hero-v b{font-size:22px;font-variant-numeric:tabular-nums}' +
    '.dp-nav{padding:6px;border:1px solid var(--bd,#37e6ff33);border-radius:16px;background:var(--panel,#081c26)}.dp-nav .dp-btn{border-color:transparent;font-size:22px;padding:0 14px}' +
    '.dp-prog{display:flex;align-items:center;gap:16px;padding:12px 14px;border:1px solid var(--bd,#37e6ff33);border-radius:16px;background:var(--panel,#081c26)}.dp-prog div:last-child{display:flex;flex-direction:column;gap:2px}.dp-prog b{font-size:16px}.dp-prog small{color:var(--mut,#9cc3cd);font-size:13px}' +
    '.dp-anel{position:relative;width:76px;height:76px;flex:none;color:var(--ok,#6ee7a8)}.dp-anel svg{width:100%;height:100%}.dp-anel circle:last-child{transition:stroke-dasharray .5s ease}.dp-anel .ctr{position:absolute;inset:0;display:flex;align-items:center;justify-content:center}.dp-anel .ctr b{font-size:17px;color:var(--t,#d6f7ff)}' +
    '.dp-conta{padding:10px 0}.dp-conta .dp-ico{width:42px;height:42px}.dp-conta-i b{font-size:15px}' +
    '.dp-vazio{display:flex;flex-direction:column;align-items:center;gap:6px;text-align:center;padding:22px 12px;border:1px dashed var(--bd2,#37e6ff55);border-radius:12px}.dp-vazio i{font-style:normal;font-size:32px}.dp-vazio p{margin:0;font-size:14px;line-height:1.5;color:var(--mut,#9cc3cd);max-width:36ch}' +
    '.dp-tab td .dp-ico{width:28px;height:28px;border-radius:9px;font-size:15px;margin-right:2px}.dp-tab td:first-child{display:flex;align-items:center}' +
    '.dp-amb{border-color:var(--a,#ffb347);color:var(--a,#ffb347);background:transparent}.dp-amb:hover,.dp-amb:focus-visible{background:var(--a,#ffb347);color:#1b1000}' +
    '.dp-edit,.dp-form{grid-template-columns:repeat(auto-fit,minmax(140px,1fr));background:color-mix(in srgb,var(--panel2,#0e2938) 55%,transparent)}.dp-edit input:focus,.dp-form input:focus{outline:2px solid var(--c,#37e6ff);outline-offset:1px}' +
    '.dp-corpo>*{animation:dp-in .24s ease both}@keyframes dp-in{from{opacity:0;transform:translateY(6px)}to{opacity:1;transform:none}}' +
    '@media (max-width:520px){.dp-top>.dp-ico{display:none}.dp-top h2{font-size:16px;white-space:nowrap}}' +
    '@media (max-width:560px){.dp-l-main{gap:8px}.dp-l-info b{font-size:15px}}' +
    '@media (prefers-reduced-motion:reduce){.dp-barra i,.dp-anel circle{transition:none}.dp-corpo>*{animation:none}.dp-l{transition:none}}';

  // Estilos acrescentados nesta versão (vêm depois dos de cima e, quando preciso, os sobrepõem).
  var CSS2 = '' +
    '.dp-corpo>*{animation:none}.dp-corpo.anim>*{animation:dp-in .24s ease both}' +
    '.dp-rod{display:flex;align-items:center;gap:4px;border-top:1px solid var(--bd,#37e6ff33);padding-right:6px}.dp-rod .dp-sync{flex:1;border-top:0}' +
    '.dp-rod button{flex:none;min-width:44px;min-height:40px;border:0;border-radius:10px;background:transparent;color:var(--mut,#7fb7c4);font-size:19px;cursor:pointer}.dp-rod button:hover{color:var(--c,#37e6ff)}' +
    '.dp-toast{position:absolute;left:50%;transform:translateX(-50%);bottom:calc(52px + env(safe-area-inset-bottom,0px));z-index:6;display:flex;align-items:center;gap:12px;max-width:min(92vw,540px);padding:10px 12px 10px 16px;border-radius:14px;border:1px solid var(--c,#37e6ff);background:var(--panel2,#0e2938);box-shadow:0 10px 28px #000a;font-size:14px;line-height:1.35}.dp-toast[hidden]{display:none}' +
    '.dp-toast button{flex:none;min-height:40px;padding:0 14px;border-radius:10px;border:1px solid var(--c,#37e6ff);background:transparent;color:var(--c,#37e6ff);font:inherit;font-weight:700;cursor:pointer}' +
    '.dp-filtros{display:flex;gap:6px;overflow-x:auto;margin:0 0 10px;padding-bottom:2px;scrollbar-width:none}.dp-filtros::-webkit-scrollbar{display:none}' +
    '.dp-fc{flex:0 0 auto;display:inline-flex;align-items:center;min-height:40px;padding:0 14px;border-radius:99px;border:1px solid var(--bd2,#37e6ff55);background:transparent;color:var(--mut,#9cc3cd);font:inherit;font-size:14px;cursor:pointer;white-space:nowrap}' +
    '.dp-fc b{margin-left:7px;font-size:12px;padding:1px 7px;border-radius:99px;background:var(--panel2,#0e2938);color:var(--t,#d6f7ff)}.dp-fc.on{color:var(--t,#d6f7ff);border-color:var(--c,#37e6ff);background:var(--panel2,#0e2938);font-weight:700}' +
    '.dp-acoes2{display:grid;grid-template-columns:1fr 1fr;gap:8px}.dp-acoes2 .dp-chip{width:100%;padding:0 8px}' +
    '.dp-orc{display:flex;flex-direction:column;gap:6px;padding:12px 14px;border:1px solid var(--bd,#37e6ff33);border-radius:16px;background:var(--panel,#081c26)}.dp-orc small{font-size:12px;color:var(--mut,#9cc3cd)}' +
    '.dp-orc.aviso{border-color:var(--a,#ffb347)}.dp-orc.erro{border-color:var(--red,#ff6b5e)}.dp-orc.aviso .dp-barra i{background:var(--a,#ffb347)}.dp-orc.erro .dp-barra i{background:var(--red,#ff6b5e)}' +
    '.dp-orc-f{display:flex;gap:10px;align-items:flex-end;flex-wrap:wrap}.dp-orc-f label{flex:1 1 220px;display:flex;flex-direction:column;gap:4px;font-size:12px;color:var(--mut,#9cc3cd)}' +
    '.dp-orc-f input{min-height:44px;box-sizing:border-box;padding:0 10px;font-size:16px;border-radius:10px;border:1px solid var(--bd2,#37e6ff55);background:var(--panel2,#0e2938);color:var(--t,#d6f7ff);width:100%}' +
    '.dp-var{font-size:11px;font-weight:700;white-space:nowrap}.dp-var.up{color:var(--a,#ffb347)}.dp-var.down{color:var(--ok,#6ee7a8)}' +
    '.dp-l-val{display:flex;flex-direction:column;align-items:flex-end;gap:1px}' +
    '.dp-dica{display:flex;flex-wrap:wrap;align-items:center;gap:10px;font-size:13px;color:var(--mut,#9cc3cd)}.dp-dica button{min-height:40px;padding:0 12px;border-radius:10px;border:1px solid var(--bd2,#37e6ff55);background:transparent;color:var(--c,#37e6ff);font:inherit;cursor:pointer}' +
    '.dp-nav-t{position:relative;border-radius:10px;cursor:pointer}.dp-nav-t:focus-within{outline:2px solid var(--c,#37e6ff);outline-offset:2px}' +
    '.dp-mespick{position:absolute;inset:0;width:100%;height:100%;opacity:0;cursor:pointer;border:0;padding:0;font-size:16px}' +
    '.dp-form select,.dp-edit select{min-height:44px;box-sizing:border-box;padding:0 8px;font-size:16px;border-radius:10px;border:1px solid var(--bd2,#37e6ff55);background:var(--panel2,#0e2938);color:var(--t,#d6f7ff);width:100%}' +
    '.dp-form select:focus{outline:2px solid var(--c,#37e6ff);outline-offset:1px}' +
    '.dp-conta.enc{opacity:.6}.dp-conta .dp-det{flex:none}' +
    '.dp-sec>.dp-minis{margin-bottom:2px}' +
    '.dp-cols{position:relative;height:158px;padding-top:18px;box-sizing:border-box}' +
    '.dp-col{position:relative;padding:0;border:0;background:transparent;color:inherit;font:inherit;cursor:pointer;min-width:0}.dp-col:hover i.p,.dp-col:focus-visible i.p{filter:brightness(1.25)}.dp-col:focus-visible{outline:2px solid var(--c,#37e6ff);outline-offset:2px;border-radius:4px}' +
    '.dp-colv{position:absolute;left:-4px;right:-4px;text-align:center;font-size:10px;color:var(--mut,#9cc3cd);pointer-events:none}' +
    '.dp-media{position:absolute;left:0;right:0;border-top:1px dashed var(--a,#ffb347);pointer-events:none}.dp-media span{position:absolute;right:0;top:-15px;font-size:10px;color:var(--a,#ffb347)}' +
    '.dp-cat{display:grid;grid-template-columns:1fr auto;gap:3px 10px;margin-bottom:12px;font-size:13px}.dp-cat .dp-barra{grid-column:1/-1;height:8px}.dp-cat b{font-variant-numeric:tabular-nums}' +
    '.dp-tab td small.dp-var{margin-left:4px}' +
    '.dp-oculto{position:absolute;width:1px;height:1px;opacity:0;pointer-events:none;overflow:hidden}' +
    '.dp-aviso .dp-btn{margin-left:0}.dp-aviso span{flex:1 1 220px}' +
    '.dp-mini b{white-space:nowrap;font-size:clamp(15px,4.3vw,19px)}' +
    '.dp-filtros.quebra{flex-wrap:wrap;overflow:visible}' +
    '.dp-media span{right:auto;left:0;padding:0 4px;border-radius:4px;background:var(--panel,#081c26)}' +
    '@media (min-width:1000px){.dp-col-e{max-height:calc(100vh - 200px);overflow-y:auto;padding-right:4px;scrollbar-width:thin}}' +
    '@media (max-width:560px){.dp-bloco .dp-minis{grid-template-columns:repeat(2,minmax(0,1fr))}}' +
    '@media (max-width:560px){.dp-l .dp-l-val{align-items:flex-start}.dp-toast{left:12px;right:12px;transform:none;max-width:none}}' +
    '@media (max-width:420px){.dp-acoes2{grid-template-columns:1fr}.dp-fc{padding:0 10px;font-size:13.5px}}' +
    '@media (prefers-reduced-motion:reduce){.dp-corpo.anim>*{animation:none}}';

  // Estilos da busca, do calendário, das categorias, dos reajustes e da impressão.
  var CSS5 = '' +
    '.dp-g{display:block;width:100%;max-width:620px;margin:10px auto 0;color:var(--t,#d6f7ff);overflow:visible}.dp-g-rosca{display:block;width:150px;height:150px;flex:none;color:var(--t,#d6f7ff)}' +
    '.dp-g-col{cursor:pointer;outline:none}.dp-g-col:hover rect,.dp-g-col:focus-visible rect{filter:brightness(1.25)}.dp-g-col:focus-visible{outline:2px solid var(--c,#37e6ff);outline-offset:1px}' +
    '.dp-g-flex{display:flex;flex-wrap:wrap;align-items:center;gap:14px;margin-top:10px}.dp-g-leg{list-style:none;margin:0;padding:0;display:flex;flex-direction:column;gap:6px;flex:1 1 200px;min-width:0}' +
    '.dp-g-leg li{display:flex;align-items:center;gap:8px;font-size:13.5px}.dp-g-leg li span{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.dp-g-leg li b{font-variant-numeric:tabular-nums}.dp-g-leg li small{width:36px;text-align:right;color:var(--mut,#9cc3cd)}' +
    '.dp-g-leg.h{flex-direction:row;flex-wrap:wrap;gap:6px 14px;margin-top:6px}.dp-g-leg.h li span{flex:none;overflow:visible}' +
    '.dp-g-sw{display:inline-block;width:12px;height:12px;border-radius:3px;flex:none}.dp-g-sw.tr{border:1.5px dashed var(--c,#37e6ff);background:transparent}' +
    '.dp-graficos .dp-tools{margin-top:8px}';
  var CSS4 = '' +
    '.dp-alerta-v{color:var(--a,#ffb347);font-weight:600;line-height:1.45}' +
    '.dp-px-f{display:flex;justify-content:space-between;gap:10px;margin:10px 0 4px;padding-bottom:3px;border-bottom:1px solid var(--bd2,#37e6ff55);font-size:13px;color:var(--c,#37e6ff)}.dp-px-f span{color:var(--mut,#9cc3cd)}' +
    '.dp-px{display:grid;grid-template-columns:auto 1fr auto;gap:10px;align-items:center;min-height:40px;font-size:14px}.dp-px b{white-space:nowrap}' +
    '.dp-anual{width:100%;background:none;border:0;color:inherit;text-align:left;cursor:pointer;font:inherit;font-size:14px;border-radius:8px;padding:4px}.dp-anual:hover,.dp-anual:focus-visible{background:rgba(55,230,255,.1)}.dp-anual.atraso b{color:#ff6b6b}' +
    '.dp-ev{list-style:none;margin:12px 0 0;padding:0;display:flex;flex-direction:column;gap:6px}.dp-ev li{display:grid;grid-template-columns:24px 1fr;gap:8px;align-items:start;font-size:13.5px;line-height:1.45}' +
    '.dp-ev i{font-style:normal;width:22px;height:22px;border-radius:50%;display:flex;align-items:center;justify-content:center;font-weight:700;border:1px solid var(--bd2,#37e6ff55)}' +
    '.dp-ev li.termina i{color:var(--ok,#6ee7a8);border-color:var(--ok,#6ee7a8)}.dp-ev li.comeca i,.dp-ev li.reajuste i{color:var(--a,#ffb347);border-color:var(--a,#ffb347)}' +
    '.dp-ins .dp-ev{margin:6px 0 0}.dp-ins li.ins-erro i{color:var(--red,#ff6b5e);border-color:var(--red,#ff6b5e)}.dp-ins li.ins-aviso i{color:var(--a,#ffb347);border-color:var(--a,#ffb347)}.dp-ins li.ins-ok i{color:var(--ok,#6ee7a8);border-color:var(--ok,#6ee7a8)}.dp-ins li.ins-info i{color:var(--c,#37e6ff)}' +
    '.dp-form select{min-height:44px;box-sizing:border-box;padding:0 10px;font-size:16px;border-radius:10px;border:1px solid var(--bd2,#37e6ff55);background:var(--panel2,#0e2938);color:var(--t,#d6f7ff);width:100%}';

  var CSS3 = '' +
    '.dp-tools{display:flex;flex-wrap:wrap;gap:8px;margin:0 0 10px}' +
    '.dp-busca,.dp-ord{min-height:44px;box-sizing:border-box;padding:0 12px;font:inherit;font-size:16px;border-radius:12px;border:1px solid var(--bd2,#37e6ff55);background:var(--panel2,#0e2938);color:var(--t,#d6f7ff)}' +
    '.dp-busca{flex:1 1 180px;min-width:0}.dp-ord{flex:0 1 190px}.dp-busca:focus,.dp-ord:focus{outline:2px solid var(--c,#37e6ff);outline-offset:1px}' +
    '.dp-res{display:flex;align-items:center;justify-content:space-between;gap:8px;margin:0 0 8px;font-size:13px;color:var(--mut,#9cc3cd)}' +
    '.dp-res button{min-height:40px;padding:0 12px;border-radius:10px;border:1px solid var(--bd2,#37e6ff55);background:transparent;color:var(--c,#37e6ff);font:inherit;cursor:pointer}' +
    '.dp-det-bloco>summary{display:flex;align-items:center;min-height:36px;cursor:pointer;font-size:14px;letter-spacing:.06em;text-transform:uppercase;color:var(--c,#37e6ff)}.dp-det-bloco[open]>summary{margin-bottom:8px}' +
    '.dp-cal{display:grid;grid-template-columns:repeat(7,minmax(0,1fr));gap:4px}' +
    '.dp-cal-h{text-align:center;font-size:11px;color:var(--mut,#9cc3cd)}' +
    '.dp-cal-d{position:relative;display:flex;align-items:center;justify-content:center;min-height:40px;padding:0;border-radius:10px;border:1px solid transparent;background:transparent;color:var(--mut,#7fb7c4);font:inherit;font-size:13px}' +
    '.dp-cal-d.tem{color:var(--t,#d6f7ff);background:var(--panel2,#0e2938);border-color:#38bdf8;font-weight:700;cursor:pointer}' +
    '.dp-cal-d.tem.paga{border-color:var(--ok,#6ee7a8)}.dp-cal-d.tem.atrasada{border-color:var(--red,#ff6b5e)}.dp-cal-d.tem.hoje{border-color:var(--a,#ffb347)}' +
    '.dp-cal-d.agora{box-shadow:0 0 0 2px var(--c,#37e6ff) inset}.dp-cal-d.tem.sel{background:var(--c,#37e6ff);color:#02141b}' +
    '.dp-cal-d i{position:absolute;top:1px;right:4px;font-style:normal;font-size:9px;opacity:.85}' +
    '.dp-cat-b{width:100%;box-sizing:border-box;text-align:left;margin:0 0 4px;padding:6px 8px;border:1px solid transparent;border-radius:10px;background:transparent;color:inherit;font:inherit;font-size:13px;cursor:pointer}' +
    '.dp-cat-b:hover{border-color:var(--bd2,#37e6ff55)}.dp-cat-b.on{border-color:var(--c,#37e6ff);background:var(--panel2,#0e2938)}.dp-cat-b b{text-align:right}' +
    '.dp-cat-b.aviso .dp-barra i{background:var(--a,#ffb347)}.dp-cat-b.erro .dp-barra i{background:var(--red,#ff6b5e)}' +
    '.dp-acoes2 .dp-chip:nth-child(3){grid-column:1/-1}' +
    '.dp-reaj-bloco{display:flex;flex-direction:column;gap:6px}.dp-reaj-t{font-size:12px;color:var(--mut,#9cc3cd)}' +
    '.dp-reaj{display:flex;flex-wrap:wrap;align-items:center;gap:6px;font-size:13px;color:var(--mut,#9cc3cd)}' +
    '.dp-rj{display:inline-flex;align-items:center;gap:2px;padding:2px 2px 2px 10px;border:1px solid var(--bd2,#37e6ff55);border-radius:99px;color:var(--t,#d6f7ff)}' +
    '.dp-rj button{min-width:36px;min-height:36px;border:0;border-radius:99px;background:transparent;color:inherit;cursor:pointer}' +
    '.dp-reaj-add{display:grid;grid-template-columns:1fr 1fr;gap:8px;align-items:end}.dp-reaj-add button{grid-column:1/-1;min-height:44px;border-radius:10px;border:1px solid var(--bd2,#37e6ff55);background:transparent;color:var(--c,#37e6ff);font:inherit;cursor:pointer}' +
    '.dp-orc-cat{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:10px}.dp-orc-cat label{display:flex;flex-direction:column;gap:4px;font-size:12px;color:var(--mut,#9cc3cd)}' +
    '.dp-orc-cat input{min-height:44px;box-sizing:border-box;padding:0 10px;font-size:16px;border-radius:10px;border:1px solid var(--bd2,#37e6ff55);background:var(--panel2,#0e2938);color:var(--t,#d6f7ff);width:100%}' +
    '@media (max-width:420px){.dp-acoes2{grid-template-columns:1fr 1fr}.dp-acoes2 .dp-chip{font-size:13px;padding:0 6px}}' +
    '@media print{html,body{background:#fff!important;color:#000!important}.dp-sem-print{display:none!important}body>*:not(.dp-pn){display:none!important}.dp-pn{position:static!important;display:block!important;height:auto!important;padding:0!important}.dp-pn,.dp-pn *{color:#000!important;background:transparent!important;box-shadow:none!important;animation:none!important}' +
    '.dp-corpo{overflow:visible!important;max-width:none!important;padding:8px 0!important}.dp-2col{display:block!important}.dp-col-e{position:static!important;max-height:none!important;overflow:visible!important}' +
    '.dp-abas,.dp-rod,.dp-toast,.dp-x,.dp-amb,.dp-nav .dp-btn,.dp-hero-a,.dp-acoes2,.dp-l-a,.dp-ck,.dp-tools,.dp-filtros,.dp-add,.dp-links,.dp-cal,.dp-res button{display:none!important}' +
    '.dp-l,.dp-hero,.dp-bloco,.dp-mini,.dp-orc,.dp-prog,.dp-nav,.dp-top{border:1px solid #888!important;break-inside:avoid}.dp-barra i,.dp-col i.p{background:#555!important}.dp-top{border-width:0 0 2px!important}}';

  // ---------------------------------------------------------------- painel
  function criarPainel() {
    var st = document.createElement('style'); st.textContent = CSS + CSS2 + CSS3 + CSS4 + CSS5; document.head.appendChild(st);
    var abas = [['mes', 'Mês'], ['graficos', 'Gráficos'], ['contas', 'Contas'], ['resumo', 'Resumo']];
    U.abas = abas.map(function (a) { return h('button', { type: 'button', role: 'tab', id: 'dp-tab-' + a[0], 'aria-controls': 'dp-painel', 'data-aba': a[0], text: a[1], on: { click: function () { aba = a[0]; editando = null; contaEd = null; confirmaExcluir = null; avulsaForm = null; restaurar = null; recente = null; erroForm = ''; desenhar(true); U.corpo.scrollTop = 0; } } }); });
    U.sub = h('small'); U.corpo = h('div', { class: 'dp-corpo', id: 'dp-painel', role: 'tabpanel' });
    U.sync = h('span', { class: 'dp-sync', role: 'status', 'aria-live': 'polite', text: sync.texto });
    U.toast = h('div', { class: 'dp-toast', role: 'status', 'aria-live': 'polite', hidden: true });
    var rod = h('div', { class: 'dp-rod' }, [U.sync, h('button', { type: 'button', title: 'Sincronizar agora', 'aria-label': 'Sincronizar agora', text: '↻', on: { click: function () { if (sync.temporizador) { clearTimeout(sync.temporizador); enviar(); } else carregarNuvem(false); } } })]);
    painel = h('div', { class: 'dp-pn', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Despesas mensais', hidden: true }, [
      h('div', { class: 'dp-top' }, [h('span', { class: 'dp-ico g', 'aria-hidden': 'true', text: '🧾' }), h('div', {}, [h('h2', { text: 'Minhas despesas' }), U.sub]),
        h('a', { class: 'dp-amb', href: AMBAR, target: '_blank', rel: 'noopener noreferrer', title: 'Abrir a agência virtual da Âmbar Energia (conta de energia)', text: '⚡ Âmbar' }),
        h('button', { type: 'button', class: 'dp-x', 'aria-label': 'Fechar', text: '✕', on: { click: function () { mostrar(false); } } })]),
      h('div', { class: 'dp-abas', role: 'tablist' }, U.abas), U.corpo, rod, U.toast
    ]);
    document.body.appendChild(painel);

    // Setas nas abas (Home/End também).
    painel.querySelector('.dp-abas').addEventListener('keydown', function (e) {
      var k = e.key; if (k !== 'ArrowRight' && k !== 'ArrowLeft' && k !== 'Home' && k !== 'End') return;
      var i = U.abas.indexOf(document.activeElement); if (i < 0) return;
      var j = k === 'Home' ? 0 : k === 'End' ? U.abas.length - 1 : (i + (k === 'ArrowRight' ? 1 : -1) + U.abas.length) % U.abas.length;
      e.preventDefault(); e.stopPropagation(); U.abas[j].focus(); U.abas[j].click();
    });
    // Esc fecha; no painel aberto, Tab não escapa para a página de trás; ‹ › trocam de mês na aba Mês.
    document.addEventListener('keydown', function (e) {
      if (!aberto) return;
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); mostrar(false); return; }
      if (e.key === 'Tab') {
        var nos = painel.querySelectorAll('a[href],button:not([disabled]),input:not([disabled]):not(.dp-oculto),select,textarea,summary'), lista = [], i;
        for (i = 0; i < nos.length; i++) { if (nos[i].getAttribute('tabindex') !== '-1' && nos[i].offsetWidth + nos[i].offsetHeight > 0) lista.push(nos[i]); }
        if (!lista.length) return;
        var primeiro = lista[0], ultimo = lista[lista.length - 1];
        if (!painel.contains(document.activeElement)) { e.preventDefault(); primeiro.focus(); }
        else if (e.shiftKey && document.activeElement === primeiro) { e.preventDefault(); ultimo.focus(); }
        else if (!e.shiftKey && document.activeElement === ultimo) { e.preventDefault(); primeiro.focus(); }
        return;
      }
      if ((e.key === 'ArrowLeft' || e.key === 'ArrowRight') && aba === 'mes' && !e.ctrlKey && !e.altKey && !e.metaKey && !e.shiftKey && U.corpo.contains(e.target)) {
        var tg = (e.target.tagName || '').toUpperCase(); if (tg === 'INPUT' && e.target.type !== 'checkbox') return; if (tg === 'SELECT' || tg === 'TEXTAREA') return;
        e.preventDefault(); trocarMes(deslocar(mes, e.key === 'ArrowRight' ? 1 : -1));
      }
    }, true);
    // Deslizar para o lado troca de mês (celular).
    var toque = null;
    U.corpo.addEventListener('touchstart', function (e) { var t = e.touches && e.touches[0]; toque = t && e.touches.length === 1 ? { x: t.clientX, y: t.clientY } : null; }, { passive: true });
    U.corpo.addEventListener('touchend', function (e) {
      var t = e.changedTouches && e.changedTouches[0]; if (!toque || !t || aba !== 'mes') { toque = null; return; }
      var dx = t.clientX - toque.x, dy = t.clientY - toque.y, el = e.target; toque = null;
      if (Math.abs(dx) < 90 || Math.abs(dy) > 45) return;
      while (el && el !== U.corpo) { if (el.tagName === 'INPUT' || el.tagName === 'SELECT' || (el.classList && (el.classList.contains('dp-rolar') || el.classList.contains('dp-filtros')))) return; el = el.parentNode; }
      trocarMes(deslocar(mes, dx < 0 ? 1 : -1));
    }, { passive: true });
  }
  function mostrar(v) {
    if (!painel) criarPainel();
    var abrir = typeof v === 'boolean' ? v : !aberto, estava = aberto;
    if (abrir && !aberto) { mes = mesDe(hojeData()); aba = 'mes'; editando = null; contaEd = null; confirmaExcluir = null; erroForm = ''; filtro = 'todas'; avulsaForm = null; restaurar = null; recente = null; busca = ''; ordem = 'dia'; catFiltro = ''; diaSel = 0; detAberto = {}; }
    aberto = abrir; painel.hidden = !aberto;
    var b = document.getElementById('dp'); if (b) { b.setAttribute('aria-expanded', String(aberto)); b.classList.toggle('on', aberto); }
    if (aberto) { desenhar(true); carregarNuvem(); try { if (aptoApi() && !estava) aptoApi().sincronizar(); } catch (e) { /* ok */ } try { if (!estava) U.abas[0].focus(); } catch (e) { /* ok */ } }
    else { marcarBotao(); if (U.toast) U.toast.hidden = true; try { if (estava && b) b.focus(); } catch (e) { /* ok */ } }
  }

  function iniciar() {
    if (window.PaulusCofre) window.PaulusCofre.aoAbrir(function () { var l = lerLocal(); if (l) { estado = l; gravarLocal(); } });
    var local = lerLocal(); if (local) estado = local;
    var b = document.getElementById('dp'); if (b) b.addEventListener('click', function () { mostrar(); });
    marcarBotao();   // marca no botão se há despesa em atraso, sem abrir o painel
    // Mantém os aparelhos em dia sozinho: ao abrir o app, ao voltar para ele e a cada minuto com o painel aberto.
    try { if (window.PaulusApto) window.PaulusApto.aoMudar = function () { if (aberto) desenhar(); marcarBotao(); }; } catch (e) { /* ok */ }
    setTimeout(function () { carregarNuvem(true); }, 2500);
    document.addEventListener('visibilitychange', function () { if (!document.hidden) { carregarNuvem(true); marcarBotao(); } });
    window.addEventListener('online', function () { if (sync.sujo && sync.ligado && !sync.temporizador) enviar(); });
    setInterval(function () { if (sync.sujo && sync.ligado && !sync.temporizador) enviar(); else if (aberto && !document.hidden) carregarNuvem(true); }, 60000);
  }


  // ---------------------------------------------------------------- análise (contas que subiram, ano contra ano)
  // Contas que subiram: o último valor pago contra a média dos até 3 pagamentos anteriores.
  // Só entra se o último pagamento é recente (até 2 ciclos atrás), subiu "lim"% ou mais e a diferença é de pelo menos R$ 1.
  function contasQueSubiram(estado, hoje, lim) {
    lim = lim || 15;
    var e = comApto(normalizar(estado)), fim = mesDe(hoje), out = [];
    e.contas.forEach(function (c) {
      var fr = c.freq || 1, vals = [], i, k, p, max = fr > 1 ? 36 : 12;
      for (i = 0; i <= max && vals.length < 4; i++) { k = deslocar(fim, -i); p = (e.pag[k] || {})[c.id]; if (p && p.v > 0) vals.push({ mes: k, v: p.v }); }
      if (vals.length < 2 || vals[0].mes < deslocar(fim, -2 * fr)) return;
      var ant = vals.slice(1), media = arred(ant.reduce(function (s, x) { return s + x.v; }, 0) / ant.length), pct = pctVar(vals[0].v, media);
      if (pct >= lim && vals[0].v - media >= 1) out.push({ id: c.id, nome: c.nome, mes: vals[0].mes, ultimo: vals[0].v, media: media, pct: pct, extra: arred(vals[0].v - media) });
    });
    out.sort(function (a, b) { return b.pct - a.pct; });
    return out;
  }

  // Este ano contra o ano passado, mês a mês, só nos meses "fechados" (todas as despesas pagas) dos dois anos.
  function anoAAno(estado, hoje) {
    var e = comApto(normalizar(estado)), ano = hoje.getFullYear(), mAtual = hoje.getMonth() + 1, meses = [], ta = 0, tp = 0, m;
    function fechado(k) { var r = resumoMes(itensDoMes(e, k, hoje)); return r.n > 0 && r.abertas === 0 ? r.pago : 0; }
    for (m = 1; m <= mAtual; m++) {
      var a = fechado(chaveMes(ano, m)), p = fechado(chaveMes(ano - 1, m));
      if (a > 0 && p > 0) { meses.push({ mes: m, atual: a, anterior: p, pct: pctVar(a, p) }); ta += a; tp += p; }
    }
    return { ano: ano, meses: meses, totalAtual: arred(ta), totalAnterior: arred(tp), pct: pctVar(ta, tp) };
  }

  // ---------------------------------------------------------------- atenção: o que merece olhar agora (card da aba Mês e chat)
  // Devolve [{ nivel: 'erro' | 'aviso' | 'info' | 'ok', texto }], do mais urgente ao menos. Sempre tem ao menos uma linha.
  function insights(estado, hoje) {
    var e = comApto(normalizar(estado)), k = mesDe(hoje), itens = itensDoMes(e, k, hoje), r = resumoMes(itens), out = [], i;
    var at = atrasadasGeral(e, hoje), pl = planejamento(estado, hoje);
    function add(nivel, texto) { out.push({ nivel: nivel, texto: texto }); }
    function nomesDe(l, max) { var n = l.slice(0, max).map(function (x) { return x.conta.nome; }); return n.join(', ') + (l.length > max ? ' e mais ' + (l.length - max) : ''); }

    if (at.length) add('erro', plural(at.length, 'despesa em atraso', 'despesas em atraso') + ' (' + totalTxt(at) + '): ' + nomesDe(at, 3) + '.');
    var logo = proximosDias(e, hoje, 1).itens, vh = logo.filter(function (x) { return x.falta === 0; }), va = logo.filter(function (x) { return x.falta === 1; });
    if (vh.length) add('aviso', 'Vence hoje: ' + nomesDe(vh, 3) + '.');
    if (va.length) add('aviso', 'Vence amanhã: ' + nomesDe(va, 3) + '.');
    var sv = proximosDias(e, hoje, 7).itens.filter(function (x) { return !(x.previsto > 0); });
    if (sv.length) add('aviso', plural(sv.length, 'despesa vence', 'despesas vencem') + ' nesta semana sem valor informado (' + nomesDe(sv, 2) + '): consulte a conta e anote o valor.');
    var sub = contasQueSubiram(e, hoje, 15);
    if (sub.length) add('aviso', sub[0].nome + ' subiu ' + sub[0].pct + '% (' + moeda(sub[0].ultimo) + ' contra a média de ' + moeda(sub[0].media) + ')' + (sub.length > 1 ? '; mais ' + (sub.length - 1) + (sub.length === 2 ? ' conta subiu' : ' contas subiram') : '') + '.');

    periodicas(e, hoje).itens.filter(function (x) { return x.falta >= 0 && x.falta <= 45; }).slice(0, 2).forEach(function (x) {
      add('aviso', x.nome + ' vence em ' + plural(x.falta, 'dia', 'dias') + ' (' + br(x.venc) + ')' + (x.valor > 0 ? ': ' + (x.fonte === 'padrao' ? '' : 'cerca de ') + moeda(x.valor) + '.' : ' e ainda não tem valor informado: consulte e anote.'));
    });
    var previsto = arred(r.total + r.estimado);
    if (e.orcamento > 0 && previsto > 0) {
      var po = Math.round(previsto / e.orcamento * 100);
      if (po > 100) add('aviso', 'O mês passa do orçamento em ' + moeda(previsto - e.orcamento) + ' (' + moeda(previsto) + ' previstos para ' + moeda(e.orcamento) + ').');
      else if (po >= 85) add('aviso', 'O mês já usa ' + po + '% do orçamento (' + moeda(previsto) + ' de ' + moeda(e.orcamento) + ').');
    }
    if (pl.renda > 0) {
      if (pl.pct >= 100) add('erro', 'As despesas passam da renda em ' + moeda(-pl.sobra) + '.');
      else if (pl.pct >= 70) add('aviso', pl.pct + '% da renda já está comprometido; sobram ' + moeda(pl.sobra) + '.');
      if (pl.meta > 0 && pl.sobra >= 0 && pl.sobra < pl.meta) add('aviso', 'Para guardar ' + moeda(pl.meta) + ' faltam ' + moeda(pl.meta - pl.sobra) + ' (sobram ' + moeda(pl.sobra) + ').');
    }
    if (pl.reserva > 0 && pl.mesesReserva > 0 && pl.mesesReserva < 3) add('aviso', 'A reserva cobre só ' + String(pl.mesesReserva).replace('.', ',') + ' meses de despesas (o recomendado é 3 a 6).');

    var ant = itensDoMes(e, deslocar(k, -1), hoje), ra = resumoMes(ant), totAnt = arred(ra.pago + ra.aPagar), vm = pctVar(previsto, totAnt);
    if (totAnt > 0 && previsto > 0 && Math.abs(vm) >= 10) add('info', 'O previsto de ' + mesNome(k) + ' (' + moeda(previsto) + ') está ' + Math.abs(vm) + '% ' + (vm > 0 ? 'acima' : 'abaixo') + ' de ' + mesNome(deslocar(k, -1)) + ' (' + moeda(totAnt) + ').');
    var vistos = 0;
    itens.forEach(function (x) {
      if (vistos >= 2 || x.status === 'paga' || x.previsto > 0) return;
      var p = (e.pag[deslocar(k, -12)] || {})[x.id];
      if (p && p.v > 0) { add('info', 'Em ' + mesNome(deslocar(k, -12)) + ', ' + x.conta.nome + ' custou ' + moeda(p.v) + (x.estimado > 0 ? '; a estimativa de agora é ' + moeda(x.estimado) + '.' : '.')); vistos++; }
    });
    eventosFuturos(e, hoje, 4).slice(0, 2).forEach(function (v) {
      if (v.tipo === 'reajuste') add('info', v.nome + ' reajusta em ' + mesNome(v.mes) + ': ' + moeda(v.antes) + ' → ' + moeda(v.valor) + '.');
      else if (v.tipo === 'termina') add('info', v.nome + ' termina: a partir de ' + mesNome(v.mes) + ' você economiza ' + moeda(v.valor) + (v.freq > 1 ? ' por ciclo.' : ' por mês.'));
      else add('info', v.nome + ' começa em ' + mesNome(v.mes) + (v.valor > 0 ? ' (' + moeda(v.valor) + ').' : '.'));
    });
    if (!out.length) add('ok', r.n ? 'Tudo em ordem: nenhuma pendência nem alerta em ' + mesNome(k) + '.' : 'Nenhuma despesa em ' + mesNome(k) + '.');
    var peso = { erro: 0, aviso: 1, info: 2, ok: 3 };
    return out.map(function (x, n) { return { x: x, n: n }; }).sort(function (a, b) { return (peso[a.x.nivel] - peso[b.x.nivel]) || (a.n - b.n); }).map(function (o) { return o.x; });
  }

  // ---------------------------------------------------------------- pelo chat do Paulus (tudo no aparelho, sem IA)
  // "quanto falta pagar?", "o que vence esta semana?", "contas em atraso", "quanto gastei de energia?", "contas que subiram",
  // "quanto sobra da renda?", "paguei a água 92,40", "paguei a luz 310 ontem", "desfazer pagamento da água".
  // interpretarChat é pura: devolve { texto, acao } (acao = pagar/desfazer, aplicada por chat()) ou null quando a frase não é sobre as despesas.
  var SINONIMOS = {
    agua: ['agua', 'esgoto', 'caern', 'caer'], energia: ['energia', 'luz', 'eletrica', 'ambar'], internet: ['internet', 'wifi', 'wi-fi', 'fibra', 'banda larga'],
    aluguel: ['aluguel'], tim: ['tim', 'telefone', 'celular', 'internet'], academia: ['academia'], 'apto-parcela': ['apartamento', 'apto', 'obra prima']
  };
  var STOP = { de: 1, da: 1, do: 1, e: 1, a: 1, o: 1, das: 1, dos: 1, conta: 1, contas: 1, com: 1, para: 1, em: 1 };
  function palavras(t) { return semAcento(t).replace(/[^a-z0-9]+/g, ' ').trim().split(' ').filter(Boolean); }
  function temPalavra(txt, w) { return (' ' + txt + ' ').indexOf(' ' + w + ' ') >= 0; }
  // Qual despesa a frase cita: pelo nome (palavras com 3+ letras) ou por sinônimo; empate entre duas = ambígua (null).
  function acharConta(e, t) {
    var txt = palavras(t).join(' '), melhor = null, nota = 0, empate = false;
    e.contas.forEach(function (c) {
      var pts = 0;
      palavras(c.nome).forEach(function (w) { if (w.length >= 3 && !STOP[w] && temPalavra(txt, w)) pts += 2; });
      (SINONIMOS[c.id] || []).forEach(function (s) { if (temPalavra(txt, palavras(s).join(' ').split(' ')[0]) && txt.indexOf(palavras(s).join(' ')) >= 0) pts += 3; });
      if (pts > nota) { nota = pts; melhor = c; empate = false; } else if (pts === nota && pts > 0) empate = true;
    });
    return empate ? null : melhor;
  }
  // Último valor em reais da frase, sem confundir com datas ("dia 3", "03/12"). Aceita 92,40 · 1.250,50 · 310 · 92.40.
  function numeroDe(t) {
    var s = semAcento(t).replace(/\bdia\s+\d{1,2}\b/g, ' ').replace(/\d{1,2}\s*\/\s*\d{1,2}(?:\s*\/\s*\d{2,4})?/g, ' ');
    var m = s.match(/\d[\d.,]*/g); if (!m) return 0;
    var x = m[m.length - 1].replace(/[.,]+$/, ''), v;
    if (x.indexOf(',') >= 0) v = parseFloat(x.replace(/\./g, '').replace(',', '.'));
    else if (/^\d{1,3}(\.\d{3})+$/.test(x)) v = parseFloat(x.replace(/\./g, ''));
    else v = parseFloat(x);
    return v > 0 && v < 1e7 ? arred(v) : 0;
  }
  // Data do pagamento dita na frase: ontem, anteontem, "dia 3", "03/12"; sem nada, hoje. null = data inválida ou no futuro.
  function dataDe(t, hoje) {
    var s = semAcento(t), h = limpa(hoje), m, d;
    if (/\banteontem\b/.test(s)) { d = new Date(h.getFullYear(), h.getMonth(), h.getDate() - 2); return d; }
    if (/\bontem\b/.test(s)) { d = new Date(h.getFullYear(), h.getMonth(), h.getDate() - 1); return d; }
    m = /\b(\d{1,2})\s*\/\s*(\d{1,2})(?:\s*\/\s*(\d{2,4}))?\b/.exec(s);
    if (m) { var a = m[3] ? (+m[3] < 100 ? 2000 + (+m[3]) : +m[3]) : h.getFullYear(); d = new Date(a, +m[2] - 1, +m[1]); if (d.getMonth() !== +m[2] - 1) return null; return d > h ? null : d; }
    m = /\bdia\s+(\d{1,2})\b/.exec(s);
    if (m) { d = new Date(h.getFullYear(), h.getMonth(), +m[1]); if (d.getMonth() !== h.getMonth()) return null; return d > h ? null : d; }
    return h;
  }
  function plural(n, um, varios) { return n + ' ' + (n === 1 ? um : varios); }
  function linhaItem(x) {
    var v = x.previsto > 0 ? moeda(x.previsto) : (x.estimado > 0 ? '≈ ' + moeda(x.estimado) + ' (estimado)' : 'valor a informar');
    return '• ' + x.conta.nome + ' · ' + br(x.venc) + ' · ' + v + (x.status === 'pendente' ? '' : ' · ' + textoPrazo(x.falta));
  }
  function listar(itens, max) {
    max = max || 8; var l = itens.slice(0, max).map(linhaItem);
    if (itens.length > max) l.push('… e mais ' + (itens.length - max) + '.');
    return l;
  }
  function somaPrev(itens) { return arred(itens.reduce(function (s, x) { return s + (x.previsto > 0 ? x.previsto : 0); }, 0)); }
  function semValor(itens) { return itens.filter(function (x) { return !(x.previsto > 0); }).length; }
  function totalTxt(itens) { var t = somaPrev(itens), sv = semValor(itens); return moeda(t) + (sv ? ', ' + sv + ' sem valor informado' : ''); }

  // Em aberto: o que falta no mês de "hoje" mais o que ficou atrasado de meses anteriores.
  function emAberto(e, hoje) {
    var k = mesDe(hoje), mesAtual = itensDoMes(e, k, hoje).filter(function (x) { return x.status !== 'paga'; });
    var antes = atrasadasGeral(e, hoje).filter(function (x) { return x.chave < k; });
    return antes.concat(mesAtual);
  }
  function textoFaltam(e, hoje) {
    var l = emAberto(e, hoje), k = mesDe(hoje);
    if (!itensDoMes(e, k, hoje).length && !l.length) return 'Não há despesas em ' + mesNome(k) + '.';
    if (!l.length) return 'Tudo pago em ' + mesNome(k) + '. 🎉';
    return [plural(l.length, 'conta falta', 'contas faltam') + ' (' + totalTxt(l) + '):'].concat(listar(l)).join('\n');
  }

  function interpretarChat(estado, texto, hoje) {
    var e = comApto(normalizar(estado)), s = semAcento(texto).replace(/[?!.]+/g, ' ').replace(/\s+/g, ' ').trim(), k = mesDe(hoje), c = acharConta(e, texto), i, it;
    if (!s || s.length > 200) return null;

    // desfazer pagamento
    if (/\b(desfaz\w*|desfeit\w*|cancel\w*|apag\w*|remov\w*|estorn\w*)\b/.test(s) && /\b(pagament\w*|paga|pago|baixa)\b/.test(s) && c) {
      for (i = 0; i < 24; i++) {
        var kk = deslocar(k, -i), pg = (e.pag[kk] || {})[c.id];
        if (pg) { return { texto: 'Desfiz o pagamento de ' + c.nome + ' de ' + mesNome(kk) + (pg.v > 0 ? ' (' + moeda(pg.v) + ')' : '') + '. Voltou para "a pagar".', acao: { tipo: 'desfazer', chave: kk, id: c.id } }; }
      }
      return { texto: c.nome + ' não tem pagamento registrado nos últimos 24 meses.', acao: null };
    }

    // PERGUNTA nunca registra pagamento ("quanto paguei de água?", "já paguei a energia?")
    var pergunta = /\?\s*$/.test(String(texto)) || /^(e )?(quanto|quando|qual|quais|sera que)\b/.test(s);
    if (pergunta && c && /\b(paguei|quitei|pagamos)\b/.test(s)) {
      var sit = itensDoMes(e, k, hoje).filter(function (x) { return x.id === c.id; })[0];
      return { texto: !sit ? c.nome + ' não tem lançamento em ' + mesNome(k) + '.' : sit.status === 'paga' ? c.nome + ' de ' + mesNome(k) + ' está paga (' + moeda(sit.pago) + ').' : c.nome + ' de ' + mesNome(k) + ' ainda não está marcada como paga.', acao: null };
    }

    // registrar pagamento
    if (!pergunta && /\b(paguei|quitei|pagamos|dei baixa|ja paguei)\b/.test(s) && c) {
      var d = dataDe(texto, hoje);
      if (!d) return { texto: 'Não entendi a data. Diga, por exemplo, "paguei ' + c.nome.toLowerCase() + ' 92,40 ontem" ou "dia 3".', acao: null };
      var abertas = [];
      for (i = -6; i <= 0; i++) { it = itensDoMes(e, deslocar(k, i), hoje).filter(function (x) { return x.id === c.id && x.status !== 'paga'; }); abertas = abertas.concat(it); }
      var alvo = abertas.filter(function (x) { return x.chave === k; })[0] || abertas.filter(function (x) { return x.status === 'atrasada'; })[0] || abertas[0];
      if (!alvo) return { texto: c.nome + ' já está paga em ' + mesNome(k) + '. Se quiser corrigir, diga "desfazer pagamento da ' + c.nome.toLowerCase() + '".', acao: null };
      var v = numeroDe(texto);
      if (!(v > 0)) v = alvo.previsto;
      if (!(v > 0)) {
        var up = ultimoPago(e, c.id, alvo.chave);
        return { texto: c.nome + ' de ' + mesNome(alvo.chave) + ' não tem valor padrão. Diga o valor: "paguei ' + c.nome.toLowerCase() + ' ' + (up ? fmtNum(up.valor) : '92,40') + '".' + (up ? ' O último pago foi ' + moeda(up.valor) + ' (' + mesCurto(up.mes) + ').' : ''), acao: null };
      }
      var alerta = '', med = estimativa(e, c.id, alvo.chave, (c.freq || 1) > 1 ? 36 : 12);
      if (med > 0 && v >= med * 1.25) alerta = '\nAtenção: ' + pctVar(v, med) + '% acima da média dos últimos pagamentos (' + moeda(med) + '). Vale conferir a conta.';
      return {
        texto: 'Registrei: ' + c.nome + ' de ' + mesNome(alvo.chave) + ', ' + moeda(v) + ', pago em ' + br(d) + '.' + alerta,
        acao: { tipo: 'pagar', chave: alvo.chave, id: c.id, d: dataIso(d), v: v, nome: c.nome }, desfazer: 'Se errei, diga "desfazer pagamento da ' + c.nome.toLowerCase() + '".'
      };
    }

    var ctxDespesa = /\b(conta|contas|despesa|despesas|pagar|pagamento|pagamentos)\b/.test(s) || !!c;
    var agendaMisturada = /\b(compromisso|compromissos|reuniao|agenda|anotac\w*|lembrete\w*|visita\w*)\b/.test(s);

    // o que merece atenção
    if (/\b(atencao|alertas?|pendencias?|situacao|como estao|resumo)\b/.test(s) && /\b(despesas?|contas?)\b/.test(s) && !agendaMisturada && !/\b(mes|ano)\s+passado\b/.test(s)) {
      var ic = { erro: '🔴', aviso: '🟠', info: 'ℹ️', ok: '🟢' };
      return { texto: ['Despesas de ' + mesNome(k) + ':'].concat(insights(e, hoje).map(function (x) { return '• ' + ic[x.nivel] + ' ' + x.texto; })).join('\n'), acao: null };
    }

    // contas que subiram
    if (/\b(subiu|subiram|aumentou|aumentaram|mais cara|mais caras|encareceu)\b/.test(s) && ctxDespesa) {
      var sub = contasQueSubiram(e, hoje, 15);
      if (c) sub = sub.filter(function (x) { return x.id === c.id; });
      if (!sub.length) return { texto: (c ? c.nome + ' não subiu' : 'Nenhuma despesa subiu') + ' de forma relevante (15% ou mais sobre a média dos pagamentos anteriores).', acao: null };
      return { texto: [plural(sub.length, 'despesa subiu', 'despesas subiram') + ' (último pago contra a média dos anteriores):'].concat(sub.slice(0, 6).map(function (x) {
        return '• ' + x.nome + ' · ' + mesCurto(x.mes) + ' · ' + moeda(x.ultimo) + ' contra ' + moeda(x.media) + ' (▲ ' + x.pct + '%, +' + moeda(x.extra) + ')';
      })).join('\n'), acao: null };
    }

    // ano contra ano
    if (/\b(ano passado|ano anterior|mesmo periodo do ano|ano contra ano)\b/.test(s) && /\b(gast\w*|despesa\w*|conta\w*|paguei|pago)\b/.test(s)) {
      var aa = anoAAno(e, hoje);
      if (!aa.meses.length) return { texto: 'Ainda não há meses fechados (tudo pago) nos dois anos para comparar.', acao: null };
      var t = 'Meses fechados de ' + aa.ano + ' contra ' + (aa.ano - 1) + ': ' + moeda(aa.totalAtual) + ' contra ' + moeda(aa.totalAnterior) + ' (' + (aa.pct > 0 ? '▲ ' : aa.pct < 0 ? '▼ ' : '') + Math.abs(aa.pct) + '%).';
      return { texto: [t].concat(aa.meses.slice(-6).map(function (x) { return '• ' + CURTO[x.mes - 1] + ' · ' + moeda(x.atual) + ' contra ' + moeda(x.anterior) + ' (' + (x.pct > 0 ? '▲ ' : x.pct < 0 ? '▼ ' : '') + Math.abs(x.pct) + '%)'; })).join('\n'), acao: null };
    }

    // contas anuais e periódicas: o que vem pela frente e quanto separar por mês
    if ((/\b(anuais|anual|periodicas?|anuidade|ipva|iptu)\b/.test(s) || /\b(guardar|separar|provisionar)\b.*\b(ano|anu\w*)\b/.test(s)) && !/\b(paguei|quitei)\b/.test(s) && ctxDespesa === true && !(c && /\b(quanto custou|quanto paguei|historico)\b/.test(s))) {
      var pe = periodicas(e, hoje); if (c) pe = { itens: pe.itens.filter(function (x) { return x.id === c.id; }) }; 
      if (!pe.itens.length) return { texto: 'Não há conta anual ou periódica cadastrada' + (c ? ' com esse nome' : '') + '. Cadastre na aba Contas, em "Repete" (a cada 2, 3, 4, 6 meses ou uma vez por ano).', acao: null };
      var tg = arred(pe.itens.reduce(function (t, x) { return t + x.guardar; }, 0));
      return { texto: ['Contas anuais e periódicas' + (tg > 0 ? ' (separar ' + moeda(tg) + ' por mês):' : ':')].concat(pe.itens.map(function (x) {
        return '• ' + x.nome + ' · ' + br(x.venc) + ' (' + (x.falta < 0 ? 'atrasada há ' + plural(-x.falta, 'dia', 'dias') : x.falta === 0 ? 'hoje' : 'em ' + plural(x.falta, 'dia', 'dias')) + ') · ' + (x.valor > 0 ? moeda(x.valor) + ' → separar ' + moeda(x.guardar) + ' por mês' : 'valor a informar');
      })).join('\n'), acao: null };
    }

    // renda, sobra e meta de economia
    if (/\b(renda|comprometid\w*|meta)\b/.test(s) || (/\b(sobra|sobrou|sobrando|guardar)\b/.test(s) && /\b(mes|despesa\w*|conta\w*|renda)\b/.test(s))) {
      var pl = planejamento(e, hoje);
      if (!(pl.renda > 0)) return { texto: 'Para eu calcular o que sobra, cadastre sua renda em Despesas → Contas → "Renda e reserva".', acao: null };
      var L = ['Renda de ' + mesNome(k) + ': ' + moeda(pl.renda) + '. Despesas previstas: ' + moeda(pl.comprometido) + ' (' + pl.pct + '% da renda).',
        pl.sobra >= 0 ? 'Sobram ' + moeda(pl.sobra) + '.' : 'Faltam ' + moeda(-pl.sobra) + ': as despesas passam da renda.'];
      if (pl.meta > 0) L.push(pl.sobra >= pl.meta ? 'Meta de guardar ' + moeda(pl.meta) + ': dá para cumprir e ainda sobram ' + moeda(pl.sobra - pl.meta) + '.' : 'Meta de guardar ' + moeda(pl.meta) + ': faltam ' + moeda(pl.meta - Math.max(0, pl.sobra)) + ' para chegar lá.');
      if (pl.mesesReserva > 0) L.push('A reserva cobre cerca de ' + String(pl.mesesReserva).replace('.', ',') + ' meses de despesas.');
      return { texto: L.join('\n'), acao: null };
    }

    // atrasadas
    if (/\b(atraso|atrasad\w*|vencid\w*|em aberto)\b/.test(s) && ctxDespesa && !agendaMisturada) {
      var at = atrasadasGeral(e, hoje);
      if (!at.length) return { texto: 'Nenhuma despesa em atraso. 👍', acao: null };
      return { texto: [plural(at.length, 'conta em atraso', 'contas em atraso') + ' (' + totalTxt(at) + '):'].concat(listar(at)).join('\n'), acao: null };
    }

    // o que vence esta semana / nos próximos dias
    if (/\b(vence\w*|vencimento\w*|a vencer)\b/.test(s) && /\b(semana|7 dias|sete dias|proximos dias|30 dias|proximo mes)\b/.test(s) && !agendaMisturada) {
      var n = /\b(30 dias|proximo mes)\b/.test(s) ? 30 : 7, pd = proximosDias(e, hoje, n);
      if (!pd.itens.length) return { texto: 'Nada vence nos próximos ' + n + ' dias.', acao: null };
      return { texto: ['Vencem nos próximos ' + n + ' dias (' + totalTxt(pd.itens) + '):'].concat(listar(pd.itens)).join('\n'), acao: null };
    }

    // próxima conta
    if (/\b(proxima|proximas|seguinte)\b/.test(s) && /\b(conta|contas|despesa|despesas)\b/.test(s) && !agendaMisturada) {
      var pr = proximosDias(e, hoje, 60), at2 = atrasadasGeral(e, hoje), L2 = [];
      if (at2.length) L2.push(plural(at2.length, 'conta já está em atraso', 'contas já estão em atraso') + ': ' + at2.slice(0, 3).map(function (x) { return x.conta.nome; }).join(', ') + (at2.length > 3 ? '…' : '') + '.');
      if (!pr.itens.length) L2.push('Nenhuma conta a vencer nos próximos 60 dias.');
      else { L2.push('A próxima: ' + linhaItem(pr.itens[0]).slice(2) + '.'); if (pr.itens.length > 1) L2.push('Depois:'); pr.itens.slice(1, 4).forEach(function (x) { L2.push(linhaItem(x)); }); }
      return { texto: L2.join('\n'), acao: null };
    }

    // quanto falta pagar
    if (/\b(falta|faltam)\s+pagar\b|\ba pagar\b|\bo que falta\b|\bquanto devo\b|\bo que devo\b|\bcontas?\s+(pendentes?|abertas?)\b|\bpendentes?\b/.test(s) && ctxDespesa && !agendaMisturada) {
      return { texto: textoFaltam(e, hoje), acao: null };
    }

    // quanto gastei
    if (/\bquanto\s+(eu\s+)?(ja\s+)?(gastei|paguei|gasto|pago)\b|\btotal\s+(pago|gasto|de despesas)\b/.test(s)) {
      if (c) {
        var h12 = historico(e, hoje, 12), tot = 0, nn = 0, doMes = 0;
        h12.forEach(function (m) { var v2 = m.porConta[c.id]; if (v2 > 0) { tot += v2; nn++; } });
        var atu = h12[h12.length - 1].porConta[c.id] || 0; doMes = atu;
        if (!nn) return { texto: 'Ainda não há pagamentos de ' + c.nome + ' registrados nos últimos 12 meses.', acao: null };
        var upg = ultimoPago(e, c.id, deslocar(k, 1));
        return { texto: c.nome + ': ' + (doMes > 0 ? moeda(doMes) + ' pagos em ' + mesNome(k) + '; ' : 'nada pago em ' + mesNome(k) + '; ') + moeda(tot) + ' nos últimos 12 meses (média de ' + moeda(tot / nn) + ' em ' + plural(nn, 'pagamento', 'pagamentos') + ').' + (upg ? ' Último: ' + moeda(upg.valor) + ' (' + mesCurto(upg.mes) + ').' : ''), acao: null };
      }
      if (/\b(ano|este ano|no ano)\b/.test(s) && !/\bmes\b/.test(s)) {
        var ha = historico(e, hoje, hoje.getMonth() + 1), ta = arred(ha.reduce(function (x, m) { return x + m.pago; }, 0));
        return { texto: 'Em ' + hoje.getFullYear() + ' você já pagou ' + moeda(ta) + ' em despesas (' + ha.length + (ha.length === 1 ? ' mês' : ' meses') + ').', acao: null };
      }
      var rm = resumoMes(itensDoMes(e, k, hoje));
      if (!rm.n) return { texto: 'Não há despesas em ' + mesNome(k) + '.', acao: null };
      return { texto: mesNome(k) + ': ' + plural(rm.n, 'despesa', 'despesas') + ', ' + moeda(rm.pago) + ' pagos e ' + moeda(rm.aPagar) + ' a pagar (previsto no mês: ' + moeda(rm.total) + ')' + (rm.semValor ? '; ' + plural(rm.semValor, 'sem valor informado', 'sem valor informado') + '.' : '.'), acao: null };
    }
    return null;
  }

  function aplicarAcao(e, a) {   // usado pelos testes; no app, chat() grava com gravaPag/tirarPag (que também tratam a parcela do apartamento)
    if (!a) return e;
    if (a.tipo === 'pagar') (e.pag[a.chave] = e.pag[a.chave] || {})[a.id] = { d: a.d, v: a.v, o: 'Registrado pelo chat' };
    else if (a.tipo === 'desfazer' && e.pag[a.chave]) { delete e.pag[a.chave][a.id]; if (!Object.keys(e.pag[a.chave]).length) delete e.pag[a.chave]; }
    return e;
  }

  // Responde no chat. Devolve o texto, ou null quando a frase não é sobre despesas (o chat segue o caminho normal).
  function chat(texto, hoje) {
    hoje = hoje || hojeData();
    var r = interpretarChat(estado, texto, hoje); if (!r) return null;
    var out = r.texto;
    if (r.acao) {
      var a = r.acao;
      mudar(null, function () {
        if (a.tipo === 'pagar') gravaPag(a.chave, a.id, { d: a.d, v: a.v, o: 'Registrado pelo chat' });
        else tirarPag(a.chave, a.id);
      });
      var e2 = comApto(normalizar(estado));
      var fl = emAberto(e2, hoje);
      out += '\n' + (fl.length ? 'Ainda ' + (fl.length === 1 ? 'falta 1 conta' : 'faltam ' + fl.length + ' contas') + ' (' + totalTxt(fl) + ').' : 'Tudo pago em ' + mesNome(mesDe(hoje)) + '. 🎉');
      if (r.desfazer) out += '\n' + r.desfazer;
    }
    return out;
  }

  // ---------------------------------------------------------------- avisos com o app fechado (Web Push, via agenda.js)
  // Para cada um dos próximos n dias, às "hora": o que vence hoje, o que vence em "aviso" dias (padrão: amanhã) e o que está em atraso.
  // Só entra o que ainda não foi pago. O texto não leva valores. "o" é o texto genérico para quem escondeu o conteúdo dos avisos.
  function avisosPush(estado, hoje, hora, n) {
    hora = /^\d{1,2}:\d{2}$/.test(String(hora || '')) ? hora : '08:00'; n = n || 14;
    var e = comApto(normalizar(estado)), h0 = limpa(hoje), hm = hora.split(':'), agora = hoje.getTime(), abertas = [], out = [], d, j, k0 = mesDe(h0);
    for (j = -6; j <= 3; j++) itensDoMes(e, deslocar(k0, j), hoje).forEach(function (x) { if (x.status !== 'paga') abertas.push(x); });
    function nomes(l, max) { var s = l.slice(0, max).join(' · '); return l.length > max ? s + ' · +' + (l.length - max) : s; }
    for (d = 0; d < n; d++) {
      var dia = new Date(h0.getFullYear(), h0.getMonth(), h0.getDate() + d), quando = new Date(dia.getFullYear(), dia.getMonth(), dia.getDate(), +hm[0], +hm[1], 0, 0).getTime(), ik = dataIso(dia).replace(/-/g, '');
      if (quando <= agora + 5000) continue;
      var hojeV = abertas.filter(function (x) { return dias(dia, x.venc) === 0; });
      var breve = abertas.filter(function (x) { var av = x.conta.aviso; return av > 0 && dias(dia, x.venc) === av; });
      var atras = abertas.filter(function (x) { return dias(dia, x.venc) < 0; });
      if (breve.length) {
        out.push({ id: 'dpa' + ik, at: quando, titulo: breve.length === 1 ? 'Conta a vencer' : breve.length + ' contas a vencer',
          corpo: nomes(breve.map(function (x) { var f = dias(dia, x.venc); return x.conta.nome + (f === 1 ? ' vence amanhã' : ' vence em ' + f + ' dias'); }), 4), o: 'Você tem contas a vencer.' });
      }
      if (hojeV.length) {
        out.push({ id: 'dpv' + ik, at: quando, titulo: hojeV.length === 1 ? 'Conta vence hoje' : hojeV.length + ' contas vencem hoje',
          corpo: nomes(hojeV.map(function (x) { return x.conta.nome; }), 4), o: 'Você tem contas que vencem hoje.' });
      }
      if (atras.length) {
        out.push({ id: 'dpx' + ik, at: quando, titulo: atras.length === 1 ? 'Conta em atraso' : atras.length + ' contas em atraso',
          corpo: nomes(atras.map(function (x) { var f = -dias(dia, x.venc); return x.conta.nome + ' (há ' + plural(f, 'dia', 'dias') + ')'; }), 4), o: 'Você tem contas em atraso.' });
      }
    }
    return out;
  }

  window.PaulusDespesas = {
    contasQueSubiram: contasQueSubiram, anoAAno: anoAAno, insights: insights, interpretarChat: interpretarChat, chat: chat, avisosPush: avisosPush, aplicarAcao: aplicarAcao,
    _teste: { definir: function (e) { estado = normalizar(e); }, numeroDe: numeroDe, dataDe: dataDe },
    estado: function () { return estado; },
    normalizar: normalizar, proximosDias: proximosDias, projecao: projecao, eventosFuturos: eventosFuturos, planejamento: planejamento, periodicas: periodicas, itensDoMes: itensDoMes, resumoMes: resumoMes, atrasadasGeral: atrasadasGeral, historico: historico,
    ultimoPago: ultimoPago, montarTexto: montarTexto, primeiroMes: primeiroMes,
    valorEm: valorEm, mediaPaga: mediaPaga, categoriasDoMes: categoriasDoMes, pontualidade: pontualidade,
    serieMensal: serieMensal, fatiasDoMes: fatiasDoMes, acumuladoDoMes: acumuladoDoMes, evolucaoDaConta: evolucaoDaConta,
    montarIcs: montarIcs, montarCsv: montarCsv, abrir: mostrar, padrao: PADRAO, semear: semear, semeadas: SEMEAR, ambar: AMBAR, deslocar: deslocar, categorias: CATS
  };
  if (typeof document !== 'undefined') {
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', iniciar); else iniciar();
  }
})();
