/* Busca da agenda (Paulus): módulo puro, sem rede e sem IA. Lê as anotações já abertas na tela (state.days) e não grava nada.
   Sintaxe aceita na caixa de busca:
     palavra palavra      todas as palavras precisam aparecer (sem acento e sem diferença de maiúscula; erro de digitação pequeno é tolerado)
     "frase exata"        a frase inteira, nessa ordem
     -palavra  -"frase"   exclui as anotações que têm isso
     #visita              só esse tipo (atendimento, visita, grupo, reuniao, prazo)
     status:pendente      ou status:feita
     de:01/11  ate:30/11  período (AAAA-MM-DD, DD/MM/AAAA ou DD/MM no ano atual)
     mes:2026-11          ou mes:novembro (ano atual) ou mes:11/2026
     hora:14              anotações com hora que começa assim (hora:14:30 também); hora:sem = sem hora
   Também acha pela data escrita (14/11, novembro, quinta), pelo nome do tipo e pela hora. */
(function (root) {
  'use strict';

  var MESES = ['janeiro', 'fevereiro', 'marco', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
  var DIAS = ['domingo', 'segunda', 'terca', 'quarta', 'quinta', 'sexta', 'sabado'];
  var TIPOS = { atendimento: 'Atendimento', visita: 'Visita', grupo: 'Grupo', reuniao: 'Reunião', prazo: 'Prazo' };

  function pad(n) { return String(n).padStart(2, '0'); }
  function norm(s) { return String(s == null ? '' : s).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, ''); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function chaveValida(k) { return typeof k === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(k); }
  function dia(k) { var p = k.split('-').map(Number); return new Date(p[0], p[1] - 1, p[2], 12); }

  // Distância de edição com corte: devolve true se a e b diferem em no máximo "max" letras.
  function parecido(a, b, max) {
    if (a === b) return true;
    if (Math.abs(a.length - b.length) > max) return false;
    var prev = [], cur = [], i, j;
    for (j = 0; j <= b.length; j++) prev[j] = j;
    for (i = 1; i <= a.length; i++) {
      cur = [i]; var menor = i;
      for (j = 1; j <= b.length; j++) {
        cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a.charAt(i - 1) === b.charAt(j - 1) ? 0 : 1));
        if (cur[j] < menor) menor = cur[j];
      }
      if (menor > max) return false;
      prev = cur;
    }
    return prev[b.length] <= max;
  }
  function tolerancia(t) { return t.length >= 9 ? 2 : t.length >= 5 ? 1 : 0; }
  function palavrasDe(s) { return norm(s).split(/[^a-z0-9]+/).filter(Boolean); }

  // "14/11", "14/11/2026", "2026-11-14" -> AAAA-MM-DD (ou '')
  function lerData(t, anoPadrao) {
    var m, a, mes, d;
    if ((m = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(t))) { a = +m[1]; mes = +m[2]; d = +m[3]; }
    else if ((m = /^(\d{1,2})[\/.-](\d{1,2})(?:[\/.-](\d{2}|\d{4}))?$/.exec(t))) { d = +m[1]; mes = +m[2]; a = m[3] ? (m[3].length === 2 ? 2000 + +m[3] : +m[3]) : anoPadrao; }
    else return '';
    var x = new Date(a, mes - 1, d, 12);
    if (x.getFullYear() !== a || x.getMonth() !== mes - 1 || x.getDate() !== d) return '';
    return a + '-' + pad(mes) + '-' + pad(d);
  }
  // "2026-11", "11/2026", "novembro", "nov" -> 'AAAA-MM' (ou '')
  function lerMes(t, anoPadrao) {
    var m, n;
    if ((m = /^(\d{4})-(\d{1,2})$/.exec(t))) return +m[2] >= 1 && +m[2] <= 12 ? m[1] + '-' + pad(+m[2]) : '';
    if ((m = /^(\d{1,2})[\/.-](\d{4})$/.exec(t))) return +m[1] >= 1 && +m[1] <= 12 ? m[2] + '-' + pad(+m[1]) : '';
    if (/^\d{1,2}$/.test(t)) return +t >= 1 && +t <= 12 ? anoPadrao + '-' + pad(+t) : '';
    n = t.length >= 3 ? MESES.findIndex(function (x) { return x.indexOf(t) === 0; }) : -1;
    return n >= 0 ? anoPadrao + '-' + pad(n + 1) : '';
  }
  function tipoPor(t) {
    var c = Object.keys(TIPOS).filter(function (k) { return t.length >= 2 && (k.indexOf(t) === 0 || norm(TIPOS[k]).indexOf(t) === 0); });
    return c.length === 1 ? c[0] : '';
  }

  // Lê o texto da caixa de busca. Nunca lança erro: o que não entende vira aviso e é ignorado.
  function interpretar(texto, opcoes) {
    var op = opcoes || {}, ano = op.ano || new Date().getFullYear();
    var q = { termos: [], frases: [], menos: [], menosFrases: [], tipo: '', estado: '', de: '', ate: '', mes: '', hora: '', avisos: [] };
    var re = /(-?)"([^"]*)"|(\S+)/g, m;
    var fonte = String(texto == null ? '' : texto).slice(0, 400).replace(/[“”]/g, '"');
    while ((m = re.exec(fonte))) {
      if (m[2] !== undefined) {
        var fr = norm(m[2]).replace(/\s+/g, ' ').trim();
        if (!fr) continue;
        (m[1] ? q.menosFrases : q.frases).push(fr);
        continue;
      }
      var tok = norm(m[3]), v, neg = false;
      if (tok.charAt(0) === '-' && tok.length > 1) { neg = true; tok = tok.slice(1); }
      if (tok.charAt(0) === '#' && tok.length > 1) {
        var tp = tipoPor(tok.slice(1));
        if (tp) q.tipo = tp; else q.avisos.push('Tipo desconhecido: ' + m[3]);
        continue;
      }
      var kv = /^(status|is|de|ate|mes|hora):(.*)$/.exec(tok);
      if (kv && !neg) {
        v = kv[2];
        if (kv[1] === 'status' || kv[1] === 'is') {
          if (/^(pendente|pendentes|aberta|abertas|aberto)$/.test(v)) q.estado = 'pendente';
          else if (/^(feita|feitas|concluida|concluidas|pronta|prontas|ok)$/.test(v)) q.estado = 'feita';
          else q.avisos.push('Status desconhecido: ' + m[3]);
        } else if (kv[1] === 'de' || kv[1] === 'ate') {
          var dt = lerData(v, ano);
          if (dt) q[kv[1]] = dt; else q.avisos.push('Data não entendida: ' + m[3]);
        } else if (kv[1] === 'mes') {
          var ms = lerMes(v, ano);
          if (ms) q.mes = ms; else q.avisos.push('Mês não entendido: ' + m[3]);
        } else {
          if (v === 'sem') q.hora = 'sem';
          else if (/^([01]?\d|2[0-3])(:[0-5]?\d?)?$/.test(v)) q.hora = v.indexOf(':') < 0 ? pad(+v) : v.split(':')[0].padStart(2, '0') + ':' + v.split(':')[1];
          else q.avisos.push('Hora não entendida: ' + m[3]);
        }
        continue;
      }
      var ps = palavrasDe(tok.replace(/^[^a-z0-9]+|[^a-z0-9/:.-]+$/g, ''));
      // número com barra (14/11) fica inteiro; o resto vira palavras
      var base = tok.replace(/^[^a-z0-9]+|[^a-z0-9]+$/g, '');
      if (!base) continue;
      var lista = /[\/:]/.test(base) ? [base] : (ps.length ? ps : [base]);
      lista.forEach(function (t) { (neg ? q.menos : q.termos).push(t); });
    }
    return q;
  }

  function temCriterio(q) { return !!(q && (q.termos.length || q.frases.length || q.menosFrases.length || q.menos.length || q.tipo || q.estado || q.de || q.ate || q.mes || q.hora)); }

  // Campos extras além do texto: data escrita de vários jeitos, dia da semana, mês, tipo e hora.
  function extrasDe(k, e) {
    var d = dia(k), t = typeof e.time === 'string' ? e.time : '';
    var tipo = TIPOS[e.cat] ? norm(TIPOS[e.cat]) + ' ' + e.cat : '';
    return [pad(d.getDate()) + '/' + pad(d.getMonth() + 1) + '/' + d.getFullYear(), pad(d.getDate()) + '/' + pad(d.getMonth() + 1), k, DIAS[d.getDay()], MESES[d.getMonth()], String(d.getFullYear()), tipo, t].join(' ');
  }

  function avaliar(q, k, e, cache) {
    var texto = cache.texto, palavras = cache.palavras, extras = cache.extras, pontos = 0, i, t;
    for (i = 0; i < q.menos.length; i++) if (texto.indexOf(q.menos[i]) >= 0 || extras.indexOf(q.menos[i]) >= 0) return 0;
    for (i = 0; i < q.menosFrases.length; i++) if (texto.indexOf(q.menosFrases[i]) >= 0) return 0;
    for (i = 0; i < q.frases.length; i++) {
      if (texto.indexOf(q.frases[i]) >= 0) pontos += 6; else if (extras.indexOf(q.frases[i]) >= 0) pontos += 2; else return 0;
    }
    for (i = 0; i < q.termos.length; i++) {
      t = q.termos[i];
      var pos = texto.indexOf(t);
      if (pos >= 0) { pontos += 4 + (pos === 0 || /[^a-z0-9]/.test(texto.charAt(pos - 1)) ? 2 : 0) + (palavras.indexOf(t) >= 0 ? 1 : 0); continue; }
      if (extras.indexOf(t) >= 0) { pontos += 2; continue; }
      var tol = tolerancia(t), achou = false;
      if (tol) for (var j = 0; j < palavras.length; j++) if (parecido(t, palavras[j], tol)) { achou = true; break; }
      if (!achou) return 0;
      pontos += 2;
    }
    return pontos || 1;
  }

  function passaFiltros(q, k, e) {
    if (q.tipo && e.cat !== q.tipo) return false;
    if (q.estado === 'pendente' && e.done) return false;
    if (q.estado === 'feita' && !e.done) return false;
    if (q.de && k < q.de) return false;
    if (q.ate && k > q.ate) return false;
    if (q.mes && k.slice(0, 7) !== q.mes) return false;
    var t = typeof e.time === 'string' ? e.time : '';
    if (q.hora === 'sem') return !t;
    if (q.hora && t.indexOf(q.hora) !== 0) return false;
    return true;
  }

  /* buscar(days, consulta, opcoes)
     days: { 'AAAA-MM-DD': [ {text, time, cat, done} ] }.  consulta: texto da caixa (ou o objeto de interpretar()).
     opcoes: { hoje:'AAAA-MM-DD', tipo, estado, ordem:'data'|'recentes'|'relevancia', limite }
     opcoes.tipo/estado (filtros da tela) valem junto com os escritos na busca.
     Devolve { itens:[{k,i,e,pontos}], total, consulta, avisos } */
  function buscar(days, consulta, opcoes) {
    var op = opcoes || {}, hoje = chaveValida(op.hoje) ? op.hoje : '';
    var ano = hoje ? +hoje.slice(0, 4) : new Date().getFullYear();
    var q = typeof consulta === 'object' && consulta ? consulta : interpretar(consulta, { ano: ano });
    if (op.tipo && !q.tipo) q = Object.assign({}, q, { tipo: op.tipo });
    if (op.estado && !q.estado) q = Object.assign({}, q, { estado: op.estado });
    var out = [];
    if (!temCriterio(q) || !days || typeof days !== 'object') return { itens: out, total: 0, consulta: q, avisos: q.avisos };
    Object.keys(days).forEach(function (k) {
      if (!chaveValida(k) || !Array.isArray(days[k])) return;
      var extras = norm(extrasDe(k, {}));
      days[k].forEach(function (e, i) {
        if (!e || typeof e !== 'object' || typeof e.text !== 'string' || !e.text.trim()) return;
        if (!passaFiltros(q, k, e)) return;
        var cache = { texto: norm(e.text).replace(/\s+/g, ' '), palavras: palavrasDe(e.text), extras: norm(extrasDe(k, e)) };
        var p = avaliar(q, k, e, cache);
        if (p) out.push({ k: k, i: i, e: e, pontos: p });
      });
    });
    var ordem = op.ordem || 'data';
    function perto(x) { return hoje ? Math.abs(dia(x.k) - dia(hoje)) : 0; }
    out.sort(function (a, b) {
      if (ordem === 'relevancia') { if (b.pontos !== a.pontos) return b.pontos - a.pontos; if (perto(a) !== perto(b)) return perto(a) - perto(b); }
      if (a.k !== b.k) return ordem === 'recentes' ? (a.k < b.k ? 1 : -1) : (a.k < b.k ? -1 : 1);
      return a.i - b.i;
    });
    var total = out.length;
    if (op.limite > 0) out = out.slice(0, op.limite);
    return { itens: out, total: total, consulta: q, avisos: q.avisos };
  }

  // Texto da anotação em HTML seguro, com as palavras achadas dentro de <mark>.
  function destacar(texto, consulta) {
    var original = String(texto == null ? '' : texto);
    var q = typeof consulta === 'object' && consulta ? consulta : interpretar(consulta);
    var termos = (q.termos || []).concat(q.frases || []).filter(function (t) { return t && t.length >= 1 && !/^\d+\/\d+/.test(t); });
    if (!termos.length) return esc(original);
    var n = '', mapa = [], i, c;
    for (i = 0; i < original.length; i++) { c = norm(original.charAt(i)); for (var j = 0; j < c.length; j++) { n += c.charAt(j); mapa.push(i); } }
    var faixas = [];
    termos.forEach(function (t) {
      var de = 0, p;
      while (t && (p = n.indexOf(t, de)) >= 0) { faixas.push([mapa[p], mapa[p + t.length - 1] + 1]); de = p + t.length; }
    });
    var re = /[a-z0-9]+/g, m;
    while ((m = re.exec(n))) {
      var w = m[0];
      termos.some(function (t) {
        var tol = tolerancia(t);
        if (tol && t.indexOf(' ') < 0 && w.length >= 3 && w.indexOf(t) < 0 && parecido(t, w, tol)) { faixas.push([mapa[m.index], mapa[m.index + w.length - 1] + 1]); return true; }
        return false;
      });
    }
    if (!faixas.length) return esc(original);
    faixas.sort(function (a, b) { return a[0] - b[0] || b[1] - a[1]; });
    var juntas = [];
    faixas.forEach(function (f) { var u = juntas[juntas.length - 1]; if (u && f[0] <= u[1]) u[1] = Math.max(u[1], f[1]); else juntas.push([f[0], f[1]]); });
    var h = '', pos = 0;
    juntas.forEach(function (f) { h += esc(original.slice(pos, f[0])) + '<mark>' + esc(original.slice(f[0], f[1])) + '</mark>'; pos = f[1]; });
    return h + esc(original.slice(pos));
  }

  // Frase curta que explica o que a busca entendeu (aparece abaixo da caixa).
  function resumo(q) {
    if (!temCriterio(q)) return '';
    var p = [];
    if (q.termos.length || q.frases.length) p.push('com ' + q.termos.concat(q.frases.map(function (f) { return '“' + f + '”'; })).join(' + '));
    if (q.menos.length || q.menosFrases.length) p.push('sem ' + q.menos.concat(q.menosFrases).join(', '));
    if (q.tipo) p.push('tipo ' + TIPOS[q.tipo].toLowerCase());
    if (q.estado) p.push(q.estado === 'pendente' ? 'pendentes' : 'concluídas');
    if (q.mes) p.push('em ' + MESES[+q.mes.slice(5) - 1] + '/' + q.mes.slice(0, 4));
    if (q.de) p.push('desde ' + q.de.split('-').reverse().join('/'));
    if (q.ate) p.push('até ' + q.ate.split('-').reverse().join('/'));
    if (q.hora) p.push(q.hora === 'sem' ? 'sem hora' : 'hora ' + q.hora);
    return p.join(' · ');
  }

  root.PaulusAgendaBusca = { interpretar: interpretar, buscar: buscar, destacar: destacar, resumo: resumo, temCriterio: temCriterio, norm: norm, parecido: parecido, TIPOS: TIPOS };
})(typeof window !== 'undefined' ? window : globalThis);
