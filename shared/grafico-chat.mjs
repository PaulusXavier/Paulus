// Habilidades da Central de Gráficos (painel do cabeçalho) DIRETO NO CHAT, no aparelho: sem IA, sem rede, sem gravar nada, sem gastar cota.
// A tabela só é lida aqui; o desenho vem da cadeia única (shared/grafico-cadeia.mjs), a mesma do painel e do menu de gráficos.
//
//   graficoChatLer(texto, solto)            -> { opcoes, reset, ocultar, achou, limpo, resto } : a aparência pedida em português ("em tons quentes", "tema escuro", "barras deitadas",
//                                              "do maior para o menor", "mostre os valores", "sem legenda", "eixo de 0 a 100", "tamanho grande") e o texto sem essas palavras
//   graficoChatPreparar(pedido)             -> o pedido com a cláusula "com aparência (...)" no lugar das palavras (o motor só entende a cláusula); sem palavras de aparência, o mesmo texto
//   graficoChatMesclar(pedidoAnterior, r)   -> o pedido anterior com a aparência nova por cima ("agora em tons frios" refaz o último gráfico)
//   graficoChatResponder(texto, tabelaCsv, { desenhar, ultimoPedido }) -> resposta ou null:
//        panorama da tabela (um gráfico por coluna que serve, até 12), resumo das colunas ("quais colunas servem para gráfico?"), ajuste do último gráfico ("agora em tons frios")
//   graficoChatComando(texto)               -> { acao, ... } ou null: baixar PNG/SVG/CSV, copiar, ampliar, relatório em PDF (adicionar, gerar, ver, limpar), receitas (salvar, usar, listar, apagar)
//   graficoChatPerfil(tabelaCsv)            -> { cols:[{ nome, tipo, pessoa, n, distintos }], datas, n } ; graficoChatPanorama(perfil, max) -> [{ tipo, coluna, topo }]
//   graficoChatResumoTexto(perfil)          -> "24 linhas · 10 colunas (5 números, 1 data, 3 categorias) · 1 coluna fora (identifica pessoas)"
//
// O PERFIL e o PANORAMA repetem o do painel (console/ferramentas.js: gfPerfil e gfPanorama); o teste tests/grafico-chat.test.mjs confere que os dois dão o mesmo.
// Quem baixa, copia, amplia, monta o PDF e guarda as receitas é o console (console/ferramentas.js, window.PaulusFerramentas.graficoComando e graficoBarra).
import { aparenciaLer, aparenciaFrase, APR_PALETAS, APR_TEMAS } from './grafico-aparencia.mjs';

const GCH_AVISO = 'Gráfico feito neste aparelho: a tabela não foi enviada à IA nem à rede, não foi guardada no histórico e não gastou cota.';
const GCH_MAX_PANORAMA = 12;
const GCH_ORDENS = { valor: 'do maior para o menor', 'valor-asc': 'do menor para o maior', az: 'de A a Z', za: 'de Z a A', original: 'a da tabela' };

// ------------------------------------------------------------------ texto: normalização que mantém o MESMO tamanho (para recortar o original pelas posições achadas)
function gchNorm1(s) {
  const o = String(s == null ? '' : s).normalize('NFC');
  const n = o.split('').map((c) => { const d = c.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase(); return d.length === 1 ? d : (d[0] || ' '); }).join('');
  return { o, n };
}
const gchSem = (s) => gchNorm1(s).n.replace(/\s+/g, ' ').trim();

// ------------------------------------------------------------------ aparência em português
const GCH_NOMES_PALETA = {
  daltonismo: 'daltonic[oa]s?|daltonismo|okabe(?: ito)?',
  cinza: 'escala de cinza|tons? de cinza|cinzas?|preto e branco|monocromatic[oa]s?',
  pastel: 'pastel|pasteis',
  suave: 'suaves?', frio: 'frios?|frias?', quente: 'quentes?', executivo: 'executiv[oa]s?|corporativ[oa]s?', vibrante: 'vibrantes?', oceano: 'oceano|oceanicos?',
  floresta: 'floresta|verdes?', 'por-do-sol': 'por do sol|entardecer', divergente: 'divergentes?', padrao: 'padrao|originais?|normais?'
};
const GCH_FORTES = ['daltonismo', 'cinza', 'pastel'];   // valem com "em / para" sozinho; os demais pedem "paleta / cores / tons"
const GCH_TODOS = Object.keys(GCH_NOMES_PALETA).map((k) => GCH_NOMES_PALETA[k]).join('|');
const GCH_FORTES_RE = GCH_FORTES.map((k) => GCH_NOMES_PALETA[k]).join('|');
const GCH_SOLTOS_RE = Object.keys(GCH_NOMES_PALETA).filter((k) => k !== 'padrao').map((k) => GCH_NOMES_PALETA[k]).join('|');
function gchPaletaDe(palavra) {
  const p = String(palavra || '').trim();
  for (const k of Object.keys(GCH_NOMES_PALETA)) if (new RegExp('^(?:' + GCH_NOMES_PALETA[k] + ')$').test(p)) return k;
  return '';
}
const GCH_LIDER = '(?:\\b(?:em|com|na|no|nos|nas|para|usando)\\s+)?';
const gchNum = (s) => Number(String(s).replace(',', '.'));
const GCH_TAM = { compacto: 'compacto', pequeno: 'compacto', padrao: 'padrao', normal: 'padrao', grande: 'grande', enorme: 'enorme', gigante: 'enorme', 'bem grande': 'enorme', 'muito grande': 'enorme' };

