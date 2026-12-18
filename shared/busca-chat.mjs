// Busca por PESSOA, CURSO e dado do cadastro direto no CHAT, para a planilha anexada (cadastro do CAS: responsáveis, dependentes, oficinas).
// Roda inteiramente no aparelho: sem IA, sem rede, sem gravar nada. Usa o mesmo índice da aba "Buscar" da Central de Gráficos
// (shared/consulta-cadastro.mjs); aqui só se lê o que o chat recebeu, se reconhece o pedido e se escreve a resposta em texto.
//
//   buscaChatResponder(texto, documento)   -> resposta do chat ({ tipo:'consulta', sensivel:true, ... }) ou null (não é busca por pessoa; segue o fluxo)
//   buscaChatPedido(texto)                 -> o comando de busca contido no texto ("ficha de maria" -> "maria") ou null
//   buscaChatFontes(documento)             -> [{ nome, abas:[{ nome, linhas }] }] a partir das abas do documento lido
//
// O documento vem de console/docs.js: { nome, texto, folhas:[{ nome, texto(TSV) }], arquivos:[{ nome, texto, folhas }] }.
// Sem abas (CSV simples, um único bloco), devolve null e quem responde é a consulta de tabela (shared/consulta-tabela.mjs).
// A resposta é sempre sensível: não entra no histórico nem na memória. Testes: `node --test tests/busca-chat.test.mjs`.
import { psiDividirLinha } from './psicometria.mjs';
import { ccIndexar, ccBuscarPessoas, ccBuscarCampo, ccComando, ccFicha, ccFichaTexto, ccCurso, ccNorm } from './consulta-cadastro.mjs';

const BC_MAX_LISTA = 15;
const BC_AVISO = 'Resposta feita neste aparelho, direto da planilha anexada: não foi enviada à IA nem à rede, não foi guardada no histórico e não gastou cota.';
const BC_DICA = 'Para baixar em PDF, .xlsx ou .csv, abra Gráficos → Buscar pessoa ou curso (ou diga só "buscar no cadastro").';

const bcFmt = (n) => Number(n).toLocaleString('pt-BR');
const bcResp = (texto, extra) => Object.assign({ tipo: 'consulta', busca: true, texto, sensivel: true, fontes: [], avisos: [BC_AVISO], pergunta: '', docs: [] }, extra || {});

// ------------------------------------------------------------------ leitura das abas (TSV do console/docs.js -> linhas)
// A célula volta a ser número quando parece número (data em série do Excel, NIS sem zero à esquerda...), como o leitor de planilha entrega.
function bcCelula(v) {
  if (/^-?[1-9]\d{0,13}(\.\d+)?$/.test(v) || v === '0') { const n = Number(v); if (Number.isFinite(n)) return n; }
  return v;
}
function bcLinhas(texto) {
  return String(texto || '').split(/\r?\n/).map((l) => (l.trim() === '' ? [] : psiDividirLinha(l, '\t').map(bcCelula)));
}
export function buscaChatFontes(documento) {
  if (!documento || typeof documento !== 'object') return [];
  const arqs = Array.isArray(documento.arquivos) && documento.arquivos.length ? documento.arquivos : [documento];
  const fontes = [];
  arqs.forEach((a) => {
    if (!a || !Array.isArray(a.folhas) || !a.folhas.length) return;
    const abas = a.folhas.filter((f) => f && typeof f.texto === 'string' && f.texto.trim()).map((f) => ({ nome: f.nome || 'Aba', linhas: bcLinhas(f.texto) }));
    if (abas.length) fontes.push({ nome: a.nome || documento.nome || 'planilha', abas });
  });
  return fontes;
}

