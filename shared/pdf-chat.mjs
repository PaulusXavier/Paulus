// Central de PDF DENTRO DO CHAT: lê pedidos em português que os leitores antigos (shared/pdf.mjs e shared/pdf-mais.mjs) não entendem
// e os traduz para uma ferramenta do catálogo da Central (shared/pdf-central-local.mjs). Quem executa é o mesmo motor da Central
// (client/paulus.mjs → pdfCentralExecutar), no aparelho, sem IA e sem rede: o arquivo nunca sai daqui.
//
//   pdfChatLer(texto, ctx) -> null
//        | { menu: true }              listar as ferramentas da Central na conversa
//        | { id, abrir: true }         ferramenta visual (miniaturas, tarja desenhando, formulário, remover senha): precisa da tela da Central
//        | { id, valores }             pronta para montarPedidoCentral(id, valores, ...)
//        ctx = { temArquivo, nPdfs, nWords }
//   pdfChatMenuTexto(grupos, ferramentas) -> texto (Markdown) com as ferramentas por grupo
//
// Sem lookbehind e sem BigInt de propósito (Safari/iOS antigos). Testes: tests/pdf-chat.test.mjs.

function pcNorm(s) {
  var t = String(s == null ? '' : s).toLowerCase();
  try { t = t.normalize('NFD').replace(/[̀-ͯ]/g, ''); } catch (e) { /* sem normalize */ }
  return t.replace(/[’‘]/g, "'");   // mesmo tamanho do original: dá para achar no normalizado e recortar do texto com acento
}
function pcLimpa(v) {
  return String(v == null ? '' : v).replace(/^[\s"'“”‘’:,;.-]+|[\s"'“”‘’,;.!?-]+$/g, '').replace(/\s+/g, ' ').trim();
}
function pcLista(v) {
  return String(v || '').split(/\s*(?:,|;|\be\b|\bou\b)\s*/i).map(pcLimpa).filter(Boolean).join(', ');
}
function pcSemFim(v) {
  return String(v || '').replace(/\s+(?:no|neste|nesse|do|deste|desse|nos|nas)\s+(?:pdf|pdfs|arquivo|arquivos|documento|documentos)\s*$/i, '').replace(/\s+(?:por favor|aqui|agora)\s*$/i, '');
}
// termo escrito entre aspas ou solto depois de uma palavra-chave; devolve o trecho do texto original (com acento)
function pcTermoApos(bruto, n, re) {
  var m = re.exec(n); if (!m) return '';
  var ini = m.index + m[0].length;
  var asp = /["“]([^"”]{1,120})["”]/.exec(bruto.slice(ini));
  if (asp) return pcLimpa(asp[1]);
  var resto = pcSemFim(pcLimpa(bruto.slice(ini)));
  return resto.length <= 80 ? resto : '';
}

export function pdfChatMencionaArquivo(texto) {
  return /\b(pdfs?|arquivos?|documentos?|paginas?|folhas?|word|docx|fotos?|imagens?|formularios?|ficha)\b/.test(pcNorm(texto));
}

export function pdfChatMenuTexto(grupos, ferramentas) {
  var l = ['**Central de PDF** — tudo no aparelho, o arquivo não sai daqui. Anexe o PDF e peça em português, por exemplo "unir os pdfs", "remover a página 2", "numerar as páginas" ou "converter em Word".', ''];
  (grupos || []).forEach(function (g) {
    var it = (ferramentas || []).filter(function (f) { return f.grupo === g.id; });
    if (it.length) l.push('**' + g.rotulo + ':** ' + it.map(function (f) { return f.rotulo; }).join(' · '));
  });
  l.push('', 'Para as ferramentas com tela (miniaturas, tarja desenhada, formulário), digite **central de pdf**.');
  return l.join('\n');
}

export function pdfChatLer(texto, ctx) {
  var c = ctx || {}, bruto = String(texto == null ? '' : texto).replace(/\s+/g, ' ').trim();
  if (!bruto || bruto.length > 500) return null;
  var n = pcNorm(bruto), m;
  var temWord = (c.nWords || 0) > 0;
  var temPdf = (c.nPdfs || 0) > 0 || (c.temArquivo && !(temWord && !(c.nPdfs > 0)));

  // ---- menu
  if (/^(?:paulus\s+)?(?:por favor\s+)?(?:abrir\s+|abra\s+|mostrar\s+|mostre\s+|ver\s+|quero ver\s+|listar\s+|liste\s+)?(?:as\s+|o\s+|os\s+)?(?:ferramentas|menu|opcoes|funcoes|recursos|habilidades)\s+(?:de|do|dos|para|com)\s+(?:o\s+)?pdfs?\b/.test(n)) return { menu: true };
  if (/^(?:paulus\s+)?(?:o que|que coisas?|que ferramentas?|que opcoes)\b.*\b(?:posso|consigo|voce faz|voce consegue)\b.*\bpdfs?\b|^(?:o que|que)\b.*\b(?:posso|consigo)\b.*\b(?:fazer|faco)\b.*\b(?:arquivo|documento)\b/.test(n) && !/\b(?:diz|fala|trata|significa)\b/.test(n)) return { menu: true };

  // pergunta de "como" não é pedido
  if (/^(?:como|por que|porque|quando|onde|existe|e possivel|tem como|qual a diferenca)\b/.test(n) || /\?\s*$/.test(bruto) && /^(?:como|por que|porque)\b/.test(n)) return null;

  // ---- PDF ↔ Word: o que vem primeiro no texto é a origem
  var iw = n.search(/\bword\b|\bdocx\b/), ip = n.search(/\bpdf\b/);
  var verboConv = /\b(?:convert\w+|transform\w+|pass\w+|salv\w+|export\w+|ger\w+|fac\w+|fazer|deix\w+|vira\w*|virar)\b/.test(n);
  if (iw >= 0 && ip >= 0 && (verboConv || /\b(?:para|em|pra)\b/.test(n))) {
    if (iw < ip && /\b(?:para|em|pra|como|no formato|a)\s+(?:o\s+|um\s+)?(?:arquivo\s+)?pdf\b/.test(n)) return { id: 'wordPdf', valores: {} };
    if (ip < iw && /\b(?:para|em|pra|como|no formato)\s+(?:um\s+|o\s+)?(?:arquivo\s+)?(?:do\s+)?(?:word|docx)\b/.test(n)) return { id: 'pdfWord', valores: {} };
  }
  if (iw >= 0 && ip < 0 && verboConv && /\b(?:para|em|pra|como)\s+(?:o\s+)?word\b/.test(n) && temPdf) return { id: 'pdfWord', valores: {} };
  if (iw >= 0 && ip < 0 && /\b(?:word|docx)\b.*\b(?:editavel|editar)\b|\b(?:editavel|editar)\b.*\b(?:word|docx)\b/.test(n) && temPdf && !temWord) return { id: 'pdfWord', valores: {} };
  if (iw < 0 && ip >= 0 && /\b(?:deixe?|deixar|tornar?|torne|fazer|faca)\b.*\b(?:editavel|editaveis)\b/.test(n)) return { id: 'pdfWord', valores: {} };
  if (iw < 0 && ip < 0 && verboConv && /\b(?:para|em|pra)\s+word\b/.test(n) && temPdf) return { id: 'pdfWord', valores: {} };
  if (iw < 0 && verboConv && /\b(?:para|em|pra)\s+(?:o\s+)?pdf\b/.test(n) && temWord && !(c.nPdfs > 0)) return { id: 'wordPdf', valores: {} };

  // ---- ferramentas extras
  if (/\b(?:montar|monte|fazer|faca|gerar|gere|transform\w+)\b.*\blivreto\b|^(?:paulus )?livreto\b/.test(n)) return { id: 'livreto', valores: {} };
  if (/\b(?:limp\w+|clare\w+|melhor\w+)\b.*\b(?:digitalizacao|escaneado|escaneamento|scan)\b/.test(n)) return { id: 'limparScan', valores: {} };
  if (/\b(?:dividir|divida|separar|separe)\b.*\bmarcadores\b/.test(n)) return { id: 'dividirMarcadores', valores: {} };
  if (/\b(?:unir|una|junt\w+)\b.*\bcom (?:um )?(?:indice|sumario)\b/.test(n)) return { id: 'unirIndice', valores: {} };
  if (/\b(?:coloc\w+|aplic\w+|por|ponha|insir\w+|adicion\w+)\b.*\bcarimbo\b|^(?:paulus )?carimbar\b/.test(n) && !/\b(?:imagem|foto|escaneado|jpe?g|png)\b/.test(n) && c.temImagem !== true) return { id: 'carimbo', abrir: true };
  if (/\b(?:coloc\w+|aplic\w+|por|ponha|insir\w+|adicion\w+)\b.*\b(?:cabecalho e rodape|cabecalho|rodape)\b/.test(n) && !/["“]|\bnumer|\btexto\b|\bescrev/.test(bruto + ' ' + n) && !/\bpaginas?\b/.test(n)) return { id: 'cabecalho', abrir: true };
  if (/\bmargem\b.*\b(?:fur\w+|encadern\w+|espiral|grampo)\b/.test(n)) return { id: 'margem', abrir: true };

  // ---- ferramentas com tela própria
  if (/\b(?:organiz\w+|reorden\w+|reorganiz\w+|arrast\w+)\b.*\b(?:paginas?|miniaturas?)\b|\bminiaturas?\b/.test(n)) return { id: 'organizar', abrir: true };
  if (/\btarj\w+\b.*\b(?:desenh\w+|manual\w*|area|mao|dedo)\b|\b(?:desenh\w+|manual\w*)\b.*\btarj\w+\b/.test(n)) return { id: 'tarjarManual', abrir: true };
  if (/\bpreench\w+\b.*\b(?:formulario|ficha|campos)\b/.test(n) && !/["“]/.test(bruto)) return { id: 'preencher', abrir: true };

  // ---- metadados: "mudar o título para X e o autor para Y"
  if (/\b(?:mud\w+|alter\w+|troc\w+|defin\w+|coloc\w+|edit\w+|renome\w+)\b.*\b(?:titulo|autor|assunto)\b/.test(n)) {
    var chaves = [], re = /\b(titulo|autor|assunto)\b/g, k;
    while ((k = re.exec(n))) {
      var pv = /^\s*(?:do\s+(?:pdf|arquivo|documento)\s+)?(?:\w+\s+)?(?:para|como|:|=)\s*/.exec(n.slice(k.index + k[0].length));
      if (pv) chaves.push({ nome: k[1], valor: k.index + k[0].length + pv[0].length, pos: k.index });
    }
    var vals = {};
    chaves.forEach(function (ch, i) {
      var fim = i + 1 < chaves.length ? chaves[i + 1].pos : bruto.length;
      var v = bruto.slice(ch.valor, fim), antes;
      do { antes = v; v = v.replace(/\s*(?:,|;|\be\b|\bo\b|\ba\b)\s*$/i, ''); } while (v !== antes);
      v = pcLimpa(pcSemFim(v));
      if (v) vals[ch.nome] = v;
    });
    if (Object.keys(vals).length) return { id: 'metadados', valores: vals };
  }

  // ---- páginas que contêm uma palavra (sem aspas)
  if ((m = /\b(?:extra\w+|separ\w+|remov\w+|tir\w+|apag\w+|delet\w+)\b.*?\bpaginas?\s+(?:que\s+)?(?:contem|contenham|contendo|tem|mencion\w+|cite\w*)\s+/.exec(n))) {
    var tr = pcTermoApos(bruto, n, /\bpaginas?\s+(?:que\s+)?(?:contem|contenham|contendo|tem|mencion\w+|cite\w*)\s+/);
    if (tr) return { id: 'paginasTermo', valores: { termos: pcLista(tr), modo: /\b(?:remov\w+|tir\w+|apag\w+|delet\w+)\b/.test(n.slice(0, m.index + m[0].length)) ? 'remover' : 'extrair' } };
  }

  // ---- destacar palavras
  if (/\b(?:destac\w+|realc\w+|marca-?texto|marcar com marca-?texto)\b/.test(n) && !/\bpagina\b/.test(n)) {
    var d = pcTermoApos(bruto, n, /\b(?:destac\w+|realc\w+|marcar)\s+(?:com marca-?texto\s+)?(?:as?\s+|os?\s+)?(?:palavras?\s+|termos?\s+|frases?\s+)?/);
    if (d) return { id: 'destacar', valores: { termos: pcLista(pcSemFim(d)) } };
  }

  // ---- trechos e busca
  if ((m = /\bo que\b.*?\b(?:diz|fala|consta|traz|menciona)\b.*?\bsobre\s+/.exec(n)) || (m = /\b(?:trechos?|frases?|mostr\w+|list\w+|exib\w+)\b.*?\b(?:sobre|a respeito de)\s+/.exec(n))) {
    var t1 = pcTermoApos(bruto, n, new RegExp(m[0].replace(/[.*+?^${}()|[\]\\]/g, '\\$&')));
    if (!t1) { var m1 = /\bsobre\s+(.+)$/.exec(n); if (m1) t1 = pcSemFim(pcLimpa(bruto.slice(m1.index + 6))); }
    if (t1 && t1.length <= 80) return { id: 'trechos', valores: { termo: t1 } };
  }
  if (temPdf && (m = /\b(?:em quais paginas|em que paginas|que paginas|qual pagina|onde)\b.*?\b(?:aparece|aparecem|esta|fala|menciona|consta)\s+/.exec(n))) {
    var b1 = pcLimpa(pcSemFim(bruto.slice(m.index + m[0].length)));
    if (b1 && b1.length <= 80) return { id: 'buscar', valores: { termo: b1 } };
  }
  if (temPdf && (m = /^(?:paulus\s+)?(?:buscar|busque|procurar|procure|achar|ache|localizar|localize)\s+/.exec(n))) {
    var b2 = pcLimpa(pcSemFim(bruto.slice(m[0].length)));
    if (b2 && b2.length <= 80 && /\b(?:pdf|arquivo|documento)\b/.test(n)) return { id: 'buscar', valores: { termo: b2.replace(/\s+(?:no|neste|nesse)\s*$/i, '') } };
  }

  // ---- mover uma página
  if ((m = /\b(?:mov\w+|lev\w+|colocar|coloque|passar|passe|jogar|jogue)\b.*?\bpagina\s+(\d+)\s+(?:para|pra|pro|ao|a)\s+(?:o\s+|a\s+)?(?:inicio|comeco|topo|primeira|fim|final|ultima)\b/.exec(n))) {
    return { id: 'mover', valores: { pagina: m[1], destino: /\b(?:inicio|comeco|topo|primeira)\b/.test(n.slice(m.index + m[0].length - 12)) ? 'inicio' : 'fim' } };
  }
  if ((m = /\b(?:mov\w+|lev\w+|colocar|coloque|passar|passe|jogar|jogue)\b.*?\bpagina\s+(\d+)\s+(?:para\s+|pra\s+)?(antes|depois)\s+(?:d[ae]\s+)?(?:pagina\s+)?(\d+)/.exec(n))) {
    return { id: 'mover', valores: { pagina: m[1], destino: m[2], ref: m[3] } };
  }

  // ---- tarjar dados: "tarjar o cpf e o telefone", "tarjar o nome Maria"
  if (temPdf && /\btarj\w+\b/.test(n) && !/\b(?:desenh\w+|manual\w*)\b/.test(n)) {
    var mapa = [['cpf', /\bcpfs?\b/], ['cnpj', /\bcnpjs?\b/], ['nis', /\b(?:nis|nit)\b/], ['email', /\be-?mails?\b/], ['telefone', /\b(?:telefones?|celulares?|fones?)\b/], ['nascimento', /\b(?:datas?|nascimentos?)\b/]];
    var pads = mapa.filter(function (x) { return x[1].test(n); }).map(function (x) { return x[0]; });
    var tt = pcTermoApos(bruto, n, /\btarj\w+\s+(?:o\s+|a\s+|os\s+|as\s+)?(?:nome\s+|nomes\s+|palavras?\s+|termos?\s+)(?:de\s+)?/);
    if (pads.length || tt) return { id: 'tarjar', valores: { padroes: pads, termos: tt ? pcLista(tt) : '' } };
  }

  // ---- marca d'água sem aspas: "colocar marca d'água CÓPIA"
  if ((m = /\bmarca d'?agua\s+(?:com\s+(?:o\s+texto\s+)?|escrito\s+)?/.exec(n.replace(/\u2019/g, "'")))) {
    var mt = pcTermoApos(bruto, n, /\bmarca d['’]?agua\s+(?:com\s+(?:o\s+texto\s+)?|escrito\s+)?/);
    mt = pcLimpa(pcSemFim(mt)).replace(/\s+(?:nas?|em)\s+(?:todas?\s+)?(?:as\s+)?paginas?.*$/i, '');
    if (mt && mt.length <= 40) return { id: 'marca', valores: { texto: mt, paginas: '' } };
  }

  // ---- preencher campo sem aspas: "preencher o campo Nome com Maria e o campo Cidade com Boa Vista"
  if (temPdf && /\bpreench\w+\b/.test(n) && !/["“]/.test(bruto)) {
    var forms = {}, ach = 0, reF = /\bcampos?\s+(.+?)\s+com\s+(.+?)(?=\s+(?:e|,)\s+(?:o\s+)?campos?\s+|$)/gi, mf;
    while ((mf = reF.exec(bruto))) { var cn = pcLimpa(mf[1]), cv = pcLimpa(pcSemFim(mf[2])); if (cn && cv) { forms[cn] = cv; ach++; } }
    if (ach) return { id: 'preencher', valores: { formulario: forms } };
  }

  // ---- escrever um texto na página: "escrever Aprovado na página 2 no topo à direita"
  if (temPdf && (m = /\b(?:escrev\w+|coloc\w+|insir\w+|adicion\w+)\s+(?:o\s+)?(?:texto\s+)?/.exec(n)) && !/\b(?:marca d|numer|imagem|assinatura|foto|carimbo|logo)\b/.test(n)) {
    var rest = bruto.slice(m.index + m[0].length), asp = /^["“]([^"”]{1,200})["”]/.exec(rest);
    var corpo = asp ? asp[1] : rest.replace(/\s+(?:nas?|em|no|ao|a)\s+(?:todas?\s+)?(?:as\s+)?(?:p[aá]ginas?|rodap[eé]|topo|cabe[cç]alho|meio|centro|final).*$/i, '');
    corpo = pcLimpa(pcSemFim(corpo));
    var vz = (/\brodape\b|\bembaixo\b/.test(n)) ? 'inf' : (/\btopo\b|\bcabecalho\b/.test(n)) ? 'sup' : (/\bmeio\b/.test(n)) ? 'meio' : 'inf';
    var hz = /\besquerda\b/.test(n) ? 'esq' : /\bdireita\b/.test(n) ? 'dir' : 'centro';
    var pg = /\bpaginas?\s+(\d+)(?:\s*(?:a|-)\s*(\d+))?/.exec(n), pgs = '';
    if (pg) pgs = pg[2] ? pg[1] + ' a ' + pg[2] : pg[1];
    else if (/\bultima pagina\b/.test(n)) pgs = 'última';
    else if (/\bprimeira pagina\b/.test(n)) pgs = '1';
    if (corpo && corpo.length <= 200 && corpo.length >= 1 && (asp || pg || /\bpagina/.test(n))) return { id: 'texto', valores: { texto: corpo, paginas: pgs, pos: vz + '-' + hz } };
  }

  // ---- buscar sem dizer "pdf" (só com anexo novo): "buscar maria"
  if (c.anexoNovo && temPdf && (m = /^(?:paulus\s+)?(?:buscar|busque|procurar|procure|localizar|localize)\s+/.exec(n))) {
    var b3 = pcLimpa(pcSemFim(bruto.slice(m[0].length)));
    if (b3 && b3.length <= 60 && b3.split(' ').length <= 5) return { id: 'buscar', valores: { termo: b3 } };
  }

  // ---- comparar dois PDFs
  if ((c.nPdfs || 0) >= 2 && /\b(?:o que mudou|diferenc\w+|compar\w+)\b/.test(n)) return { id: 'comparar', valores: {} };

  return null;
}
