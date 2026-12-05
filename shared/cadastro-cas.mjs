// Cadastro do CAS (e de qualquer planilha no mesmo molde: responsáveis + dependentes + oficinas), lido no aparelho, sem IA e sem rede.
// Cada RESPONSÁVEL conta como UMA FAMÍLIA. A planilha guarda as variáveis em abas diferentes (bairro só nos dependentes, renda só no responsável,
// idade como texto "37 ANOS", renda como frase, "Sim"/"SIM "/"sim"...). Aqui elas viram abas derivadas, já limpas e juntas, que a Central de Gráficos
// e o chat leem como qualquer tabela:
//   Famílias    uma linha por responsável: cadSexo, faixa etária, cadEscolaridade, renda (faixa e per capita estimada), cadMoradia, cadProgramas, bairro...
//   Dependentes uma linha por dependente: cadSexo, idade, faixa etária, escola, rede de ensino, deficiência, bairro, renda da família...
//   Oficinas    uma linha por participante × oficina (cursando/concluído), com cadSexo, faixa etária e bairro
// cadastroExpandir(doc) devolve { texto, folhas: [... derivadas + originais], cadastro: { resumo, ... } } ou o próprio doc quando não é um cadastro.
import { psiDividirLinha, psiNorm } from './psicometria.mjs';

const cadSM = 1621;   // salário mínimo de 2026, só para quando a planilha não traz a faixa pronta
const cadN = (s) => psiNorm(String(s == null ? '' : s)).replace(/[_\-.\/:]+/g, ' ').replace(/\s+/g, ' ').trim();
const cadLim = (s) => String(s == null ? '' : s).replace(/\s+/g, ' ').trim();
const cadP2 = (n) => String(n).padStart(2, '0');
const cadNI = 'Não informado';

// ------------------------------------------------------------------ leitura das abas
function cadLerAba(texto) {
  const linhas = String(texto || '').split(/\r?\n/);
  const rows = [];
  for (let i = 0; i < linhas.length; i++) rows.push(linhas[i].indexOf('\t') >= 0 || linhas[i].trim() ? psiDividirLinha(linhas[i], '\t') : []);
  return rows;
}
function cadAcharCab(rows, pred) {
  for (let i = 0; i < Math.min(rows.length, 8); i++) {
    const nomes = (rows[i] || []).map(cadN);
    if (nomes.length >= 3 && pred(nomes)) return i;
  }
  return -1;
}
function cadColunas(cab) {
  const nomes = cab.map(cadN);
  return (...opcoes) => { for (const o of opcoes) { const j = nomes.indexOf(o); if (j >= 0) return j; } for (const o of opcoes) { const j = nomes.findIndex((n) => n.startsWith(o)); if (j >= 0) return j; } return -1; };
}