function gchRegras(solto, lead, graf) {
  const R = [];
  const add = (re, fn, oc) => R.push({ re: new RegExp(re, 'g'), fn, oc: !!oc });
  add('\\b(?:volte|volta|voltar|restaure|restaura|restaurar|retorne|retornar)\\s+(?:ao|a|para o|para a|pro)\\s+(?:padrao|original|normal|visual padrao|visual original|aparencia padrao)\\b|\\b(?:aparencia|visual|cores|estilo)\\s+padrao\\b|\\bsem\\s+(?:nenhuma\\s+)?aparencia\\b|\\b(?:limpe|limpar|tire|tira|remova)\\s+(?:a\\s+)?aparencia\\b|\\bcomo\\s+era\\s+antes\\b', (g, o, x) => { x.reset = true; });
  add('\\bocult\\w+\\s+(?:os\\s+)?grupos?\\s+(?:com\\s+)?menos\\s+de\\s+(\\d{1,3})(?:\\s+casos?)?\\b', (g, o, x) => { x.ocultar = parseInt(g[1], 10); }, true);
  add(GCH_LIDER + '\\beixo(?:\\s+y|\\s+vertical)?\\s*(?:=|de|do|entre|indo de|variando de)?\\s*(-?\\d+(?:[.,]\\d+)?)\\s*(?:a|ate|e|ao)\\s*(-?\\d+(?:[.,]\\d+)?)\\b', (g, o) => {
    const lo = gchNum(g[1]), hi = gchNum(g[2]); if (!(lo < hi)) return false; o.ymin = lo; o.ymax = hi; });
  add(GCH_LIDER + '\\beixo(?:\\s+y)?\\s+(?:ate(?:\\s+o)?|maximo(?:\\s+de)?)\\s+(-?\\d+(?:[.,]\\d+)?)\\b', (g, o) => { o.ymax = gchNum(g[1]); });
  add(GCH_LIDER + '\\beixo(?:\\s+y)?\\s+(?:a partir de|comecando em|minimo(?:\\s+de)?)\\s+(-?\\d+(?:[.,]\\d+)?)\\b', (g, o) => { o.ymin = gchNum(g[1]); });
  add(GCH_LIDER + '\\b(?:tema|modo|fundo)\\s+(escuro|dark|noturno|claro|alto[ -]contraste)\\b', (g, o) => { o.tema = /alto/.test(g[1]) ? 'alto-contraste' : /claro/.test(g[1]) ? 'claro' : 'escuro'; });
  add(GCH_LIDER + '\\balto[ -]contraste\\b', (g, o) => { o.tema = 'alto-contraste'; });
  add(GCH_LIDER + '\\btamanho\\s+(compacto|pequeno|padrao|normal|bem grande|muito grande|grande|enorme|gigante)\\b', (g, o) => { o.tamanho = GCH_TAM[g[1]]; });
  add(GCH_LIDER + '\\b(?:paleta|cores?|tons?)\\s+(?:de\\s+|em\\s+|d[oa]s?\\s+)?(' + GCH_TODOS + ')\\b', (g, o) => { const k = gchPaletaDe(g[1]); if (!k) return false; o.paleta = k; });
  add('\\b(?:em|para|com|na|no|usando)\\s+(' + GCH_FORTES_RE + ')\\b', (g, o) => { const k = gchPaletaDe(g[1]); if (!k) return false; o.paleta = k; });
  const lo = '(?:\\b(?:ordenad[oa]s?|ordenando|em ordem|por ordem|na ordem)\\s+)?';
  add(lo + '\\b(?:de z a a|z ?- ?a|ordem alfabetica inversa|alfabetica inversa)\\b', (g, o) => { o.ordem = 'za'; });
  add(lo + '\\b(?:de a a z|a ?- ?z|ordem alfabetica|alfabeticamente|alfabetic[oa])\\b', (g, o) => { o.ordem = 'az'; });
  add(lo + '\\bdo maior (?:para|pro|ao|a) (?:o )?menor\\b|\\b(?:ordem )?decrescente\\b|\\bordenad[oa]s? por valor\\b', (g, o) => { o.ordem = 'valor'; });
  add(lo + '\\bdo menor (?:para|pro|ao|a) (?:o )?maior\\b|\\b(?:ordem )?crescente\\b', (g, o) => { o.ordem = 'valor-asc'; });
  add('\\b(?:na ordem (?:da|original da) (?:tabela|planilha)|ordem original|ordem da tabela|como na tabela)\\b', (g, o) => { o.ordem = 'original'; });
  add('\\bsem\\s+(?:os\\s+|as\\s+)?(?:valores|rotulos(?: de dados)?|numeros)\\b', (g, o) => { o.valores = false; });
  add('\\b(?:mostrando|mostre|mostrar|mostra|exibindo|exiba|exibir|exibe|com|colocando|coloque|coloca|ponha|inclua)\\s+(?:os\\s+|as\\s+)?(?:valores|rotulos(?: de dados)?)(?:\\s+(?:nas|nos|em cada|das|dos)\\s+(?:barras|colunas|fatias))?\\b', (g, o) => { o.valores = true; });
  add('\\b(?:sem|tire|tira|remova|remove|esconda|esconde|oculte|oculta|desligue)\\s+(?:a\\s+)?legenda\\b', (g, o) => { o.legenda = false; });
  add('(?:\\b(?:na|em|para|pra)\\s+)?\\b(?:horizontal|horizontais|deitad[oa]s?)\\b', (g, o) => { o.orientacao = 'horizontal'; });
  add('(?:\\b(?:na|em|para|pra)\\s+)?\\b(?:vertical|verticais|em pe|de pe)\\b', (g, o) => { o.orientacao = 'vertical'; });
  if ((solto && lead) || graf) {   // limite de categorias: "só os 5 maiores", "top 5", "os 3 menores", "mostre tudo"
    add('\\b(?:so |apenas |somente |mostre |mostrar |exiba |exibir |mostrando )*(?:os |as )?(\\d{1,2}) (maiores|menores|primeir[oa]s)(?: (?:categorias|grupos|valores|barras|itens|colunas))?\\b', (g, o) => {
      const q = parseInt(g[1], 10); if (!(q >= 1)) return false; o.maximo = q; o.ordem = g[2] === 'menores' ? 'valor-asc' : (g[2] === 'maiores' ? 'valor' : o.ordem); if (!o.ordem) delete o.ordem; });
    add('\\b(?:so |apenas |somente )(?:as |os )?(\\d{1,2}) (?:categorias|grupos|barras|itens|colunas)\\b', (g, o) => { const q = parseInt(g[1], 10); if (!(q >= 1)) return false; o.maximo = q; });
    add('\\b(?:mostre |mostrar |exiba |volte a mostrar )?(?:todas as categorias|todos os grupos|todas as barras|sem limite(?: de categorias)?|mostre tudo)\\b', (g, o) => { o.maximo = 0; });
  }
  if (solto && lead) add('\\btop ?(\\d{1,2})\\b', (g, o) => { const q = parseInt(g[1], 10); if (!(q >= 1)) return false; o.maximo = q; o.ordem = 'valor'; });
  if (solto && lead) {   // palavras soltas só valem depois de um verbo de ajuste ("agora", "deixe", "troque"...) ou da palavra "gráfico": "claro", "normal" e "grande" sozinhos são conversa
    add(GCH_LIDER + '\\b(' + GCH_SOLTOS_RE + ')\\b', (g, o) => { const k = gchPaletaDe(g[1]); if (!k) return false; o.paleta = k; });
    add('\\b(escuro|dark|noturno)\\b', (g, o) => { o.tema = 'escuro'; });
    add('\\b(?:bem grande|muito grande|enorme|gigante)\\b', (g, o) => { o.tamanho = 'enorme'; });
    add('\\b(?:maior|ampliad[oa]|ampli\\w+|aument\\w+|grande)\\b', (g, o) => { o.tamanho = 'grande'; });
    add('\\b(?:menor|reduzid[oa]|reduz\\w+|pequeno|compacto)\\b', (g, o) => { o.tamanho = 'compacto'; });
  }
  return R;
}
const GCH_LIDER_AJUSTE = /\b(?:agora|deixe|deixa|deixar|coloque|coloca|colocar|mude|muda|mudar|troque|troca|trocar|passe|passa|ponha|poe|use|usa|faca|faz|quero|refaca|refaz|pinte|pinta|grafico|graficos)\b/;
const GCH_FILL = new Set(('agora deixe deixa deixar coloque coloca colocar mude muda mudar troque troca trocar passe passa ponha poe use usa faca faz quero refaca refaz pinte pinta ' +
  'o a os as um uma grafico graficos em com de do da no na nos nas para pra por favor e ai tambem so mais anterior ultimo mesmo esse essa este esta isso ele ela tudo todos todas visual aparencia ' +
  'cores cor tons tom modo ficar fique fica que se pode poderia voce me ver').split(' '));