// O índice de 1.700 pessoas leva um instante: guarda o último (uma planilha por vez em uso).
let bcMemo = null;
function bcChave(doc) {
  const arqs = Array.isArray(doc.arquivos) && doc.arquivos.length ? doc.arquivos : [doc];
  return arqs.map((a) => (a.nome || '') + ':' + String((a.folhas || []).length) + ':' + String((a.folhas || []).reduce((s, f) => s + String(f.texto || '').length, 0))).join('|');
}
function bcIndice(doc) {
  const k = bcChave(doc);
  if (bcMemo && bcMemo.k === k) return bcMemo.ind;
  let ind = null;
  try { const fontes = buscaChatFontes(doc); ind = fontes.length ? ccIndexar(fontes) : null; } catch (e) { ind = null; }
  if (ind && !ind.pessoas.size) ind = null;
  bcMemo = { k, ind };
  return ind;
}

// ------------------------------------------------------------------ reconhecimento do pedido
const BC_FILLER = '(?:(?:por favor|paulus|pode|poderia|consegue|quero|preciso|gostaria de|me)[,\\s]+)*';
const BC_VERBO = '(?:buscar|busque|procurar|procure|pesquisar|pesquise|achar|ache|encontrar|encontre|localizar|localize|consultar|consulte|ver|veja|mostrar|mostre|abrir|abra|listar|liste)';
const BC_ONDE = '(?:(?:n[oa]s?|d[oa]s?)\\s+(?:cadastros?|planilhas?|tabelas?|bases?|listas?|arquivos?)\\s*(?:de|do|da|:)?\\s*)?';

// Campos que se pergunta de uma pessoa ("telefone da Ana", "qual o bairro do Caio"): rótulo no texto -> classe
const BC_CAMPOS = [
  ['contato', /\b(?:telefones?|contatos?|celular(?:es)?|whatsapp|zap)\b/],
  ['doc', /\b(?:cpf|nis|rg|rnm|documentos?|identidade)\b/],
  ['idade', /\b(?:idade|quantos anos|anos)\b/],
  ['nascimento', /\b(?:nascimento|nasceu|aniversario|data de nascimento)\b/],
  ['bairro', /\bbairro\b/],
  ['escola', /\b(?:escola|colegio)\b/],
  ['renda', /\b(?:renda|salario)\b/],
  ['responsavel', /\b(?:respons[aá]vel|mae|pai)\b/],
  ['endereco', /\b(?:endereco|rua|mora|moradia)\b/],
  ['cursos', /\b(?:cursos?|oficinas?|atividades?|participa)\b/],
  ['sexo', /\b(?:sexo|genero)\b/],
  ['escolaridade', /\bescolaridade\b/],
  ['nacionalidade', /\bnacionalidade\b/],
  ['familia', /\b(?:familia|dependentes?|filhos?|irmaos?)\b/]
];
const BC_PALAVRAS_PERGUNTA = new Set(['qual', 'quais', 'quem', 'que', 'como', 'onde', 'e', 'eh', 'era', 'sao', 'o', 'a', 'os', 'as', 'um', 'uma', 'de', 'da', 'do', 'das', 'dos', 'numero', 'num', 'dado', 'dados', 'informacao', 'informacoes', 'ficha', 'cadastro', 'da', 'me', 'diga', 'passe', 'informe', 'mostre', 'por', 'favor', 'paulus', 'tem', 'moram', 'mora', 'fica', 'estuda', 'estudam', 'na', 'no', 'em', 'planilha', 'tabela', 'base', 'completo', 'completa', 'inteira', 'inteiro', 'todos', 'todas']);

