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
    total: 422425.35, entrada: 100000, entradaEmpresa: 83102.99, entradaImobiliaria: 16897.01,
    auto: 147848.80, autoPct: 35, saldo: 274576.55, saldoPct: 65,
    assinatura: '2025-04-30', obraPrevista: '2028-04-30', tolerancia: 180
  };
  var PADRAO = { n: 24, valor: 1993.70, dia: 14, inicio: '2026-04', pag: {} };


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
  function deIso(s) { var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(s || '')); return m ? new Date(+m[1], +m[2] - 1, +m[3]) : null; }
  function br(s) { var d = typeof s === 'string' ? deIso(s) : s; return d ? z(d.getDate()) + '/' + z(d.getMonth() + 1) + '/' + d.getFullYear() : ''; }
  function moeda(v) { return 'R$ ' + (Math.round((+v || 0) * 100) / 100).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }
  function dias(a, b) { return Math.round((b.getTime() - a.getTime()) / 86400000); }   // a → b (meia-noite local, tolerante a horário de verão)
  function arred(v) { return Math.round(v * 100) / 100; }
  function mesAno(chave) { var m = /^(\d{4})-(\d{2})$/.exec(chave), N = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez']; return m ? N[+m[2] - 1] + '/' + m[1] : chave; }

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
    var av = e.av && typeof e.av === 'object' ? e.av : {};
    var dv = (Array.isArray(av.dias) ? av.dias : [3, 1, 0]).map(Number).filter(function (d, i, a) { return d >= 0 && d <= 30 && a.indexOf(d) === i; }).sort(function (a, b) { return b - a; });
    var hm = /^([01]\d|2[0-3]):[0-5]\d$/.test(av.hora) ? av.hora : '09:00';
    var avisados = {}; Object.keys(e.avisados || {}).slice(-400).forEach(function (k) { if (/^\d{4}-\d{2}\|/.test(k)) avisados[k] = 1; });
    return { n: n, valor: arred(valor), dia: dia, inicio: inicio, pag: pag, atualizado: +e.atualizado || 0, av: { on: !!av.on, dias: dv, hora: hm }, avisados: avisados, notas: normalizarNotas(e.notas) };
  }
  function normalizarNotas(l) {
    var out = [], vistos = {};
    (Array.isArray(l) ? l : []).forEach(function (n) {
      if (!n || typeof n !== 'object' || !/^[\w-]{4,40}$/.test(String(n.id)) || vistos[n.id]) return; vistos[n.id] = 1;
      out.push({ id: String(n.id), t: String(n.t || '').slice(0, 2000), c: +n.c || 0, m: +n.m || +n.c || 0, x: /^\d{4}-\d{2}$/.test(n.x) ? n.x : '', del: !!n.del });
    });
    return out.slice(-500);
  }
  // Une as anotações de dois aparelhos: por id, vale a mais recente (apagar também conta, como marca de exclusão).
  function mesclarNotas(a, b) {
    var mapa = {};
    normalizarNotas(a).concat(normalizarNotas(b)).forEach(function (n) { if (!mapa[n.id] || n.m > mapa[n.id].m) mapa[n.id] = n; });
    return Object.keys(mapa).map(function (k) { return mapa[k]; }).sort(function (x, y) { return x.c - y.c; });
  }
  function novoId() { return 'n' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7); }

  // ---------------------------------------------------------------- avisos de vencimento (puro, testável)
  // Devolve o que deve ser avisado agora: { x: parcela, tipo: 'aviso'|'atraso', chaves: [marcas a gravar] }.
  // Perdeu um aviso (app fechado)? Manda só o mais atual de cada parcela e dá os anteriores como feitos, sem encher de notificações.
  function avisosDevidos(estado, agora) {
    var e = normalizar(estado), out = [];
    if (!e.av.on) return out;
    var r = calcular(e, agora), hm = e.av.hora.split(':'), hojeIso = dataIso(agora);
    var hojeNaHora = new Date(agora.getFullYear(), agora.getMonth(), agora.getDate(), +hm[0], +hm[1]);
    r.lista.forEach(function (x) {
      if (x.status === 'paga') return;
      var chaves = [];
      e.av.dias.forEach(function (d) {
        var alvo = new Date(x.venc.getFullYear(), x.venc.getMonth(), x.venc.getDate() - d, +hm[0], +hm[1]);
        if (alvo <= agora && !e.avisados[x.chave + '|' + d]) chaves.push(x.chave + '|' + d);
      });
      if (x.falta < 0) {
        var k = x.chave + '|a|' + hojeIso;
        if (agora >= hojeNaHora && !e.avisados[k]) { chaves.push(k); out.push({ x: x, tipo: 'atraso', chaves: chaves }); }
        else if (chaves.length) out.push({ x: x, tipo: 'silencio', chaves: chaves });
      } else if (chaves.length) out.push({ x: x, tipo: 'aviso', chaves: chaves });
    });
    return out;
  }
  function textoAviso(a) {
    var x = a.x;
    return x.num + 'ª parcela (' + moeda(x.previsto) + ') ' + textoPrazo(x.falta) + ' · vencimento ' + br(x.venc) + '.' + (a.tipo === 'atraso' ? ' Pague logo para evitar multa de 2% e juros de 1% ao mês.' : '');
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
    r.encargosEstimados = arred(atrasadas.reduce(function (s, x) { return s + e.valor * 0.02 + e.valor * 0.01 * (-x.falta) / 30; }, 0));
    // com a entrada: quanto do autofinanciamento (35%) já foi quitado
    r.autoPago = arred(CONTRATO.entrada + totalPago);
    r.autoPct = Math.min(100, Math.round(r.autoPago / CONTRATO.auto * 1000) / 10);
    r.totalPagoGeral = r.autoPago;
    r.totalPctContrato = Math.round(r.autoPago / CONTRATO.total * 1000) / 10;
    var obra = deIso(CONTRATO.obraPrevista), lim = new Date(obra.getTime()); lim.setDate(lim.getDate() + CONTRATO.tolerancia);
    r.obra = obra; r.limiteTolerancia = lim; r.diasObra = dias(h, obra); r.diasLimite = dias(h, lim);
    return r;
  }
  // Números do contrato: pago, falta, pontualidade, reajuste, ano a ano. A entrada (R$ 100.000) conta como paga.
  function estatisticas(estado, hoje) {
    var r = calcular(estado, hoje), e = r.estado, C = CONTRATO, pagas = r.lista.filter(function (x) { return x.status === 'paga'; });
    var nominalPagas = arred(pagas.length * e.valor), pagoNominal = arred(C.entrada + nominalPagas);
    var t = { r: r, pagoNominal: pagoNominal, pagoReal: r.autoPago, pctContrato: Math.round(pagoNominal / C.total * 1000) / 10 };
    t.faltaParcelas = r.aPagarNominal;
    t.faltaTotal = arred(C.total - pagoNominal);                  // parcelas que faltam + saldo de 65% na entrega
    t.faltaAteChaves = t.faltaParcelas;
    t.reajusteAcumulado = r.diferencaCorrecao;
    t.reajustePct = nominalPagas ? Math.round(r.diferencaCorrecao / nominalPagas * 10000) / 100 : 0;
    // se o reajuste médio já pago se mantiver (só uma estimativa: INCC varia mês a mês)
    t.estimativaRestante = pagas.length ? arred(r.abertas * e.valor * (1 + t.reajustePct / 100)) : null;
    var valores = pagas.map(function (x) { return x.pago; });
    t.maior = valores.length ? Math.max.apply(null, valores) : 0; t.menor = valores.length ? Math.min.apply(null, valores) : 0;
    t.media = valores.length ? arred(r.totalPago / valores.length) : 0;
    var comData = pagas.filter(function (x) { return deIso(x.dataPago); });
    var difs = comData.map(function (x) { return dias(x.venc, deIso(x.dataPago)); });
    t.comData = comData.length; t.emDia = difs.filter(function (d) { return d <= 0; }).length; t.comAtraso = difs.filter(function (d) { return d > 0; }).length;
    t.mediaDias = difs.length ? Math.round(difs.reduce(function (a, b) { return a + b; }, 0) / difs.length * 10) / 10 : 0;   // negativo = pagou antes do vencimento
    t.pctEmDia = comData.length ? Math.round(t.emDia / comData.length * 100) : 0;
    t.mesesRestantes = r.abertas;
    t.porAno = {};
    r.lista.forEach(function (x) {
      var a = x.chave.slice(0, 4), o = t.porAno[a] || (t.porAno[a] = { total: 0, pagas: 0, pago: 0, aPagar: 0 });
      o.total++; if (x.status === 'paga') { o.pagas++; o.pago += x.pago; } else o.aPagar += e.valor;
    });
    Object.keys(t.porAno).forEach(function (a) { t.porAno[a].pago = arred(t.porAno[a].pago); t.porAno[a].aPagar = arred(t.porAno[a].aPagar); });
    return t;
  }
  function textoPrazo(f) { return f === 0 ? 'vence hoje' : f > 0 ? 'em ' + f + (f === 1 ? ' dia' : ' dias') : 'atrasada há ' + (-f) + (f === -1 ? ' dia' : ' dias'); }

  // ---------------------------------------------------------------- estado + armazenamento
  var estado = normalizar(null), aberto = false, painel = null, aba = 'parcelas', editando = null, U = {};
  var sync = { ligado: false, texto: 'Só neste aparelho', sujo: false, temporizador: null, carregando: false };

  function lerLocal() { try { var s = localStorage.getItem(CHAVE); return s ? normalizar(JSON.parse(s)) : null; } catch (e) { return null; } }
  function gravarLocal() { try { localStorage.setItem(CHAVE, JSON.stringify(estado)); } catch (e) { /* sem armazenamento: continua na memória */ } }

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
    sync.temporizador = null; var copia = JSON.stringify(estado), marca = estado.atualizado;
    dizer('Sincronizando…');
    chamar('PATCH', { fields: { json: { stringValue: copia }, atualizado: { integerValue: String(marca) } } }).then(function () { sync.ligado = true; sync.sujo = false; dizer('Sincronizado ' + new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }), 'ok'); }, erroSync);
  }
  function salvar() {
    estado.atualizado = Date.now(); gravarLocal(); sync.sujo = true;
    if (sync.temporizador) clearTimeout(sync.temporizador);
    sync.temporizador = setTimeout(enviar, 700);
  }
  function carregarNuvem() {
    if (sync.carregando) return; sync.carregando = true;
    chamar('GET').then(function (d) {
      sync.carregando = false; sync.ligado = true;
      var f = d && d.fields, remoto = null;
      try { remoto = f && f.json ? normalizar(JSON.parse(f.json.stringValue)) : null; } catch (e) { remoto = null; }
      if (!remoto) { estado.atualizado = estado.atualizado || Date.now(); enviar(); return; }
      var notasUnidas = mesclarNotas(estado.notas, remoto.notas), avisadosUnidos = Object.assign({}, remoto.avisados, estado.avisados);
      var base = remoto.atualizado > estado.atualizado ? remoto : estado, mudouLocal = JSON.stringify(notasUnidas) !== JSON.stringify(estado.notas), mudouRemoto = JSON.stringify(notasUnidas) !== JSON.stringify(remoto.notas);
      var anterior = JSON.stringify(estado);
      estado = normalizar(Object.assign({}, base, { notas: notasUnidas, avisados: avisadosUnidos, atualizado: Math.max(estado.atualizado, remoto.atualizado) }));
      if (JSON.stringify(estado) !== anterior) { gravarLocal(); desenhar(); }
      if (JSON.stringify(estado) !== JSON.stringify(remoto)) enviar(); else dizer('Sincronizado' + (mudouLocal ? ' (dados mais novos de outro aparelho)' : ''), 'ok');
      verificarAvisos();
    }, function (e) { sync.carregando = false; erroSync(e); });
  }

  // ---------------------------------------------------------------- notificações
  function permissao() { return typeof Notification === 'undefined' ? 'sem-suporte' : Notification.permission; }
  function notificar(titulo, corpo, tag) {
    var opts = { body: corpo, tag: tag, icon: 'icon-192.png', badge: 'icon-192.png', data: { url: './' } };
    var simples = function () { try { var n = new Notification(titulo, opts); n.onclick = function () { try { window.focus(); mostrar(true); n.close(); } catch (e) { /* ok */ } }; return 'janela'; } catch (e) { return ''; } };
    if (permissao() !== 'granted') return Promise.resolve('');
    if ('serviceWorker' in navigator) {   // no Android, "new Notification" é proibido: o aviso sai pelo service worker
      return navigator.serviceWorker.ready.then(function (reg) { return reg.showNotification(titulo, opts).then(function () { return 'sistema'; }); }).catch(function () { return simples(); });
    }
    return Promise.resolve(simples());
  }
  var verificando = false;
  function verificarAvisos() {
    if (verificando || !estado.av.on || permissao() !== 'granted') return;
    var lista = avisosDevidos(estado, new Date());
    if (!lista.length) return;
    verificando = true;
    var falar = lista.filter(function (a) { return a.tipo !== 'silencio'; });
    var marcar = function () { lista.forEach(function (a) { a.chaves.forEach(function (k) { estado.avisados[k] = 1; }); }); salvar(); verificando = false; if (aberto) desenhar(); };
    if (!falar.length) { marcar(); return; }
    var envio = falar.length === 1 ? notificar('Parcela do apartamento', textoAviso(falar[0]), 'apto-' + falar[0].x.chave)
      : notificar('Parcelas do apartamento', falar.length + ' parcelas pedem atenção: ' + falar.map(function (a) { return a.x.num + 'ª (' + br(a.x.venc) + ')'; }).join(', ') + '.', 'apto-varias');
    envio.then(function (ok) { if (ok) marcar(); else verificando = false; }, function () { verificando = false; });
  }
  function ligarAvisos() {
    if (typeof Notification === 'undefined') return Promise.resolve('sem-suporte');
    return (Notification.permission === 'default' ? Notification.requestPermission() : Promise.resolve(Notification.permission));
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
  function cartao(rotulo, valor, nota, cls) { return h('div', { class: 'ap-card' + (cls ? ' ' + cls : '') }, [h('small', { text: rotulo }), h('b', { text: valor }), nota ? h('span', { text: nota }) : null]); }
  function linha(r, v) { return h('div', { class: 'ap-kv' }, [h('span', { text: r }), h('b', { text: v })]); }
  function hojeData() { return new Date(); }

  var ROTULO = { paga: 'Paga', atrasada: 'Em atraso', hoje: 'Vence hoje', pendente: 'A vencer' };

  function resumo(r) {
    var p = r.proxima, caixa = h('div', { class: 'ap-resumo' });
    var destaque = p ? cartao('Próxima parcela', br(p.venc), p.num + 'ª de ' + r.estado.n + ' · ' + moeda(p.previsto) + ' · ' + textoPrazo(p.falta), p.status === 'atrasada' ? 'erro' : (p.falta <= 5 ? 'aviso' : 'ok')) : cartao('Parcelas', 'Todas pagas', 'Autofinanciamento quitado nas parcelas.', 'ok');
    caixa.appendChild(destaque);
    caixa.appendChild(cartao('Pagas', r.pagas + ' de ' + r.estado.n, moeda(r.totalPago) + ' pagos nas parcelas'));
    caixa.appendChild(cartao('Faltam', r.abertas + (r.abertas === 1 ? ' parcela' : ' parcelas'), moeda(r.aPagarNominal) + ' (valor fixo, sem reajuste)'));
    if (r.atrasadas) caixa.appendChild(cartao('Em atraso', r.atrasadas + (r.atrasadas === 1 ? ' parcela' : ' parcelas'), moeda(r.atrasoNominal) + ' + ≈ ' + moeda(r.encargosEstimados) + ' de multa e juros (estimativa)', 'erro'));
    var barra = h('div', { class: 'ap-barra', role: 'progressbar', 'aria-valuemin': '0', 'aria-valuemax': '100', 'aria-valuenow': String(r.pct), 'aria-label': 'Parcelas pagas' }, [h('i', { style: 'width:' + r.pct + '%' })]);
    var barra2 = h('div', { class: 'ap-barra dois', role: 'progressbar', 'aria-valuemin': '0', 'aria-valuemax': '100', 'aria-valuenow': String(r.autoPct), 'aria-label': 'Autofinanciamento quitado' }, [h('i', { style: 'width:' + r.autoPct + '%' })]);
    return h('div', {}, [caixa,
      h('div', { class: 'ap-prog' }, [h('div', { class: 'ap-prog-t' }, [h('span', { text: 'Parcelas pagas' }), h('b', { text: r.pct + '%' })]), barra]),
      h('div', { class: 'ap-prog' }, [h('div', { class: 'ap-prog-t' }, [h('span', { text: 'Autofinanciamento (entrada + parcelas) · ' + moeda(r.autoPago) + ' de ' + moeda(CONTRATO.auto) }), h('b', { text: String(r.autoPct).replace('.', ',') + '%' })]), barra2]),
      r.diferencaCorrecao ? h('p', { class: 'ap-nota', text: 'Reajuste acumulado nas parcelas já pagas: ' + (r.diferencaCorrecao > 0 ? '+' : '−') + moeda(Math.abs(r.diferencaCorrecao)) + ' em relação ao valor fixo de ' + moeda(r.estado.valor) + '.' }) : null
    ]);
  }

  function editor(x) {
    var p = estado.pag[x.chave] || {};
    var data = h('input', { type: 'date', value: p.d || dataIso(hojeData()), 'aria-label': 'Data do pagamento' });
    var valor = h('input', { type: 'text', inputmode: 'decimal', value: String((p.v || x.previsto).toFixed(2)).replace('.', ','), 'aria-label': 'Valor pago em reais' });
    var obs = h('input', { type: 'text', maxlength: '300', value: p.o || '', placeholder: 'Observação (ex.: boleto com INCC, pago pelo app)', 'aria-label': 'Observação' });
    function ler() { var v = parseFloat(String(valor.value).replace(/\./g, '').replace(',', '.')); return { d: data.value, v: v > 0 ? arred(v) : x.previsto, o: obs.value.trim() }; }
    return h('div', { class: 'ap-edit' }, [
      h('label', {}, [h('span', { text: 'Pago em' }), data]), h('label', {}, [h('span', { text: 'Valor pago (R$)' }), valor]), h('label', { class: 'larga' }, [h('span', { text: 'Observação' }), obs]),
      h('div', { class: 'ap-edit-b' }, [
        h('button', { type: 'button', class: 'pri', text: x.status === 'paga' ? 'Salvar' : 'Marcar como paga', on: { click: function () { estado.pag[x.chave] = ler(); editando = null; salvar(); desenhar(); } } }),
        x.status === 'paga' ? h('button', { type: 'button', text: 'Desmarcar pagamento', on: { click: function () { delete estado.pag[x.chave]; editando = null; salvar(); desenhar(); } } }) : null,
        h('button', { type: 'button', text: 'Cancelar', on: { click: function () { editando = null; desenhar(); } } })
      ])
    ]);
  }

  function tabelaParcelas(r) {
    var corpo = h('div', { class: 'ap-lista', role: 'list' });
    r.lista.forEach(function (x) {
      var marcado = x.status === 'paga';
      var cx = h('input', { type: 'checkbox', class: 'ap-ck', checked: marcado, 'aria-label': 'Parcela ' + x.num + ' (' + br(x.venc) + ') paga', on: { change: function () {
        if (cx.checked) { estado.pag[x.chave] = { d: dataIso(hojeData()), v: x.previsto, o: '' }; } else { delete estado.pag[x.chave]; }
        salvar(); desenhar();
      } } });
      if (marcado) cx.setAttribute('checked', '');
      var info = h('div', { class: 'ap-l-info' }, [
        h('b', { text: x.num + 'ª · ' + br(x.venc) }),
        h('small', { text: mesAno(x.chave) + (marcado ? ' · paga em ' + (x.dataPago ? br(x.dataPago) : '—') : ' · ' + textoPrazo(x.falta)) + (x.obs ? ' · ' + x.obs : '') })
      ]);
      var valorTxt = h('div', { class: 'ap-l-val' }, [h('b', { text: moeda(marcado ? x.pago : x.previsto) }), marcado && Math.abs(x.pago - x.previsto) > 0.004 ? h('small', { text: (x.pago > x.previsto ? '+' : '−') + moeda(Math.abs(x.pago - x.previsto)) }) : null]);
      var li = h('div', { class: 'ap-l ' + x.status, role: 'listitem' }, [cx, info, h('span', { class: 'ap-tag', text: ROTULO[x.status] }), valorTxt,
        h('button', { type: 'button', class: 'ap-det', 'aria-expanded': String(editando === x.chave), 'aria-label': 'Detalhes da parcela ' + x.num, text: '✎', on: { click: function () { editando = editando === x.chave ? null : x.chave; desenhar(); } } })]);
      corpo.appendChild(li);
      if (editando === x.chave) corpo.appendChild(editor(x));
    });
    return corpo;
  }

  function abaContrato(r) {
    var C = CONTRATO, f = h('div', { class: 'ap-sec' });
    function bloco(titulo, linhas) { return h('section', { class: 'ap-bloco' }, [h('h3', { text: titulo })].concat(linhas)); }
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

  function dataHora(ms) { var d = new Date(ms); return br(d) + ' ' + z(d.getHours()) + ':' + z(d.getMinutes()); }
  function abaNotas(r) {
    var campo = h('textarea', { rows: '4', maxlength: '2000', placeholder: 'Escreva uma anotação (ex.: falei com a CNR, boleto de junho vem com INCC, pedir 2ª via…)', 'aria-label': 'Nova anotação' });
    var alvo = h('select', { 'aria-label': 'Ligar a uma parcela' }, [h('option', { value: '', text: 'Anotação geral' })].concat(r.lista.map(function (x) { return h('option', { value: x.chave, text: x.num + 'ª parcela · ' + br(x.venc) }); })));
    var msg = h('p', { class: 'ap-nota', role: 'status' });
    var corpo = h('div', { class: 'ap-sec' });
    corpo.appendChild(h('section', { class: 'ap-bloco' }, [h('h3', { text: 'Nova anotação' }), campo, h('div', { class: 'ap-edit-b' }, [alvo,
      h('button', { type: 'button', class: 'pri', text: 'Salvar anotação', on: { click: function () {
        var t = campo.value.trim(); if (!t) { msg.textContent = 'Escreva algo antes de salvar.'; return; }
        var agora = Date.now(); estado.notas.push({ id: novoId(), t: t.slice(0, 2000), c: agora, m: agora, x: alvo.value, del: false }); salvar(); desenhar();
      } } })]), msg, h('p', { class: 'ap-nota', text: 'As anotações ficam gravadas no Firebase (mesmo documento do contrato) e aparecem em todos os seus aparelhos. Não é lugar para dados de terceiros.' })]));
    var vivas = estado.notas.filter(function (n) { return !n.del; }).slice().reverse();
    if (!vivas.length) corpo.appendChild(h('p', { class: 'ap-nota', text: 'Nenhuma anotação ainda.' }));
    vivas.forEach(function (n) {
      var par = n.x ? r.lista.filter(function (x) { return x.chave === n.x; })[0] : null;
      var texto = h('p', { class: 'ap-txt', text: n.t });
      var item = h('article', { class: 'ap-bloco ap-nt' }, [
        h('small', { text: dataHora(n.c) + (n.m > n.c ? ' · editada ' + dataHora(n.m) : '') + (par ? ' · ' + par.num + 'ª parcela (' + br(par.venc) + ')' : '') }), texto,
        h('div', { class: 'ap-edit-b' }, [
          h('button', { type: 'button', text: 'Editar', on: { click: function () {
            var ta = h('textarea', { rows: '4', maxlength: '2000', 'aria-label': 'Editar anotação' }); ta.value = n.t;
            item.replaceChild(ta, texto); ta.focus();
            var salvarB = h('button', { type: 'button', class: 'pri', text: 'Salvar', on: { click: function () { var t = ta.value.trim(); if (!t) return; n.t = t.slice(0, 2000); n.m = Date.now(); salvar(); desenhar(); } } });
            this.parentNode.replaceChild(salvarB, this);
          } } }),
          h('button', { type: 'button', class: 'perigo', text: 'Apagar', on: { click: function () { if (window.confirm('Apagar esta anotação?')) { n.del = true; n.t = ''; n.m = Date.now(); salvar(); desenhar(); } } } })
        ])
      ]);
      corpo.appendChild(item);
    });
    return corpo;
  }

  function blocoAvisos() {
    var e = estado, perm = permissao();
    var on = h('input', { type: 'checkbox', checked: e.av.on, 'aria-label': 'Avisar sobre vencimentos' });
    var ck = [3, 1, 0].map(function (d) { var c = h('input', { type: 'checkbox', checked: e.av.dias.indexOf(d) >= 0, 'data-d': String(d), 'aria-label': d === 0 ? 'No dia do vencimento' : d + (d === 1 ? ' dia antes' : ' dias antes') }); return h('label', { class: 'ap-lk' }, [c, d === 0 ? 'No dia' : d + (d === 1 ? ' dia antes' : ' dias antes')]); });
    var extra = h('input', { type: 'number', min: '4', max: '30', placeholder: 'Outro (dias)', inputmode: 'numeric', 'aria-label': 'Outro aviso, dias antes' });
    var hora = h('input', { type: 'time', value: e.av.hora, 'aria-label': 'Hora do aviso' });
    var msg = h('p', { class: 'ap-nota', role: 'status', text: perm === 'granted' ? 'Notificações permitidas neste aparelho.' : perm === 'denied' ? 'As notificações estão bloqueadas neste navegador. Libere nas configurações do site.' : perm === 'sem-suporte' ? 'Este navegador não tem notificações.' : 'Ainda falta permitir as notificações.' });
    function ler() {
      var dias = []; ck.forEach(function (l) { var c = l.firstChild; if (c.checked) dias.push(+c.getAttribute('data-d')); });
      var ex = Math.floor(+extra.value); if (ex >= 4 && ex <= 30) dias.push(ex); else if (e.av.dias.some(function (d) { return d > 3; }) && !extra.value) e.av.dias.forEach(function (d) { if (d > 3) dias.push(d); });
      return normalizar({ av: { on: on.checked, dias: dias, hora: hora.value || '09:00' } }).av;
    }
    return h('section', { class: 'ap-bloco' }, [h('h3', { text: 'Avisos de vencimento' }),
      h('label', { class: 'ap-lk' }, [on, 'Avisar antes do vencimento (e todo dia se atrasar)']),
      h('div', { class: 'ap-form' }, ck.concat([h('label', {}, [h('span', { text: 'Outro aviso (dias antes)' }), extra]), h('label', {}, [h('span', { text: 'Hora do aviso' }), hora])])),
      h('div', { class: 'ap-edit-b' }, [
        h('button', { type: 'button', class: 'pri', text: 'Salvar avisos', on: { click: function () {
          var novo = ler(); estado.av = novo; estado.avisados = {};
          var seguir = function (p) { msg.textContent = p === 'granted' ? 'Avisos salvos. Notificações permitidas.' : 'Avisos salvos, mas as notificações não estão permitidas neste aparelho.'; salvar(); if (p === 'granted') verificarAvisos(); };
          if (novo.on) ligarAvisos().then(seguir, function () { seguir(permissao()); }); else { salvar(); msg.textContent = 'Avisos desligados.'; }
        } } }),
        h('button', { type: 'button', text: 'Testar aviso', on: { click: function () { ligarAvisos().then(function () { return notificar('Parcela do apartamento', 'Teste: assim chega o aviso de vencimento.', 'apto-teste'); }).then(function (ok) { msg.textContent = ok ? 'Aviso de teste enviado.' : 'Não consegui mostrar a notificação: permita as notificações neste aparelho.'; }); } } })
      ]), msg,
      h('p', { class: 'ap-nota', text: 'O aviso aparece com o Paulus aberto ou em segundo plano (confere a cada minuto). Se o aparelho estava com o app fechado, o aviso sai assim que você abrir. Para avisar com o app totalmente fechado seria preciso o Web Push do Worker (docs/PUSH.md).' })
    ]);
  }

  function pctTxt(v) { return String(v).replace('.', ',') + '%'; }
  function abaNumeros() {
    var t = estatisticas(estado, hojeData()), r = t.r, C = CONTRATO, g = h('div', { class: 'ap-sec' });
    // barra do contrato inteiro: pago (entrada + parcelas), parcelas que faltam, saldo na entrega das chaves
    var seg = [['pg', 'Já pago (entrada + parcelas)', t.pagoNominal], ['pf', 'Parcelas que faltam', t.faltaParcelas], ['sd', 'Saldo na entrega das chaves', C.saldo]];
    var barra = h('div', { class: 'ap-seg', role: 'img', 'aria-label': 'Divisão do contrato: ' + seg.map(function (x) { return x[1] + ' ' + pctTxt(Math.round(x[2] / C.total * 1000) / 10); }).join('; ') }, seg.map(function (x) { return h('i', { class: x[0], style: 'width:' + (x[2] / C.total * 100) + '%', title: x[1] + ': ' + moeda(x[2]) }); }));
    g.appendChild(h('section', { class: 'ap-bloco' }, [h('h3', { text: 'O contrato inteiro' }), barra,
      h('div', { class: 'ap-leg' }, seg.map(function (x) { return h('span', {}, [h('i', { class: x[0] }), x[1] + ' · ' + moeda(x[2]) + ' (' + pctTxt(Math.round(x[2] / C.total * 1000) / 10) + ')']); })),
      linha('Valor total do contrato', moeda(C.total)), linha('Já pago (valor fixo)', moeda(t.pagoNominal) + ' · ' + pctTxt(t.pctContrato)),
      linha('Falta pagar', moeda(t.faltaTotal) + ' · ' + pctTxt(Math.round((100 - t.pctContrato) * 10) / 10)),
      linha('  · parcelas até as chaves', moeda(t.faltaParcelas) + ' (' + r.abertas + ')'), linha('  · saldo na entrega das chaves', moeda(C.saldo)),
      h('p', { class: 'ap-nota', text: 'Valores a preços do contrato (parcela fixa). O reajuste do INCC/IGP-M entra à parte, em "Reajuste".' })]));
    g.appendChild(h('section', { class: 'ap-bloco' }, [h('h3', { text: 'Parcelas' }),
      linha('Pagas', r.pagas + ' de ' + r.estado.n + ' · ' + pctTxt(r.pct)), linha('Faltam', String(r.abertas)), linha('Em atraso', String(r.atrasadas)),
      linha('Total pago nas parcelas', moeda(r.totalPago)), r.pagas ? linha('Média por parcela paga', moeda(t.media)) : null,
      r.pagas ? linha('Maior / menor parcela paga', moeda(t.maior) + ' / ' + moeda(t.menor)) : null,
      linha('Primeira / última parcela', br(r.lista[0].venc) + ' / ' + br(r.ultima.venc)), linha('Meses até a última parcela', String(t.mesesRestantes))]));
    g.appendChild(h('section', { class: 'ap-bloco' }, [h('h3', { text: 'Reajuste (INCC)' }),
      linha('Pago a mais que o valor fixo', (t.reajusteAcumulado >= 0 ? '+' : '−') + moeda(Math.abs(t.reajusteAcumulado)) + (r.pagas ? ' · ' + (t.reajustePct >= 0 ? '+' : '−') + pctTxt(Math.abs(t.reajustePct)).replace('.', ',') : '')),
      t.estimativaRestante != null ? linha('Parcelas que faltam, se o reajuste médio se mantiver', moeda(t.estimativaRestante)) : null,
      h('p', { class: 'ap-nota', text: r.pagas ? 'Estimativa simples, só para planejar: o índice muda todo mês e o valor real vem no boleto.' : 'Registre o valor realmente pago em cada parcela (✎) para ver o reajuste.' })]));
    g.appendChild(h('section', { class: 'ap-bloco' }, [h('h3', { text: 'Pontualidade' }),
      t.comData ? linha('Pagas em dia ou antes', t.emDia + ' de ' + t.comData + ' · ' + t.pctEmDia + '%') : null,
      t.comData ? linha('Pagas com atraso', String(t.comAtraso)) : null,
      t.comData ? linha('Em média', t.mediaDias === 0 ? 'no dia do vencimento' : (t.mediaDias < 0 ? Math.abs(t.mediaDias) + ' dia(s) antes' : t.mediaDias + ' dia(s) depois')) : h('p', { class: 'ap-nota', text: 'Sem pagamentos com data ainda.' })]));
    var anos = Object.keys(t.porAno).sort();
    g.appendChild(h('section', { class: 'ap-bloco' }, [h('h3', { text: 'Ano a ano' })].concat(anos.map(function (a) {
      var o = t.porAno[a]; return linha(a + ' · ' + o.pagas + ' de ' + o.total + ' pagas', 'pago ' + moeda(o.pago) + ' · falta ' + moeda(o.aPagar));
    }))));
    var maxV = Math.max(r.estado.valor, t.maior || 0), col = h('div', { class: 'ap-cols', role: 'img', 'aria-label': 'Valor de cada parcela, por mês' });
    r.lista.forEach(function (x) {
      var v = x.status === 'paga' ? x.pago : x.previsto;
      col.appendChild(h('div', { class: 'ap-col ' + x.status, title: x.num + 'ª · ' + mesAno(x.chave) + ' · ' + moeda(v) + ' · ' + ROTULO[x.status] }, [h('i', { style: 'height:' + Math.max(6, v / maxV * 100) + '%' }), h('small', { text: String(x.num) })]));
    });
    g.appendChild(h('section', { class: 'ap-bloco' }, [h('h3', { text: 'Parcela a parcela' }), col,
      h('div', { class: 'ap-leg' }, [h('span', {}, [h('i', { class: 'pg' }), 'Paga']), h('span', {}, [h('i', { class: 'pf' }), 'A vencer']), h('span', {}, [h('i', { class: 'at' }), 'Em atraso'])])]));
    return g;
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
          var v = parseFloat(String(inV.value).replace(/\./g, '').replace(',', '.'));
          var n = Math.floor(+inN.value), d = Math.floor(+inD.value);
          if (!(n >= 1 && n <= 120) || !(v > 0) || !(d >= 1 && d <= 28) || !inI.value) { msg.textContent = 'Confira os campos: parcelas de 1 a 120, valor maior que zero, dia de 1 a 28 e o mês da 1ª parcela.'; return; }
          estado.n = n; estado.valor = arred(v); estado.dia = d; estado.inicio = inI.value; salvar(); aba = 'parcelas'; desenhar();
        } } })]),
        msg
      ]),
      blocoAvisos(),
      h('section', { class: 'ap-bloco' }, [h('h3', { text: 'Dados' }),
        h('div', { class: 'ap-edit-b' }, [
          h('button', { type: 'button', text: 'Baixar cópia (.json)', on: { click: baixar } }),
          h('button', { type: 'button', class: 'perigo', text: 'Apagar pagamentos marcados', on: { click: function () { if (window.confirm('Apagar todos os pagamentos marcados? Os ajustes das parcelas ficam.')) { estado.pag = {}; salvar(); desenhar(); } } } })
        ])
      ])
    ]);
  }
  function baixar() {
    try {
      var b = new Blob([JSON.stringify(estado, null, 2)], { type: 'application/json' }), a = document.createElement('a');
      a.href = URL.createObjectURL(b); a.download = 'apartamento-parcelas.json'; document.body.appendChild(a); a.click();
      setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 500);
    } catch (e) { /* sem download neste navegador */ }
  }

  function desenhar() {
    if (!painel) return;
    var r = calcular(estado, hojeData());
    U.corpo.textContent = '';
    U.abas.forEach(function (b) { var on = b.getAttribute('data-aba') === aba; b.setAttribute('aria-selected', String(on)); b.classList.toggle('on', on); });
    if (aba === 'parcelas') { U.corpo.appendChild(resumo(r)); U.corpo.appendChild(tabelaParcelas(r)); }
    else if (aba === 'contrato') U.corpo.appendChild(abaContrato(r));
    else if (aba === 'memorial') U.corpo.appendChild(abaMemorial());
    else if (aba === 'notas') U.corpo.appendChild(abaNotas(r));
    else if (aba === 'numeros') U.corpo.appendChild(abaNumeros());
    else U.corpo.appendChild(abaAjustes());
    U.sub.textContent = CONTRATO.empresa + ' · ' + CONTRATO.unidade + ' · ' + CONTRATO.empreendimento;
    var b = document.getElementById('ap2'); if (b) { b.classList.toggle('has-alert', r.atrasadas > 0); }
  }

  var CSS = '' +
    '.ap-pn{position:fixed;inset:0;z-index:9300;display:flex;flex-direction:column;background:var(--bg,#02070c);color:var(--t,#d6f7ff);font-family:var(--hud,system-ui,sans-serif);padding-top:env(safe-area-inset-top,0px)}' +
    '.ap-pn[hidden]{display:none}' +
    '.ap-top{display:flex;align-items:center;gap:12px;padding:12px 16px;border-bottom:1px solid var(--bd2,#37e6ff55);background:var(--panel,#081c26)}' +
    '.ap-top h2{margin:0;font-size:18px;letter-spacing:.06em;text-transform:uppercase}.ap-top small{display:block;color:var(--mut,#7fb7c4);font-size:12px;margin-top:2px}' +
    '.ap-top .ap-x{margin-left:auto;min-width:44px;min-height:44px;border:1px solid var(--bd2,#37e6ff55);background:transparent;color:inherit;border-radius:10px;font-size:20px;cursor:pointer}' +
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
    '.ap-bloco textarea,.ap-bloco select{width:100%;box-sizing:border-box;padding:10px;font:inherit;font-size:16px;border-radius:10px;border:1px solid var(--bd2,#37e6ff55);background:var(--panel2,#0e2938);color:var(--t,#d6f7ff)}.ap-bloco select{min-height:44px;width:auto;flex:1}' +
    '.ap-txt{white-space:pre-wrap;overflow-wrap:anywhere;margin:6px 0;font-size:15px;line-height:1.5}.ap-nt small{color:var(--mut,#9cc3cd);font-size:12px}' +
    '.ap-lk{display:flex;align-items:center;gap:8px;min-height:44px;font-size:14px}.ap-lk input{width:22px;height:22px;accent-color:var(--c,#37e6ff)}' +
    '.ap-seg{display:flex;height:16px;border-radius:8px;overflow:hidden;background:var(--panel2,#0e2938);margin:4px 0 8px}.ap-seg i,.ap-leg i{display:block}' +
    '.pg{background:var(--ok,#6ee7a8)}.pf{background:var(--c,#37e6ff)}.sd{background:#7a8fa0}.at{background:var(--red,#ff6b5e)}' +
    '.ap-leg{display:flex;flex-wrap:wrap;gap:6px 14px;font-size:12px;color:var(--mut,#9cc3cd);margin-bottom:8px}.ap-leg span{display:flex;align-items:center;gap:6px}.ap-leg i{width:12px;height:12px;border-radius:3px}' +
    '.ap-cols{display:flex;align-items:flex-end;gap:3px;height:130px;margin:6px 0 8px}.ap-col{flex:1;min-width:0;height:100%;display:flex;flex-direction:column;justify-content:flex-end;align-items:center;gap:3px}.ap-col i{display:block;width:100%;border-radius:3px 3px 0 0;background:var(--c,#37e6ff)}' +
    '.ap-col.paga i{background:var(--ok,#6ee7a8)}.ap-col.atrasada i,.ap-col.hoje i{background:var(--red,#ff6b5e)}.ap-col small{font-size:9px;color:var(--mut,#9cc3cd)}' +
    '#ap2.has-alert{box-shadow:0 0 0 2px var(--red,#ff6b5e) inset}' +
    '@media (max-width:560px){.ap-l{grid-template-columns:auto 1fr auto;grid-template-areas:"a b e" "a c d"}.ap-l .ap-ck{grid-area:a}.ap-l .ap-l-info{grid-area:b}.ap-l .ap-tag{grid-area:e;justify-self:end}.ap-l .ap-l-val{grid-area:c;text-align:left}.ap-l .ap-det{grid-area:d;justify-self:end;min-height:40px}.ap-kv{flex-direction:column;gap:2px}.ap-kv b{text-align:left}}';

  function criarPainel() {
    var st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st);
    var abas = [['parcelas', 'Parcelas'], ['contrato', 'Contrato'], ['numeros', 'Números'], ['notas', 'Anotações'], ['memorial', 'Memorial'], ['ajustes', 'Ajustes']];
    U.abas = abas.map(function (a) { return h('button', { type: 'button', role: 'tab', 'data-aba': a[0], text: a[1], on: { click: function () { aba = a[0]; editando = null; desenhar(); U.corpo.scrollTop = 0; } } }); });
    U.sub = h('small'); U.corpo = h('div', { class: 'ap-corpo' }); U.sync = h('div', { class: 'ap-sync', role: 'status', 'aria-live': 'polite', text: sync.texto });
    painel = h('div', { class: 'ap-pn', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Apartamento: acompanhamento das parcelas', hidden: true }, [
      h('div', { class: 'ap-top' }, [h('div', {}, [h('h2', { text: 'Meu apartamento' }), U.sub]), h('button', { type: 'button', class: 'ap-x', 'aria-label': 'Fechar', text: '✕', on: { click: function () { mostrar(false); } } })]),
      h('div', { class: 'ap-abas', role: 'tablist' }, U.abas), U.corpo, U.sync
    ]);
    document.body.appendChild(painel);
    document.addEventListener('keydown', function (e) { if (aberto && e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); mostrar(false); } }, true);
  }
  function mostrar(v) {
    if (!painel) criarPainel();
    aberto = typeof v === 'boolean' ? v : !aberto; painel.hidden = !aberto;
    var b = document.getElementById('ap2'); if (b) { b.setAttribute('aria-expanded', String(aberto)); b.classList.toggle('on', aberto); }
    if (aberto) { desenhar(); carregarNuvem(); }
  }

  function carregarNuvemSilencioso() { try { carregarNuvem(); } catch (e) { /* ok */ } }
  function iniciar() {
    var local = lerLocal(); if (local) estado = local;
    var b = document.getElementById('ap2'); if (b) b.addEventListener('click', function () { mostrar(); });
    setTimeout(verificarAvisos, 3000); setInterval(verificarAvisos, 60000);
    document.addEventListener('visibilitychange', function () { if (!document.hidden) { carregarNuvemSilencioso(); verificarAvisos(); } });
    // marca no botão se há parcela em atraso, sem abrir o painel
    try { if (calcular(estado, hojeData()).atrasadas && b) b.classList.add('has-alert'); } catch (e) { /* ok */ }
  }

  window.PaulusApto = { estatisticas: estatisticas, avisosDevidos: avisosDevidos, textoAviso: textoAviso, mesclarNotas: mesclarNotas, memorial: MEMORIAL, calcular: calcular, normalizar: normalizar, abrir: mostrar, contrato: CONTRATO, padrao: PADRAO };
  if (typeof document !== 'undefined') {
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', iniciar); else iniciar();
  }
})();