function gchJuntarCortes(n, cortes) {   // dois recortes separados só por "e", "com" ou vírgula viram um só (sobra menos conector solto)
  const l = cortes.slice().sort((a, b) => a[0] - b[0]), out = [];
  l.forEach((c) => {
    const u = out[out.length - 1];
    if (u && u[2] === c[2] && /^\s*(?:e|com|e com|,|;)?\s*$/.test(n.slice(u[1], c[0]))) u[1] = c[1]; else out.push(c.slice());
  });
  return out;
}
function gchPontas(t) {
  let s = String(t).replace(/\s+([,;.])/g, '$1').replace(/[,;]\s*(?=[,;]|$)/g, '').replace(/\s+/g, ' ').trim(), ant;
  do { ant = s; s = s.replace(/[\s,;.!?]+$/, '').replace(/\s+(?:com|em|e|na|no|nas|nos|para|de|do|da|usando|por|ordenad[oa]s?|mostrando|exibindo)$/i, ''); } while (s !== ant);
  return s;
}
function gchCortar(o, cortes, comOcultar) {
  let t = o;
  cortes.filter((c) => comOcultar || !c[2]).sort((a, b) => b[0] - a[0]).forEach((c) => { t = t.slice(0, c[0]) + ' ' + t.slice(c[1]); });
  return gchPontas(t);
}
function gchAnalisar(texto, solto) {
  const { o, n } = gchNorm1(texto);
  const graf = /\bgraficos?\b/.test(n);
  const lead = GCH_LIDER_AJUSTE.test(n), op = {}, x = { reset: false, ocultar: null }; let cortes = [];
  gchRegras(!!solto, lead, graf).forEach((R) => {
    R.re.lastIndex = 0; let g;
    while ((g = R.re.exec(n))) {
      if (g[0] === '') { R.re.lastIndex++; continue; }
      const a = g.index, b = a + g[0].length;
      if (cortes.some((c) => a < c[1] && b > c[0])) continue;
      if (R.fn(g, op, x) === false) continue;
      cortes.push([a, b, R.oc]);
    }
  });
  cortes = gchJuntarCortes(n, cortes);
  return { o, n, opcoes: op, reset: x.reset, ocultar: x.ocultar, cortes, achou: cortes.length > 0 };
}