// Tira o enfeite do começo e devolve o texto em torno do nome. null quando não parece pedido sobre pessoa/curso.
export function buscaChatPedido(texto) {
  const s = String(texto == null ? '' : texto).replace(/\s+/g, ' ').trim();
  if (!s || s.length > 160) return null;
  let m;
  // "buscar no cadastro maria", "procure ficha de maria", "ver dados da maria"
  const re = new RegExp('^' + BC_FILLER + BC_VERBO + '\\s+' + BC_ONDE + '(?:(?:a |o |as |os )?(?:ficha|dados|cadastro|registro|informa[cç][oõ]es)\\s+)?(?:(?:de|do|da|dos|das)\\s+)?(.+)$', 'i');
  if ((m = re.exec(s))) { const r = m[1].trim(); return r || null; }
  // "ficha de maria", "dados da maria", "quem é maria", "cadastro de maria"
  if ((m = new RegExp('^' + BC_FILLER + '(?:a |o )?(?:ficha|dados|cadastro|registro|quem (?:[eé]|foi))\\s*(?:(?:de|do|da|dos|das|:)\\s*)?(.+)$', 'i').exec(s))) return m[1].trim() || null;
  // comandos curtos do próprio cadastro: cpf/nis/rg + número, curso/oficina X, cursos
  if (/^(?:cpf|nis|rg|rnm|doc(?:umento)?)\s*:?\s*\S+/i.test(s)) return s;
  if (/^(?:(?:todos os |listar |ver |mostrar )?(?:cursos|oficinas|turmas)|(?:curso|oficina|turma|atividade)s?\s*(?:de|da|do|:)?\s*\S.*)$/i.test(s)) return s;
  return null;
}

// ------------------------------------------------------------------ respostas
function bcLinhaPessoa(p) {
  const papeis = (p.papeis || []).join(', '), cursos = p.cursos && p.cursos.length ? ' · ' + p.cursos.slice(0, 3).join(', ') + (p.cursos.length > 3 ? '…' : '') : '';
  return '- ' + p.nome + (papeis ? ' (' + papeis + ')' : '') + cursos + (p.valor ? ' — ' + p.valor : '');
}
function bcSugestoes(pessoas) { return pessoas.slice(0, 4).map((p) => 'ficha de ' + p.nome); }

function bcFichaResposta(ind, chave) {
  const f = ccFicha(ind, chave); if (!f) return null;
  const linhas = ccFichaTexto(f).split('\n');
  const maxCampos = 26, cab = linhas[0], resto = linhas.slice(1);
  const cartao = resto.filter((l) => !/^(Família|Cursos): /.test(l)), outros = resto.filter((l) => /^(Família|Cursos): /.test(l));
  const mostra = cartao.slice(0, maxCampos);
  const texto = [cab].concat(mostra.map((l) => '- ' + l)).concat(cartao.length > maxCampos ? ['… e mais ' + (cartao.length - maxCampos) + ' campo(s) na ficha completa.'] : []).concat(outros.map((l) => '- ' + l)).join('\n')
    + (f.registros.length + f.vinculados.length > 1 ? '\n\nEsta pessoa aparece em ' + (f.registros.length + f.vinculados.length) + ' registro(s) da planilha (inclusive os da família). ' : '\n\n') + BC_DICA;
  return bcResp(texto, { pessoa: f.nome, sugestoes: [] });
}

