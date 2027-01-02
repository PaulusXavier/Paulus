/* Paulus — "e se…?": mostra o antes e o depois sem gravar nada. Sem IA, no aparelho. ES5 de propósito. */
(function (raiz) {
  'use strict';
  var NUM = { um: 1, uma: 1, dois: 2, duas: 2, tres: 3, quatro: 4, cinco: 5, seis: 6, sete: 7, oito: 8, nove: 9, dez: 10, doze: 12 };
  var SEM = { domingo: 0, segunda: 1, terca: 2, quarta: 3, quinta: 4, sexta: 5, sabado: 6 };
  function limpo(t) { return String(t || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[?!;]+/g, ' ').replace(/\s+/g, ' ').trim(); }
  function DU() { return raiz.PaulusDiasUteis; }
  function br(k) { var p = k.split('-'); return p[2] + '/' + p[1] + '/' + p[0]; }
  function rs(v) { return 'R$ ' + (+v || 0).toFixed(2).replace('.', ',').replace(/\B(?=(\d{3})+(?!\d))/g, '.'); }
  function diaSem(k) { return new Date(k + 'T12:00:00Z').getUTCDay(); }
  function somaDias(k, n) { var d = new Date(k + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); }

  // Datas do texto (15/01, amanhã, sexta…) com o papel de cada uma: prazo, de, para.
  function datas(t, hoje) {
    var out = DU()._teste.achar(t, hoje), re = /\b(domingo|segunda|terca|quarta|quinta|sexta|sabado)(?:-feira)?\b/g, m;
    while ((m = re.exec(t))) out.push({ k: somaDias(hoje, (SEM[m[1]] - diaSem(hoje) + 7) % 7 || 7), i: m.index, fim: re.lastIndex });
    out.sort(function (a, b) { return a.i - b.i; });
    var ant = 0, papel = {};
    out.forEach(function (d) {
      var antes = t.slice(ant, d.i); ant = d.fim;
      if (/\b(prazo|vence|ate)\b/.test(antes)) papel.prazo = d.k;
      else if (/\bpara\b/.test(antes)) papel.para = d.k;
      else if (/\b(de|da|do|era)\b/.test(antes)) papel.de = d.k;
    });
    return papel;
  }

  function pedido(texto, hoje) {
    var t = limpo(texto);
    if (!/\b(se|simul\w*)\b/.test(t)) return null;
    if (/\b(antecip|adiant)\w*/.test(t) && /\bparcelas?\b/.test(t)) {
      var m = /\b(\d{1,2}|um|uma|dois|duas|tres|quatro|cinco|seis|sete|oito|nove|dez|doze)\s+(?:\w+\s+)?parcelas?\b/.exec(t);
      return { tipo: 'parcelas', n: m ? (NUM[m[1]] || +m[1]) : 1 };
    }
    if (DU() && /\bprazo\b/.test(t) && /\bpara\b/.test(t)) {
      var p = datas(t, hoje), q = /(\d{1,3})\s+dias?\s+uteis/.exec(t);
      return p.para ? { tipo: 'data', de: p.de || '', para: p.para, prazo: p.prazo || '', depois: q ? +q[1] : 0 } : null;
    }
    return null;
  }

  // r = PaulusApto.dados().r
  function parcelas(r, n) {
    var ab = r.lista.filter(function (x) { return x.status !== 'paga'; });
    if (!ab.length) return 'Não há parcelas em aberto para antecipar.';
    if (!n || n < 1) return 'Quantas parcelas?';
    n = Math.min(n, ab.length);
    var total = function (l) { return l.reduce(function (s, x) { return s + x.previsto; }, 0); };
    var valor = total(ab.slice(0, n)), resta = ab.length - n, atras = ab.filter(function (x) { return x.status === 'atrasada'; }).length;
    var venc = function (x) { return x ? br(x.vencIso) : 'nenhuma'; };
    var L = ['**Simulação: antecipar ' + n + (n === 1 ? ' parcela' : ' parcelas') + '** (nada foi gravado)', '',
      'Você pagaria agora cerca de **' + rs(valor) + '**.', '',
      '- **Antes:** ' + ab.length + ' em aberto (' + rs(total(ab)) + '), próxima em ' + venc(ab[0]) + ', última em ' + venc(ab[ab.length - 1]) + '.',
      '- **Depois, pagando as próximas:** ' + resta + ' em aberto (' + rs(total(ab) - valor) + '), próxima em ' + venc(ab[n]) + '.',
      '- **Depois, pagando as últimas:** ' + resta + ' em aberto (' + rs(total(ab) - total(ab.slice(resta))) + '), próxima em ' + venc(ab[0]) + ', última em ' + venc(ab[resta - 1]) + '.'];
    if (atras) L.push('', 'Atenção: há ' + atras + ' em atraso, com multa e juros que não entram nesta conta.');
    L.push('', 'Valores nominais, sem INCC nem desconto por antecipação. Confirme com a construtora como ela abate.');
    return L.join('\n');
  }

  function mudanca(p) {
    var D = DU(), L = ['**Simulação: passar para ' + br(p.para) + '** (nada foi alterado)', ''];
    if (!p.prazo) return 'Qual é a data do prazo?';
    function linha(rot, k) {
      var fim = p.depois ? D.somar(k, p.depois).fim : k, folga = D.contar(fim, p.prazo);
      var sit = fim > p.prazo ? '**não fecha**' : fim === p.prazo ? 'fecha no último dia' : 'fecha, com ' + folga + (folga === 1 ? ' dia útil' : ' dias úteis') + ' de folga';
      return '- **' + rot + ':** ' + br(k) + (p.depois ? ' + ' + p.depois + ' dias úteis = ' + br(fim) : '') + ', ' + sit + '.';
    }
    if (p.de) L.push(linha('Antes', p.de));
    L.push(linha('Depois', p.para));
    L.push('', 'Prazo considerado: ' + br(p.prazo) + '.');
    if (!D.ehUtil(p.para)) L.push('Atenção: ' + br(p.para) + ' não é dia útil.');
    L.push('', D.aviso);
    return L.join('\n');
  }

  var pend = null;
  function responder(texto, hoje, apto) {
    var antes = pend; pend = null;
    var p = pedido(texto, hoje);
    if (!p && antes && DU() && Date.now() - antes.em < 180000) {
      var d = DU()._teste.achar(limpo(texto), hoje);
      if (d.length === 1 && limpo(texto).length < 40) { p = antes.p; p.prazo = d[0].k; }
    }
    if (!p) return null;
    if (p.tipo === 'parcelas') { var A = apto && apto(); return A && A.r ? parcelas(A.r, p.n) : 'Não consegui ler os dados do apartamento neste aparelho.'; }
    if (!p.prazo) pend = { p: p, em: Date.now() };
    return mudanca(p);
  }

  raiz.PaulusSimulador = { pedido: pedido, parcelas: parcelas, mudanca: mudanca, responder: responder };
})(typeof window !== 'undefined' ? window : globalThis);