export function graficoChatLer(texto, solto) {
  const a = gchAnalisar(texto, solto);
  const limpo = gchCortar(a.o, a.cortes, true);
  const r = { opcoes: a.opcoes, reset: a.reset, achou: a.achou, limpo, resto: gchSem(limpo).split(' ').filter((w) => w && !GCH_FILL.has(w)) };
  if (a.ocultar != null) r.ocultar = a.ocultar;
  return r;
}

export function graficoChatPreparar(pedido) {
  const t = String(pedido == null ? '' : pedido);
  if (aparenciaLer(t)) return t;   // já vem com a cláusula pronta (painel, receita, menu)
  const a = gchAnalisar(t, false);
  if (!a.cortes.some((c) => !c[2])) return t;
  return gchCortar(a.o, a.cortes, false) + aparenciaFrase(a.opcoes);
}

const GCH_RE_OCULTAR = /\s*ocultando grupos com menos de \d+ casos?/i;
const gchOcultarFrase = (k) => (k > 0 && k <= 999 ? ' ocultando grupos com menos de ' + k + ' casos' : '');
export function graficoChatMesclar(pedidoAnterior, r) {
  const ap = aparenciaLer(pedidoAnterior), antigo = ap ? ap.opcoes : {};
  let base = ap ? ap.pedido : String(pedidoAnterior || '').trim();
  r = r || {};
  if (r.ocultar != null) base = base.replace(GCH_RE_OCULTAR, '') + gchOcultarFrase(r.ocultar);
  const novo = r.reset ? {} : Object.assign({}, antigo, r.opcoes || {});
  if (novo.paleta === 'padrao') delete novo.paleta;
  if (novo.tema === 'claro') delete novo.tema;
  if (novo.tamanho === 'padrao') delete novo.tamanho;
  if (novo.maximo === 0) delete novo.maximo;
  if (r.reset) base = base.replace(GCH_RE_OCULTAR, '');
  return base + aparenciaFrase(novo);
}