// ------------------------------------------------------------------ limpeza de valores
const cadMINUSC = new Set(['de', 'da', 'do', 'das', 'dos', 'e', 'em', 'a', 'o']);
function cadTitulo(s) {
  const t = cadLim(s).toLowerCase();
  if (!t) return '';
  return t.split(' ').map((w, i) => (i > 0 && cadMINUSC.has(w) ? w : w.replace(/^([("']*)(\p{L})/u, (m, a, b) => a + b.toUpperCase()))).join(' ');
}
function cadSimNao(v) {
  const n = cadN(v);
  if (!n) return cadNI;
  if (/^(s|sim|yes)\b/.test(n)) return 'Sim';
  if (/^(n|nao|no|nâo)\b/.test(n) || /^nao$/.test(n)) return 'Não';
  return cadNI;
}
function cadSexo(v) {
  const n = cadN(v);
  if (/^(f|fem)/.test(n)) return 'Feminino';
  if (/^(m|masc)/.test(n)) return 'Masculino';
  return n ? 'Outro' : cadNI;
}
function cadDataDe(v) {
  const s = cadLim(v);
  if (!s) return null;
  if (/^\d{5}(\.\d+)?$/.test(s)) { const n = Number(s); if (n >= 1 && n < 80000) return new Date(Date.UTC(1899, 11, 30) + Math.floor(n) * 86400000); }
  let m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s); if (m) return new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
  m = /^(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{2,4})/.exec(s); if (m) { const a = +m[3] < 100 ? 2000 + +m[3] : +m[3]; return new Date(Date.UTC(a, +m[2] - 1, +m[1])); }
  return null;
}
function cadIdadeDe(txt, nasc, hoje) {
  const s = cadLim(txt);
  const m = /^(\d{1,3})(?:[.,]\d+)?\s*(anos?|anios?|a)?\s*s?$/i.exec(s) || /^(\d{1,3})\s*anos?/i.exec(s);
  if (m) { const n = +m[1]; if (/mes/i.test(s)) return 0; if (n >= 0 && n <= 110) return n; }
  if (/(\d+)\s*mes/i.test(s)) return 0;
  const d = cadDataDe(nasc);
  if (d) {
    let a = hoje.getUTCFullYear() - d.getUTCFullYear();
    if (hoje.getUTCMonth() < d.getUTCMonth() || (hoje.getUTCMonth() === d.getUTCMonth() && hoje.getUTCDate() < d.getUTCDate())) a--;
    if (a >= 0 && a <= 110) return a;
  }
  return null;
}
function cadFaixaResp(i) {
  if (i == null) return cadNI;
  if (i < 18) return '00 a 17 anos'; if (i < 25) return '18 a 24 anos'; if (i < 30) return '25 a 29 anos'; if (i < 35) return '30 a 34 anos'; if (i < 40) return '35 a 39 anos';
  if (i < 45) return '40 a 44 anos'; if (i < 50) return '45 a 49 anos'; if (i < 60) return '50 a 59 anos'; return '60 anos ou mais';
}
function cadFaixaDep(i) {
  if (i == null) return cadNI;
  if (i < 4) return '00 a 03 anos'; if (i < 6) return '04 a 05 anos'; if (i < 12) return '06 a 11 anos'; if (i < 15) return '12 a 14 anos'; if (i < 18) return '15 a 17 anos'; return '18 anos ou mais';
}

// Canoniza rótulos livres (bairro, condomínio, escola): mesma grafia sem acento/caixa vira a forma mais frequente, com aliases conhecidos.
function cadCanonizador(lista, limpar) {
  const cont = new Map();
  for (const v of lista) { const o = limpar(v); if (!o) continue; const k = cadN(o); const g = cont.get(k) || new Map(); g.set(o, (g.get(o) || 0) + 1); cont.set(k, g); }
  const forma = new Map();
  for (const [k, g] of cont) {
    let melhor = '', n = -1;
    for (const [o, c] of g) { const temAcento = o !== psiNorm(o).toUpperCase() ? 1 : 0; const score = c * 10 + temAcento; if (score > n) { n = score; melhor = o; } }
    forma.set(k, cadTitulo(melhor));
  }
  return (v) => { const o = limpar(v); return o ? (forma.get(cadN(o)) || cadTitulo(o)) : ''; };
}
const cadALIAS = [[/TEXEIRA/g, 'TEIXEIRA'], [/^MURILO TEIXEIRA( CIDADE)?$/, 'MURILO TEIXEIRA'], [/^BAIRRO\s+/, ''], [/^BAIRRO$/, ''], [/\s*,.*$/, '']];
function cadLimparBairro(v) {
  let s = cadLim(v).toUpperCase();
  if (!s) return '';
  for (const [re, t] of cadALIAS) s = s.replace(re, t);
  s = s.trim();
  if (/\b(BLC?|APT?|APTO|BLOCO)\b|\d/.test(s)) return '';   // endereço digitado no campo do bairro
  return s;
}
function cadLimparCondominio(v) {
  let s = cadLim(v).toUpperCase().replace(/^CONDOM[IÍ]NIO\s+/, '').replace(/\s*,.*$/, '').replace(/\s+(BL|BLOCO|APT?|AP)\b.*$/, '').trim();
  if (/\d/.test(s) || /^(CASA|cadN[AÃ]O|-)$/.test(s)) return '';
  return s.replace(/^(PUMPUNHA|PUPUMHA)$/, 'PUPUNHA').replace(/^EPÊ\b/, 'IPÊ').replace(/^SUMAUMA$/, 'SAMAÚMA');
}

// ------------------------------------------------------------------ renda
// Faixas do próprio formulário (ATÉ R$ 405,25 ... ACIMA DE R$ 4.863,00). Texto livre ("1 SALARIO", "5MIL") e número puro entram na faixa certa.
const cadBANDAS = [
  { rot: '1 · Sem renda', ate: 0, pm: 0 },
  { rot: '2 · Até 1/4 SM', ate: 0.25, pm: 0.125 },
  { rot: '3 · 1/4 a 1/2 SM', ate: 0.5, pm: 0.375 },
  { rot: '4 · 1/2 a 3/4 SM', ate: 0.75, pm: 0.625 },
  { rot: '5 · 3/4 a 1 SM', ate: 1.0000001, pm: 0.875 },
  { rot: '6 · 1 a 2 SM', ate: 2, pm: 1.5 },
  { rot: '7 · 2 a 3 SM', ate: 3, pm: 2.5 },
  { rot: '8 · Mais de 3 SM', ate: Infinity, pm: 3.0 }
];
function cadBrNum(s) { const t = String(s).replace(/\./g, '').replace(',', '.'); const n = Number(t); return Number.isFinite(n) ? n : null; }
function cadRendaDe(v) {
  const s = cadLim(v);
  if (!s) return null;
  const n = cadN(s);
  if (/^sem renda|^nenhuma|^0$/.test(n)) return { b: 0, ponto: 0, exato: true };
  let m = /(?:de\s+)?r\$\s*([\d.,]+)\s*a\s*r\$\s*([\d.,]+)/i.exec(s);
  if (m) { const lo = cadBrNum(m[1]), hi = cadBrNum(m[2]); if (lo != null && hi != null) return { v: (lo + hi) / 2, faixa: true }; }
  m = /ate\s*r\$\s*([\d.,]+)/i.exec(n.replace(/ate /, 'ate '));
  if (m && /^ate/.test(n)) { const hi = cadBrNum(m[1]); if (hi != null) return { v: hi / 2, faixa: true }; }
  m = /acima de\s*r\$\s*([\d.,]+)/i.exec(n);
  if (m) { const lo = cadBrNum(m[1]); if (lo != null) return { v: lo + 1, faixa: true }; }
  if (/^\d+([.,]\d+)?$/.test(s)) { const x = cadBrNum(s.replace('.', ',')) ; const y = /^\d+\.\d+$/.test(s) ? Number(s) : x; return { v: y, exato: true }; }
  m = /^(\d+)\s*mil/.exec(n); if (m) return { v: Number(m[1]) * 1000, exato: true };
  m = /(\d+)\s*sal/.exec(n); if (m) return { v: Number(m[1]) * cadSM, exato: true };
  if (/^(mais de|acima de)\s*(um|1|01)\s*sal/.test(n)) return { v: 1.5 * cadSM, exato: false };
  if (/^(acima de|mais de)\s*(3|tres)/.test(n)) return { v: 3.5 * cadSM, exato: false };
  if (/menos de\s*(um|1|01)\s*sal/.test(n)) return { v: 0.75 * cadSM, exato: false };
  if (/^(um|1|01)?\s*sal/.test(n)) return { v: cadSM, exato: true };
  return null;
}
function cadRendaClasse(v) {
  const r = cadRendaDe(v);
  if (!r) return null;
  if (r.b === 0) return { rot: cadBANDAS[0].rot, ponto: 0 };
  const sm = r.v / cadSM;
  let i = 1;
  if (r.faixa) {
    // faixa do formulário: usa o ponto médio, que cai sempre dentro da faixa certa
    while (i < cadBANDAS.length - 1 && sm > cadBANDAS[i].ate) i++;
    return { rot: cadBANDAS[i].rot, ponto: Math.round(r.v) };
  }
  while (i < cadBANDAS.length - 1 && sm > cadBANDAS[i].ate + 1e-9) i++;
  return { rot: cadBANDAS[i].rot, ponto: Math.round(r.v) };
}
function cadPerCapita(ponto, pessoas) {
  if (ponto == null || !(pessoas >= 1)) return null;
  const pc = ponto / pessoas, sm = pc / cadSM;
  const rot = pc <= 0 ? '1 · Sem renda' : sm <= 0.25 ? '2 · Até 1/4 SM' : sm <= 0.5 ? '3 · 1/4 a 1/2 SM' : sm <= 1 ? '4 · 1/2 a 1 SM' : '5 · Mais de 1 SM';
  return { pc: Math.round(pc), rot };
}

// ------------------------------------------------------------------ demais variáveis
function cadEscolaridade(v) {
  const n = cadN(v);
  if (!n) return cadNI;
  if (/analfab/.test(n)) return '1 · Analfabeto';
  if (/pre escola|educacao infantil|creche/.test(n)) return '2 · Educação infantil';
  if (/fundamental/.test(n)) return /incompleto/.test(n) ? '3 · Fundamental incompleto' : '4 · Fundamental completo';
  if (/medio/.test(n)) return /incompleto/.test(n) ? '5 · Médio incompleto' : '6 · Médio completo';
  if (/superior/.test(n)) return /incompleto/.test(n) ? '7 · Superior incompleto' : '8 · Superior completo';
  if (/pos|mestrado|doutor|especializ/.test(n)) return '9 · Pós-graduação';
  return cadTitulo(v);
}
function cadEtapa(v) {
  const n = cadN(v);
  if (!n) return cadNI;
  if (/analfab/.test(n)) return 'Sem escolaridade';
  if (/pre escola|infantil|creche/.test(n)) return 'Educação infantil';
  if (/fundamental/.test(n)) return 'Ensino fundamental';
  if (/medio/.test(n)) return 'Ensino médio';
  if (/superior|pos/.test(n)) return 'Ensino superior';
  return 'Outra';
}
function cadNumeroPessoas(v) { const m = /(\d{1,2})/.exec(cadLim(v)); const n = m ? Number(m[1]) : NaN; return n >= 1 && n <= 30 ? n : null; }
function cadTamanho(n) { return n == null ? cadNI : n <= 2 ? '01 a 02 pessoas' : n === 3 ? '03 pessoas' : n === 4 ? '04 pessoas' : n === 5 ? '05 pessoas' : '06 pessoas ou mais'; }
function cadTrabalho(v) {
  const n = cadN(v);
  if (!n) return { grupo: cadNI, det: cadNI };
  const det = cadTitulo(cadLim(v).replace(/\s*\(.*$/, '').replace(/,\s*$/, ''));
  if (/^nao/.test(n)) return { grupo: 'Não exerce', det: 'Não' };
  if (/formal/.test(n) && !/informal/.test(n)) return { grupo: 'Trabalho formal', det: /integral/.test(n) ? 'Formal, período integral' : /meio/.test(n) ? 'Formal, meio período' : 'Formal' };
  if (/informal/.test(n)) return { grupo: 'Trabalho informal', det: 'Informal' };
  if (/eventua/.test(n)) return { grupo: 'Trabalhos eventuais', det: 'Eventual' };
  if (/aposent|pension|beneficio|bpc|inss/.test(n)) return { grupo: 'Aposentadoria ou benefício', det };
  return { grupo: 'Outro', det };
}
function cadMoradia(v) { const n = cadN(v); if (!n) return cadNI; if (/propria quitada/.test(n)) return 'Própria quitada'; if (/propria financiada/.test(n)) return 'Própria financiada'; if (/propri[ao]/.test(n)) return 'Própria quitada'; return cadTitulo(v); }
function cadProgramas(v) {
  const n = cadN(v);
  const tem = (re) => (re.test(n) ? 'Sim' : 'Não');
  const lista = [];
  if (/bolsa familia/.test(n)) lista.push('Bolsa Família');
  if (/cesta da familia/.test(n)) lista.push('Cesta da Família');
  if (/vale gas/.test(n)) lista.push('Vale-Gás');
  if (/bpc|prestacao continuada|bbc/.test(n)) lista.push('BPC');
  if (/colo de mae/.test(n)) lista.push('Colo de Mãe');
  if (/inss/.test(n)) lista.push('INSS');
  return { recebe: !n ? 'Não' : (n === 'outro' ? cadNI : 'Sim'), bf: tem(/bolsa familia/), cesta: tem(/cesta da familia/), gas: tem(/vale gas/), bpc: tem(/bpc|prestacao continuada|bbc/), n: lista.length, lista: lista.join(' + ') || (n && n !== 'outro' ? 'Outro' : 'Nenhum') };
}
function cadDeficiencia(v) {
  const n = cadN(v);
  if (!n) return { tem: 'Sem registro', tipo: 'Sem registro' };   // campo em branco: o cadastro só preenche quando há deficiência
  if (/^(nao|n|-)$/.test(n)) return { tem: 'Não', tipo: 'Sem deficiência' };
  const tipos = [];
  if (/autis|\btea\b/.test(n)) tipos.push('TEA (autismo)');
  if (/tdah|tdh|hiperativ/.test(n)) tipos.push('TDAH');
  if (/visual|cegue/.test(n)) tipos.push('Visual');
  if (/audit|surdez/.test(n)) tipos.push('Auditiva');
  if (/fisic|torto|poland|osso/.test(n)) tipos.push('Física');
  if (/down|intelectual/.test(n)) tipos.push('Intelectual / Down');
  return { tem: 'Sim', tipo: tipos.length === 0 ? 'Outra condição' : tipos.length === 1 ? tipos[0] : 'Mais de uma' };
}
function cadSerie(v) {
  const s = cadLim(v), n = cadN(s);
  if (!n) return cadNI;
  if (/infantil|maternal|jardim|creche|periodo|pre\b|pre /.test(n)) return 'Educação infantil';
  const m = /(\d{1,2})/.exec(n);
  return m ? m[1] + 'º ano' : cadTitulo(s);
}
function cadEtnia(v) { const n = cadN(v); if (!n || /^(nao|n|nenhuma|-)$/.test(n)) return ''; return cadTitulo(cadLim(v).replace(/^MACUXI$/i, 'MAKUXI')); }
function cadNacionalidade(v) { const n = cadN(v); if (!n) return cadNI; return cadTitulo(cadLim(v).replace(/\s*\(a\)\s*/i, '')); }
function cadEstadoCivil(v) { const n = cadN(v); if (!n) return cadNI; return cadTitulo(cadLim(v).replace(/\s*\(a\)\s*/i, '').replace(/^UNIAO ESTAVEL$/i, 'União estável')); }
function cadParentesco(v) { const n = cadN(v); if (!n) return cadNI; if (/^o proprio|^a propria/.test(n)) return 'O próprio'; return cadTitulo(v); }
function cadPorteLista(vs) { const c = new Map(); vs.forEach((x) => { if (x) c.set(x, (c.get(x) || 0) + 1); }); let m = '', n = 0; for (const [k, v] of c) if (v > n) { n = v; m = k; } return m; }

// ------------------------------------------------------------------ montagem
const cadEsc = (v) => String(v == null ? '' : v).replace(/[\t\r\n]+/g, ' ');
const cadTsv = (cab, linhas) => [cab].concat(linhas).map((l) => l.map(cadEsc).join('\t')).join('\n');

function cadDetectar(folhas) {
  const out = { resp: null, dep: null, ofi: null, esc: null };
  for (const f of folhas) {
    const rows = cadLerAba(f.texto);
    const hR = cadAcharCab(rows, (n) => n.some((x) => /^responsave/.test(x)) && n.includes('renda familiar'));
    if (hR >= 0) { const q = rows.slice(hR + 1).filter((r) => cadLim(r[0])).length; if (!out.resp || q > out.resp.q) out.resp = { f, rows, h: hR, q }; continue; }
    const hD = cadAcharCab(rows, (n) => n.includes('dependente') && n.includes('bairro'));
    if (hD >= 0) { const q = rows.slice(hD + 1).filter((r) => r.some((x) => cadLim(x))).length; if (!out.dep || q > out.dep.q) out.dep = { f, rows, h: hD, q }; continue; }
    const hO = cadAcharCab(rows, (n) => n.includes('atividade situacao') && n.includes('horario'));
    if (hO >= 0) { const q = rows.slice(hO + 1).filter((r) => cadLim(r[2])).length; if (!out.ofi || q > out.ofi.q) out.ofi = { f, rows, h: hO, q }; continue; }
    if (rows.length > 20 && rows.slice(0, 12).filter((r) => /^(municipal|estadual|particular|federal)/i.test(cadLim(r[0])) && cadLim(r[1])).length >= 3 && !out.esc) out.esc = { rows };
  }
  return out;
}

function cadRedeDaEscola(nome, mapa) {
  const n = cadN(nome);
  if (!n) return cadNI;
  if (mapa.has(n)) return mapa.get(n);
  if (/estadual|\besc est\b|\bcem\b|militarizado/.test(n)) return 'Estadual';
  if (/municipal|\bemei\b|\bemef\b|\bem\b|creche/.test(n)) return 'Municipal';
  if (/particular|\bcolegio\b|\bcol\b/.test(n)) return 'Particular';
  if (/federal|\bifrr\b|\bufrr\b/.test(n)) return 'Federal';
  return 'Não identificada';
}

export function cadastroExpandir(doc, opcoes) {
  try {
    if (!doc || !Array.isArray(doc.folhas) || doc.folhas.length < 2 || doc.cadastro) return doc;
    const hoje = opcoes && opcoes.hoje instanceof Date ? opcoes.hoje : new Date();
    const det = cadDetectar(doc.folhas);
    if (!det.resp) return doc;

    // ---- responsáveis
    const R = det.resp, cR = cadColunas(R.rows[R.h]);
    const iNome = cR('responsaveis', 'responsavel'), iPar = cR('grau parentesco'), iNasc = cR('dt nasc', 'data nasc'), iIdade = cR('idade'), iNac = cR('nacionalidade'), iGen = cR('genero', 'sexo'), iEtn = cR('etnia');
    const iEC = cR('estado civil'), iEsc = cR('escolaridade'), iPes = cR('num pessoas familiar'), iMor = cR('situacao moradia'), iTra = cR('atididade remunerada', 'atividade remunerada'), iRen = cR('renda familiar');
    const iBen = cR('ben programa governo'), iImg = cR('direito imagem'), iTer = cR('termo autorizacao'), iSrv = cR('servidor responsavel'), iAno = cR('ano letivo');
    // o mesmo responsável cadastrado mais de uma vez (espaço a mais, acento, maiúscula) vale UMA família: junta as linhas, completando os campos em branco
    const unicos = new Map(); let repetidos = 0;
    R.rows.slice(R.h + 1).forEach((r) => {
      if (!cadLim(r[iNome])) return;
      const k = cadN(r[iNome]), antes = unicos.get(k);
      if (!antes) { unicos.set(k, r.slice()); return; }
      repetidos++; r.forEach((v, j) => { if (!cadLim(antes[j]) && cadLim(v)) antes[j] = v; });
    });
    const resp = Array.from(unicos.values());
    const get = (r, j) => (j >= 0 ? r[j] : '');

    // ---- dependentes (e adultos que se inscrevem por conta própria, sem responsável na coluna A)
    let dep = [], adultos = new Map(), iD = {}, semNome = 0, dupDep = 0; const vistosDep = new Set();
    if (det.dep) {
      const D = det.dep, cD = cadColunas(D.rows[D.h]);
      iD = { resp: cD('responsavel'), tem: cD('dependentes'), nome: cD('dependente'), gen: cD('genero', 'sexo'), nasc: cD('data nasc', 'dt nasc'), idade: cD('idade'), nac: cD('nacionalidade'), etn: cD('etnia'), def: cD('deficiente qual', 'deficiente'), esc: cD('escolaridade'), mat: cD('matriculado'), serie: cD('serie ano'), escola: cD('nome escola'), cond: cD('condominio'), bairro: cD('bairro'), mun: cD('municipio') };
      D.rows.slice(D.h + 1).forEach((r) => {
        if (!r.some((x) => cadLim(x))) return;
        const nome = cadLim(r[iD.nome]), dono = cadLim(r[iD.resp]);
        // "Dependentes = Não" ou nome igual ao do responsável: é o próprio adulto que se inscreveu (serve para achar o bairro da família, não conta como dependente)
        if (nome && (!dono || cadN(dono) === cadN(nome) || cadSimNao(r[iD.tem]) === 'Não')) { adultos.set(cadN(dono || nome), r); if (dono && cadN(dono) !== cadN(nome)) adultos.set(cadN(nome), r); }
        else if (dono && nome) { const k = cadN(dono) + '|' + cadN(nome); if (!vistosDep.has(k)) { vistosDep.add(k); dep.push(r); } else dupDep++; }
        else if (dono) semNome++;
      });
    }
    const bairroC = cadCanonizador(dep.concat(Array.from(adultos.values())).map((r) => r[iD.bairro]), cadLimparBairro);
    const condC = cadCanonizador(dep.concat(Array.from(adultos.values())).map((r) => r[iD.cond]), cadLimparCondominio);
    const escolaC = cadCanonizador(dep.map((r) => r[iD.escola]), (v) => cadLim(v).toUpperCase());
    const mapaRede = new Map();
    if (det.esc) det.esc.rows.forEach((r) => { const t = cadLim(r[0]).toUpperCase(); const k = cadN(r[1]); if (k) mapaRede.set(k, /^MUNICIPAL/.test(t) ? 'Municipal' : /^ESTADUAL/.test(t) ? 'Estadual' : /^PARTICULAR|^PART\./.test(t) ? 'Particular' : /^FEDERAL/.test(t) ? 'Federal' : /^FILANTR/.test(t) ? 'Filantrópica' : ''); });
    for (const [k, v] of Array.from(mapaRede)) if (!v) mapaRede.delete(k);

    const depPorResp = new Map();
    dep.forEach((r) => { const k = cadN(r[iD.resp]); (depPorResp.get(k) || depPorResp.set(k, []).get(k)).push(r); });
    const idadeDep = (r) => cadIdadeDe(r[iD.idade], r[iD.nasc], hoje);

    // ---- tabela Famílias
    const famRec = new Map();
    const famCab = ['Nome do responsável', 'Parentesco', 'Sexo', 'Idade', 'Faixa etária', 'Nacionalidade', 'Etnia indígena', 'Estado civil', 'Escolaridade', 'Pessoas na família', 'Tamanho da família',
      'Situação da moradia', 'Atividade remunerada', 'Detalhe da atividade remunerada', 'Faixa de renda familiar', 'Renda familiar estimada', 'Renda per capita estimada', 'Faixa de renda per capita',
      'Recebe programa do governo', 'Bolsa Família', 'Cesta da Família', 'Vale-Gás', 'BPC', 'Programas', 'Quantidade de programas', 'Bairro', 'Condomínio', 'Município',
      'Nº de dependentes', 'Dependentes matriculados', 'Dependente com deficiência', 'Idade do dependente mais novo', 'Servidor responsável', 'Direito de imagem', 'Termo de autorização', 'Ano letivo'];
    const famLinhas = resp.map((r) => {
      const chave = cadN(r[iNome]), meus = depPorResp.get(chave) || [], eu = adultos.get(chave);
      const idade = cadIdadeDe(get(r, iIdade), get(r, iNasc), hoje), pes = cadNumeroPessoas(get(r, iPes));
      const rc = cadRendaClasse(get(r, iRen)), pc = rc ? cadPerCapita(rc.ponto, pes) : null, tr = cadTrabalho(get(r, iTra)), pg = cadProgramas(get(r, iBen));
      const fontes = meus.concat(eu ? [eu] : []);
      const bairro = cadPorteLista(fontes.map((x) => bairroC(x[iD.bairro]))) || cadNI, cond = cadPorteLista(fontes.map((x) => condC(x[iD.cond]))) || '';
      const mun = cadPorteLista(fontes.map((x) => cadTitulo(x[iD.mun]))) || cadNI;
      const idades = meus.map(idadeDep).filter((x) => x != null);
      const defs = meus.map((x) => cadDeficiencia(x[iD.def]).tem);
      const mats = meus.filter((x) => cadSimNao(x[iD.mat]) === 'Sim').length;
      const linha = [cadTitulo(r[iNome]), cadParentesco(get(r, iPar)), cadSexo(get(r, iGen)), idade == null ? '' : idade, cadFaixaResp(idade), cadNacionalidade(get(r, iNac)), cadEtnia(get(r, iEtn)), cadEstadoCivil(get(r, iEC)), cadEscolaridade(get(r, iEsc)),
        pes == null ? '' : pes, cadTamanho(pes), cadMoradia(get(r, iMor)), tr.grupo, tr.det, rc ? rc.rot : cadNI, rc ? rc.ponto : '', pc ? pc.pc : '', pc ? pc.rot : cadNI,
        pg.recebe, pg.bf, pg.cesta, pg.gas, pg.bpc, pg.lista, pg.n, bairro, cond, mun,
        meus.length, mats, meus.length ? (defs.includes('Sim') ? 'Sim' : 'Sem registro') : 'Sem dependentes', idades.length ? Math.min.apply(null, idades) : '', cadTitulo(get(r, iSrv)), cadSimNao(get(r, iImg)), cadSimNao(get(r, iTer)), (function () { const a = cadLim(get(r, iAno)); return /^20\d\d/.test(a) ? a.slice(0, 4) : cadSimNao(a); })()];
      famRec.set(chave, { sexo: linha[2], idade, faixa: linha[4], bairro, renda: linha[14], pc: linha[17], pessoas: pes, moradia: linha[11] });
      return linha;
    });

    // ---- tabela Dependentes
    const depCab = ['Nome do dependente', 'Nome do responsável', 'Sexo', 'Idade', 'Faixa etária', 'Nacionalidade', 'Etnia indígena', 'Deficiência', 'Tipo de deficiência', 'Escolaridade', 'Etapa de ensino', 'Matriculado', 'Série/ano',
      'Escola', 'Rede de ensino', 'Bairro', 'Condomínio', 'Município', 'Faixa de renda familiar', 'Faixa de renda per capita', 'Situação da moradia da família', 'Pessoas na família'];
    const depLinhas = dep.map((r) => {
      const f = famRec.get(cadN(r[iD.resp])) || {}, idade = idadeDep(r), d = cadDeficiencia(r[iD.def]);
      const escola = escolaC(r[iD.escola]);
      return [cadTitulo(r[iD.nome]) || '(sem nome)', cadTitulo(r[iD.resp]), cadSexo(r[iD.gen]), idade == null ? '' : idade, cadFaixaDep(idade), cadNacionalidade(r[iD.nac]), cadEtnia(r[iD.etn]), d.tem, d.tipo, cadEscolaridade(r[iD.esc]), cadEtapa(r[iD.esc]),
        cadSimNao(r[iD.mat]), cadSerie(r[iD.serie]), escola || cadNI, escola ? cadRedeDaEscola(r[iD.escola], mapaRede) : cadNI, bairroC(r[iD.bairro]) || f.bairro || cadNI, condC(r[iD.cond]), cadTitulo(r[iD.mun]) || cadNI,
        f.renda || cadNI, f.pc || cadNI, f.moradia || cadNI, f.pessoas == null ? '' : f.pessoas];
    });

    // ---- tabela Oficinas (matriz "cursando/concluído" vira uma linha por participante × oficina)
    let ofiCab = null, ofiLinhas = [];
    if (det.ofi) {
      const O = det.ofi, cab = O.rows[O.h], cO = cadColunas(cab);
      const iPNome = cO('nome'), iAtiv = cO('atividade situacao'), iHor = cO('horario'), iRe = cO('responsavel');
      const primeira = Math.max(iHor, iAtiv, iPNome) + 1;
      const porNomeDep = new Map(); dep.forEach((r) => porNomeDep.set(cadN(r[iD.nome]), r));
      ofiCab = ['Nome do participante', 'Nome do responsável', 'Oficina', 'Situação', 'Horário', 'Atividade da inscrição', 'Sexo', 'Idade', 'Faixa etária', 'Bairro', 'Tipo de participante'];
      // nome da oficina = a forma mais usada na inscrição das pessoas marcadas naquela coluna (bale_I -> Balé I)
      const usos = new Map();
      O.rows.slice(O.h + 1).forEach((r) => { for (let j = primeira; j < cab.length; j++) if (/cursando|conclu/.test(cadN(r[j]))) { const g = usos.get(j) || new Map(); const a = cadLim(r[iAtiv]).toUpperCase(); if (a) g.set(a, (g.get(a) || 0) + 1); usos.set(j, g); } });
      const nomeCol = new Map();
      for (let j = primeira; j < cab.length; j++) {
        const slug = cadLim(cab[j]); if (!slug) continue;
        const tok = cadN(slug).split(' ')[0]; let melhor = '', n = 0;
        const g = usos.get(j); if (g) for (const [a, c] of g) if (cadN(a).startsWith(tok.slice(0, 5)) && c > n) { n = c; melhor = a; }
        nomeCol.set(j, cadTitulo(melhor || slug.replace(/_/g, ' ')).replace(/\b(Ii|Iii)\b/g, (m) => m.toUpperCase()));
      }
      const faixaGeral = (i) => (i == null ? cadNI : i < 6 ? '00 a 05 anos' : i < 12 ? '06 a 11 anos' : i < 15 ? '12 a 14 anos' : i < 18 ? '15 a 17 anos' : i < 30 ? '18 a 29 anos' : i < 40 ? '30 a 39 anos' : i < 50 ? '40 a 49 anos' : '50 anos ou mais');
      O.rows.slice(O.h + 1).forEach((r) => {
        const nome = cadLim(r[iPNome]); if (!nome) return;
        const k = cadN(nome), d = porNomeDep.get(k), a = adultos.get(k), fr = famRec.get(k);
        let sx = cadNI, id = null, br = cadNI, tipo = 'Não localizado no cadastro';
        if (d) { sx = cadSexo(d[iD.gen]); id = idadeDep(d); br = bairroC(d[iD.bairro]) || (famRec.get(cadN(d[iD.resp])) || {}).bairro || cadNI; tipo = 'Dependente'; }
        else if (fr) { sx = fr.sexo; id = fr.idade; br = fr.bairro; tipo = 'Responsável'; }
        else if (a) { sx = cadSexo(a[iD.gen]); id = cadIdadeDe(a[iD.idade], a[iD.nasc], hoje); br = bairroC(a[iD.bairro]) || cadNI; tipo = 'Adulto sem dependentes'; }
        const marcadas = [];
        for (let j = primeira; j < cab.length; j++) { const v = cadN(r[j]); if (v && /cursando|conclu/.test(v)) marcadas.push([nomeCol.get(j), /conclu/.test(v) ? 'Concluído' : 'Cursando']); }
        const base = [cadTitulo(nome), cadTitulo(r[iRe]) || '', null, null, cadTitulo(cadLim(r[iHor])), cadTitulo(cadLim(r[iAtiv])), sx, id == null ? '' : id, faixaGeral(id), br, tipo];
        if (!marcadas.length) ofiLinhas.push(Object.assign(base.slice(), { 2: cadTitulo(cadLim(r[iAtiv])) || cadNI, 3: 'Não informada' }));
        else marcadas.forEach(([of, st]) => { const l = base.slice(); l[2] = of; l[3] = st; ofiLinhas.push(l); });
      });
    }

    const novas = [{ nome: 'Famílias', texto: cadTsv(famCab, famLinhas) }, { nome: 'Dependentes', texto: cadTsv(depCab, depLinhas) }];
    if (ofiCab) novas.push({ nome: 'Oficinas', texto: cadTsv(ofiCab, ofiLinhas) });
    const nomesNovos = new Set(novas.map((x) => x.nome));
    const originais = doc.folhas.filter((f) => !nomesNovos.has(f.nome));
    const resumo = {
      familias: famLinhas.length, cadastrosRepetidos: repetidos, dependentesSemNome: semNome, dependentesRepetidos: dupDep, dependentes: depLinhas.length, adultosSozinhos: adultos.size, inscricoes: ofiLinhas.length,
      participantes: ofiCab ? new Set(ofiLinhas.map((l) => cadN(l[0]))).size : 0,
      variaveisFamilias: famCab.slice(), variaveisDependentes: depCab.slice(), variaveisOficinas: ofiCab ? ofiCab.slice() : [],
      abas: novas.map((x) => x.nome)
    };
    return Object.assign({}, doc, { folhas: novas.concat(originais), cadastro: resumo });
  } catch (e) { return doc; }
}

// Sem "aba X" no pedido, escolhe a aba derivada pelo assunto: oficina → Oficinas; dependente, criança, escola → Dependentes; o resto (renda, cadMoradia, bairro, cadSexo, idade, famílias) → Famílias.
export function cadastroAbaPorTema(doc, pergunta) {
  if (!doc || !doc.cadastro || !Array.isArray(doc.folhas)) return null;
  const n = cadN(pergunta);
  const por = (nome) => doc.folhas.find((f) => f.nome === nome) || null;
  if (/\b(oficina|oficinas|atividade|atividades|curso|cursando|concluid\w*|turma|participantes?)\b/.test(n) && por('Oficinas')) return por('Oficinas');
  if (/\b(dependente|dependentes|crianca|criancas|filho|filhos|aluno|alunos|escola|escolas|matricul\w*|cadSerie|rede de ensino|cadDeficiencia|autismo|tea|tdah|adolescente|adolescentes)\b/.test(n) && !/\bfamilia/.test(n)) return por('Dependentes');
  return por('Famílias');
}

export function cadastroResumoTexto(doc) {
  const c = doc && doc.cadastro; if (!c) return '';
  const f = (x) => x.toLocaleString('pt-BR');
  return 'Cadastro reconhecido: ' + f(c.familias) + ' famílias (cada responsável conta como uma família), ' + f(c.dependentes) + ' dependentes' + (c.inscricoes ? ' e ' + f(c.inscricoes) + ' inscrições em oficinas de ' + f(c.participantes) + ' participantes' : '') + '. Abas prontas: ' + c.abas.join(', ') + '.';
}
