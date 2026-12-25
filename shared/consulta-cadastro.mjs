// Busca por PESSOA e por CURSO nas planilhas do CAS (cadastro + oficinas) e do Relatório de Repercussão (aba "Buscar" da Central de Gráficos).
// Módulo puro, sem IA e sem rede: recebe as planilhas já lidas ([{ nome, abas: [{ nome, linhas }] }]) e devolve um índice em memória.
// Nada é gravado em disco. Quem lê o .xlsx/.xls e desenha a tela é console/ferramentas.js.
//
// Como as planilhas se ligam: não existe código de pessoa; a ligação é pelo NOME (sem acento, caixa ou espaço duplo) e, na busca, também por CPF/NIS/documento.
// Homônimos viram uma pessoa só: confira CPF e data de nascimento na ficha.
// Cada linha de planilha vira um REGISTRO. O "dono" do registro é a pessoa mais específica da linha: integrante/participante/dependente; sem ela, o responsável.
// Testes: `node --test tests/consulta-cadastro.test.mjs`.

export const ccNorm = (s) => String(s == null ? '' : s).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
const ccLim = (s) => String(s == null ? '' : s).replace(/\s+/g, ' ').trim();
const ccDig = (s) => String(s == null ? '' : s).replace(/\D/g, '');
const ccP2 = (n) => String(n).padStart(2, '0');
const ccOrd = (a, b) => String(a).localeCompare(String(b), 'pt-BR', { numeric: true });
const ccMINUSC = new Set(['de', 'da', 'do', 'das', 'dos', 'e', 'em']);
function ccTitulo(s) {
  const t = ccLim(s); if (!t) return '';
  if (t !== t.toUpperCase() && t !== t.toLowerCase()) return t;   // já tem caixa mista: respeita
  return t.toLowerCase().split(' ').map((w, i) => (i > 0 && ccMINUSC.has(w) ? w : w.replace(/^([("']*)(\p{L})/u, (m, a, b) => a + b.toUpperCase()))).join(' ');
}

// Valor de célula como a pessoa lê: NIS/CPF recupera o zero à esquerda; data em número de série ou ISO vira dd/mm/aaaa.
export function ccValor(v, rotulo) {
  if (v == null) return '';
  const r = ccNorm(rotulo);
  if (v instanceof Date) return ccP2(v.getUTCDate()) + '/' + ccP2(v.getUTCMonth() + 1) + '/' + v.getUTCFullYear();
  if (typeof v === 'number') {
    if (/\b(nis|cpf)\b/.test(r)) return String(Math.trunc(v)).padStart(11, '0');
    if (/\b(nasc|nascimento|data|dt|carimbo|timestamp)\b/.test(r) && v > 3000 && v < 80000) {
      const d = new Date(Date.UTC(1899, 11, 30) + Math.floor(v) * 86400000);
      return ccP2(d.getUTCDate()) + '/' + ccP2(d.getUTCMonth() + 1) + '/' + d.getUTCFullYear();
    }
    return Number.isInteger(v) ? String(v) : String(v);
  }
  if (typeof v === 'boolean') return v ? 'Sim' : 'Não';
  const s = ccLim(v);
  const iso = /^(\d{4})-(\d{2})-(\d{2})([ T][\d:.]+)?$/.exec(s);
  return iso ? iso[3] + '/' + iso[2] + '/' + iso[1] : s;
}
const ccRotulo = (s) => ccLim(s).replace(/\s*\(\d{1,2}\)\s*$/, '').replace(/\s*:\s*$/, '').trim();

// ------------------------------------------------------------------ leitura de uma aba
const ccTemTexto = (v) => v != null && String(v).trim() !== '';
const ccEhNumero = (v) => typeof v === 'number' || /^[\d.,\-\/: ]+$/.test(String(v).trim());
// linha do cabeçalho: a primeira, nas 30 primeiras, que tem quase tantas células quanto a linha mais cheia e é feita de texto
export function ccAcharCab(linhas) {
  const L = (linhas || []).slice(0, 30), cont = L.map((r) => (r || []).filter(ccTemTexto).length), max = Math.max(0, ...cont);
  if (max < 3) return -1;
  const minimo = Math.max(3, Math.ceil(max * 0.6));
  for (let i = 0; i < L.length; i++) {
    if (cont[i] < minimo) continue;
    const cel = (L[i] || []).filter(ccTemTexto);
    if (cel.filter((c) => !ccEhNumero(c)).length < cel.length * 0.7) continue;
    if (cel.filter((c) => /:\s*\d|\|/.test(String(c)) || String(c).length > 120).length > cel.length * 0.2) continue;   // linha de totais, não de títulos
    let seguintes = 0;
    for (let k = i + 1; k <= i + 4 && k < (linhas || []).length; k++) if (((linhas[k] || []).filter(ccTemTexto).length) >= 2) seguintes++;
    if (seguintes >= 1) return i;
  }
  return -1;
}

const NOMES_RESP = new Set(['responsaveis', 'responsavel', 'nome do responsavel', 'nome do responsavel familiar', 'nome responsavel', 'nome do responsavel pela matricula', 'responsavel familiar']);
const NOMES_DEP = new Set(['dependente', 'nome do dependente']);
const NOMES_PART = new Set(['nome', 'nome do participante', 'nome do aluno', 'nome completo', 'participante', 'beneficiario', 'nome do beneficiario']);
const NOMES_INTEG = new Set(['nome do integrante', 'integrante']);
function ccClasseColuna(rotulo) {
  const n = ccNorm(rotulo);
  if (NOMES_RESP.has(n)) return { t: 'nome', p: 'resp' };
  if (NOMES_DEP.has(n)) return { t: 'nome', p: 'dep' };
  if (NOMES_INTEG.has(n)) return { t: 'nome', p: 'int' };
  if (NOMES_PART.has(n)) return { t: 'nome', p: 'part' };
  if (/\b(cpf|nis|rg|rnm|documento)\b/.test(n) && !/\b(tipo|orgao|expedi\w*|termo|autorizacao|direito|imagem)\b/.test(n)) return { t: 'doc', resp: /responsavel/.test(n) };
  return null;
}
const PAPEL_ROTULO = { resp: 'Responsável', dep: 'Dependente', int: 'Integrante', part: 'Participante' };
const ccEhStatus = (v) => /^(cursando|cusando|cursano|concluid[oa]|desist\w*|evadid\w*|cancelad\w*|trancad\w*|aprovad\w*|reprovad\w*)\b/.test(ccNorm(v));
const ccStatus = (v) => { const n = ccNorm(v); return /^conclu/.test(n) ? 'Concluído' : /^cur?s/.test(n) ? 'Cursando' : ccTitulo(ccLim(v)); };

// ------------------------------------------------------------------ índice
// fontes: [{ nome, abas: [{ nome, linhas }] }]  ->  índice
export function ccIndexar(fontes, opcoes) {
  const hoje = (opcoes && opcoes.hoje) || new Date();
  const ind = { registros: [], pessoas: new Map(), docs: new Map(), respDeps: new Map(), depResp: new Map(), cursos: new Map(), rotulos: new Map(), avisos: [], resumo: null, hoje };
  const vistos = new Set();
  let repetidas = 0, semPessoa = 0, semMarca = 0;
  const abasLidas = [];

  const pessoa = (nome, papel) => {
    const chave = ccNorm(nome); if (!chave) return null;
    let p = ind.pessoas.get(chave);
    if (!p) { p = { chave, nome: ccTitulo(nome), papeis: new Set(), docs: new Set(), proprios: [], vinculados: [] }; ind.pessoas.set(chave, p); }
    if (papel) p.papeis.add(papel);
    return p;
  };
  const ligar = (mapa, a, b) => { let s = mapa.get(a); if (!s) mapa.set(a, s = new Set()); s.add(b); };

  (fontes || []).forEach((fonte) => (fonte.abas || []).forEach((aba) => {
    const linhas = aba.linhas || [], h = ccAcharCab(linhas);
    if (h < 0) return;
    const cab = (linhas[h] || []).map(ccRotulo), nCab = cab.map(ccNorm);
    const larg = cab.length, classes = cab.map(ccClasseColuna);
    const iLinha = nCab.findIndex((n) => /^n da linha$/.test(n) || /^no da linha$/.test(n));
    const ehRep = iLinha >= 0 && nCab.some((n) => /^nis do responsavel/.test(n));
    const iNisResp = nCab.findIndex((n) => /^nis do responsavel/.test(n));
    const ehIntegrante = (n) => /integrante|tipo de nao cumprimento|^motivo/.test(n);
    const temNome = classes.some((c) => c && c.t === 'nome');
    if (!temNome) return;

    // colunas de oficina: matriz de "cursando/concluído"
    const colCurso = [];
    for (let j = 0; j < larg; j++) {
      if (!cab[j]) continue;
      let n = 0, ok = 0;
      for (let i = h + 1; i < linhas.length; i++) { const v = linhas[i] && linhas[i][j]; if (ccTemTexto(v)) { n++; if (ccEhStatus(v)) ok++; } }
      if (n >= 1 && ok >= n * 0.8) colCurso.push(j);
    }
    const matriz = colCurso.length >= 2 ? colCurso : [];
    const iAtiv = nCab.findIndex((n) => /^atividade/.test(n));
    const iHor = nCab.findIndex((n) => /^horario/.test(n));
    const nomeCurso = new Map();
    if (matriz.length) {
      const usos = new Map();
      for (let i = h + 1; i < linhas.length; i++) matriz.forEach((j) => {
        if (!linhas[i] || !ccTemTexto(linhas[i][j]) || iAtiv < 0) return;
        const a = ccLim(linhas[i][iAtiv]).toUpperCase(); if (!a) return;
        const g = usos.get(j) || new Map(); g.set(a, (g.get(a) || 0) + 1); usos.set(j, g);
      });
      const tomados = new Set();
      matriz.forEach((j) => {
        const slug = cab[j].replace(/_/g, ' '), tok = ccNorm(slug).split(' ')[0] || '';
        let melhor = '', n = 0; const g = usos.get(j);
        if (g) for (const [a, c] of g) if (ccNorm(a).startsWith(tok.slice(0, 5)) && c > n) { n = c; melhor = a; }
        let nome = ccTitulo(melhor || slug).replace(/\b(Ii|Iii)\b/g, (m) => m.toUpperCase());
        if (tomados.has(ccNorm(nome))) nome = ccTitulo(slug).replace(/\b(Ii|Iii)\b/g, (m) => m.toUpperCase());
        if (tomados.has(ccNorm(nome))) nome += ' (' + cab[j] + ')';
        tomados.add(ccNorm(nome)); nomeCurso.set(j, nome);
      });
    }

    let base = null, lidas = 0;
    for (let i = h + 1; i < linhas.length; i++) {
      const r = linhas[i] || [];
      if ((r.filter(ccTemTexto).length) < 2) continue;
      let vals = cab.map((rot, j) => ccValor(r[j], rot));
      if (ehRep) {   // linha de continuação: só o integrante; o resto da família vem da linha de cima
        const cont = !vals[iLinha] && !vals[iNisResp];
        if (cont && base) vals = vals.map((v, j) => (v === '' && !ehIntegrante(nCab[j]) ? base[j] : v));
        else if (!cont) base = vals.slice();
      }
      const campos = [];
      vals.forEach((v, j) => { if (v !== '' && cab[j] && j !== iLinha) campos.push([cab[j], v]); });
      if (campos.length < 2) continue;
      const assin = ccNorm(campos.map((c) => c[0] + '=' + c[1]).join('|'));
      if (vistos.has(assin)) { repetidas++; continue; }
      vistos.add(assin);

      const nomes = {}, docsLinha = [];
      vals.forEach((v, j) => {
        const c = classes[j]; if (!c || v === '') return;
        if (c.t === 'nome' && !nomes[c.p]) nomes[c.p] = v;
        if (c.t === 'doc') { const d = ccDig(v); if (d.length >= 6) docsLinha.push({ rot: cab[j], d, resp: c.resp }); }
      });
      const papelDono = nomes.int ? 'int' : nomes.part ? 'part' : nomes.dep ? 'dep' : nomes.resp ? 'resp' : null;
      if (!papelDono) { semPessoa++; continue; }
      const dono = pessoa(nomes[papelDono], PAPEL_ROTULO[papelDono]);
      const resp = nomes.resp && papelDono !== 'resp' ? pessoa(nomes.resp, 'Responsável') : null;
      const reg = { id: ind.registros.length, arquivo: fonte.nome || '', aba: aba.nome || '', linha: i + 1, campos, dono: dono.chave, papel: PAPEL_ROTULO[papelDono], resp: resp && resp.chave !== dono.chave ? resp.chave : null };
      ind.registros.push(reg); lidas++;
      dono.proprios.push(reg.id);
      if (reg.resp) { resp.vinculados.push(reg.id); ligar(ind.respDeps, reg.resp, dono.chave); ligar(ind.depResp, dono.chave, reg.resp); }
      docsLinha.forEach((d) => {
        const alvo = d.resp && resp ? resp : dono;
        alvo.docs.add(d.d); ligar(ind.docs, d.d, alvo.chave);
      });
      campos.forEach((c) => { const n = ccNorm(c[0]); if (!ind.rotulos.has(n)) ind.rotulos.set(n, c[0]); });

      if (matriz.length) {
        let marcou = false;
        matriz.forEach((j) => {
          if (!ccTemTexto(r[j]) || !ccEhStatus(r[j])) return;
          marcou = true;
          const nome = nomeCurso.get(j);
          let c = ind.cursos.get(ccNorm(nome)); if (!c) ind.cursos.set(ccNorm(nome), c = { nome, partic: [], repetidos: 0 });
          const situacao = ccStatus(r[j]);
          if (c.partic.some((x) => x.chave === dono.chave && x.situacao === situacao)) { c.repetidos++; return; }
          c.partic.push({ chave: dono.chave, nome: dono.nome, situacao, horario: iHor >= 0 ? ccTitulo(ccLim(vals[iHor])) : '', atividade: iAtiv >= 0 ? ccTitulo(ccLim(vals[iAtiv])) : '', registro: reg.id });
        });
        if (!marcou) semMarca++;
      }
    }
    abasLidas.push({ arquivo: fonte.nome || '', aba: aba.nome || '', registros: lidas });
  }));

  if (repetidas) ind.avisos.push(repetidas + ' linha(s) idêntica(s) a outra (inclusive entre abas) foram contadas uma vez só.');
  if (semMarca) ind.avisos.push(semMarca + ' inscrição(ões) em oficina sem "cursando/concluído" marcado não entram nos cursos (aparecem na ficha da pessoa).');
  if (semPessoa) ind.avisos.push(semPessoa + ' linha(s) sem nome de pessoa foram ignoradas.');
  ind.resumo = { registros: ind.registros.length, pessoas: ind.pessoas.size, cursos: ind.cursos.size, repetidas, semPessoa, semMarca, abas: abasLidas };
  return ind;
}

// ------------------------------------------------------------------ busca de pessoas
const ccPalavras = (s) => ccNorm(s).split(' ').filter(Boolean);
export function ccBuscarPessoas(ind, consulta, max) {
  const lim = max > 0 ? max : 60, q = ccLim(consulta);
  if (!ind || !q) return [];
  const dq = ccDig(q), ehDoc = dq.length >= 5 && !/[a-z]{3,}/i.test(q);
  const saida = [];
  if (ehDoc) {
    const achadas = new Set();
    for (const [d, chaves] of ind.docs) if (d === dq || (dq.length >= 6 && d.includes(dq))) chaves.forEach((k) => achadas.add(k));
    achadas.forEach((k) => saida.push({ p: ind.pessoas.get(k), score: 3 }));
  } else {
    const nq = ccNorm(q), todas = ccPalavras(q), tok = todas.filter((t) => !ccMINUSC.has(t));
    if (!tok.length) return [];
    for (const p of ind.pessoas.values()) {
      const pal = p.chave.split(' ');
      if (!tok.every((t) => pal.some((w) => w.startsWith(t)) || (t.length >= 4 && p.chave.includes(t)))) continue;
      saida.push({ p, score: p.chave === nq ? 4 : p.chave.startsWith(nq) ? 3 : tok.every((t) => pal.some((w) => w.startsWith(t))) ? 2 : 1 });
    }
  }
  saida.sort((a, b) => b.score - a.score || ccOrd(a.p.nome, b.p.nome));
  return saida.slice(0, lim).map(({ p }) => ccResumoPessoa(ind, p));
}
export function ccResumoPessoa(ind, p) {
  const cursos = [];
  for (const c of ind.cursos.values()) c.partic.forEach((x) => { if (x.chave === p.chave) cursos.push(c.nome); });
  return { chave: p.chave, nome: p.nome, papeis: Array.from(p.papeis), registros: p.proprios.length, cursos, docs: Array.from(p.docs) };
}

// ------------------------------------------------------------------ perfil rápido (para os cursos e a ficha)
const CLASSES = [
  ['sexo', /^(genero|sexo)$/], ['idade', /^idade$/], ['nascimento', /(dt nasc|data nasc|data de nasc|nascimento)/], ['bairro', /^bairro$/], ['condominio', /^condominio$/], ['matriculado', /^matriculado$/],
  ['escola', /^(?:(?:nome|da) )*escola$/], ['contato', /^(contato|contato do responsavel|contato responsavel|telefone)/], ['renda', /^renda familiar/], ['escolaridade', /^escolaridade$/]
];
function ccPrimeiro(ind, chave, classe) {
  const re = CLASSES.filter((c) => c[0] === classe)[0][1], p = ind.pessoas.get(chave); if (!p) return '';
  for (const id of p.proprios) for (const [rot, v] of ind.registros[id].campos) if (re.test(ccNorm(rot))) return v;
  return '';
}
export function ccIdade(ind, chave) {
  const t = ccPrimeiro(ind, chave, 'idade'), m = /(\d{1,3})/.exec(t);
  if (m && !/mes/i.test(t)) return Number(m[1]);
  const n = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(ccPrimeiro(ind, chave, 'nascimento'));
  if (!n) return null;
  const h = ind.hoje; let a = h.getUTCFullYear() - Number(n[3]);
  if (h.getUTCMonth() + 1 < Number(n[2]) || (h.getUTCMonth() + 1 === Number(n[2]) && h.getUTCDate() < Number(n[1]))) a--;
  return a >= 0 && a < 110 ? a : null;
}
const ccFaixa = (i) => (i == null ? 'Não informada' : i < 6 ? '00 a 05 anos' : i < 12 ? '06 a 11 anos' : i < 15 ? '12 a 14 anos' : i < 18 ? '15 a 17 anos' : i < 30 ? '18 a 29 anos' : i < 40 ? '30 a 39 anos' : i < 50 ? '40 a 49 anos' : '50 anos ou mais');
export function ccPerfil(ind, chave) {
  const resps = Array.from(ind.depResp.get(chave) || []);
  const doResp = (cl) => { for (const r of resps) { const v = ccPrimeiro(ind, r, cl); if (v) return v; } return ''; };
  const idade = ccIdade(ind, chave);
  const doDep = (cl) => { for (const d of ind.respDeps.get(chave) || []) { const v = ccPrimeiro(ind, d, cl); if (v) return v; } return ''; };
  return {
    sexo: ccPrimeiro(ind, chave, 'sexo'), idade, faixa: ccFaixa(idade), nascimento: ccPrimeiro(ind, chave, 'nascimento'),
    // o cadastro do CAS só tem bairro e condomínio nos dependentes: o responsável recebe o dos dependentes (mesma família)
    bairro: ccPrimeiro(ind, chave, 'bairro') || doResp('bairro') || doDep('bairro'), condominio: ccPrimeiro(ind, chave, 'condominio') || doResp('condominio') || doDep('condominio'),
    matriculado: ccPrimeiro(ind, chave, 'matriculado'), escola: ccPrimeiro(ind, chave, 'escola'),
    responsavel: resps.map((r) => ind.pessoas.get(r).nome).join('; '), contato: ccPrimeiro(ind, chave, 'contato') || doResp('contato'),
    renda: ccPrimeiro(ind, chave, 'renda') || doResp('renda')
  };
}

// ------------------------------------------------------------------ ficha da pessoa (todos os dados)
export function ccFicha(ind, chave) {
  const p = ind && ind.pessoas.get(chave); if (!p) return null;
  const origem = (r) => r.arquivo + ' › ' + r.aba + ' (linha ' + r.linha + ')';
  const cartao = [], vistoCartao = new Set();
  p.proprios.forEach((id) => ind.registros[id].campos.forEach(([rot, v]) => { const k = ccNorm(rot) + '|' + ccNorm(v); const kr = ccNorm(rot); if (vistoCartao.has(kr)) return; vistoCartao.add(kr); cartao.push([rot, v]); void k; }));
  const registros = p.proprios.map((id) => { const r = ind.registros[id]; return { origem: origem(r), arquivo: r.arquivo, aba: r.aba, linha: r.linha, papel: r.papel, campos: r.campos }; });
  const vinculados = p.vinculados.map((id) => { const r = ind.registros[id]; return { origem: origem(r), arquivo: r.arquivo, aba: r.aba, linha: r.linha, papel: 'Registro de ' + ind.pessoas.get(r.dono).nome + ' (' + r.papel.toLowerCase() + ')', de: r.dono, campos: r.campos }; });
  const familia = [], ja = new Set([p.chave]);
  const add = (k, rel) => { if (ja.has(k)) return; ja.add(k); familia.push({ chave: k, nome: ind.pessoas.get(k).nome, relacao: rel }); };
  (ind.depResp.get(p.chave) || new Set()).forEach((r) => add(r, 'Responsável'));
  (ind.respDeps.get(p.chave) || new Set()).forEach((d) => add(d, 'Dependente'));
  (ind.depResp.get(p.chave) || new Set()).forEach((r) => (ind.respDeps.get(r) || new Set()).forEach((d) => add(d, 'Irmão(ã) / mesmo responsável')));
  const cursos = [];
  for (const c of ind.cursos.values()) c.partic.forEach((x) => { if (x.chave === p.chave) cursos.push({ curso: c.nome, situacao: x.situacao, horario: x.horario, quem: p.nome, chave: p.chave }); else if (ja.has(x.chave) && ind.respDeps.get(p.chave) && ind.respDeps.get(p.chave).has(x.chave)) cursos.push({ curso: c.nome, situacao: x.situacao, horario: x.horario, quem: x.nome, chave: x.chave }); });
  return { chave: p.chave, nome: p.nome, papeis: Array.from(p.papeis), docs: Array.from(p.docs), perfil: ccPerfil(ind, p.chave), cartao, registros, vinculados, familia, cursos };
}

// ficha -> linhas para planilha / CSV: Seção | Origem | Campo | Valor
export function ccFichaAoa(f) {
  const l = [['Seção', 'Origem', 'Campo', 'Valor']];
  l.push(['Pessoa', '', 'Nome', f.nome]); l.push(['Pessoa', '', 'Papéis', f.papeis.join(', ')]);
  f.docs.forEach((d) => l.push(['Pessoa', '', 'Documento (só dígitos)', d]));
  f.familia.forEach((x) => l.push(['Família', '', x.relacao, x.nome]));
  f.cursos.forEach((c) => l.push(['Cursos', c.quem, c.curso, c.situacao + (c.horario ? ' · ' + c.horario : '')]));
  f.registros.forEach((r) => r.campos.forEach(([k, v]) => l.push([r.papel, r.origem, k, v])));
  f.vinculados.forEach((r) => r.campos.forEach(([k, v]) => l.push([r.papel, r.origem, k, v])));
  return l;
}
export function ccFichaTexto(f) {
  const t = [f.nome + (f.papeis.length ? ' — ' + f.papeis.join(', ') : '')];
  f.cartao.forEach(([k, v]) => t.push(k + ': ' + v));
  if (f.familia.length) t.push('Família: ' + f.familia.map((x) => x.nome + ' (' + x.relacao.toLowerCase() + ')').join('; '));
  if (f.cursos.length) t.push('Cursos: ' + f.cursos.map((c) => c.curso + ' — ' + c.situacao + (c.quem !== f.nome ? ' (' + c.quem + ')' : '')).join('; '));
  return t.join('\n');
}

// ------------------------------------------------------------------ cursos
export function ccBuscarCursos(ind, consulta) {
  if (!ind) return [];
  const tok = ccPalavras(consulta), lista = [];
  for (const c of ind.cursos.values()) {
    const n = ccNorm(c.nome);
    if (tok.length && !tok.every((t) => n.includes(t) || n.split(' ').some((w) => w.startsWith(t.slice(0, 5)) && t.length >= 5))) continue;
    lista.push(ccResumoCurso(c));
  }
  return lista.sort((a, b) => ccOrd(a.nome, b.nome));
}
function ccResumoCurso(c) {
  const cont = (s) => c.partic.filter((x) => x.situacao === s).length;
  return { nome: c.nome, chave: ccNorm(c.nome), total: c.partic.length, cursando: cont('Cursando'), concluido: cont('Concluído') };
}
const ccContar = (itens) => { const m = new Map(); itens.forEach((v) => { const k = v || 'Não informado'; m.set(k, (m.get(k) || 0) + 1); }); return Array.from(m.entries()).sort((a, b) => b[1] - a[1] || ccOrd(a[0], b[0])); };

export function ccCurso(ind, chaveCurso) {
  const c = ind && ind.cursos.get(chaveCurso); if (!c) return null;
  const partic = c.partic.map((x) => { const pf = ccPerfil(ind, x.chave); return Object.assign({ chave: x.chave, nome: x.nome, situacao: x.situacao, horario: x.horario, atividade: x.atividade, papel: Array.from(ind.pessoas.get(x.chave).papeis).join(', '), docs: Array.from(ind.pessoas.get(x.chave).docs) }, pf); })
    .sort((a, b) => ccOrd(a.nome, b.nome));
  const resumo = [
    ['Situação', ccContar(partic.map((x) => x.situacao))], ['Horário', ccContar(partic.map((x) => x.horario))], ['Sexo', ccContar(partic.map((x) => x.sexo ? ccTitulo(x.sexo) : ''))],
    ['Faixa etária', ccContar(partic.map((x) => x.faixa))], ['Bairro', ccContar(partic.map((x) => x.bairro ? ccTitulo(x.bairro) : ''))], ['Quem participa', ccContar(partic.map((x) => x.papel))]
  ];
  return Object.assign(ccResumoCurso(c), { participantes: partic, resumo, repetidos: c.repetidos });
}
const CURSO_COLS = [['Nome', 'nome'], ['Situação', 'situacao'], ['Horário', 'horario'], ['Atividade na inscrição', 'atividade'], ['Quem é', 'papel'], ['Sexo', 'sexo'], ['Idade', 'idade'], ['Faixa etária', 'faixa'], ['Nascimento', 'nascimento'], ['Bairro', 'bairro'], ['Escola', 'escola'], ['Responsável', 'responsavel'], ['Contato', 'contato'], ['Renda familiar', 'renda']];
// curso -> abas de planilha: "Participantes" (uma linha por pessoa) e "Resumo"
export function ccCursoAbas(c) {
  const part = [CURSO_COLS.map((x) => x[0])].concat(c.participantes.map((p) => CURSO_COLS.map((x) => (p[x[1]] == null ? '' : p[x[1]]))));
  const res = [['Curso', c.nome], ['Participantes', c.total], ['Cursando', c.cursando], ['Concluído', c.concluido], []];
  c.resumo.forEach(([t, lista]) => { res.push([t, 'Quantidade']); lista.forEach(([k, n]) => res.push([k, n])); res.push([]); });
  return [{ nome: 'Participantes', aoa: part }, { nome: 'Resumo', aoa: res }];
}
export function ccCursoTexto(c) {
  const t = [c.nome + ': ' + c.total + ' participante(s) — ' + c.cursando + ' cursando, ' + c.concluido + ' concluído(s)'];
  c.resumo.forEach(([k, lista]) => { if (lista.length) t.push(k + ': ' + lista.slice(0, 8).map(([a, n]) => a + ' ' + n).join(', ')); });
  return t.join('\n');
}

// ------------------------------------------------------------------ busca por campo ("bairro Pricumã", "escola ...")
export function ccBuscarCampo(ind, campo, valor, max) {
  if (!ind) return null;
  const nc = ccNorm(campo), nv = ccNorm(valor); if (!nc || !nv) return null;
  const rots = Array.from(ind.rotulos.keys()).filter((r) => r === nc || r.startsWith(nc + ' ') || r.startsWith(nc));
  if (!rots.length) return null;
  const achadas = new Map();
  ind.registros.forEach((r) => r.campos.forEach(([k, v]) => { if (rots.indexOf(ccNorm(k)) >= 0 && ccNorm(v).includes(nv)) achadas.set(r.dono, v); }));
  const pessoas = Array.from(achadas.keys()).map((k) => Object.assign(ccResumoPessoa(ind, ind.pessoas.get(k)), { valor: achadas.get(k) })).sort((a, b) => ccOrd(a.nome, b.nome));
  return { campo: ind.rotulos.get(rots[0]), valor: ccLim(valor), total: pessoas.length, pessoas: pessoas.slice(0, max > 0 ? max : 200) };
}

// ------------------------------------------------------------------ comando de texto
// "ficha de Maria", "curso balé", "cursos", "cpf 123...", "bairro Pricumã" ou só o nome.
export function ccComando(ind, texto, max) {
  const t = ccLim(texto);
  const vazio = { tipo: 'vazio', consulta: t, pessoas: [], cursos: [], campo: null };
  if (!ind || !t) return vazio;
  let m;
  if (/^(?:todos os |listar |ver |mostrar )?(?:cursos|oficinas|turmas)$/i.test(t)) return { tipo: 'cursos', consulta: t, pessoas: [], cursos: ccBuscarCursos(ind, ''), campo: null };
  if ((m = /^(?:curso|oficina|turma|atividade)s?\s*(?:de|da|do|:)?\s*(.+)$/i.exec(t))) return { tipo: 'cursos', consulta: m[1], pessoas: [], cursos: ccBuscarCursos(ind, m[1]), campo: null };
  if ((m = /^(?:cpf|nis|rg|doc(?:umento)?)\s*:?\s*(.+)$/i.exec(t))) return { tipo: 'pessoas', consulta: m[1], pessoas: ccBuscarPessoas(ind, m[1], max), cursos: [], campo: null };
  if ((m = /^(?:ficha|dados|pessoa|nome|buscar|procurar|achar|quem [ée])\s*(?:de|da|do|:)?\s*(.+)$/i.exec(t))) return { tipo: 'pessoas', consulta: m[1], pessoas: ccBuscarPessoas(ind, m[1], max), cursos: [], campo: null };
  if ((m = /^([^\s:=]+)\s*[:=]\s*(.+)$/.exec(t) || /^(\S+)\s+(?:(?:em|de|da|do)\s+)?(.+)$/.exec(t))) {
    const c = ccBuscarCampo(ind, m[1], m[2], max);
    if (c && c.total) return { tipo: 'campo', consulta: t, pessoas: c.pessoas, cursos: [], campo: c };
  }
  const pessoas = ccBuscarPessoas(ind, t, max), cursos = ccBuscarCursos(ind, t);
  return { tipo: pessoas.length ? 'pessoas' : cursos.length ? 'cursos' : 'vazio', consulta: t, pessoas, cursos: pessoas.length > 3 ? [] : cursos, campo: null };
}

export function ccResumoTexto(ind) {
  if (!ind || !ind.resumo) return '';
  const r = ind.resumo, f = (n) => Number(n).toLocaleString('pt-BR');
  return f(r.pessoas) + ' pessoas, ' + f(r.registros) + ' registros e ' + f(r.cursos) + ' cursos lidos de ' + f(r.abas.length) + ' abas.';
}

// ------------------------------------------------------------------ modelos para PDF e planilha da lista
// Cada modelo é { nomeBase, titulo, subtitulo, orientacao, secoes: [{ titulo, tipo: 'pares' | 'tabela' | 'texto', cab, linhas, texto }] }.
// O desenho do PDF fica em console/ferramentas.js (jsPDF no aparelho); aqui só o conteúdo, para testar sem navegador.
// op.contato = false tira documentos e telefone/contato (CPF, NIS, RG, telefone, celular, WhatsApp, e-mail).
const ccEhDoc = (rot) => /\b(cpf|nis|rg|documentos?|identidade)\b/.test(ccNorm(rot));
const ccEhContato = (rot) => /\b(telefone|celular|contato|whatsapp|email|e mail)\b/.test(ccNorm(rot));
const ccOpPdf = (op) => Object.assign({ completa: true, contato: true, cpf: true }, op);
// 11 dígitos aparecem como 000.000.000-00; outros tamanhos ficam como estão
const ccDocFmt = (d) => (/^\d{11}$/.test(d) ? d.replace(/(\d{3})(\d{3})(\d{3})(\d{2})/, '$1.$2.$3-$4') : d);
const ccDocs = (docs) => (docs || []).map(ccDocFmt).join(', ');
const ccTxt = (v) => (v == null ? '' : String(v));

export function ccFichaPdf(f, op) {
  op = ccOpPdf(op);
  if (!f) return null;
  const pf = f.perfil || {}, ok = (rot) => (op.contato || !ccEhContato(rot)) && (op.cpf || !ccEhDoc(rot));
  const resumo = [['Papéis', f.papeis.join(', ')], op.cpf && f.docs.length ? ['CPF / documento', ccDocs(f.docs)] : null, ['Sexo', pf.sexo], ['Idade', pf.idade == null ? '' : pf.idade + ' anos'],
    ['Nascimento', pf.nascimento], ['Bairro', pf.bairro], ['Escola', pf.escola], ['Responsável', pf.responsavel], op.contato ? ['Contato', pf.contato] : null, ['Renda familiar', pf.renda]]
    .filter((x) => x && ccTemTexto(x[1])).map((x) => [x[0], ccTxt(x[1])]);
  const secoes = [{ titulo: 'Resumo', tipo: 'pares', linhas: resumo }];
  if (f.familia.length) secoes.push({ titulo: 'Família (' + f.familia.length + ')', tipo: 'tabela', cab: ['Nome', 'Relação'], linhas: f.familia.map((x) => [x.nome, x.relacao]) });
  if (f.cursos.length) secoes.push({ titulo: 'Cursos (' + f.cursos.length + ')', tipo: 'tabela', cab: ['Curso', 'Situação', 'Horário', 'Quem'], linhas: f.cursos.map((c) => [c.curso, c.situacao, c.horario, c.quem]) });
  if (op.completa) {
    f.registros.forEach((r) => secoes.push({ titulo: r.papel + ' · ' + r.origem, tipo: 'pares', linhas: r.campos.filter(([k]) => ok(k)).map(([k, v]) => [k, ccTxt(v)]) }));
    f.vinculados.forEach((r) => secoes.push({ titulo: r.papel + ' · ' + r.origem, tipo: 'pares', linhas: r.campos.filter(([k]) => ok(k)).map(([k, v]) => [k, ccTxt(v)]) }));
  }
  return { nomeBase: 'Ficha - ' + f.nome, titulo: f.nome, subtitulo: 'Ficha da pessoa' + (f.papeis.length ? ' · ' + f.papeis.join(', ') : '') + (op.completa ? '' : ' · versão resumida'), orientacao: 'retrato', secoes: secoes.filter((x) => x.tipo === 'texto' || x.linhas.length) };
}

export function ccCursoPdf(c, op) {
  op = ccOpPdf(op);
  if (!c) return null;
  const dist = [];
  c.resumo.forEach(([t, lista]) => lista.slice(0, 8).forEach(([k, n], i) => dist.push([i === 0 ? t : '', k, n])));
  const cab = ['Nome'].concat(op.cpf ? ['CPF / documento'] : []).concat(['Situação', 'Horário', 'Sexo', 'Idade', 'Bairro', 'Responsável']).concat(op.contato ? ['Contato'] : []);
  const linhas = c.participantes.map((p) => [p.nome].concat(op.cpf ? [ccDocs(p.docs)] : []).concat([p.situacao, p.horario, p.sexo, p.idade == null ? '' : p.idade, p.bairro, p.responsavel]).concat(op.contato ? [p.contato] : []).map(ccTxt));
  const secoes = [{ titulo: 'Resumo', tipo: 'pares', linhas: [['Participantes', ccTxt(c.total)], ['Cursando', ccTxt(c.cursando)], ['Concluído', ccTxt(c.concluido)]] }];
  if (dist.length) secoes.push({ titulo: 'Quem participa', tipo: 'tabela', cab: ['Quesito', 'Item', 'Qtd'], linhas: dist.map((l) => l.map(ccTxt)) });
  secoes.push({ titulo: 'Participantes (' + c.participantes.length + ')', tipo: 'tabela', cab, linhas });
  return { nomeBase: 'Curso - ' + c.nome, titulo: c.nome, subtitulo: 'Curso · ' + c.total + ' participante(s)', orientacao: 'paisagem', secoes };
}

// Lista de uma busca (pessoas, cursos ou campo) -> abas de planilha: { nome, cab, linhas }
export function ccListaAbas(r, op) {
  op = ccOpPdf(op);
  if (!r || r.tipo === 'vazio') return [];
  const abas = [];
  if (r.pessoas && r.pessoas.length) {
    const cab = ['Nome', 'Papéis', 'Cursos'].concat(op.cpf ? ['CPF / documento'] : []).concat(r.campo ? [r.campo.campo] : []);
    abas.push({ nome: 'Pessoas', cab, linhas: r.pessoas.map((p) => [p.nome, p.papeis.join(', '), (p.cursos || []).join(', ')].concat(op.cpf ? [ccDocs(p.docs)] : []).concat(r.campo ? [ccTxt(p.valor)] : [])) });
  }
  if (r.cursos && r.cursos.length) abas.push({ nome: 'Cursos', cab: ['Curso', 'Participantes', 'Cursando', 'Concluído'], linhas: r.cursos.map((c) => [c.nome, c.total, c.cursando, c.concluido]) });
  return abas;
}
export function ccListaPdf(r, op) {
  const abas = ccListaAbas(r, op);
  if (!abas.length) return null;
  const total = (r.pessoas ? r.pessoas.length : 0) + (r.cursos ? r.cursos.length : 0);
  const tit = { Pessoas: 'Pessoas', Cursos: 'Cursos' };
  return {
    nomeBase: 'Busca - ' + r.consulta, titulo: 'Resultado da busca', subtitulo: 'Busca: "' + r.consulta + '"' + (r.campo ? ' · ' + r.campo.campo : '') + ' · ' + total + ' resultado(s)', orientacao: 'paisagem',
    secoes: abas.map((a) => ({ titulo: tit[a.nome] + ' (' + a.linhas.length + ')', tipo: 'tabela', cab: a.cab, linhas: a.linhas.map((l) => l.map(ccTxt)) }))
  };
}