function gchDescreverMudanca(r) {
  const o = (r && r.opcoes) || {}, p = [];
  if (r && r.reset) p.push('aparência padrão');
  if (o.paleta && APR_PALETAS[o.paleta]) p.push('paleta ' + APR_PALETAS[o.paleta].nome.toLowerCase());
  if (o.maximo > 0) p.push('só os ' + o.maximo + ' primeiros');
  if (o.maximo === 0) p.push('todas as categorias');
  if (o.orientacao) p.push('barras na ' + o.orientacao);
  if (o.ordem && GCH_ORDENS[o.ordem]) p.push('ordem ' + GCH_ORDENS[o.ordem]);
  if (o.valores === true) p.push('valores nas barras'); else if (o.valores === false) p.push('sem valores nas barras');
  if (o.legenda === false) p.push('sem legenda');
  if (Number.isFinite(o.ymin) || Number.isFinite(o.ymax)) p.push('eixo de ' + (Number.isFinite(o.ymin) ? o.ymin : 'automático') + ' a ' + (Number.isFinite(o.ymax) ? o.ymax : 'automático'));
  if (o.tamanho && o.tamanho !== 'padrao') p.push('tamanho ' + o.tamanho);
  if (o.tema && APR_TEMAS[o.tema]) p.push('tema ' + APR_TEMAS[o.tema].toLowerCase());
  if (r && r.ocultar != null) p.push('grupos com menos de ' + r.ocultar + ' casos ocultos');
  return p.join('; ');
}

// ------------------------------------------------------------------ perfil e panorama (iguais aos do painel)
const GCH_RE_PESSOA = /\b(nome|cpf|rg|nis|cnh|email|e mail|telefone|celular|fone|endereco|logradouro|rua|mae|pai|responsavel|titular|cartao)\b/;
function gchNumero(v) {
  let s = String(v).trim().replace(/^R\$\s*/i, '').replace(/\s/g, ''); if (!s) return null;
  if (/^-?\d{1,3}(\.\d{3})+(,\d+)?$/.test(s)) s = s.replace(/\./g, '').replace(',', '.'); else if (/^-?\d+,\d+$/.test(s)) s = s.replace(',', '.');
  return /^-?\d+(\.\d+)?$/.test(s) ? Number(s) : null;
}
function gchDelim(l) {
  let melhor = '\t', n = 0;
  [';', '\t', ',', '|'].forEach((d) => { const k = l.split(d).length; if (k > n) { n = k; melhor = d; } });
  return n > 1 ? melhor : '';
}
export function graficoChatPerfil(texto) {
  const linhas = String(texto || '').split(/\r?\n/).filter((x) => x.trim());
  if (linhas.length < 1) return { cols: [], datas: 0, n: 0 };
  const d = gchDelim(linhas[0]); if (!d) return { cols: [], datas: 0, n: 0 };
  const corta = (l) => l.split(d).map((s) => s.replace(/^"|"$/g, '').trim());
  const cab = corta(linhas[0]), corpo = linhas.slice(1, 1501).map(corta);
  const cols = cab.map((nome, i) => {
    const vals = corpo.map((r) => (r[i] == null ? '' : r[i])).filter((v) => v !== '');
    const nd = vals.filter((v) => /^\d{1,2}[/.-]\d{1,2}[/.-]\d{2,4}$/.test(v) || /^\d{4}-\d{2}-\d{2}/.test(v)).length;
    const nums = vals.map(gchNumero).filter((x) => x != null);
    const tipo = !vals.length ? 'cat' : nd >= vals.length * 0.8 ? 'data' : nums.length >= vals.length * 0.8 ? 'num' : 'cat';
    const c = { nome, tipo, pessoa: GCH_RE_PESSOA.test(gchSem(nome)), n: vals.length, distintos: new Set(vals).size };
    if (tipo === 'num' && nums.length) { c.min = Math.min.apply(null, nums); c.max = Math.max.apply(null, nums); }
    return c;
  }).filter((c) => c.nome);
  return { cols, datas: cols.filter((c) => c.tipo === 'data').length, n: corpo.length };
}
export function graficoChatPanorama(perfil, max) {
  const cols = perfil && perfil.cols ? perfil.cols.filter((c) => !c.pessoa && c.n > 0) : [], out = [], lim = max > 0 ? max : GCH_MAX_PANORAMA;
  cols.forEach((c) => { if (c.tipo === 'cat' && c.distintos >= 2 && c.distintos <= 25) out.push({ tipo: 'barras', coluna: c.nome, topo: c.distintos > 10 }); });
  cols.forEach((c) => { if (c.tipo === 'num' && c.distintos >= 2) out.push({ tipo: c.distintos <= 7 ? 'barras' : 'histograma', coluna: c.nome, topo: false }); });
  if (perfil && perfil.datas >= 1) out.push({ tipo: 'linhas', coluna: '', topo: false });
  return out.slice(0, lim);
}
function gchPedidoPanorama(it) {
  if (it.tipo === 'histograma') return 'histograma de ' + it.coluna;
  if (it.tipo === 'linhas') return 'gráfico de linhas de contagem por mês';
  return 'gráfico de barras de ' + it.coluna + (it.topo ? ' top 10' : '');
}
export function graficoChatResumoTexto(perfil) {
  if (!perfil || !perfil.cols || !perfil.cols.length) return '';
  const cs = perfil.cols, ok = (t) => cs.filter((c) => !c.pessoa && c.tipo === t).length;
  const num = ok('num'), dat = ok('data'), cat = ok('cat'), pes = cs.filter((c) => c.pessoa).length;
  const linhas = perfil.n >= 1500 ? 'mais de 1.500 linhas' : perfil.n + (perfil.n === 1 ? ' linha' : ' linhas');
  const partes = [];
  if (num) partes.push(num + (num === 1 ? ' número' : ' números'));
  if (dat) partes.push(dat + (dat === 1 ? ' data' : ' datas'));
  if (cat) partes.push(cat + (cat === 1 ? ' categoria' : ' categorias'));
  return linhas + ' · ' + cs.length + (cs.length === 1 ? ' coluna' : ' colunas') + (partes.length ? ' (' + partes.join(', ') + ')' : '') + (pes ? ' · ' + pes + (pes === 1 ? ' coluna fora (identifica pessoas)' : ' colunas fora (identificam pessoas)') : '');
}
function gchDescreverColuna(c) {
  if (c.pessoa) return c.nome + ': identifica pessoas, fica de fora dos gráficos';
  if (c.tipo === 'num') return c.nome + ': número' + (c.min != null ? ' (de ' + c.min + ' a ' + c.max + ')' : '');
  if (c.tipo === 'data') return c.nome + ': data';
  return c.nome + ': categoria (' + c.distintos + ' valor' + (c.distintos === 1 ? '' : 'es') + ' diferente' + (c.distintos === 1 ? '' : 's') + ')';
}

