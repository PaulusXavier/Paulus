/* Paulus — entende "resume isso" e "faz um gráfico disso", e resume no aparelho quando a IA não responde. ES5 de propósito. */
(function (raiz) {
  'use strict';
  var ALVO = '(?:isso|isto|(?:esse|este|o) (?:pdf|arquivo|documento|texto)|(?:essa|esta|a) (?:tabela|planilha))';
  var RESUMO = new RegExp('^(?:paulus )?(?:me )?(?:resume|resuma|resumir|resumo d[eo]|(?:faz|faca|fazer) (?:um )?resumo d[eo]?) ?(?:d?' + ALVO + '|disso|disto|desse \\w+|dessa \\w+)(?: para mim| pra mim)?$');
  var GRAFICO = /^(?:paulus )?(?:me )?(?:faz|faca|fazer|gera|gere|cria|crie|monta|monte)? ?(?:um )?grafico (?:disso|disto|d?ess[ea] \w+|d?est[ea] \w+)$/;
  function limpo(t) { return String(t || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[?!.,;:]+/g, ' ').replace(/\s+/g, ' ').trim(); }
  function pedido(t) { var s = limpo(t); return RESUMO.test(s) ? 'resumo' : GRAFICO.test(s) ? 'grafico' : ''; }
  function num(v) { var s = String(v).trim().replace(/^R\$\s*/, ''); return /^-?(\d{1,3}(\.\d{3})+|\d+)(,\d+)?$/.test(s) ? +s.replace(/\./g, '').replace(',', '.') : null; }
  function br(n) { return String(Math.round(n * 100) / 100).replace('.', ','); }

  function tabela(linhas, sep) {
    var cab = linhas[0].split(sep), corpo = linhas.slice(1).map(function (l) { return l.split(sep); });
    var L = ['A tabela tem **' + corpo.length + ' linhas** e **' + cab.length + ' colunas**: ' + cab.join(', ') + '.'];
    cab.forEach(function (c, j) {
      // códigos e identificadores não se somam
      if (/\b(cpf|nis|rg|cep|codigo|id|telefone|ano)\b/.test(limpo(c))) return;
      var v = corpo.map(function (l) { return l[j] === undefined || l[j].trim() === '' ? null : num(l[j]); }).filter(function (x) { return x !== null; });
      var cheias = corpo.filter(function (l) { return String(l[j] || '').trim(); }).length;
      if (!v.length || v.length !== cheias) return;
      var soma = v.reduce(function (a, b) { return a + b; }, 0);
      L.push('- **' + c + ':** total ' + br(soma) + ', média ' + br(soma / v.length) + ', de ' + br(Math.min.apply(null, v)) + ' a ' + br(Math.max.apply(null, v)) + '.');
    });
    return L.join('\n');
  }

  // Trechos do próprio texto: as frases com as palavras mais repetidas, na ordem original. Não reescreve nada.
  function trechos(texto) {
    var frases = texto.replace(/\s+/g, ' ').split(/(?<=[.!?])\s+(?=[A-ZÀ-Ú0-9])/).filter(function (f) { return f.length > 40 && f.length < 400; });
    if (!frases.length) return 'Não achei frases suficientes neste texto para destacar.';
    var freq = {}, palavras = function (f) { return limpo(f).split(' ').filter(function (p) { return p.length > 4; }); };
    frases.forEach(function (f) { palavras(f).forEach(function (p) { freq[p] = (freq[p] || 0) + 1; }); });
    var nota = frases.map(function (f, i) { var p = palavras(f); return { i: i, f: f, n: p.reduce(function (a, w) { return a + freq[w]; }, 0) / (p.length + 3) }; });
    var top = nota.sort(function (a, b) { return b.n - a.n; }).slice(0, 5).sort(function (a, b) { return a.i - b.i; });
    return 'Trechos principais, copiados do texto (não é um resumo reescrito):\n\n' + top.map(function (x) { return '- ' + x.f; }).join('\n');
  }

  function resumir(doc) {
    if (!doc || !doc.texto) return '';
    var linhas = doc.texto.split(/\r?\n/).filter(function (l) { return l.trim(); });
    var sep = [';', '\t', ','].filter(function (s) {
      var n = (linhas[0] || '').split(s).length;
      return n > 1 && linhas.length > 1 && linhas.slice(0, 20).every(function (l) { return l.split(s).length === n; });
    })[0];
    // vírgula só vale como separador em arquivo .csv: em texto corrido ela é pontuação
    if (sep === ',' && !/\.csv$/i.test(doc.nome || '')) sep = '';
    return '**' + (doc.nome || 'Documento') + '**\n\n' + (sep ? tabela(linhas, sep) : trechos(doc.texto));
  }

  raiz.PaulusIsso = { pedido: pedido, resumir: resumir };
})(typeof window !== 'undefined' ? window : globalThis);
