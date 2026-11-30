// Oficina de PDF do Paulus: ferramentas que o pdf.mjs não tinha (ler texto, buscar, tarja real, destacar, comprimir, PDF→imagens, páginas em branco,
// recorte, A4, várias páginas por folha, comparar, links, tabela→CSV, texto→PDF). Tudo NO APARELHO: o arquivo nunca vai ao Worker, à IA ou à rede.
//
// Dependências injetadas (para rodar no navegador e nos testes do Node):
//   deps = { PDFLib, pdfjs, renderizar }
//     PDFLib      biblioteca pdf-lib (vendor/pdf-lib.min.js)
//     pdfjs       biblioteca pdf.js (vendor/pdf.min.mjs), só para LER texto/posições/links
//     renderizar  async (indicePagina0, { escala, formato:'jpeg'|'png', qualidade, tarjas:[{x,y,w,h}] }) -> Uint8Array
//                 (só no navegador: desenha a página em canvas; as tarjas vêm em coordenadas do PDF, origem embaixo à esquerda, sem rotação)
//
// Todas recebem bytes (Uint8Array) e devolvem { ok, texto, arquivos:[{nome,bytes,tipo}], ... }. Erros de uso viram { ok:false, texto }.
// Tarja REAL: a página tarjada é rasterizada (vira imagem com as caixas pretas já pintadas), então o texto de baixo deixa de existir no arquivo.
// Limite honesto: página tarjada perde o texto selecionável. Sem lookbehind e sem BigInt de propósito (Safari/iOS antigos).

var MAIS_MAX_PAGINAS = 3000;

function maisBytes(b) {
  if (b instanceof Uint8Array) return b;
  if (b && typeof b.byteLength === 'number') return new Uint8Array(b);
  throw maisErro('Não consegui ler o arquivo.');
}
function maisErro(m) { var e = new Error(m); e.pdf = true; return e; }
function maisSemAcento(s) {
  var o = '';
  s = String(s == null ? '' : s).toLowerCase();
  for (var i = 0; i < s.length; i++) {
    var c = s.charAt(i), d = c;
    try { d = c.normalize('NFD').charAt(0); } catch (e) { d = c; }
    o += d;
  }
  return o;
}
function maisNomeBase(nome, sufixo) {
  var b = String(nome || 'documento').replace(/\.[a-z0-9]{2,4}$/i, '').replace(/[^\wÀ-ÿ.\- ]+/g, '_').slice(0, 80) || 'documento';
  return b + (sufixo || '');
}
function maisCopia(b) { var u = maisBytes(b); return new Uint8Array(u); }
// embute JPG ou PNG conforme os bytes (o renderizador do app devolve JPG; os testes devolvem PNG)
async function maisEmbutirImagem(doc, bytes) {
  var b = maisBytes(bytes);
  return (b[0] === 0x89 && b[1] === 0x50) ? doc.embedPng(b) : doc.embedJpg(b);
}

async function maisAbrirJs(deps, bytes) {
  if (!deps || !deps.pdfjs) throw maisErro('O leitor de PDF não está disponível neste aparelho.');
  var doc;
  try { doc = await deps.pdfjs.getDocument({ data: maisCopia(bytes), isEvalSupported: false }).promise; }
  catch (e) { throw maisErro(e && e.name === 'PasswordException' ? 'Este PDF tem senha. Remova a senha antes (Central de PDF do Argo SUAS) e envie de novo.' : 'Não consegui abrir este PDF (arquivo danificado?).'); }
  if (doc.numPages > MAIS_MAX_PAGINAS) throw maisErro('PDF com páginas demais (limite ' + MAIS_MAX_PAGINAS + ').');
  return doc;
}
async function maisAbrirLib(deps, bytes) {
  try { return await deps.PDFLib.PDFDocument.load(maisCopia(bytes), { ignoreEncryption: false, updateMetadata: false }); }
  catch (e) { throw maisErro('Não consegui abrir este PDF para editar (com senha ou danificado).'); }
}

// ------------------------------------------------------------------ leitura de texto com posição
export async function lerPaginasComTexto(deps, bytes) {
  var doc = await maisAbrirJs(deps, bytes), paginas = [];
  for (var i = 1; i <= doc.numPages; i++) {
    var pg = await doc.getPage(i), vp = pg.getViewport({ scale: 1 }), c = await pg.getTextContent(), itens = [], txt = '';
    c.items.forEach(function (it) {
      if (typeof it.str !== 'string') return;
      if (it.str && it.str.trim()) itens.push({ str: it.str, x: it.transform[4], y: it.transform[5], w: it.width || 0, h: it.height || Math.abs(it.transform[3]) || 10 });
      txt += it.str + (it.hasEOL ? '\n' : (it.str ? ' ' : ''));
    });
    paginas.push({ pagina: i, largura: vp.width, altura: vp.height, itens: itens, texto: txt.replace(/[ \t]+\n/g, '\n').replace(/[ \t]{2,}/g, ' ').trim() });
  }
  return paginas;
}