// ------------------------------------------------------------------ respostas
const gchBase = (extra) => Object.assign({ tipo: 'grafico', analise: 'grafico', sensivel: true, fontes: [], pergunta: '', docs: [], avisos: [GCH_AVISO] }, extra || {});
const GCH_RE_PANORAMA = /\bpanorama\b|\bgraficos? (?:de )?(?:cada|todas as|todos os) colunas?\b|\bum grafico (?:para |de )?cada coluna\b/;
const GCH_RE_RESUMO = /\b(?:resum\w+|descrev\w+|perfil)\s+(?:d[aoe]s?\s+|[ao]s?\s+|essa\s+|esta\s+|minha\s+|nossa\s+)?(?:tabela|planilha|dados|base)\b|\bquais?\s+colunas?\s+(?:servem|dao|podem|posso|prestam|tem|existem)\b|\bque\s+colunas?\s+(?:servem|tem|existem|posso)\b|\bcolunas?\s+(?:que\s+)?servem\s+para\s+graficos?\b|\bo que (?:tem|ha) na (?:tabela|planilha)\b/;

function gchPanoramaResposta(tabelaCsv, desenhar, ctx) {
  const perfil = graficoChatPerfil(tabelaCsv), itens = graficoChatPanorama(perfil, GCH_MAX_PANORAMA);
  const fora = perfil.cols.filter((c) => c.pessoa).map((c) => c.nome);
  if (!itens.length) return gchBase({ texto: 'Não achei coluna que sirva para um gráfico automático (categorias com 2 a 25 valores, números ou data).' + (fora.length ? ' Ficaram de fora as colunas que identificam pessoas: ' + fora.join(', ') + '.' : '') });
  const frase = aparenciaFrase(ctx.opcoes), cauda = (ctx.filtro ? ' onde ' + ctx.filtro : '') + gchOcultarFrase(ctx.ocultar);
  const galeria = [], falhas = [], iguais = [];
  itens.forEach((it) => {
    const p = gchPedidoPanorama(it) + (it.tipo === 'linhas' ? '' : cauda) + frase;
    let r = null; try { r = desenhar(p); } catch (e) { r = null; }
    if (r && r.svg && galeria.some((g) => g.svg === r.svg)) { iguais.push(it.coluna || 'datas'); return; }   // o motor às vezes lê "ID" como "Idade": o mesmo desenho duas vezes não entra
    if (r && r.svg) galeria.push({ pedido: p, titulo: (r.grafico && r.grafico.titulo) || it.coluna || 'Gráfico', svg: r.svg, csv: r.csv || '', texto: String(r.texto || ''), grafico: r.grafico || null });
    else falhas.push(it.coluna || 'datas');
  });
  const pedidoGrafico = 'panorama da tabela' + cauda + frase;
  if (!galeria.length) return gchBase({ texto: 'Não consegui desenhar o panorama com estes ajustes.' + (ctx.ocultar ? ' Alguns tipos de gráfico ainda não aplicam a proteção de grupos pequenos.' : ''), pedidoGrafico });
  let t = 'Panorama da tabela: ' + galeria.length + (galeria.length === 1 ? ' gráfico' : ' gráficos') + ', um para cada coluna que serve (categorias com 2 a 25 valores, números e data).';
  if (frase) t += ' Aparência: ' + gchDescreverMudanca({ opcoes: ctx.opcoes }) + '.';
  if (ctx.filtro) t += ' Filtro: ' + ctx.filtro + '.';
  if (fora.length) t += ' Ficaram de fora as colunas que identificam pessoas: ' + fora.join(', ') + '.';
  if (falhas.length) t += ' Não consegui desenhar: ' + falhas.join(', ') + '.';
  if (iguais.length) t += ' Pulei o que saiu igual a outro gráfico: ' + iguais.join(', ') + '.';
  t += '\n\nPara levar ao relatório em PDF use o botão abaixo ou escreva “gerar relatório em pdf”. Para mudar o visual de todos: “agora em tons frios”.';
  return gchBase({ texto: t, galeria, panorama: true, pedidoGrafico });
}

