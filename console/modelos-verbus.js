/* Paulus — modelos prontos do Verbus (CRAS Cristiana). O Paulus não copia os modelos: abre o original no Verbus, com a identificação preenchida.
   O tipo vai no endereço; nome e dados vão pelo localStorage deste aparelho (Paulus e Verbus têm a mesma origem). Nada vai à IA. */
(function (root) {
  'use strict';
  var URL_VERBUS = 'https://paulusxavier.github.io/Verbus/', CHAVE = 'verbus_pedido';
  var MODELOS = [
    { id: 'relatorio', nome: 'Relatório Informativo', re: 'relatorio informativo' },
    { id: 'encaminhamento', nome: 'Encaminhamento', re: 'encaminhamento', soComModelo: true },   // sem "modelo"/"verbus", vale o PDF do próprio Paulus
    { id: 'desligamento', nome: 'Termo de Desligamento', re: '(?:termo de )?desligamento' },
    { id: 'cesta', nome: 'Declaração de Entrega de Cesta', re: 'declaracao de entrega(?: (?:de|da) cesta(?: basica)?)?' },
    { id: 'estudo', nome: 'Estudo de Caso', re: 'estudo de caso' },
    { id: 'ficha', nome: 'Ficha de Inscrição Conviver', re: 'ficha (?:de inscricao )?(?:do )?conviver' }
  ];
  var CAMPOS = { nome: 'nome', nascimento: 'nascimento', 'data de nascimento': 'nascimento', idade: 'idade', cpf: 'cpf', nis: 'nis', telefone: 'telefone', contato: 'telefone', endereco: 'endereco', bairro: 'bairro', assunto: 'assunto' };
  // campos que o modelo não tem: a resposta avisa, para não dar a entender que foram preenchidos
  var SEM = { relatorio: 'cpf nis bairro assunto', encaminhamento: '', desligamento: 'bairro nis assunto', cesta: 'nis assunto', estudo: 'cpf nis bairro assunto', ficha: 'nis assunto' };
  function separar(tipo, campos) {
    var sem = (SEM[tipo] || '').split(' '), vai = [], fora = [];
    Object.keys(campos).forEach(function (c) { (sem.indexOf(c) >= 0 ? fora : vai).push(c); });
    return { vai: vai, fora: fora };
  }
  function norm(x) { return x.toLowerCase().replace(/[\u00c0-\u024f]/g, function (c) { return c.normalize('NFD').charAt(0); }); }
  function limpar(v) { return v.replace(/^[\s,;.:\-]+|[\s,;.:\-]+$/g, '').replace(/\s+/g, ' '); }

  // -> { lista: true } | { tipo, nome, campos } | null. Na dúvida devolve null e a frase segue para o chat (redação, dúvida).
  function pedido(texto) {
    var t = String(texto || '').normalize('NFC').trim(), s = norm(t);
    if (!t || /\?\s*$/.test(t)) return null;
    if (/^(?:(?:ver|mostrar|mostre|abrir|abra|listar) )?(?:os )?(?:modelos(?: prontos)?(?: (?:do|no) verbus)?|modelos do cras)\.?$/.test(s)) return { lista: true };
    var re = new RegExp('^\\s*(?:por favor,? )?((?:abr[aei]r?|preench\\w+|faca|faz|fazer|cri[ae]r?|ger[ae]r?|quero|preciso(?: de)?|nov[ao])\\b)?\\s*(?:(?:o|a|um|uma) )?(?:nov[ao] )?((?:o )?modelo (?:de |da |do )?)?(' +
      MODELOS.map(function (m) { return m.re; }).join('|') + ')\\b');
    var m = re.exec(s); if (!m) return null;
    var mod = MODELOS.filter(function (x) { return new RegExp('^(?:' + x.re + ')$').test(m[3]); })[0];
    var resto = t.slice(m[0].length), r = norm(resto), pede = !!m[2], v;
    if ((v = /\b(?:no|do|pelo|com o|usando o) (?:modelo (?:do )?)?verbus\b|\bverbus\b/.exec(r))) { pede = true; resto = resto.slice(0, v.index) + ' ' + resto.slice(v.index + v[0].length); r = norm(resto); }
    if (mod.soComModelo && !pede) return null;

    var reCampo = new RegExp('(?:^|[;,.\\n]\\s*|\\s)(' + Object.keys(CAMPOS).sort(function (a, b) { return b.length - a.length; }).join('|') + ')\\s*:\\s*', 'g');
    var achados = [], c, campos = {};
    while ((c = reCampo.exec(r))) achados.push({ i: c.index, f: c.index + c[0].length, c: CAMPOS[c[1]] });
    achados.forEach(function (a, k) { var val = limpar(resto.slice(a.f, k + 1 < achados.length ? achados[k + 1].i : resto.length)); if (val) campos[a.c] = val; });
    // antes dos campos só pode sobrar "de/para Fulano" (nome com maiúsculas)
    var antes = limpar(achados.length ? resto.slice(0, achados[0].i) : resto);
    if (antes) {
      var n = /^(?:(?:para|pra|de|da|do) )?(?:(?:o|a) )?([A-ZÀ-Ý][\wÀ-ÿ']*(?: (?:(?:de|da|do|das|dos|e) )?[A-ZÀ-Ý][\wÀ-ÿ']*)*)$/.exec(antes);
      if (!n) return null;
      campos.nome = n[1];
    }
    if (!m[1] && !pede && !antes && !achados.length) return null;   // "estudo de caso" sozinho é assunto de conversa
    return { tipo: mod.id, nome: mod.nome, campos: campos };
  }

  function mesmaOrigem() { return !root.location || root.location.origin === new URL(URL_VERBUS).origin; }
  // chamado no toque do botão (senão o navegador bloqueia a nova aba)
  function abrir(tipo, campos) {
    var levou = false;
    if (mesmaOrigem()) { try { root.localStorage.setItem(CHAVE, JSON.stringify({ tipo: tipo, campos: campos || {}, t: Date.now() })); levou = true; } catch (e) { /* abre em branco */ } }
    root.open(URL_VERBUS + '#modelo=' + tipo, '_blank', 'noopener');
    return levou;
  }

  root.PaulusModelosVerbus = { lista: MODELOS, pedido: pedido, abrir: abrir, separar: separar, mesmaOrigem: mesmaOrigem };
})(typeof window !== 'undefined' ? window : globalThis);