export async function extrairTexto(deps, bytes, nome) {
  var ps = await lerPaginasComTexto(deps, bytes);
  var com = ps.filter(function (p) { return p.texto; });
  if (!com.length) return { ok: false, texto: 'Este PDF não tem texto selecionável (parece escaneado). Eu não faço OCR aqui; refaça o PDF a partir do original (Word, Verbus).' };
  var saida = ps.map(function (p) { return '--- Página ' + p.pagina + ' ---\n' + p.texto; }).join('\n\n');
  var enc = new TextEncoder().encode(saida);
  return { ok: true, texto: 'Extraí o texto de ' + com.length + ' de ' + ps.length + ' página(s).' + (com.length < ps.length ? ' As demais não têm texto selecionável.' : ''),
    arquivos: [{ nome: maisNomeBase(nome) + '-texto.txt', bytes: enc, tipo: 'text/plain' }], conteudo: saida };
}

// ------------------------------------------------------------------ busca e achados
function maisAchar(pagina, termo) {
  var alvo = maisSemAcento(termo).trim(), out = [];
  if (!alvo) return out;
  pagina.itens.forEach(function (it) {
    var s = maisSemAcento(it.str), ini = 0, k;
    while ((k = s.indexOf(alvo, ini)) !== -1) {
      var n = it.str.length || 1;
      out.push({ pagina: pagina.pagina, x: it.x + it.w * (k / n), y: it.y - it.h * 0.2, w: it.w * (alvo.length / n), h: it.h * 1.2, trecho: it.str.slice(Math.max(0, k - 25), k + alvo.length + 25) });
      ini = k + Math.max(1, alvo.length);
    }
  });
  return out;
}
export async function buscarNoPdf(deps, bytes, termo) {
  var ps = await lerPaginasComTexto(deps, bytes), ach = [];
  ps.forEach(function (p) { ach = ach.concat(maisAchar(p, termo)); });
  if (!ach.length) return { ok: true, texto: 'Não encontrei "' + termo + '" neste PDF.', achados: [] };
  var porPag = {};
  ach.forEach(function (a) { porPag[a.pagina] = (porPag[a.pagina] || 0) + 1; });
  var lista = Object.keys(porPag).map(function (p) { return 'pág. ' + p + ' (' + porPag[p] + ')'; }).join(', ');
  return { ok: true, texto: 'Achei "' + termo + '" ' + ach.length + ' vez(es): ' + lista + '.', achados: ach };
}