// Pergunta de um dado só: "telefone da Ana", "qual o bairro do Caio". Devolve linhas "rótulo: valor" ou null se o campo não foi pedido.
function bcCampoPedido(n) {
  const achados = BC_CAMPOS.filter(([, re]) => re.test(n)).map(([c]) => c);
  return achados;
}
function bcRotuloEhClasse(rot, classe) {
  const n = ccNorm(rot);
  switch (classe) {
    case 'contato': return /\b(contato|telefone|celular|whatsapp)\b/.test(n);
    case 'doc': return /\b(cpf|nis|rg|rnm|num documento|numero documento|documento)\b/.test(n) && !/\b(tipo|orgao|termo|autorizacao|direito|imagem)\b/.test(n);
    case 'idade': return /^idade\b/.test(n);
    case 'nascimento': return /(dt nasc|data nasc|nascimento)/.test(n);
    case 'bairro': return /^bairro\b/.test(n);
    case 'escola': return /\bescola\b/.test(n);
    case 'renda': return /\brenda\b/.test(n);
    case 'endereco': return /\b(endereco|condominio|moradia)\b/.test(n);
    case 'sexo': return /^(genero|sexo)\b/.test(n);
    case 'escolaridade': return /^escolaridade\b/.test(n);
    case 'nacionalidade': return /^nacionalidade\b/.test(n);
    default: return false;
  }
}
function bcDadoResposta(ind, chave, classes) {
  const f = ccFicha(ind, chave); if (!f) return null;
  const linhas = [], visto = new Set();
  const poe = (rot, v, quem) => { const k = ccNorm(rot) + '|' + ccNorm(v); if (!String(v).trim() || visto.has(k)) return; visto.add(k); linhas.push('- ' + rot + ': ' + v + (quem ? ' (' + quem + ')' : '')); };
  classes.forEach((cl) => {
    if (cl === 'cursos') { if (f.cursos.length) f.cursos.forEach((c) => poe('Curso', c.curso + ' — ' + c.situacao + (c.horario ? ' · ' + c.horario : ''), c.quem !== f.nome ? c.quem : '')); else linhas.push('- Cursos: nenhum curso marcado como cursando ou concluído.'); return; }
    if (cl === 'familia') { f.familia.forEach((x) => poe(x.relacao, x.nome)); return; }
    if (cl === 'responsavel') { const r = f.familia.filter((x) => x.relacao === 'Responsável'); if (r.length) r.forEach((x) => poe('Responsável', x.nome)); else if (f.perfil.responsavel) poe('Responsável', f.perfil.responsavel); return; }
    if (cl === 'doc') { f.docs.forEach((d) => poe('Documento (CPF/RG/NIS)', /^\d{11}$/.test(d) ? d.replace(/(\d{3})(\d{3})(\d{3})(\d{2})/, '$1.$2.$3-$4') : d)); }
    const before = linhas.length;
    f.cartao.forEach(([rot, v]) => { if (cl !== 'doc' && bcRotuloEhClasse(rot, cl)) poe(rot, v); else if (cl === 'doc' && bcRotuloEhClasse(rot, cl) && !f.docs.length) poe(rot, v); });
    if (cl !== 'doc' && linhas.length === before) {
      const pf = f.perfil || {}, mapa = { contato: pf.contato, bairro: pf.bairro, escola: pf.escola, renda: pf.renda, sexo: pf.sexo, nascimento: pf.nascimento, idade: pf.idade == null ? '' : pf.idade + ' anos' };
      if (mapa[cl]) poe(cl[0].toUpperCase() + cl.slice(1) + ' (da família ou do cadastro ligado)', mapa[cl]);
    }
  });
  if (!linhas.length) return null;
  return bcResp(f.nome + (f.papeis.length ? ' — ' + f.papeis.join(', ') : '') + '\n' + linhas.join('\n') + '\n\nPara ver tudo desta pessoa, peça "ficha de ' + f.nome + '".', { pessoa: f.nome });
}

// "bairro pricumã", "quem mora no bairro pricumã", "escola glemiria": acha a coluna pelo nome e lista quem tem aquele valor.
const BC_LIGACAO = new Set(['de', 'da', 'do', 'das', 'dos', 'no', 'na', 'em', 'e', 'igual', 'com', 'contendo', 'que', 'se', 'chama']);
function bcCampoValor(ind, n) {
  const tok = n.split(' ').filter(Boolean), rot = Array.from(ind.rotulos.keys());
  for (let i = 0; i < tok.length - 1; i++) {
    const t = tok[i]; if (t.length < 4) continue;
    if (!rot.some((r) => r === t || r.startsWith(t + ' ') || (t.length >= 5 && r.startsWith(t)))) continue;
    const resto = tok.slice(i + 1).filter((w, k) => !(k === 0 && BC_LIGACAO.has(w))).join(' ');
    if (!resto) continue;
    const c = ccBuscarCampo(ind, t, resto, 200);
    if (c && c.total) return { tipo: 'campo', consulta: n, pessoas: c.pessoas, cursos: [], campo: c };
  }
  return null;
}

function bcResolverPessoas(ind, consulta, comoNome) {
  let pessoas = ccBuscarPessoas(ind, consulta, 60);
  // nome completo digitado que bate exato com alguém: só essa pessoa
  const nq = ccNorm(consulta);
  const exatas = pessoas.filter((p) => p.chave === nq);
  if (exatas.length === 1) pessoas = exatas;
  void comoNome;
  return pessoas;
}

