/* Paulus — declaração de comparecimento, encaminhamento e ofício (CAS Vila Jardim ou CRAS Cristiana) pelo chat: PDF A4 editável (com campos) gerado no aparelho, sem IA.
   Cabeçalho, rodapé e carregamento do jsPDF vêm de lista-presenca.js. Nada é gravado em disco além do PDF baixado. */
(function (root) {
  'use strict';
  var MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
  // norm mantém o tamanho do texto: os índices achados nele valem no original
  function norm(x) { return x.toLowerCase().replace(/[\u00c0-\u024f]/g, function (c) { return c.normalize('NFD').charAt(0); }); }
  function p2(n) { return (n < 10 ? '0' : '') + n; }
  function dataBR(d) { return p2(d.getDate()) + '/' + p2(d.getMonth() + 1) + '/' + d.getFullYear(); }

  var TIPOS = { declaracao: 'DECLARAÇÃO DE COMPARECIMENTO', encaminhamento: 'ENCAMINHAMENTO', oficio: 'OFÍCIO' };
  var NOMES = { declaracao: 'Declaração de comparecimento', encaminhamento: 'Encaminhamento', oficio: 'Ofício' };
  var CAMPOS = { nome: 'nome', cpf: 'cpf', nis: 'nis', nascimento: 'nascimento', 'data de nascimento': 'nascimento', telefone: 'telefone', endereco: 'endereco',
    para: 'destino', destino: 'destino', motivo: 'motivo', observacao: 'obs', observacoes: 'obs', obs: 'obs', data: 'data', horario: 'horario', hora: 'horario',
    finalidade: 'finalidade', responsavel: 'responsavel', assunto: 'assunto', texto: 'texto', unidade: 'unidade' };
  var RE_CAMPO = new RegExp('(^|[;\\n,.]\\s*|\\s)(' + Object.keys(CAMPOS).sort(function (a, b) { return b.length - a.length; }).join('|') + ')\\s*:\\s*', 'g');
  var RE_PEDIDO = /^\s*(?:por favor,? )?(?:(faz|faca|fazer|cri[ae]r?|ger[ae]r?|mont[ae]r?|prepar[ae]r?|elabor\w+|emit\w+|imprim\w+|quero|preciso(?: de)?)(?: (?:para|pra) mim)?,? )?(?:(?:uma?|a|o) )?(?:nov[ao] )?(declaracao de comparecimento|(?:(?:ficha|guia|formulario) de )?encaminhamento|oficio)\b/;
  var ORGAO = '(?:creas|cras|cas|ubs|caps[ a-z]{0,4}|conselho tutelar|defensoria|inss|hospital|secretaria|escola|ministerio publico|cadunico|cad unico|centro pop|abrigo|delegacia|cartorio|policlinica|sine)\\b';

  function limpar(v) { return v.replace(/^[\s,;.:\-|]+|[\s,;.:\-|]+$/g, '').replace(/\s+/g, ' '); }

  function lerData(v, h) {
    var s = norm(v), m;
    if (/\bhoje\b/.test(s)) return dataBR(h);
    if (/\bamanha\b/.test(s)) return dataBR(new Date(h.getFullYear(), h.getMonth(), h.getDate() + 1));
    if (/\bontem\b/.test(s)) return dataBR(new Date(h.getFullYear(), h.getMonth(), h.getDate() - 1));
    if ((m = /\b(\d{1,2})\/(\d{1,2})(?:\/(\d{4}|\d{2}))?\b/.exec(s))) return valida(+m[1], +m[2], m[3], h);
    if ((m = new RegExp('\\b(\\d{1,2})o? de (' + MESES.map(norm).join('|') + ')(?: de (\\d{4}))?\\b').exec(s))) return valida(+m[1], MESES.map(norm).indexOf(m[2]) + 1, m[3], h);
    return '';
  }
  function valida(d, mes, ano, h) {
    var a = ano ? (+ano < 100 ? 2000 + +ano : +ano) : h.getFullYear(), x = new Date(a, mes - 1, d);
    return x.getMonth() === mes - 1 && x.getDate() === d ? dataBR(x) : '';
  }
  var RE_HORAS = /(?:\b(?:das?|de) )?\b(\d{1,2})(?:h|:)(\d{2})?\s*(?:as|a|ate(?: as)?|-)\s*(\d{1,2})(?:h|:)(\d{2})?/;
  var RE_HORA = /(?:\bas )?\b(\d{1,2})(?:h(\d{2})?|:(\d{2}))(?![a-z0-9])/;
  function lerHorario(s) {
    var m;
    if ((m = RE_HORAS.exec(s)) && +m[1] < 24 && +m[3] < 24) return { m: m, v: 'das ' + p2(+m[1]) + 'h' + (m[2] || '00') + ' às ' + p2(+m[3]) + 'h' + (m[4] || '00') };
    if ((m = RE_HORA.exec(s)) && +m[1] < 24) return { m: m, v: 'às ' + p2(+m[1]) + 'h' + (m[2] || m[3] || '00') };
    return null;
  }

  // "campo: valor" em qualquer ponto do texto; devolve os campos e o texto que veio antes do primeiro
  function lerCampos(t, h) {
    var s = norm(t), achados = [], m, r = {};
    RE_CAMPO.lastIndex = 0;
    while ((m = RE_CAMPO.exec(s))) achados.push({ i: m.index + m[1].length, f: m.index + m[0].length, c: CAMPOS[m[2]] });
    achados.forEach(function (a, k) {
      var bruto = t.slice(a.f, k + 1 < achados.length ? achados[k + 1].i : t.length);
      // o corpo do ofício mantém os parágrafos e o ponto final
      var v = a.c === 'texto' ? bruto.replace(/^[\s:;|\-]+|[\s;|\-]+$/g, '') : limpar(bruto);
      if (a.c === 'unidade') v = root.PaulusUnidades ? root.PaulusUnidades.achar(v) : '';
      if (a.c === 'data') v = lerData(v, h) || v;
      if (a.c === 'horario') { var x = lerHorario(norm(v)); if (x) v = x.v; }
      if (v) r[a.c] = v;
    });
    return { campos: r, antes: achados.length ? t.slice(0, achados[0].i) : t };
  }

  // hoje (Date) só é passado nos testes
  function pedido(texto, anterior, hoje) {
    var t = String(texto || '').normalize('NFC').trim(), s = norm(t), h = hoje || new Date(), p, k;
    var m = RE_PEDIDO.exec(s);
    if (!m) {
      // ajuste do último documento: a mensagem precisa começar por "campo:"
      var aj = /^([a-z ]{2,20}?)\s*:/.exec(s);
      if (!anterior || !aj || !CAMPOS[aj[1]]) return null;
      var c = lerCampos(t, h).campos; p = {};
      for (k in anterior) p[k] = anterior[k];
      for (k in c) p[k] = c[k];
      return p;
    }
    if (/\?\s*$/.test(t)) return null;                                                  // pergunta: vai para o chat normal
    var resto = s.slice(m[0].length);
    if (!m[1] && !/^\s*(?:$|[:,;]|(?:de|da|do|para|pra|ao)\b)/.test(resto)) return null; // sem verbo, só a frase que já é o pedido
    if (/^\s*(?:sobre|como|quando)\b/.test(resto)) return null;

    var lido = lerCampos(t.slice(m[0].length), h), frase = lido.antes, n = norm(frase);
    p = { tipo: /declaracao/.test(m[2]) ? 'declaracao' : m[2] === 'oficio' ? 'oficio' : 'encaminhamento' };
    function cortar(mm) {
      var i = mm.index, len = mm[0].length, sep = new Array(len + 1).join('|');
      n = n.slice(0, i) + sep + n.slice(i + len); frase = frase.slice(0, i) + sep + frase.slice(i + len);
    }
    var x;
    if (p.tipo !== 'oficio' && (x = lerHorario(n))) { p.horario = x.v; cortar(x.m); }
    var reData = new RegExp('(?:\\b(?:(?:no |para o )?dia|na data|data|em|para)\\b )?(?:\\b(?:hoje|amanha|ontem)\\b|\\b\\d{1,2}/\\d{1,2}(?:/\\d{2,4})?|\\b\\d{1,2}o? de (?:' + MESES.map(norm).join('|') + ')(?: de \\d{4})?)');
    if ((x = reData.exec(n))) { var d = lerData(x[0], h); if (d) { p.data = d; cortar(x); } }
    if (p.tipo === 'oficio') {
      // só o destinatário na frase; "ofício pedindo…" é pedido de redação e segue para o chat normal
      var ro = /^[\s|,;:.]*(?:(?:para|pra|ao|a) (?:(?:o|a) )?([^,;.|]+?))?[\s|,;:.]*$/.exec(n);
      if (!ro || /\b(?:pedindo|solicitando|informando|sobre|comunicando|convidando|requerendo|respondendo|encaminhando|reiterando|agradecendo)\b/.test(n)) return null;
      if (ro[1]) { var io = n.indexOf(ro[1]); p.destino = limpar(frase.slice(io, io + ro[1].length)); }
    }
    if (p.tipo === 'encaminhamento') {
      var rd = new RegExp('\\b(?:para (?:o |a )?|pra (?:o |a )?|ao |a(?= ' + ORGAO + '))(?=' + ORGAO + ')([^,;.|]+?)(?= (?:de|do|da) [a-z]|[,;.|]|$)').exec(n);
      if (rd) { p.destino = limpar(frase.slice(rd.index + rd[0].length - rd[1].length, rd.index + rd[0].length)); cortar(rd); }
    }
    var rn = p.tipo !== 'oficio' && /^[\s|,;:]*(?:(?:para|pra|de|da|do) )?(?:(?:o|a) )?(?:(?:usuari[oa]|senhora?|sr\.?|sra\.?) )?([a-z][a-z' ]+)/.exec(n);
    if (rn) {
      var ini = rn.index + rn[0].length - rn[1].length, nome = limpar(frase.slice(ini, ini + rn[1].length).replace(/\s+(?:com|no|na|para|pra|de|da|do|em)\s*$/i, ''));
      if (nome && !/^(?:mim|pdf|comparecimento|hoje|um|uma)$/i.test(nome)) p.nome = nome;
    }
    if (p.destino) p.destino = p.destino.replace(/^(creas|cras|cas|ubs|caps|inss|sine)\b/i, function (a) { return a.toUpperCase(); });
    for (k in lido.campos) p[k] = lido.campos[k];
    if (!p.data) p.data = dataBR(h);
    return p;
  }

  function titulo(p) { return TIPOS[p.tipo]; }
  function unidade(p) { var U = root.PaulusUnidades; return U ? U.lista[p.unidade] || U.lista.cas : { nome: 'CAS Vila Jardim', frase: 'este Centro de Atendimento Social (CAS - Vila Jardim)', arquivo: 'cas-vila-jardim' }; }
  function resumo(p) {
    var falta = [];
    if (!p.nome) falta.push('nome');
    if (p.tipo === 'declaracao' && !p.horario) falta.push('horario');
    if (p.tipo === 'encaminhamento') { if (!p.destino) falta.push('para'); if (!p.motivo) falta.push('motivo'); }
    if (p.tipo === 'oficio') { falta = []; if (!p.destino) falta.push('para'); if (!p.assunto) falta.push('assunto'); if (!p.texto) falta.push('texto'); }
    var linhas = [NOMES[p.tipo] + (p.numero ? ' nº ' + p.numero : '') + ' em PDF editável, feito neste aparelho.', 'Unidade: ' + unidade(p).nome];
    if (p.tipo !== 'oficio') linhas.push('Nome: ' + (p.nome || 'em branco'));
    if (p.tipo === 'encaminhamento') linhas.push('Para: ' + (p.destino || 'em branco'), 'Motivo: ' + (p.motivo || 'em branco'));
    else if (p.tipo === 'oficio') linhas.push('Para: ' + (p.destino || 'em branco'), 'Assunto: ' + (p.assunto || 'em branco'));
    else linhas.push('Horário: ' + (p.horario || 'em branco'));
    linhas.push('Data: ' + p.data);
    linhas.push(falta.length ? 'Para completar, digite por exemplo "' + falta[0] + ': …".' : 'Confira antes de assinar. Para mudar, digite "nome: …", "data: …" etc.');
    return linhas.join('\n');
  }

  // Desenha a parte fixa (cabeçalho, rótulos, linhas) e anota em doc.campos onde entra cada campo preenchível (medidas em mm).
  function montar(JsPDF, p) {
    var doc = new JsPDF({ unit: 'mm', format: 'a4' }), E = 15, D = 195, LARG = D - E, y, campos = [];
    root.PaulusListaPresenca.papel(doc, p.unidade);
    function fonte(tam, neg) { doc.setFont('helvetica', neg ? 'bold' : 'normal'); doc.setFontSize(tam); }
    fonte(14, true); doc.text(TIPOS[p.tipo] + (p.numero ? ' Nº ' + p.numero : ''), 105, 45, { align: 'center' });
    function preencher(nome, valor, x, yy, w, alt, extra) {
      var c = { nome: nome, valor: valor ? String(valor) : '', x: x, y: yy, w: w, h: alt };
      for (var k in extra) c[k] = extra[k];
      campos.push(c);
    }
    function campo(rotulo, nome, valor, x, larg) {                                       // rótulo em negrito + campo sobre a linha
      fonte(11, true); doc.text(rotulo + ':', x, y); var i = x + doc.getTextWidth(rotulo + ':') + 2;
      doc.line(i, y + 1.2, x + larg, y + 1.2); preencher(nome, valor, i, y - 4.6, x + larg - i, 5.6);
    }
    function caixa(nome, valor, alt) {                                                   // texto livre: moldura com campo de várias linhas
      doc.rect(E, y, LARG, alt); preencher(nome, valor, E + 1, y + 1, LARG - 2, alt - 2, { multi: true });
      y += alt;
    }
    function assinatura(yy) {
      doc.line(60, yy, 150, yy);
      preencher('responsavel', p.responsavel, 60, yy + 1, 90, 5.6, { centro: true, tam: 10 });
      fonte(10, false); doc.text('Responsável (nome, assinatura e carimbo)', 105, yy + 11, { align: 'center' });
    }
    var pd = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(p.data), extenso = pd ? (+pd[1]) + ' de ' + MESES[+pd[2] - 1] + ' de ' + pd[3] : p.data;
    function localData(yy) { preencher('local_data', 'Boa Vista - RR, ' + extenso + '.', 95, yy - 4.6, D - 95, 5.6, { direita: true }); }

    if (p.tipo === 'declaracao') {
      // o texto inteiro é um campo só: dá para corrigir qualquer palavra no leitor de PDF
      var texto = 'Declaro, para os devidos fins, que ' + (p.nome || '________________________________________') + (p.cpf ? ', CPF nº ' + p.cpf : '') +
        ', compareceu a ' + unidade(p).frase + ' no dia ' + p.data + ', ' + (p.horario || 'das ____h____ às ____h____') +
        ', para ' + (p.finalidade || 'atendimento') + '.';
      preencher('texto', texto, E, 62, LARG, 55, { multi: true, tam: 12 });
      localData(140); assinatura(175);
    } else if (p.tipo === 'oficio') {
      y = 56; localData(y); y += 12;
      campo('Ao(À)', 'para', p.destino, E, LARG); y += 10;
      campo('Assunto', 'assunto', p.assunto, E, LARG); y += 10;
      preencher('texto', p.texto, E, y, LARG, 235 - y, { multi: true, tam: 12 });
      fonte(11, false); doc.text('Atenciosamente,', E, 241); assinatura(253);
    } else {
      y = 58; campo('Para', 'para', p.destino, E, LARG); y += 11;
      campo('Nome', 'nome', p.nome, E, LARG); y += 9;
      campo('Data de nascimento', 'nascimento', p.nascimento, E, 85); campo('CPF', 'cpf', p.cpf, 105, 90); y += 9;
      campo('NIS', 'nis', p.nis, E, 85); campo('Telefone', 'telefone', p.telefone, 105, 90); y += 9;
      campo('Endereço', 'endereco', p.endereco, E, LARG); y += 10;
      fonte(11, true); doc.text('Motivo do encaminhamento:', E, y); y += 2; caixa('motivo', p.motivo, 65); y += 7;
      fonte(11, true); doc.text('Observações:', E, y); y += 2; caixa('observacoes', p.obs, 35); y += 8;
      localData(y); assinatura(y + 22);
    }
    doc.campos = campos;
    return doc;
  }

  // Coloca os campos de formulário (AcroForm) com pdf-lib. Devolve os bytes do PDF editável.
  function editavel(PDFLib, doc) {
    var K = 72 / 25.4;
    // a fonte padrão do PDF não tem emoji nem outros símbolos fora do Latin-1: eles saem do valor inicial
    function limpo(v) { return v.replace(/[^\n\x20-\x7e\u00a0-\u00ff\u2013\u2014\u2018\u2019\u201c\u201d\u2022\u2026]/g, ''); }
    return PDFLib.PDFDocument.load(doc.output('arraybuffer')).then(function (pdf) {
      return pdf.embedFont(PDFLib.StandardFonts.Helvetica).then(function (fonte) {
        var pag = pdf.getPage(0), form = pdf.getForm(), alto = pag.getHeight();
        doc.campos.forEach(function (c) {
          var f = form.createTextField(c.nome);
          if (c.multi) f.enableMultiline();
          if (c.valor) f.setText(limpo(c.valor));
          if (c.centro) f.setAlignment(PDFLib.TextAlignment.Center);
          if (c.direita) f.setAlignment(PDFLib.TextAlignment.Right);
          f.addToPage(pag, { x: c.x * K, y: alto - (c.y + c.h) * K, width: c.w * K, height: c.h * K, borderWidth: 0, borderColor: undefined, backgroundColor: undefined, font: fonte });
          f.setFontSize(c.tam || 11);
        });
        form.updateFieldAppearances(fonte);
        return pdf.save();
      });
    });
  }

  var libForm = null;
  function carregarPdfLib() {
    if (root.PDFLib) return Promise.resolve(root.PDFLib);
    if (libForm) return libForm;
    libForm = new Promise(function (ok, falha) {
      var sc = document.createElement('script'); sc.src = new URL('./pdf-lib.min.js', document.baseURI).href;
      sc.onload = function () { root.PDFLib ? ok(root.PDFLib) : falha(new Error('pdf')); };
      sc.onerror = function () { falha(new Error('pdf')); };
      document.head.appendChild(sc);
    });
    libForm.catch(function () { libForm = null; });
    return libForm;
  }
  function baixar(p) {
    return Promise.all([root.PaulusListaPresenca.carregar(), carregarPdfLib()]).then(function (l) {
      return editavel(l[1], montar(l[0], p));
    }).then(function (bytes) {
      var u = URL.createObjectURL(new Blob([bytes], { type: 'application/pdf' })), a = document.createElement('a');
      var base = p.tipo === 'declaracao' ? 'declaracao-comparecimento' : p.tipo === 'oficio' ? 'oficio' : 'encaminhamento';
      a.href = u; a.download = base + (p.numero ? '-' + p.numero.replace('/', '-') : '') + '-' + unidade(p).arquivo + '.pdf';
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(function () { URL.revokeObjectURL(u); }, 30000);
    });
  }

  root.PaulusDocumentosCas = { pedido: pedido, montar: montar, editavel: editavel, baixar: baixar, titulo: titulo, resumo: resumo };
})(typeof window !== 'undefined' ? window : globalThis);