// padrões de dado pessoal (sem lookbehind); cada um acha no TEXTO de um item
var MAIS_PADROES = {
  cpf: { rotulo: 'CPF', re: /\b\d{3}\.?\d{3}\.?\d{3}-?\d{2}\b/g },
  cnpj: { rotulo: 'CNPJ', re: /\b\d{2}\.?\d{3}\.?\d{3}\/?\d{4}-?\d{2}\b/g },
  email: { rotulo: 'e-mail', re: /[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g },
  telefone: { rotulo: 'telefone', re: /(?:\(\d{2}\)\s?|\b\d{2}\s?)?\b9?\d{4}-?\d{4}\b/g },
  nis: { rotulo: 'NIS/NIT', re: /\b\d{3}\.?\d{5}\.?\d{2}-?\d\b/g },
  nascimento: { rotulo: 'data', re: /\b\d{2}\/\d{2}\/\d{4}\b/g }
};
export const PADROES_TARJA = Object.keys(MAIS_PADROES);

function maisAcharPadroes(pagina, chaves) {
  var out = [];
  pagina.itens.forEach(function (it) {
    chaves.forEach(function (k) {
      var p = MAIS_PADROES[k]; if (!p) return;
      var re = new RegExp(p.re.source, 'g'), m, n = it.str.length || 1;
      while ((m = re.exec(it.str))) {
        if (!m[0]) { re.lastIndex++; continue; }
        out.push({ pagina: pagina.pagina, tipo: p.rotulo, x: it.x + it.w * (m.index / n), y: it.y - it.h * 0.2, w: it.w * (m[0].length / n), h: it.h * 1.2 });
      }
    });
  });
  return out;
}
export async function localizarSensiveis(deps, bytes, opcoes) {
  var o = opcoes || {}, ps = await lerPaginasComTexto(deps, bytes), ach = [];
  var chaves = (o.padroes && o.padroes.length ? o.padroes : []).filter(function (k) { return MAIS_PADROES[k]; });
  ps.forEach(function (p) {
    ach = ach.concat(maisAcharPadroes(p, chaves));
    (o.termos || []).forEach(function (t) { maisAchar(p, t).forEach(function (a) { a.tipo = 'termo'; delete a.trecho; ach.push(a); }); });
  });
  return { achados: ach, paginas: ps };
}

function maisResumoTipos(ach) {
  var c = {};
  ach.forEach(function (a) { c[a.tipo] = (c[a.tipo] || 0) + 1; });
  return Object.keys(c).map(function (k) { return c[k] + ' ' + k; }).join(', ');
}

// ------------------------------------------------------------------ tarja real (rasteriza as páginas afetadas)
export async function tarjarPdf(deps, bytes, opcoes, nome) {
  var o = opcoes || {};
  if (typeof deps.renderizar !== 'function') return { ok: false, texto: 'A tarja real precisa desenhar a página; isso só funciona no navegador do app.' };
  if (!(o.padroes && o.padroes.length) && !(o.termos && o.termos.length)) return { ok: false, texto: 'Diga o que tarjar: CPF, telefone, e-mail, NIS, datas ou palavras entre aspas.' };
  var r = await localizarSensiveis(deps, bytes, o), ach = r.achados;
  var vistos = {};
  ach = ach.filter(function (a) { var k = a.pagina + '|' + Math.round(a.x) + '|' + Math.round(a.y) + '|' + Math.round(a.w); if (vistos[k]) return false; vistos[k] = 1; return true; });
  if (!ach.length) return { ok: true, texto: 'Não achei nada para tarjar. Se o PDF é escaneado (foto), eu não consigo ler o texto dele.', arquivos: [], achados: 0 };
  var porPag = {};
  ach.forEach(function (a) { (porPag[a.pagina] = porPag[a.pagina] || []).push({ x: a.x - 1, y: a.y - 1, w: a.w + 2, h: a.h + 2 }); });
  var origem = await maisAbrirLib(deps, bytes), novo = await deps.PDFLib.PDFDocument.create();
  var total = origem.getPageCount();
  for (var i = 0; i < total; i++) {
    var op = origem.getPage(i), tam = op.getSize(), ang = 0;
    try { ang = ((op.getRotation().angle % 360) + 360) % 360; } catch (e) { ang = 0; }
    if (ang === 90 || ang === 270) tam = { width: tam.height, height: tam.width };   // a imagem sai já girada: a página nova não tem rotação
    if (porPag[i + 1]) {
      var img = await deps.renderizar(i, { escala: o.escala || 2, formato: 'jpeg', qualidade: 0.9, tarjas: porPag[i + 1] });
      var emb = await maisEmbutirImagem(novo, img), np = novo.addPage([tam.width, tam.height]);
      np.drawImage(emb, { x: 0, y: 0, width: tam.width, height: tam.height });
    } else {
      var cp = await novo.copyPages(origem, [i]); novo.addPage(cp[0]);
    }
  }
  novo.setTitle(''); novo.setAuthor(''); novo.setSubject(''); novo.setKeywords([]); novo.setProducer('Paulus'); novo.setCreator('Paulus');
  var saida = new Uint8Array(await novo.save());
  var paginasTarjadas = Object.keys(porPag).length;
  return { ok: true, achados: ach.length, texto: 'Tarjei ' + ach.length + ' trecho(s) (' + maisResumoTipos(ach) + ') em ' + paginasTarjadas + ' página(s). ' +
    'Essas páginas viraram imagem: o texto por baixo foi apagado de verdade e não dá para copiar. Confira o resultado antes de enviar. Tarjar só encontra texto digitado; PDF escaneado não.',
    arquivos: [{ nome: maisNomeBase(nome) + '-tarjado.pdf', bytes: saida, tipo: 'application/pdf' }] };
}

// ------------------------------------------------------------------ destacar
export async function destacarPdf(deps, bytes, termos, nome) {
  var lista = (termos || []).filter(Boolean);
  if (!lista.length) return { ok: false, texto: 'Diga o que destacar, por exemplo: destacar "prazo" no PDF.' };
  var ps = await lerPaginasComTexto(deps, bytes), doc = await maisAbrirLib(deps, bytes), L = deps.PDFLib, n = 0;
  ps.forEach(function (p) {
    var pg = doc.getPage(p.pagina - 1);
    lista.forEach(function (t) {
      maisAchar(p, t).forEach(function (a) { pg.drawRectangle({ x: a.x, y: a.y, width: a.w, height: a.h, color: L.rgb(1, 0.92, 0.1), opacity: 0.4 }); n++; });
    });
  });
  if (!n) return { ok: true, texto: 'Não encontrei esse texto para destacar.', arquivos: [] };
  return { ok: true, texto: 'Destaquei ' + n + ' trecho(s) em amarelo. Mantive o texto original (o destaque é uma camada transparente).',
    arquivos: [{ nome: maisNomeBase(nome) + '-destacado.pdf', bytes: new Uint8Array(await doc.save()), tipo: 'application/pdf' }] };
}

// ------------------------------------------------------------------ inspeção
export async function inspecionarPdf(deps, bytes) {
  var js = await maisAbrirJs(deps, bytes), meta = {}, com = 0, ps = await lerPaginasComTexto(deps, bytes);
  try { var m = await js.getMetadata(); meta = (m && m.info) || {}; } catch (e) { meta = {}; }
  ps.forEach(function (p) { if (p.texto) com++; });
  var tam = ps.length ? Math.round(ps[0].largura) + ' × ' + Math.round(ps[0].altura) + ' pt' : '';
  var lib = await maisAbrirLib(deps, bytes), campos = 0;
  try { campos = lib.getForm().getFields().length; } catch (e) { campos = 0; }
  var linhas = ['Páginas: ' + ps.length, 'Com texto selecionável: ' + com + (com < ps.length ? ' (as outras parecem imagem/escaneadas)' : ''), 'Tamanho da 1ª página: ' + tam,
    'Campos de formulário: ' + campos, 'Tamanho do arquivo: ' + (maisBytes(bytes).length / 1024).toFixed(0) + ' KB'];
  if (meta.Title) linhas.push('Título: ' + meta.Title);
  if (meta.Author) linhas.push('Autor: ' + meta.Author + ' (dado oculto no arquivo)');
  if (meta.Creator || meta.Producer) linhas.push('Gerado por: ' + [meta.Creator, meta.Producer].filter(Boolean).join(' / '));
  return { ok: true, texto: linhas.join('\n'), paginas: ps.length, comTexto: com };
}

// ------------------------------------------------------------------ páginas em branco
var MAIS_OPS_PINTURA = ['fill', 'stroke', 'eoFill', 'fillStroke', 'eoFillStroke', 'closeFillStroke', 'closeEOFillStroke', 'paintImageXObject', 'paintInlineImageXObject', 'paintImageMaskXObject', 'paintFormXObject', 'paintXObject', 'shadingFill', 'paintSolidColorImageMask'];
export async function acharPaginasEmBranco(deps, bytes) {
  var js = await maisAbrirJs(deps, bytes), OPS = deps.pdfjs.OPS || {}, pintura = {}, brancas = [];
  MAIS_OPS_PINTURA.forEach(function (k) { if (OPS[k] !== undefined) pintura[OPS[k]] = true; });
  for (var i = 1; i <= js.numPages; i++) {
    var pg = await js.getPage(i), c = await pg.getTextContent(), tem = c.items.some(function (it) { return typeof it.str === 'string' && it.str.trim(); });
    if (tem) continue;
    var lista = await pg.getOperatorList(), desenha = lista.fnArray.some(function (f) { return pintura[f]; });
    if (!desenha) brancas.push(i - 1);
  }
  return brancas;
}
export async function removerPaginasEmBranco(deps, bytes, nome) {
  var br = await acharPaginasEmBranco(deps, bytes), doc = await maisAbrirLib(deps, bytes);
  if (!br.length) return { ok: true, texto: 'Não achei páginas em branco.', arquivos: [] };
  if (br.length >= doc.getPageCount()) return { ok: false, texto: 'Todas as páginas parecem em branco; não removi nada.' };
  br.slice().reverse().forEach(function (i) { doc.removePage(i); });
  return { ok: true, texto: 'Removi ' + br.length + ' página(s) em branco: ' + br.map(function (i) { return i + 1; }).join(', ') + '. Folha com só um rabisco ou marca d\'água muito clara pode não ter sido considerada em branco.',
    arquivos: [{ nome: maisNomeBase(nome) + '-sem-brancas.pdf', bytes: new Uint8Array(await doc.save()), tipo: 'application/pdf' }] };
}

// ------------------------------------------------------------------ recorte, A4, várias páginas por folha
export async function recortarMargens(deps, bytes, mm, nome) {
  var m = Number(mm); if (!isFinite(m) || m <= 0 || m > 100) return { ok: false, texto: 'Informe uma margem entre 1 e 100 mm.' };
  var pt = m * 72 / 25.4, doc = await maisAbrirLib(deps, bytes), n = doc.getPageCount();
  for (var i = 0; i < n; i++) {
    var p = doc.getPage(i), t = p.getSize();
    if (t.width <= pt * 2 + 20 || t.height <= pt * 2 + 20) return { ok: false, texto: 'A margem é grande demais para o tamanho da página.' };
    p.setCropBox(pt, pt, t.width - pt * 2, t.height - pt * 2); p.setMediaBox(pt, pt, t.width - pt * 2, t.height - pt * 2);
  }
  return { ok: true, texto: 'Cortei ' + m + ' mm de cada borda em ' + n + ' página(s). O conteúdo cortado continua dentro do arquivo, só fica escondido; para apagá-lo de verdade use a tarja.',
    arquivos: [{ nome: maisNomeBase(nome) + '-recortado.pdf', bytes: new Uint8Array(await doc.save()), tipo: 'application/pdf' }] };
}

// Página totalmente vazia (sem fluxo de conteúdo) não pode ser embutida pelo pdf-lib: o erro "missing Contents" só aparece na hora de salvar.
// Por isso confere antes e devolve null; quem chama deixa a folha em branco no lugar dela, em vez de derrubar o arquivo inteiro.
async function maisEmbutirPagina(doc, pagina) {
  var temConteudo = true;
  try { temConteudo = !!(pagina && pagina.node && pagina.node.Contents && pagina.node.Contents()); } catch (e) { temConteudo = false; }
  if (!temConteudo) return null;
  return (await doc.embedPages([pagina]))[0];
}
export async function ajustarParaA4(deps, bytes, nome) {
  var L = deps.PDFLib, origem = await maisAbrirLib(deps, bytes), novo = await L.PDFDocument.create(), W = 595.28, H = 841.89, n = origem.getPageCount();
  for (var i = 0; i < n; i++) {
    var emb = await maisEmbutirPagina(novo, origem.getPage(i)), t = origem.getPage(i).getSize(), paisagem = t.width > t.height;
    var pw = paisagem ? H : W, ph = paisagem ? W : H, esc = Math.min(pw / t.width, ph / t.height);
    var pg = novo.addPage([pw, ph]);
    if (emb) pg.drawPage(emb, { x: (pw - t.width * esc) / 2, y: (ph - t.height * esc) / 2, width: t.width * esc, height: t.height * esc });
  }
  return { ok: true, texto: 'Ajustei ' + n + ' página(s) para A4 (sem esticar, centralizadas).', arquivos: [{ nome: maisNomeBase(nome) + '-a4.pdf', bytes: new Uint8Array(await novo.save()), tipo: 'application/pdf' }] };
}

export async function paginasPorFolha(deps, bytes, quantas, nome) {
  var q = Number(quantas); if ([2, 4, 6, 9].indexOf(q) === -1) return { ok: false, texto: 'Posso colocar 2, 4, 6 ou 9 páginas por folha.' };
  var L = deps.PDFLib, origem = await maisAbrirLib(deps, bytes), novo = await L.PDFDocument.create(), W = 841.89, H = 595.28;
  var grade = { 2: [2, 1], 4: [2, 2], 6: [3, 2], 9: [3, 3] }[q], cols = grade[0], lin = grade[1], n = origem.getPageCount();
  if (q === 4 || q === 9) { W = 595.28; H = 841.89; }
  var cw = (W - 20) / cols, ch = (H - 20) / lin, pg = null;
  for (var i = 0; i < n; i++) {
    if (i % q === 0) pg = novo.addPage([W, H]);
    var k = i % q, c = k % cols, r = Math.floor(k / cols), emb = await maisEmbutirPagina(novo, origem.getPage(i)), t = origem.getPage(i).getSize();
    var esc = Math.min((cw - 8) / t.width, (ch - 8) / t.height);
    if (emb) pg.drawPage(emb, { x: 10 + c * cw + (cw - t.width * esc) / 2, y: H - 10 - (r + 1) * ch + (ch - t.height * esc) / 2, width: t.width * esc, height: t.height * esc });
  }
  return { ok: true, texto: 'Montei ' + q + ' páginas por folha: ' + n + ' página(s) viraram ' + novo.getPageCount() + ' folha(s).', arquivos: [{ nome: maisNomeBase(nome) + '-' + q + 'por-folha.pdf', bytes: new Uint8Array(await novo.save()), tipo: 'application/pdf' }] };
}

// ------------------------------------------------------------------ texto → PDF
function maisQuebrar(texto, fonte, tam, larg) {
  var out = [];
  String(texto).replace(/\r/g, '').split('\n').forEach(function (par) {
    if (!par.trim()) { out.push(''); return; }
    var atual = '';
    par.split(/\s+/).forEach(function (pal) {
      var teste = atual ? atual + ' ' + pal : pal;
      if (fonte.widthOfTextAtSize(teste, tam) <= larg) atual = teste;
      else { if (atual) out.push(atual); atual = pal; }
    });
    out.push(atual);
  });
  return out;
}
export async function textoParaPdf(deps, texto, titulo) {
  var t = String(texto || '').trim();
  if (!t) return { ok: false, texto: 'Não há texto para virar PDF.' };
  var L = deps.PDFLib, doc = await L.PDFDocument.create(), f = await doc.embedFont(L.StandardFonts.Helvetica), tam = 11, M = 56, W = 595.28, H = 841.89;
  var pg = doc.addPage([W, H]), y = H - M;
  maisQuebrar(t.replace(/[^\x09\x0a\x20-\x7e\u00a0-\u00ff]/g, '?'), f, tam, W - M * 2).forEach(function (l) {
    if (y < M) { pg = doc.addPage([W, H]); y = H - M; }
    if (l) pg.drawText(l, { x: M, y: y, size: tam, font: f });
    y -= tam * 1.45;
  });
  return { ok: true, texto: 'Criei um PDF com o texto (' + doc.getPageCount() + ' página(s)). Símbolos fora do alfabeto latino viram "?".',
    arquivos: [{ nome: maisNomeBase(titulo || 'texto') + '.pdf', bytes: new Uint8Array(await doc.save()), tipo: 'application/pdf' }] };
}

// ------------------------------------------------------------------ comparar
export async function compararPdfs(deps, bytesA, bytesB) {
  var a = await lerPaginasComTexto(deps, bytesA), b = await lerPaginasComTexto(deps, bytesB), dif = [], n = Math.max(a.length, b.length);
  function norm(s) { return String(s || '').replace(/\s+/g, ' ').trim(); }
  for (var i = 0; i < n; i++) {
    var ta = a[i] ? norm(a[i].texto) : null, tb = b[i] ? norm(b[i].texto) : null;
    if (ta === null) dif.push('Página ' + (i + 1) + ': só existe no segundo arquivo.');
    else if (tb === null) dif.push('Página ' + (i + 1) + ': só existe no primeiro arquivo.');
    else if (ta !== tb) {
      var pa = ta.split(' '), pb = tb.split(' '), k = 0;
      while (k < pa.length && k < pb.length && pa[k] === pb[k]) k++;
      dif.push('Página ' + (i + 1) + ': o texto muda a partir da palavra ' + (k + 1) + ' ("' + (pa[k] || '(fim)') + '" × "' + (pb[k] || '(fim)') + '").');
    }
  }
  if (!dif.length) return { ok: true, texto: 'Os dois PDFs têm o mesmo texto em todas as ' + a.length + ' página(s). Imagens e layout não foram comparados.', iguais: true };
  return { ok: true, texto: 'Diferenças no texto (' + dif.length + ' página(s)):\n' + dif.slice(0, 30).join('\n') + (dif.length > 30 ? '\n…' : '') + '\nImagens e layout não foram comparados.', iguais: false, diferencas: dif };
}

// ------------------------------------------------------------------ links
export async function extrairLinks(deps, bytes) {
  var js = await maisAbrirJs(deps, bytes), lista = [];
  for (var i = 1; i <= js.numPages; i++) {
    var an = await (await js.getPage(i)).getAnnotations();
    an.forEach(function (a) { if (a.subtype === 'Link' && a.url) lista.push({ pagina: i, url: a.url }); });
  }
  if (!lista.length) return { ok: true, texto: 'Este PDF não tem links clicáveis.', links: [] };
  return { ok: true, texto: lista.length + ' link(s):\n' + lista.map(function (l) { return 'pág. ' + l.pagina + ': ' + l.url; }).join('\n'), links: lista };
}

// ------------------------------------------------------------------ tabela → CSV
function maisCsvCelula(s) { s = String(s).replace(/\s+/g, ' ').trim(); return /[";\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; }
export async function tabelaParaCsv(deps, bytes, nome) {
  var ps = await lerPaginasComTexto(deps, bytes), linhas = [];
  ps.forEach(function (p) {
    var ord = p.itens.slice().sort(function (u, v) { return Math.abs(u.y - v.y) > 2.5 ? v.y - u.y : u.x - v.x; }), atual = null;
    ord.forEach(function (it) {
      if (!atual || Math.abs(atual.y - it.y) > 2.5) { atual = { y: it.y, cel: [] }; linhas.push(atual); }
      var ult = atual.cel[atual.cel.length - 1];
      if (ult && it.x - (ult.x + ult.w) < it.h * 0.6) { ult.s += (it.x - (ult.x + ult.w) > 0.5 ? ' ' : '') + it.str; ult.w = it.x + it.w - ult.x; }
      else atual.cel.push({ s: it.str, x: it.x, w: it.w });
    });
  });
  var tab = linhas.filter(function (l) { return l.cel.length >= 2; });
  if (tab.length < 2) return { ok: false, texto: 'Não encontrei uma tabela com colunas neste PDF (ou ele é escaneado).' };
  var csv = tab.map(function (l) { return l.cel.map(function (c) { return maisCsvCelula(c.s); }).join(';'); }).join('\n');
  return { ok: true, texto: 'Montei um CSV com ' + tab.length + ' linha(s) (separador ponto e vírgula, abre no Excel). Confira as colunas: a detecção é por posição do texto.',
    arquivos: [{ nome: maisNomeBase(nome) + '-tabela.csv', bytes: new TextEncoder().encode('\ufeff' + csv), tipo: 'text/csv' }], conteudo: csv };
}

// ------------------------------------------------------------------ comprimir
export async function comprimirPdf(deps, bytes, opcoes, nome) {
  var o = opcoes || {}, orig = maisBytes(bytes).length, doc = await maisAbrirLib(deps, bytes), melhor;
  doc.setTitle(''); doc.setAuthor(''); doc.setSubject(''); doc.setKeywords([]); doc.setCreator('Paulus'); doc.setProducer('Paulus');
  melhor = new Uint8Array(await doc.save({ useObjectStreams: true }));
  var modo = 'estrutural';
  if (o.imagem) {
    if (typeof deps.renderizar !== 'function') return { ok: false, texto: 'Comprimir por imagem só funciona no navegador do app.' };
    var novo = await deps.PDFLib.PDFDocument.create(), n = doc.getPageCount();
    for (var i = 0; i < n; i++) {
      var t = doc.getPage(i).getSize(), ang = 0;
      try { ang = ((doc.getPage(i).getRotation().angle % 360) + 360) % 360; } catch (e) { ang = 0; }
      if (ang === 90 || ang === 270) t = { width: t.height, height: t.width };
      var img = await deps.renderizar(i, { escala: o.escala || 1.3, formato: 'jpeg', qualidade: o.qualidade || 0.6, tarjas: [] });
      var emb = await maisEmbutirImagem(novo, img), pg = novo.addPage([t.width, t.height]);
      pg.drawImage(emb, { x: 0, y: 0, width: t.width, height: t.height });
    }
    var viaImg = new Uint8Array(await novo.save({ useObjectStreams: true }));
    if (viaImg.length < melhor.length) { melhor = viaImg; modo = 'imagem'; }
  }
  if (melhor.length >= orig) return { ok: true, texto: 'Não consegui reduzir este arquivo (já está compacto)' + (o.imagem ? '.' : '. Diga "comprimir forte" para converter as páginas em imagem (perde o texto selecionável).'), arquivos: [] };
  var pct = Math.round((1 - melhor.length / orig) * 100);
  return { ok: true, texto: 'De ' + (orig / 1024).toFixed(0) + ' KB para ' + (melhor.length / 1024).toFixed(0) + ' KB (−' + pct + '%).' + (modo === 'imagem' ? ' As páginas viraram imagem: o texto não é mais selecionável.' : ' Limpei dados ocultos e reorganizei o arquivo; texto e imagens ficaram como eram.'),
    arquivos: [{ nome: maisNomeBase(nome) + '-menor.pdf', bytes: melhor, tipo: 'application/pdf' }], modo: modo };
}

// ------------------------------------------------------------------ PDF → imagens
export async function pdfParaImagens(deps, bytes, opcoes, nome) {
  var o = opcoes || {};
  if (typeof deps.renderizar !== 'function') return { ok: false, texto: 'Converter em imagem só funciona no navegador do app.' };
  var doc = await maisAbrirLib(deps, bytes), n = doc.getPageCount(), idx = o.indices && o.indices.length ? o.indices : null, arq = [], fmt = o.formato === 'png' ? 'png' : 'jpeg';
  if (!idx) { idx = []; for (var i = 0; i < n; i++) idx.push(i); }
  if (idx.length > 60) return { ok: false, texto: 'Máximo de 60 páginas por vez. Diga quais páginas converter.' };
  for (var k = 0; k < idx.length; k++) {
    var b = await deps.renderizar(idx[k], { escala: o.escala || 2, formato: fmt, qualidade: 0.9, tarjas: [] });
    arq.push({ nome: maisNomeBase(nome) + '-pag' + (idx[k] + 1) + (fmt === 'png' ? '.png' : '.jpg'), bytes: maisBytes(b), tipo: fmt === 'png' ? 'image/png' : 'image/jpeg' });
  }
  return { ok: true, texto: 'Converti ' + arq.length + ' página(s) em ' + (fmt === 'png' ? 'PNG' : 'JPG') + '.', arquivos: arq };
}

// ------------------------------------------------------------------ leitor de pedidos (português)
function maisNorm(s) {
  var t = String(s == null ? '' : s).toLowerCase();
  try { t = t.normalize('NFD').replace(/[\u0300-\u036f]/g, ''); } catch (e) { /* sem normalize */ }
  return t.replace(/\s+/g, ' ').trim();
}
export function lerPedidoPdfMais(texto, opcoes) {
  var o = opcoes || {}, bruto = String(texto == null ? '' : texto).replace(/\s+/g, ' ').trim().slice(0, 800);
  if (!bruto) return null;
  var n = maisNorm(bruto);
  if (/^(como|o que|oque|por que|porque|quando|onde|me explique|explique|ensine|existe|e possivel|tem como|qual a diferenca)\b/.test(n)) return null;
  if (!o.temArquivo && !/\bpdfs?\b/.test(n)) return null;
  var aspas = [], mm;
  var reA = /["\u201c\u201d]([^"\u201c\u201d]{1,120})["\u201c\u201d]/g;
  while ((mm = reA.exec(bruto))) aspas.push(mm[1].trim());
  function T(re) { return re.test(n); }
  if (T(/\b(tarj\w+|censur\w+|ocult\w+|cobr\w+|apag\w+)\b.*\b(cpf|cnpj|telefone|celular|e-?mail|nis|nit|data|nascimento|dados? pessoais|dados? sensiveis|sensivel)\b|\btarj\w+/)) {
    var pad = [];
    if (/\bcpf\b|dados? pessoais|dados? sensiveis|sensivel/.test(n)) pad.push('cpf');
    if (/\bcnpj\b/.test(n)) pad.push('cnpj');
    if (/telefone|celular|dados? pessoais|dados? sensiveis/.test(n)) pad.push('telefone');
    if (/e-?mail|dados? pessoais|dados? sensiveis/.test(n)) pad.push('email');
    if (/\bnis\b|\bnit\b|dados? pessoais|dados? sensiveis/.test(n)) pad.push('nis');
    if (/nascimento|\bdatas?\b/.test(n)) pad.push('nascimento');
    return { op: 'tarjar', padroes: pad.filter(function (x, i, a) { return a.indexOf(x) === i; }), termos: aspas };
  }
  if (T(/\b(destac\w+|realc\w+|marc\w+ (?:em )?amarelo|grifar|grife)\b/) && aspas.length) return { op: 'destacar', termos: aspas };
  if (T(/\b(busc\w+|procur\w+|ach\w+|encontr\w+|localiz\w+)\b/) && aspas.length) return { op: 'buscar', termo: aspas[0] };
  if (T(/\b(extra\w+|copi\w+|tir\w+|pegu\w+|exib\w+|mostr\w+|le(?:r|ia)?)\b.*\btexto\b|\btexto d[eo] pdf\b|\bpdf (?:em|para) (?:txt|texto)\b/)) return { op: 'texto' };
  if (T(/\blinks?\b.*\b(pdf|extra\w+|list\w+|mostr\w+)|\b(extra\w+|list\w+|mostr\w+)\b.*\blinks?\b/)) return { op: 'links' };
  if (T(/\btabelas?\b.*\b(csv|excel|planilha)|\b(csv|excel|planilha)\b.*\btabelas?\b|\bpdf (?:em|para) (?:csv|excel|planilha)\b/)) return { op: 'tabela' };
  if (T(/\b(inspecion\w+|analis\w+|informac\w+|propriedades|metadados|detalhes)\b.*\b(pdf|arquivo)\b|\bdados ocultos\b|\bquantas paginas\b/)) return { op: 'inspecionar' };
  if (T(/\bcompar\w+\b.*\b(pdfs?|arquivos?|versoes|documentos)\b|\bdiferenca\w* entre\b/)) return { op: 'comparar' };
  if (T(/\b(comprim\w+|reduz\w+|dimin\w+|encolh\w+)\b.*\b(pdf|arquivo|tamanho)\b|\b(pdf|arquivo)\b.*\b(menor|leve)\b/)) return { op: 'comprimir', imagem: /\b(forte|muito|maximo|imagem)\b/.test(n) };
  if (T(/\b(pdf|paginas?)\b.*\b(em|para|como|viram?)\b.*\b(imagens?|jpe?g|png|fotos?)\b|\b(converta|transforme|exporte)\b.*\b(imagens?|jpe?g|png)\b/)) return { op: 'imagens', formato: /\bpng\b/.test(n) ? 'png' : 'jpeg' };
  if (T(/\bpaginas? em branco\b|\bfolhas? em branco\b|\bpaginas? vazias?\b/)) return { op: 'brancas' };
  if (T(/\b(recort\w+|cort\w+|apar\w+|tire|tirar|remov\w+)\b.*\bmargens?\b/)) { var mg = /(\d+(?:[.,]\d+)?)\s*mm/.exec(n); return { op: 'recortar', mm: mg ? Number(mg[1].replace(',', '.')) : 10 }; }
  if (T(/\ba4\b/) && T(/\b(ajust\w+|convert\w+|padroniz\w+|deix\w+|coloc\w+|transform\w+)\b/)) return { op: 'a4' };
  var nf = /\b(2|4|6|9|duas|quatro|seis|nove)\s+paginas?\s+(?:por|em cada|numa|em uma)\s+(?:folha|pagina)/.exec(n);
  if (nf) return { op: 'porfolha', quantas: { duas: 2, quatro: 4, seis: 6, nove: 9 }[nf[1]] || Number(nf[1]) };
  return null;
}

export async function executarPdfMais(pedido, arquivos, deps) {
  var nome = arquivos && arquivos[0] ? arquivos[0].nome : 'documento';
  try {
    if (pedido.op === 'comparar') {
      if (!arquivos || arquivos.length < 2) return { ok: false, texto: 'Para comparar, anexe dois PDFs.' };
      return await compararPdfs(deps, arquivos[0].bytes, arquivos[1].bytes);
    }
    if (!arquivos || !arquivos.length) return { ok: false, texto: 'Anexe o PDF para eu trabalhar nele.' };
    var b = arquivos[0].bytes;
    switch (pedido.op) {
      case 'tarjar': return await tarjarPdf(deps, b, pedido, nome);
      case 'destacar': return await destacarPdf(deps, b, pedido.termos, nome);
      case 'buscar': return await buscarNoPdf(deps, b, pedido.termo);
      case 'texto': return await extrairTexto(deps, b, nome);
      case 'links': return await extrairLinks(deps, b);
      case 'tabela': return await tabelaParaCsv(deps, b, nome);
      case 'inspecionar': return await inspecionarPdf(deps, b);
      case 'comprimir': return await comprimirPdf(deps, b, { imagem: pedido.imagem }, nome);
      case 'imagens': return await pdfParaImagens(deps, b, { formato: pedido.formato }, nome);
      case 'brancas': return await removerPaginasEmBranco(deps, b, nome);
      case 'recortar': return await recortarMargens(deps, b, pedido.mm, nome);
      case 'a4': return await ajustarParaA4(deps, b, nome);
      case 'porfolha': return await paginasPorFolha(deps, b, pedido.quantas, nome);
    }
    return { ok: false, texto: 'Não entendi essa operação de PDF.' };
  } catch (e) {
    return { ok: false, texto: e && e.pdf ? e.message : 'Não consegui concluir a operação neste PDF.' };
  }
}