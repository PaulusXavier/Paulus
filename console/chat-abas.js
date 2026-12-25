/* Paulus — o chat lê as abas (v0.118.0).
 * Responde sobre a aba Apartamento (as 10 sub-abas) e o que toca em Música e Vídeos, com os dados deste aparelho.
 * Nada vai para o Worker nem para a IA. Devolve null quando não é o assunto. ES5 de propósito (Safari/Android antigos). */
(function (raiz) {
  'use strict';
  var ultima = 0;   // vale para "e o piso?" nos 5 minutos seguintes

  function limpo(t) { return String(t || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[?!.,;:()]+/g, ' ').replace(/\s+/g, ' ').trim(); }
  function z(n) { return (n < 10 ? '0' : '') + n; }
  function br(d) { if (typeof d === 'string') { var m = /^(\d{4})-(\d\d)-(\d\d)/.exec(d); return m ? m[3] + '/' + m[2] + '/' + m[1] : d; } return d ? z(d.getDate()) + '/' + z(d.getMonth() + 1) + '/' + d.getFullYear() : ''; }
  function rs(v) { return 'R$ ' + (+v || 0).toFixed(2).replace('.', ',').replace(/\B(?=(\d{3})+(?!\d))/g, '.'); }

  var SUBABAS = [
    ['resumo', 'Resumo', 'situação de hoje, quanto já foi pago, o que falta e o que fazer agora', /\bresumo\b/],
    ['parcelas', 'Parcelas', 'parcelas mês a mês, pagamento, atraso e boleto', /\bparcelas\b/],
    ['orcamento', 'Orçamento', 'saldo das chaves, financiamento (SAC e Price), INCC, renda e custos extras', /\borcamento\b/],
    ['obra', 'Obra', 'andamento informado pela construtora e projeção de entrega', /\bobra\b/],
    ['contrato', 'Contrato', 'imóvel, valores, prazos, reajuste, atraso e rescisão', /\bcontrato\b/],
    ['condominio', 'Condomínio', 'checklist até as chaves, torres, diferenciais e contatos', /\bcondominio\b/],
    ['diario', 'Diário', 'contatos e protocolos com a construtora', /\bdiario\b/],
    ['3d', '3D', 'maquete, passeio e mobília do apartamento', /\b3 ?d\b|\bmaquete\b/],
    ['memorial', 'Memorial', 'acabamentos, esquadrias, instalações e áreas comuns', /\bmemorial\b/],
    ['ajustes', 'Ajustes', 'quantidade, valor e dia das parcelas, cópia e restauração dos dados', /\bajustes\b/]
  ];
  var MENCIONA = /\b(apartamento|apto|ap2|a301|residencial|parque do rio branco)\b/;
  var SO_DO_APTO = /\b(obra|memorial|habite se|construtora|vistoria|entreg\w* (das |as )?chaves|saldo das chaves|maquete|porcelanato|fachada)\b/;
  var VAZIAS = {};
  'a o e de do da dos das no na nos nas um uma meu minha meus minhas apartamento apto qual quais como tem ter vai ser eh sao que pra para por com sem sobre aba seu sua esta fica vem ja la aqui quanto quando onde quem me fala diga diz mostra explique explica sabe'.split(' ').forEach(function (w) { VAZIAS[w] = 1; });

  function resposta(texto, aba, abrir) { ultima = Date.now(); return { texto: texto, aba: aba, abrir: !!abrir }; }
  function parcela(x) { return x.num + 'ª parcela (' + br(x.venc) + '): ' + (x.status === 'paga' ? 'paga, ' + rs(x.pago) + (x.dataPago ? ' em ' + br(x.dataPago) : '') : (x.status === 'atrasada' ? 'em atraso há ' + (-x.falta) + ' dia(s), ' : x.status === 'hoje' ? 'vence hoje, ' : 'a vencer, ') + rs(x.previsto)); }

  // Todas as linhas pesquisáveis: [sub-aba, rótulo, valor]
  function indice(d) {
    var L = [], C = d.contrato;
    [['Empresa', C.empresa], ['Unidade', C.unidade], ['Endereço', C.endereco], ['Registro imobiliário', C.registro], ['Composição (quartos, banheiro, cômodos)', C.composicao],
      ['Área privativa (tamanho, metros)', C.areaPrivativa], ['Área total', C.areaTotal], ['Posição do sol', C.posicao], ['Andar', C.andar], ['Valor total do contrato (preço)', rs(C.total)],
      ['Entrada (sinal)', rs(C.entrada)], ['Assinatura do contrato', br(C.assinatura)]].forEach(function (p) { L.push(['contrato', p[0], p[1]]); });
    Object.keys(d.memorial || {}).forEach(function (s) { (d.memorial[s] || []).forEach(function (p) { L.push(['memorial', p[0], p[1]]); }); });
    ((d.site || {}).diferenciais || []).forEach(function (p) { L.push(['condominio', p[1] + ' (diferenciais)', p[2]]); });
    return L;
  }
  function procurar(d, s) {
    var ws = s.split(' ').filter(function (w) { return w.length > 2 && !VAZIAS[w]; }).map(function (w) { return w.length > 4 ? w.replace(/(oes|es|s)$/, '') : w; });
    if (!ws.length) return [];
    var achados = indice(d).map(function (l) {
      var rot = ' ' + limpo(l[1]), val = ' ' + limpo(l[2]), n = 0;
      ws.forEach(function (w) { if (rot.indexOf(' ' + w) >= 0) n += 3; else if (val.indexOf(' ' + w) >= 0) n += 1; });
      return { l: l, n: n };
    }).filter(function (x) { return x.n > 0; }).sort(function (a, b) { return b.n - a.n; });
    return achados.filter(function (x) { return x.n >= Math.min(3, achados[0].n); }).slice(0, 6).map(function (x) { return x.l; });
  }

  function midia(s) {
    if (!/\b(tocando|que musica|qual musica|qual video|que video)\b/.test(s)) return null;
    var video = /\bvideo\b/.test(s), api = video ? raiz.PaulusVideo : raiz.PaulusMusica, e = api && api.estado ? api.estado() : null;
    var nome = e && (video ? e.arquivo : e.faixa);
    if (!nome) return { texto: video ? 'Nenhum vídeo aberto agora.' : 'Nenhuma música na fila agora.', aba: null };
    return { texto: (e.tocando ? 'Tocando: ' : 'Pausado: ') + nome + (e.artista ? ' · ' + e.artista : '') + '.', aba: null };
  }

  function interpretar(texto, d, agora) {
    var s = limpo(texto), i;
    if (!s || s.length > 200) return null;
    var m = midia(s); if (m) return m;
    var pergunta = /^(quanto|quantas|quais|qual)\b/.test(s);   // "quanto já paguei do apartamento" é pergunta, não baixa
    if (!d || /\b(dei baixa|desfaz\w*|lembr\w*|anota\w*|adicionar)\b/.test(s) || (!pergunta && /\b(paguei|quitei|pagamos)\b/.test(s))) return null;
    var cita = MENCIONA.test(s), segue = (agora || Date.now()) - ultima < 300000 && /^e /.test(s);
    var doAssunto = cita || segue || SO_DO_APTO.test(s) || /\bparcelas?\b/.test(s) || /\baba (parcelas|orcamento|contrato|condominio|diario|3 ?d|ajustes)\b/.test(s);
    if (!doAssunto) return null;
    if (/^(o que e|o que significa|defina)\b/.test(s) && !cita) return null;   // conceito segue para a base e a IA
    var sub = null; for (i = 0; i < SUBABAS.length; i++) if (SUBABAS[i][3].test(s)) { sub = SUBABAS[i]; break; }
    var r = d.r, C = d.contrato, S = d.site || {};

    if (/^(abrir|abre|abra|mostrar|mostre|ir para)\b/.test(s)) return resposta('Abrindo o apartamento' + (sub ? ', aba ' + sub[1] : '') + '.', sub ? sub[0] : 'resumo', true);
    if (/\b(quais|que) (sao as )?abas\b|\bo que (tem|da para|posso)\b|\bcomo (uso|usar|funciona)\b|\bpara que serve\b/.test(s)) {
      return resposta(sub ? 'Aba ' + sub[1] + ': ' + sub[2] + '.' : 'O apartamento tem estas abas:\n' + SUBABAS.map(function (a) { return '• ' + a[1] + ': ' + a[2]; }).join('\n'), sub ? sub[0] : 'resumo');
    }
    var num = /\bparcela (?:numero |n )?(\d{1,3})\b|\b(\d{1,3}) ?a? parcela\b/.exec(s);
    if (num) { var x = r.lista[+(num[1] || num[2]) - 1]; return resposta(x ? parcela(x) + '.' : 'O contrato tem ' + r.lista.length + ' parcelas.', 'parcelas'); }
    if (/\b(rescis\w*|rescind\w*|desist\w*|multa|juros de mora)\b/.test(s)) return resposta('Atraso: correção, juros de 1% ao mês e multa de 2%. Há até 90 dias do vencimento para quitar a mora. Rescisão com 3 parcelas em atraso, ou 1 com 60 dias, se não pagar após notificação. Na rescisão há retenções (5% de comercialização e 20% administrativas e tributárias). É um resumo: vale o texto do contrato.', 'contrato');
    if (/\batras(o|ada|adas|ado)\b/.test(s) && !/\bobra\b/.test(s)) {
      var at = r.lista.filter(function (p) { return p.status === 'atrasada'; });
      return resposta(at.length ? at.length + ' parcela(s) em atraso:\n' + at.slice(0, 8).map(function (p) { return '• ' + parcela(p); }).join('\n') : 'Nenhuma parcela em atraso nos dados deste aparelho.', 'parcelas');
    }
    if (/\b(proxima|vencimento|vence|boleto)\b/.test(s)) return resposta((r.proxima ? parcela(r.proxima) + '.' : 'Todas as parcelas estão pagas.') + (/\bboleto\b/.test(s) && d.portal ? '\nBoletos: ' + d.portal : ''), 'parcelas');
    if (/\b(ja paguei|ja pagou|quanto paguei|pago|pagas|investi\w*)\b/.test(s)) return resposta('Já pago: ' + rs(r.autoPago) + ' (entrada ' + rs(C.entrada) + ' + parcelas ' + rs(r.totalPago) + '), ' + String(r.totalPctContrato).replace('.', ',') + '% do contrato. ' + r.pagas + ' de ' + r.lista.length + ' parcelas pagas.', 'resumo');
    if (/\b(falta\w*|devo|restam?)\b/.test(s) && /\b(pagar|parcelas?|quanto|devo)\b/.test(s)) return resposta('Falta pagar ' + rs(r.aPagarNominal + C.saldo) + ': ' + r.abertas + ' parcelas (' + rs(r.aPagarNominal) + ') e o saldo das chaves (' + rs(C.saldo) + '), sem reajuste.', 'resumo');
    if (/\b(financ\w*|saldo|juros|price|sac|incc|guardar|orcamento|renda|custo total)\b/.test(s)) {
      var O = d.orc, f = O.financiado > 0;
      return resposta(['Saldo das chaves: ' + rs(O.saldo) + ' (com o INCC estimado: ' + rs(O.saldoCorrigido) + ').', 'Custo total estimado: ' + rs(O.custoTotal) + '.',
        f ? 'Financiando ' + rs(O.financiado) + ': 1ª prestação SAC ' + rs(O.sac.parcela1) + ', Price ' + rs(O.price.parcela1) + '.' : 'Sem simulação de financiamento ativa (ligue na aba Orçamento).',
        'Para juntar o saldo até as chaves: ' + rs(O.guardarMes) + ' por mês.'].join('\n'), 'orcamento');
    }
    if (/\b(entreg\w*|chaves|pronto|habite se|prazo|obra|andamento)\b/.test(s) && !/\b(checklist|vistoria)\b/.test(s)) {
      var o = d.obra || {}, u = o.ultimo;
      return resposta('Obra prevista para ' + br(C.obraPrevista) + ', com tolerância de ' + C.tolerancia + ' dias (até ' + br(o.limite) + ').\n' + (u ? 'Último registro: ' + String(u.p).replace('.', ',') + '% em ' + br(u.d) + (o.projecao ? '; no ritmo atual termina em ' + br(o.projecao) : '') + '.' : 'Ainda não há andamento registrado na aba Obra.'), 'obra');
    }
    if (/\b(checklist|vistoria|mudanca|antes das chaves)\b/.test(s)) {
      var marc = r.estado.chk || {}, grupos = (d.checklist || []).filter(function (g) { return !/vistoria|mudanca/.test(s) || s.indexOf(g[0]) >= 0; });
      return resposta(grupos.map(function (g) { return g[1] + ':\n' + g[2].map(function (it) { return (marc[it[0]] ? '✔ ' : '☐ ') + it[1]; }).join('\n'); }).join('\n\n'), 'condominio');
    }
    if (/\b(telefone|whatsapp|zap|contato|falar com|site|tour|video)\b/.test(s)) return resposta('WhatsApp: ' + S.zapTxt + '\nTelefone: ' + S.foneTxt + '\nSite: ' + S.url + '\nTour virtual: ' + S.tour + '\nVídeo: ' + S.video, 'condominio');
    if (/\b(diario|protocolo\w*|pendencia\w*)\b/.test(s)) {
      var reg = r.estado.reg || [];
      return resposta(reg.length ? reg.slice(-8).reverse().map(function (x) { return '• ' + br(x.d) + ' · ' + x.a + (x.p ? ' (protocolo ' + x.p + ')' : '') + ' · ' + x.s; }).join('\n') : 'O diário ainda não tem registros.', 'diario');
    }
    if (/\b(o que (devo )?fazer|proximos passos|atencao)\b/.test(s)) return resposta(d.passos.map(function (p) { return '• ' + p.texto; }).join('\n'), 'resumo');
    var achados = procurar(d, s);
    if (achados.length) return resposta(achados.map(function (l) { return '• ' + l[1] + ': ' + l[2]; }).join('\n'), achados[0][0]);
    if (sub) return resposta('Aba ' + sub[1] + ': ' + sub[2] + '.', sub[0]);
    if (!cita) return null;
    return resposta(C.empreendimento + ', ' + C.unidade + ': ' + C.composicao + ' (' + C.areaPrivativa + '). ' + r.pagas + ' de ' + r.lista.length + ' parcelas pagas' + (r.proxima ? '; próxima em ' + br(r.proxima.venc) : '') + '.\nSe a pergunta era outra, não achei a informação nas abas.', 'resumo');
  }
  raiz.PaulusChatAbas = { interpretar: interpretar };
})(typeof window !== 'undefined' ? window : globalThis);