function bcListaResposta(ind, r, texto) {
  // pessoas / cursos / campo, no formato do ccComando
  if (r.tipo === 'vazio') return null;
  if (r.pessoas.length === 1 && !r.cursos.length && !r.campo) return bcFichaResposta(ind, r.pessoas[0].chave);
  if (!r.pessoas.length && r.cursos.length === 1) {
    const c = ccCurso(ind, r.cursos[0].chave); if (!c) return null;
    const linhas = c.participantes.slice(0, BC_MAX_LISTA).map((p) => '- ' + p.nome + ' — ' + p.situacao + (p.horario ? ' · ' + p.horario : '') + (p.idade == null ? '' : ' · ' + p.idade + ' anos') + (p.bairro ? ' · ' + p.bairro : ''));
    if (c.participantes.length > BC_MAX_LISTA) linhas.push('… e mais ' + (c.participantes.length - BC_MAX_LISTA) + ' participante(s). Veja a lista inteira em Gráficos → Buscar pessoa ou curso.');
    return bcResp(c.nome + ': ' + bcFmt(c.total) + ' participante(s), ' + bcFmt(c.cursando) + ' cursando e ' + bcFmt(c.concluido) + ' concluído(s).\n' + linhas.join('\n'), { curso: c.nome });
  }
  const partes = [];
  if (r.campo) partes.push(bcFmt(r.campo.total) + ' pessoa(s) com ' + r.campo.campo + ' contendo “' + r.campo.valor + '”' + (r.campo.total > BC_MAX_LISTA ? ' (mostrando ' + BC_MAX_LISTA + ')' : '') + ':');
  else if (r.pessoas.length) partes.push(bcFmt(r.pessoas.length) + ' pessoa(s) para “' + r.consulta + '”' + (r.pessoas.length > BC_MAX_LISTA ? ' (mostrando ' + BC_MAX_LISTA + ')' : '') + ':');
  if (r.pessoas.length) partes.push(r.pessoas.slice(0, BC_MAX_LISTA).map(bcLinhaPessoa).join('\n'));
  if (r.cursos.length) {
    partes.push((r.pessoas.length ? '\n' : '') + bcFmt(r.cursos.length) + ' curso(s):');
    partes.push(r.cursos.slice(0, 30).map((c) => '- ' + c.nome + ' — ' + bcFmt(c.total) + ' participante(s) (' + bcFmt(c.cursando) + ' cursando, ' + bcFmt(c.concluido) + ' concluído(s))').join('\n'));
  }
  if (r.pessoas.length > 1) partes.push('\nDiga o nome completo ou o CPF/NIS para abrir a ficha.');
  void texto;
  return bcResp(partes.join('\n'), { sugestoes: bcSugestoes(r.pessoas) });
}