export function graficoChatResponder(texto, tabelaCsv, opcoes) {
  const o = opcoes || {}, t = String(texto == null ? '' : texto).replace(/\s+/g, ' ').trim();
  if (!t || !tabelaCsv || typeof o.desenhar !== 'function') return null;
  const n = gchSem(t);
  if (GCH_RE_RESUMO.test(n) && !/\bgrafico (?:de|do|da)\b/.test(n)) {
    const perfil = graficoChatPerfil(tabelaCsv); if (!perfil.cols.length) return null;
    const linhas = perfil.cols.map((c) => '- ' + gchDescreverColuna(c));
    return gchBase({ texto: '**Resumo da tabela para gráficos**\n' + graficoChatResumoTexto(perfil) + '\n\n' + linhas.join('\n') + '\n\nDá para pedir um gráfico de cada coluna de uma vez (“panorama da tabela”) ou ver os gráficos possíveis (“que gráficos dá para fazer?”).' });
  }
  if (GCH_RE_PANORAMA.test(n)) {
    const apc = aparenciaLer(t), a = gchAnalisar(apc ? apc.pedido : t, false), op = Object.assign({}, apc ? apc.opcoes : {}, a.opcoes);
    const mf = /\bonde\s+(.+)$/i.exec(gchCortar(a.o, a.cortes, false));
    return gchPanoramaResposta(tabelaCsv, o.desenhar, { opcoes: op, ocultar: a.ocultar, filtro: mf ? gchPontas(mf[1].replace(GCH_RE_OCULTAR, '')) : '' });
  }
  const ult = typeof o.ultimoPedido === 'string' ? o.ultimoPedido : '';
  if (!ult) return null;
  const a = gchAnalisar(t, true);
  if (!a.achou) return null;
  const limpo = gchCortar(a.o, a.cortes, true), resto = gchSem(limpo).split(' ').filter((w) => w && !GCH_FILL.has(w));
  if (resto.length) return null;   // tem mais coisa na frase: é conversa ou pedido novo, segue o fluxo
  const r = { opcoes: a.opcoes, reset: a.reset, ocultar: a.ocultar };
  if (Object.keys(r.opcoes).every((k) => k === 'tema' || k === 'tamanho') && !r.reset && r.ocultar == null && !/\bgrafico\b/.test(n)) return null;   // "tema escuro" e "tamanho grande" sozinhos são do aplicativo
  const mud = gchDescreverMudanca(r);
  if (/^panorama da tabela/.test(ult)) {
    const ap = aparenciaLer(ult), resto0 = ap ? ap.pedido : ult;
    const mf = /\bonde\s+(.+?)(?:\s+ocultando grupos.*)?$/i.exec(resto0), mo = /ocultando grupos com menos de (\d+) casos?/i.exec(resto0);
    const velho = ap ? ap.opcoes : {}, novo = r.reset ? {} : Object.assign({}, velho, r.opcoes);
    if (novo.paleta === 'padrao') delete novo.paleta; if (novo.tema === 'claro') delete novo.tema; if (novo.tamanho === 'padrao') delete novo.tamanho; if (novo.maximo === 0) delete novo.maximo;
    const oc = r.reset ? null : (r.ocultar != null ? r.ocultar : (mo ? parseInt(mo[1], 10) : null));
    const quem = gchPanoramaResposta(tabelaCsv, o.desenhar, { opcoes: novo, ocultar: oc, filtro: mf ? mf[1].trim() : '' });
    if (quem.galeria) quem.texto = 'Refiz o gráfico anterior' + (mud ? ' (' + mud + ')' : '') + '.\n\n' + quem.texto;
    return quem;
  }
  const novoPedido = graficoChatMesclar(ult, r);
  let g = null; try { g = o.desenhar(novoPedido); } catch (e) { g = null; }
  if (!g || !g.svg) return null;
  g.texto = 'Refiz o gráfico anterior' + (mud ? ' (' + mud + ')' : '') + '.\n\n' + String(g.texto || '');
  g.pedidoGrafico = novoPedido;
  return g;
}

