// Busca do chat: nomes parecidos (grafia e erro de digitação) e filtros combinados ("meninas do balé no Pricumã", "aniversariantes de dezembro").
// Módulo puro, no aparelho: sem IA e sem rede. Usa o índice de shared/consulta-cadastro.mjs. Testes: `node --test tests/busca-chat-avancada.test.mjs`.
import { ccNorm, ccPerfil, ccResumoPessoa } from './consulta-cadastro.mjs';

// ------------------------------------------------------------------ nomes parecidos
const BCF_LIGA = new Set(['de', 'da', 'do', 'das', 'dos', 'e']);
// Mesma pronúncia, grafias diferentes: Thiago/Tiago, Souza/Sousa, Luiz/Luis, Matheus/Mateus, Heloísa/Eloisa, Kaio/Caio, Rafaella/Rafaela
export function bcfSom(palavra) {
  return String(palavra).replace(/ph/g, 'f').replace(/th/g, 't').replace(/y/g, 'i').replace(/w/g, 'v').replace(/k/g, 'c').replace(/^h/, '').replace(/ch|sh/g, 'x')
    .replace(/sc(?=[ei])/g, 's').replace(/c(?=[ei])/g, 's').replace(/g(?=[ei])/g, 'j').replace(/z/g, 's').replace(/m$/, 'n').replace(/(.)\1+/g, '$1');
}
// distância de edição (com troca de letras vizinhas), parando quando passa de `max`
function bcfDistancia(a, b, max) {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  let antes = null, linha = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const nova = [i]; let menor = i;
    for (let j = 1; j <= b.length; j++) {
      let v = Math.min(linha[j] + 1, nova[j - 1] + 1, linha[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (antes && i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) v = Math.min(v, antes[j - 2] + 1);
      nova.push(v); if (v < menor) menor = v;
    }
    if (menor > max) return max + 1;
    antes = linha; linha = nova;
  }
  return linha[b.length];
}
// Só para quando a busca exata não achou. nivel 0 = mesma pronúncia; 1+ = erro de digitação. Devolve [{ chave, nivel }] dos melhores.
export function bcfParecidos(ind, consulta, max) {
  const tok = ccNorm(consulta).split(' ').filter((t) => t && !BCF_LIGA.has(t));
  if (!tok.length || tok.length > 6 || tok.some((t) => /\d/.test(t)) || tok.join('').length < 4) return [];
  const sons = tok.map(bcfSom), achados = [];
  for (const p of ind.pessoas.values()) {
    const pal = p.chave.split(' ').filter((w) => !BCF_LIGA.has(w)), psons = pal.map(bcfSom), usadas = new Set();
    let nivel = 0, ok = true;
    for (let i = 0; i < tok.length && ok; i++) {
      const tol = tok[i].length >= 8 ? 2 : tok[i].length >= 4 ? 1 : 0;
      let melhor = 99, qual = -1;
      pal.forEach((w, j) => {
        if (usadas.has(j)) return;
        const d = w === tok[i] || psons[j] === sons[i] ? 0 : tol ? bcfDistancia(sons[i], psons[j], tol) : 99;
        if (d <= tol && d < melhor) { melhor = d; qual = j; }
      });
      if (qual < 0) ok = false; else { usadas.add(qual); nivel += melhor; }
    }
    if (ok && nivel <= 2) achados.push({ chave: p.chave, nivel });
  }
  if (!achados.length) return [];
  const menor = Math.min(...achados.map((a) => a.nivel));
  return achados.filter((a) => a.nivel === menor).sort((a, b) => a.chave.localeCompare(b.chave, 'pt-BR')).slice(0, max > 0 ? max : 15);
}

// ------------------------------------------------------------------ filtros combinados
const BCF_MESES = ['janeiro', 'fevereiro', 'marco', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
const BCF_MES_NOME = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
// palavras que não mudam o filtro; qualquer outra palavra que sobre faz o pedido NÃO ser tratado como filtro
const BCF_NEUTRAS = new Set(['quem', 'quais', 'que', 'sao', 'esta', 'estao', 'tem', 'ha', 'existe', 'existem', 'temos', 'as', 'os', 'a', 'o', 'e', 'de', 'da', 'do', 'das', 'dos', 'no', 'na', 'nos', 'nas', 'em', 'ao', 'aos', 'com', 'um', 'uma', 'me', 'por', 'favor', 'paulus', 'pode', 'voce', 'quero', 'preciso', 'gostaria',
  'listar', 'liste', 'lista', 'listagem', 'relacao', 'mostrar', 'mostre', 'mostra', 'ver', 'veja', 'buscar', 'busque', 'busca', 'procurar', 'procure', 'procura', 'achar', 'ache', 'acha', 'todos', 'todas', 'planilha', 'cadastro', 'cadastrados', 'cadastradas',
  'mora', 'moram', 'morador', 'moradores', 'residem', 'reside', 'bairro', 'escola', 'estuda', 'estudam', 'faz', 'fazem', 'fazendo', 'participa', 'participam', 'participando', 'inscrito', 'inscritos', 'inscrita', 'inscritas', 'matriculado', 'matriculados', 'matriculada', 'matriculadas', 'curso', 'cursos', 'oficina', 'oficinas', 'turma', 'atividade', 'aula', 'aulas', 'idade', 'anos', 'ano', 'turno', 'periodo', 'horario', 'pela', 'pelo', 'nascidos', 'nascidas', 'ou', 'mas', 'tambem', 'informado', 'informada', 'preenchido', 'preenchida', 'registrado', 'registrada', 'desses', 'destes', 'dessas', 'destas', 'deles', 'delas', 'entre', 'eles', 'elas', 'so', 'somente', 'apenas', 'agora', 'qual']);
// o que pode estar em branco na planilha (“quem está sem telefone”)
const BCF_FALTAS = [['doc', 'cpf|nis|rg|documentos?', 'sem CPF/documento'], ['contato', 'telefones?|contatos?|celular|whatsapp', 'sem telefone'], ['escola', 'escola', 'sem escola'], ['bairro', 'bairro', 'sem bairro'], ['nascimento', 'idade|nascimento|data de nascimento', 'sem idade'], ['curso', '(?:nenhum |nenhuma )?(?:cursos?|oficinas?|atividades?)(?: nenhum| nenhuma)?', 'sem curso']];
const BCF_SUBSTANTIVOS = [
  ['pessoas', /\b(?:pessoas?|usuarios?|alunos?|alunas?|participantes?|inscritos?|inscritas?|beneficiarios?)\b/],
  ['dependentes', /\bdependentes?\b/], ['responsaveis', /\bresponsaveis\b/]
];

const BCF_NIVEL = / (?:i|ii|iii|iv|1|2|3)$/;
const BCF_PREFIXO_ESCOLA = /^(?:(?:escola|esc|colegio|creche|centro|instituto|e m|e e|municipal|mun|estadual|est|particular|de|da|do) )+/;

// cursos, bairros e escolas que existem na planilha, do nome mais longo para o mais curto; calculado uma vez por índice (roda a cada mensagem)
function bcfConhecidos(ind) {
  if (ind.bcfConhecidos) return ind.bcfConhecidos;
  const conhecidos = [];
  for (const c of ind.cursos.values()) { const k = ccNorm(c.nome); conhecidos.push({ tipo: 'curso', k, nome: c.nome, base: k.replace(/ (?:i|ii|iii|iv|1|2|3)$/, '') }); }
  for (const [tipo, re] of [['bairro', /^bairro$/], ['condominio', /^condominio$/], ['escola', /^(?:(?:nome|da) )*escola$/]]) {
    const vistos = new Map();
    ind.registros.forEach((r) => r.campos.forEach(([k, v]) => { if (re.test(ccNorm(k))) { const nv = ccNorm(v); if (nv.length >= 4 && !vistos.has(nv)) vistos.set(nv, v); } }));
    for (const [k, nome] of vistos) {
      // “Escola Municipal Alfa” também atende por “escola alfa” e “alfa”; “Esc Est Oswaldo Cruz” por “Oswaldo Cruz”
      const curto = tipo === 'escola' ? k.replace(BCF_PREFIXO_ESCOLA, '') : k;
      conhecidos.push({ tipo, k, nome, curto: curto !== k && curto.length >= 4 ? curto : '' });
    }
  }
  conhecidos.sort((a, b) => b.k.length - a.k.length);
  Object.defineProperty(ind, 'bcfConhecidos', { value: conhecidos, enumerable: false, configurable: true });
  return conhecidos;
}

// Lê o pedido e tira dele cada filtro reconhecido. Devolve { filtros, sobra, gatilho, contar } — `sobra` são as palavras que não são filtro nem neutras.
export function bcfAnalisar(ind, texto) {
  let n = ' ' + ccNorm(texto) + ' ';
  const filtros = [];
  let gatilho = false, contar = false, contato = false;
  const ou = / ou /.test(n);
  const tirar = (re, f) => { const m = re.exec(n); if (!m) return null; n = n.slice(0, m.index) + ' ' + n.slice(m.index + m[0].length); if (f) f(m); return m; };
  if (tirar(/ (?:quant[oa]s)(?= )/)) contar = gatilho = true;
  if (/ (?:quem|listar|liste|lista|listagem|relacao|todos|todas|mostrar|mostre|mostra|buscar|busque|busca|procurar|procure|procura)(?= )/.test(n)) gatilho = true;
  // “crianças”, “idosos”, “mulheres” soltos são assunto de conversa; com idade em número (“crianças de 6 a 10 anos”) é pedido de lista
  if (/ (?:alunos?|alunas?|participantes?|inscritos?|inscritas?|dependentes) /.test(n)) gatilho = true;
  if (/ (?:criancas?|adolescentes?|pessoas?|meninas?|meninos?|alunos?) (?:[a-z]+ ){0,3}?\d{1,2} /.test(n) && / anos? /.test(n)) gatilho = true;

  // campo em branco: “sem telefone”, “não tem CPF”, “não faz nenhum curso”, “sem curso”
  const falta = (campo, nome) => { filtros.push({ tipo: 'falta', campo, nome }); gatilho = true; };
  tirar(/ nao (?:faz|fazem|participa|participam) (?:de )?(?:nenhum|nenhuma)(?: curso| oficina| atividade)?(?= )/, () => falta('curso', 'sem curso'));
  for (const [campo, palavras, nome] of BCF_FALTAS) tirar(new RegExp(' (?:sem|nao tem|nao tem o|nao tem a|nao possui|nao possuem) (?:o |a )?(?:' + palavras + ')(?: (?:informad[oa]|preenchid[oa]|cadastrad[oa]))?(?= )'), () => falta(campo, nome));
  // “telefones de quem faz balé”, “crianças do balé com telefone”: a lista mostra o contato
  tirar(/ (?:com (?:o |os )?)?(?:telefones?|contatos?|whatsapp)(?= )/, () => { contato = true; });

  const conhecidos = bcfConhecidos(ind);
  for (const c of conhecidos) {
    // curso “Balé I” também atende por “balé”; “Jiu-jitsu” por “jiu jitsu” e “jiujitsu”
    const formas = c.tipo === 'curso' ? Array.from(new Set([c.k, c.k.replace(/ (?:i|ii|iii|iv|1|2|3)$/, ''), c.k.replace(/ /g, '')])) : c.curto ? [c.k, 'escola ' + c.curto, c.curto] : [c.k];
    const forma = formas.find((f) => f.length >= 4 && n.includes(' ' + f + ' '));
    if (!forma) continue;
    // “não mora no Pricumã”, “que não fazem balé”, “fora do Centro”, “exceto o balé”: o filtro vale ao contrário
    const antes = n.slice(0, n.indexOf(' ' + forma + ' '));
    const neg = / (?:(?:nem|nunca (?:fez|fizeram|participou|participaram|morou|moraram|estudou))(?: (?:no|na|em|de|do|da|o|a))?(?: (?:bairro|escola|curso|oficina))?|nao (?:(?:mora|moram|reside|residem|faz|fazem|participa|participam|estuda|estudam|e|sao|esta cursando|estao cursando|esta|estao)(?: (?:no|na|em|de|do|da|o|a))?(?: (?:bairro|escola|curso|oficina))?|(?:no|na|do|da)(?: bairro| escola| curso)?)|exceto(?: o| a| do| da| no| na)?(?: bairro| escola| curso)?|fora (?:do|da|de)(?: bairro| escola| curso)?)$/.exec(antes);
    n = (neg ? antes.slice(0, neg.index) : antes) + ' ' + n.slice(antes.length + forma.length + 2);
    if (neg) gatilho = true;
    const base = c.k.replace(/ (?:i|ii|iii|iv|1|2|3)$/, '');
    const item = (x) => ({ tipo: x.tipo, k: x.k, nome: neg ? 'não: ' + x.nome : x.nome, nao: !!neg, base: x.k.replace(/ (?:i|ii|iii|iv|1|2|3)$/, '') });
    if (c.tipo === 'curso' && forma === base) conhecidos.filter((x) => x.tipo === 'curso' && x.k.replace(/ (?:i|ii|iii|iv|1|2|3)$/, '') === base).forEach((x) => filtros.push(item(x)));
    else filtros.push(item(c));
  }

  tirar(/ (?:nao (?:esta |estao |e |sao )?matriculad[oa]s?|sem matricula|fora da escola matriculad[oa]s?)(?= )/, () => { filtros.push({ tipo: 'matricula', nome: 'matriculado = Não' }); gatilho = true; });
  tirar(/ condominio(?= )/);

  tirar(/ (?:aniversariantes?|fazem aniversario|faz aniversario|aniversarios?)(?= )/, () => {
    gatilho = true;
    let mes = null;
    const hoje = ind.hoje;
    if (tirar(/ (?:de )?hoje(?= )/)) { filtros.push({ tipo: 'dias', dias: 1, nome: 'aniversário hoje' }); return; }
    if (tirar(/ (?:da|desta|dessa|nesta|nessa|na|esta|essa) semana(?= )| (?:dos |nos )?proximos (?:7|sete) dias(?= )/)) { filtros.push({ tipo: 'dias', dias: 7, nome: 'aniversário nos próximos 7 dias' }); return; }
    if (tirar(/ (?:(?:do|no) )?(?:proximo mes|mes que vem)(?= )/)) mes = (hoje.getMonth() + 1) % 12;
    else tirar(new RegExp(' (' + BCF_MESES.join('|') + ')(?= )'), (m) => { mes = BCF_MESES.indexOf(m[1]); });
    if (mes === null) { tirar(/ (?:deste|desse|do|no|neste|nesse|este) mes(?= )/); mes = ind.hoje.getMonth(); }
    filtros.push({ tipo: 'mes', mes, nome: 'aniversário em ' + BCF_MES_NOME[mes] });
  });

  const idade = (min, max, nome) => filtros.push({ tipo: 'idade', min, max, nome });
  let m = tirar(/ (?:de |entre )?(\d{1,2}) (?:a|ate|e) (\d{1,2}) anos?(?= )/, (x) => idade(+x[1], +x[2], 'de ' + x[1] + ' a ' + x[2] + ' anos'));
  m = m || tirar(/ (?:com )?(?:menos de|menores de|abaixo de) (\d{1,2})(?: anos?)?(?= )/, (x) => idade(0, +x[1] - 1, 'com menos de ' + x[1] + ' anos'));
  m = m || tirar(/ (?:com )?(?:mais de|maiores de|acima de) (\d{1,2})(?: anos?)?(?= )/, (x) => idade(+x[1] + 1, 130, 'com mais de ' + x[1] + ' anos'));
  m = m || tirar(/ (?:de |com )?(\d{1,2}) anos?(?= )/, (x) => idade(+x[1], +x[1], 'com ' + x[1] + ' anos'));
  const faixas = [];
  [[/ criancas?(?= )/, 0, 11, 'crianças (até 11 anos)'], [/ adolescentes?(?= )/, 12, 17, 'adolescentes (12 a 17 anos)'], [/ adult[oa]s?(?= )/, 18, 59, 'adultos (18 a 59 anos)'], [/ idos[oa]s?(?= )/, 60, 130, 'pessoas idosas (60 anos ou mais)']]
    .forEach(([re, min, max, nome]) => tirar(re, () => faixas.push({ min, max, nome })));
  // “crianças e adolescentes” soma as duas faixas; com idade em número, vale o número
  if (faixas.length && !m) idade(Math.min(...faixas.map((f) => f.min)), Math.max(...faixas.map((f) => f.max)), faixas.map((f) => f.nome).join(' e '));

  tirar(/ (?:meninas|mulheres|sexo feminino|feminino)(?= )/, () => { filtros.push({ tipo: 'sexo', v: 'f', nome: 'sexo feminino' }); });
  tirar(/ (?:meninos|homens|sexo masculino|masculino)(?= )/, () => { filtros.push({ tipo: 'sexo', v: 'm', nome: 'sexo masculino' }); });
  while (tirar(/ (?:(?:de|pela|a) )?(manha|tarde|noite)(?= )/, (x) => filtros.push({ tipo: 'turno', v: x[1], nome: 'turno da ' + (x[1] === 'manha' ? 'manhã' : x[1]) }))) { /* todos os turnos citados */ }
  tirar(/ (?:concluiu|concluiram|concluido|concluidos|concluidas|terminou|terminaram)(?= )/, () => filtros.push({ tipo: 'situacao', v: 'Concluído', nome: 'concluído' }));
  tirar(/ (?:cursando)(?= )/, () => filtros.push({ tipo: 'situacao', v: 'Cursando', nome: 'cursando' }));

  for (const [v, re] of BCF_SUBSTANTIVOS) if (tirar(re)) { if (v !== 'pessoas') filtros.push({ tipo: 'papel', v: v === 'dependentes' ? 'Dependente' : 'Responsável', nome: v === 'dependentes' ? 'dependentes' : 'responsáveis' }); }
  if (contato && filtros.length) gatilho = true;
  if (gatilho || filtros.length) bcfCorrigir();
  const sobra = n.split(' ').filter((w) => w && !BCF_NEUTRAS.has(w));
  // “faz balé e jiu-jitsu” = os dois; “balé ou jiu-jitsu” = qualquer um
  const bases = new Set(filtros.filter((f) => f.tipo === 'curso' && !f.nao).map((f) => f.base));
  const ambos = bases.size > 1 && !ou;
  if (ambos) filtros.forEach((f) => { if (f.tipo === 'curso' && !f.nao) f.ambos = true; });
  return { filtros, sobra, gatilho, contar, contato, ambos };

  // erro de digitação em curso, bairro, condomínio ou escola: compara as palavras que sobraram (até 3 seguidas) com o que existe na planilha
  function bcfCorrigir() {
    if (/ (?:nao|nem|nunca|sem|exceto|fora|menos) /.test(n)) return;
    for (let tam = 3; tam >= 1; tam--) {
      const pal = n.split(' ').filter(Boolean);
      for (let i = 0; i + tam <= pal.length; i++) {
        const trecho = pal.slice(i, i + tam);
        if (trecho.some((w) => BCF_NEUTRAS.has(w) && !BCF_LIGA.has(w))) continue;
        const junto = trecho.join(' ');
        if (junto.length < 5) continue;
        const som = (t) => t.split(' ').map(bcfSom).join('');
        const achados = conhecidos.filter((c) => [c.k, c.curto, c.base].some((v) => v && v.length >= 5 && bcfDistancia(som(junto), som(v), 1) <= 1));
        if (!achados.length || new Set(achados.map((c) => c.tipo)).size > 1) continue;
        for (const c of achados) filtros.push({ tipo: c.tipo, k: c.k, nome: c.nome, nao: false, base: c.k.replace(BCF_NIVEL, '') });
        pal.splice(i, tam); n = ' ' + pal.join(' ') + ' '; i = -1;
      }
    }
  }
}

// Pessoas que passam em TODOS os filtros (entre as `chaves` dadas, ou em todo o cadastro). Cursos com o mesmo nome-base somam entre si.
export function bcfFiltrar(ind, filtros, chaves) {
  const cursos = filtros.filter((f) => f.tipo === 'curso' && !f.nao), semCursos = filtros.filter((f) => f.tipo === 'curso' && f.nao);
  const turnos = filtros.filter((f) => f.tipo === 'turno'), sit = filtros.find((f) => f.tipo === 'situacao');
  const inscricoes = new Map();
  for (const [k, c] of ind.cursos) c.partic.forEach((x) => { let l = inscricoes.get(x.chave); if (!l) inscricoes.set(x.chave, l = []); l.push({ k, situacao: x.situacao, horario: ccNorm(x.horario) }); });
  // valores do mesmo tipo somam (“Pricumã ou Caranã”, “meninos e meninas”); os negados excluem
  const valores = (pos, nega, casa) => (!pos.length || pos.some(casa)) && !nega.some(casa);
  const porDias = filtros.find((f) => f.tipo === 'dias');
  const diasAte = (nasc) => {
    const d = /^(\d{2})\/(\d{2})\/\d{4}$/.exec(nasc); if (!d) return null;
    const h = new Date(ind.hoje.getFullYear(), ind.hoje.getMonth(), ind.hoje.getDate());
    let alvo = new Date(h.getFullYear(), +d[2] - 1, +d[1]); if (alvo < h) alvo = new Date(h.getFullYear() + 1, +d[2] - 1, +d[1]);
    return Math.round((alvo - h) / 86400000);
  };
  const saida = [];
  for (const chave of chaves || ind.pessoas.keys()) {
    const p = ind.pessoas.get(chave); if (!p) continue;
    const minhas = inscricoes.get(chave) || [];
    if (semCursos.some((c) => minhas.some((i) => i.k === c.k))) continue;
    if (cursos.length || turnos.length || sit) {
      const l = minhas.filter((i) => (!cursos.length || cursos.some((c) => c.k === i.k)) && (!turnos.length || turnos.some((t) => i.horario.includes(t.v))) && (!sit || i.situacao === sit.v));
      if (!l.length) continue;
      if (cursos.some((c) => c.ambos) && !cursos.every((c) => minhas.some((i) => cursos.some((o) => o.base === c.base && o.k === i.k)))) continue;
    }
    const pf = ccPerfil(ind, chave);
    const passa = ['bairro', 'condominio', 'escola'].every((t) => {
      const l = filtros.filter((f) => f.tipo === t); if (!l.length) return true;
      const meu = ccNorm(pf[t]);
      // “não mora no X” só conta quem tem o campo preenchido: em branco não quer dizer que mora em outro lugar
      return (meu || !l.some((f) => f.nao)) && valores(l.filter((f) => !f.nao), l.filter((f) => f.nao), (f) => meu === f.k);
    }) && valores(filtros.filter((f) => f.tipo === 'sexo'), [], (f) => ccNorm(pf.sexo).startsWith(f.v)) && filtros.every((f) => {
      if (f.tipo === 'idade') return pf.idade != null && pf.idade >= f.min && pf.idade <= f.max;
      if (f.tipo === 'matricula') return ccNorm(pf.matriculado) === 'nao';
      if (f.tipo === 'papel') return p.papeis.has(f.v);
      if (f.tipo === 'mes') { const d = /^\d{2}\/(\d{2})\/\d{4}$/.exec(pf.nascimento); return !!d && +d[1] === f.mes + 1; }
      if (f.tipo === 'dias') { const q = diasAte(pf.nascimento); return q !== null && q < f.dias; }
      if (f.tipo === 'falta') return f.campo === 'curso' ? !minhas.length : f.campo === 'doc' ? !p.docs.size : f.campo === 'nascimento' ? pf.idade == null : !pf[f.campo];
      return true;
    });
    if (!passa) continue;
    const det = [], aniversario = porDias || filtros.some((f) => f.tipo === 'mes');
    if (aniversario) det.push('dia ' + pf.nascimento.slice(0, 5));
    if (pf.idade != null) det.push(pf.idade + ' anos');
    if (pf.bairro) det.push(pf.bairro);
    saida.push(Object.assign(ccResumoPessoa(ind, p), { valor: det.join(' · '), contato: pf.contato, dia: porDias ? diasAte(pf.nascimento) : aniversario ? +pf.nascimento.slice(0, 2) : 0 }));
  }
  return saida.sort((a, b) => a.dia - b.dia || a.nome.localeCompare(b.nome, 'pt-BR'));
}
export function bcfDescricao(filtros) {
  const nomes = Array.from(new Set(filtros.map((f) => f.nome)));
  return nomes.join(', ');
}