// ------------------------------------------------------------------ entrada
export function buscaChatResponder(texto, documento) {
  if (!documento || typeof documento !== 'object') return null;
  const temAbas = (Array.isArray(documento.folhas) && documento.folhas.length) || (Array.isArray(documento.arquivos) && documento.arquivos.some((a) => a && Array.isArray(a.folhas) && a.folhas.length));
  if (!temAbas) return null;
  const s = String(texto == null ? '' : texto).replace(/\s+/g, ' ').trim();
  if (!s) return null;
  const n = ccNorm(s);
  // gráficos, estatística e pedidos de aba/total têm caminho próprio
  if (/\b(grafico|graficos|histograma|dispersao|pizza|correlacao|regressao|anova|media|mediana|desvio|quantos|quantas|total de|soma|percentual|porcentagem)\b/.test(n) && !/^(?:cpf|nis|rg)\b/.test(n)) return null;

  const ind = bcIndice(documento);
  if (!ind) return null;

  // 1) pedido de um dado de uma pessoa: "telefone da Ana", "qual o bairro do Caio Pereira"
  const campos = bcCampoPedido(n);
  // "quem mora no bairro joão de barro": pedido de LISTA por coluna + valor; vem antes do dado de pessoa (o valor pode parecer um nome)
  const coletivo = /^(?:quem|pessoas|alunos|criancas|familias|participantes|dependentes|responsaveis|listar|lista|liste)\b/.test(n);
  if (coletivo) { const cv0 = bcCampoValor(ind, n); if (cv0) return bcListaResposta(ind, cv0, s); }
  if (campos.length) {
    const tokens = n.split(' ').filter((t) => t && !BC_PALAVRAS_PERGUNTA.has(t) && !BC_CAMPOS.some(([, re]) => re.test(t)));
    const nome = tokens.join(' ');
    if (nome && tokens.length >= 1 && tokens.every((t) => t.length >= 2)) {
      const pessoas = bcResolverPessoas(ind, nome);
      if (pessoas.length === 1) { const r = bcDadoResposta(ind, pessoas[0].chave, campos); if (r) return r; }
      else if (pessoas.length > 1 && pessoas.length <= 40) {
        return bcResp('Achei ' + bcFmt(pessoas.length) + ' pessoas para “' + nome + '”. Diga o nome completo para eu responder o ' + campos[0] + ':\n' + pessoas.slice(0, BC_MAX_LISTA).map(bcLinhaPessoa).join('\n') + (pessoas.length > BC_MAX_LISTA ? '\n… e mais ' + (pessoas.length - BC_MAX_LISTA) + '.' : ''), { sugestoes: bcSugestoes(pessoas).map((x) => campos[0] + ' ' + x.replace(/^ficha de /, 'de ')) });
      }
    }
  }

  // 2) comando explícito ("buscar maria", "ficha de maria", "cpf 123...", "curso balé")
  const pedido = buscaChatPedido(s);
  if (pedido) {
    let r = ccComando(ind, pedido, 200);
    if (r.tipo === 'vazio') r = bcCampoValor(ind, ccNorm(pedido)) || r;
    const resp = bcListaResposta(ind, r, s);
    if (resp) return resp;
    // pediu uma coluna ("dados de renda"), não uma pessoa: deixa a consulta de tabela responder
    if (campos.length) return null;
    return bcResp('Não achei “' + pedido + '” na planilha anexada. Tente só o sobrenome, o CPF/NIS, ou diga “cursos” para ver todos os cursos. (Acento e maiúscula não importam.)', { naoAchou: true });
  }

  // 3) coluna + valor sem verbo ("bairro pricumã", "quem mora no bairro pricumã")
  if (campos.length || coletivo) {
    const cv = bcCampoValor(ind, n);
    if (cv) return bcListaResposta(ind, cv, s);
  }

  // 4) só o nome: "maria da silva". Exige cara de nome (1 palavra de 4+ letras ou 2 a 6 palavras) e achar alguém; senão segue o fluxo.
  const pal = n.split(' ').filter(Boolean);
  if (pal.length >= 1 && pal.length <= 6 && !/[?!]/.test(s) && !/\d{5,}/.test(s)) {
    const ehNome = pal.length > 1 ? pal.every((p) => p.length >= 2 && !BC_PALAVRAS_PERGUNTA.has(p) || ['da', 'de', 'do', 'das', 'dos'].includes(p)) : pal[0].length >= 4 && !BC_PALAVRAS_PERGUNTA.has(pal[0]);
    if (ehNome) {
      const pessoas = bcResolverPessoas(ind, s);
      // uma palavra só precisa casar uma palavra inteira do nome (evita "oi" achar "Oiara")
      const filtradas = pal.length === 1 ? pessoas.filter((p) => p.chave.split(' ').includes(pal[0])) : pessoas;
      if (filtradas.length === 1) return bcFichaResposta(ind, filtradas[0].chave);
      if (filtradas.length > 1) return bcListaResposta(ind, { tipo: 'pessoas', consulta: s, pessoas: filtradas, cursos: [], campo: null }, s);
    }
  }
  return null;
}