// ------------------------------------------------------------------ comandos escritos
function gchNome(o, n, re) {   // pega o trecho do original que casou com o grupo 1 de `re` sobre o texto normalizado (mesmo tamanho)
  const m = re.exec(n); if (!m) return '';
  const ini = m.index + m[0].lastIndexOf(m[1]);
  return o.slice(ini, ini + m[1].length).replace(/^["“'‘]+|["”'’.!?]+$/g, '').trim().slice(0, 60);
}
export function graficoChatComando(texto) {
  const { o, n } = gchNorm1(String(texto == null ? '' : texto).replace(/\s+/g, ' ').trim());
  if (!n) return null;
  let nome;
  nome = gchNome(o, n, /^(?:salvar|salve|guardar|guarde|gravar|grave)\s+(?:esta\s+|essa\s+|a\s+)?receita(?:\s+(?:como|com o nome|chamada|de nome))?\s+(.{1,80})$/);
  if (nome) return { acao: 'receita-salvar', nome };
  nome = gchNome(o, n, /^(?:usar|use|aplicar|aplique|abrir|abra|rodar|rode|carregar|carregue|executar|execute)\s+(?:a\s+)?receita\s+(.{1,80})$/);
  if (nome) return { acao: 'receita-usar', nome };
  nome = gchNome(o, n, /^(?:apagar|apague|excluir|exclua|remover|remova|deletar|delete)\s+(?:a\s+)?receita\s+(.{1,80})$/);
  if (nome) return { acao: 'receita-apagar', nome };
  if (/^(?:minhas receitas|receitas salvas|(?:ver|mostrar|mostre|listar|liste|quais sao)\s+(?:as\s+|minhas\s+)?receitas(?:\s+salvas)?)$/.test(n)) return { acao: 'receita-listar' };
  if (/^(?:limpar|limpe|esvaziar|esvazie|zerar|zere|apagar|apague)\s+(?:o\s+)?relatorio(?:\s+de graficos)?$/.test(n)) return { acao: 'relatorio-limpar' };
  if (/^(?:ver|mostrar|mostre|abrir|abra|listar|liste)\s+(?:o\s+)?relatorio(?:\s+de graficos)?$/.test(n)) return { acao: 'relatorio-ver' };
  if (/\b(?:adicion\w+|acrescent\w+|inclu\w+|coloc\w+|ponha|poe|bote|junt\w+|leve|levar|manda\w*)\b.*\b(?:ao|no|para o|pro)\s+relatorio\b/.test(n)) return { acao: 'relatorio-add', todos: /\btod[oa]s\b/.test(n) };
  if (/\b(?:ger\w+|mont\w+|cri\w+|faz\w*|faca|baix\w+|export\w+|quero)\b.*\brelatorio\b/.test(n) && /\b(?:pdf|graficos)\b/.test(n)) {
    const mq = /t[ií]tulo\s+(?:de\s+)?["“']([^"”']{2,80})["”']/i.exec(o) || /(?:chamad[oa]|com o nome|de nome)\s+["“']([^"”']{2,80})["”']/i.exec(o);
    let titulo = mq ? mq[1].trim() : '';
    if (!titulo) {
      const mu = /(?:titulo|chamad[oa]|com o nome|de nome)\s+(?:de\s+)?(.{2,80}?)(?:\s+(?:um grafico por pagina|1 grafico por pagina|sem (?:as )?notas)|[.!?]?\s*$)/i.exec(n);
      if (mu) { const ini = mu.index + mu[0].indexOf(mu[1]); titulo = o.slice(ini, ini + mu[1].length).trim(); }
    }
    return { acao: 'relatorio-gerar', titulo, umPorPagina: /\b(?:um|1)\s+grafico\s+por\s+pagina\b/.test(n), notas: !/\bsem\s+(?:as\s+)?notas\b/.test(n) };
  }
  if (/\b(?:baix\w+|salv\w+|export\w+|quero|ger\w+)\b.*\bpng\b/.test(n)) return { acao: /alta resolucao|impressao|4x|maxima|melhor qualidade/.test(n) ? 'png4' : 'png' };
  if (/\b(?:baix\w+|salv\w+|export\w+|quero|ger\w+)\b.*\bsvg\b/.test(n)) return { acao: 'svg' };
  if (/\b(?:baix\w+|salv\w+|export\w+|quero|ger\w+)\b.*\bcsv\b/.test(n) && /\bgrafico\b/.test(n)) return { acao: 'csv' };
  if (/^(?:copiar|copie|copia)\s+(?:o\s+|esse\s+|este\s+)?(?:grafico|imagem)(?:\s+para\s+(?:a\s+)?area de transferencia)?$/.test(n)) return { acao: 'copiar' };
  if (/\b(?:ampli\w+|tela cheia)\b.*\bgrafico\b|\bgrafico\b.*\btela cheia\b/.test(n)) return { acao: 'ampliar' };
  return null;
}
