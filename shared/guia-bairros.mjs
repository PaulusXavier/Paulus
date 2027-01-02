// Perguntas de balcão sobre Boa Vista: "onde tiro o RG?", "creche no Nova Cidade", "CRAS e Conselho Tutelar do X" e continuações ("e o telefone?", "e no Buritis?").
// Responde só quando a pergunta inteira é um pedido de local; qualquer assunto a mais devolve null e segue o fluxo normal.
import { DIRETORIO_BOA_VISTA } from './diretorio-boa-vista.mjs';
import { respostaDeSaudeMentalTerritorio, territoriosSaudeMental } from './saude-mental-territorio.mjs';
import { respostaDeTerritorioCT } from './territorio-ct.mjs';
import { respostaDeDistritoPolicial } from './distrito-policial.mjs';
import { bvSuasDoBairro } from './boa-vista-saber.mjs';

const gbNorm = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\bsen\.?\s/g, 'senador ').replace(/[^a-z0-9]+/g, ' ').trim();
const GB_LIVRES = new Set('a o as os e um uma qual quais que quem onde fica ficam tem existe ha procuro procurar busco buscar acho achar encontro encontrar vou faz faco fazer tiro tirar emite emitir emitem tira preciso quero posso consigo saber me mostre diga informe passe endereco telefone contato horario numero local lugar atende atendimento atendem atendido atendida atendidos cobre moro mora moram morando meu minha meus usuario usuaria familia pessoa gente quem por e referencia referencias equipamentos servicos rede socioassistencial protecao encaminho encaminhar mando vai que de do da dos das no na nos nas em para pra ao bairro boa vista bv perto ir'.split(' '));
const gbSobra = (n, ...tirar) => tirar.reduce((t, re) => t.replace(re, ' '), n).split(' ').filter((w) => w && !GB_LIVRES.has(w));
// Grafias do mesmo bairro nas diferentes listas (CRAS, Conselho Tutelar, Distrito Policial, saúde).
const GB_GRAFIAS = [
  ['Nossa Senhora da Aparecida', 'Nossa Senhora de Aparecida', 'Nossa Senhora Aparecida', 'Aparecida'],
  ['Professora Aracelis Souto Maior', 'Professora Araceli Souto Maior', 'Aracelis Souto Maior', 'Araceli Souto Maior', 'Araceli'],
  ['Bairro dos Estados', 'Dos Estados'],
  ['Olímpico', 'Jardim Olímpico'],
  ['Governador Aquilino Mota Duarte', 'Governador Aquilino Mota Duarte (Distrito Industrial)', 'Governador Aquilo da Mota Duarte'],
  ['Jardim Tropical', 'Tropical'],
  ['Bela Vista', 'Jardim Bela Vista'],
  ['Marechal Rondon', 'Rondon'],
  ['Senador Hélio Campos', 'Hélio Campos']
];
const GB_BAIRROS = [...new Set(DIRETORIO_BOA_VISTA.map((u) => u.bairro).filter(Boolean)
  .concat(Object.values(territoriosSaudeMental.macroareas).flat(), GB_GRAFIAS.flat()))]
  .filter((b) => gbNorm(b).length > 3).sort((a, b) => gbNorm(b).length - gbNorm(a).length);
const gbBairroRe = (b) => new RegExp('\\b' + gbNorm(b) + '\\b', 'g');
const gbBairro = (n) => GB_BAIRROS.find((b) => gbBairroRe(b).test(n));
const gbVariantes = (b) => { const g = GB_GRAFIAS.find((l) => l.some((x) => gbNorm(x) === gbNorm(b))); return g ? [b, ...g.filter((x) => x !== b)] : [b]; };
// tenta cada grafia até uma lista conhecer o bairro
const gbTentar = (f, b) => { let primeira = null; for (const v of gbVariantes(b)) { const r = f(v); if (!r) continue; if (r.tipoSaude !== 'nao-consta' && r.tipoTerritorio !== 'nao-consta' && !/Não há (CRAS|CREAS) cadastrado/.test(r.texto)) return r; primeira ||= r; } return primeira; };

const gbCartao = (u) => ['**' + u.nome + '**', u.endereco ? '- Endereço: ' + u.endereco : '', u.telefone && !/n[aã]o informado|9999-?0000/i.test(u.telefone) ? '- Telefone: ' + u.telefone : '', u.horario && !/n[aã]o informado/i.test(u.horario) ? '- Horário: ' + u.horario : ''].filter(Boolean).join('\n');

// serviço pedido pelo nome do que a pessoa precisa → unidades do cadastro
const GB_SERVICOS = [
  { re: /\bdefensoria( publica)?( estadual| da uniao)?\b/, nome: /^Defensoria/, titulo: 'Defensoria Pública' },
  { re: /\b(carteira de identidade|identidade|rg)\b/, nome: /Instituto de Identifica|^Casa do Cidad/, titulo: 'Carteira de identidade (RG)' },
  { re: /\b(certidao( de)?( nascimento| casamento| obito)?|cartorio( de registro civil)?|registro civil)\b/, nome: /Registro Civil/, titulo: 'Registro civil' },
  { re: /\b(delegacia (da|de atendimento a) mulher|deam|abrigo (para|pra) (a )?mulher(es)?|casa da mulher( brasileira)?)\b/, nome: /Atendimento [àa] Mulher|Casa da Mulher/, titulo: 'Atendimento à mulher', fecho: 'Em emergência, ligue 190. A Central de Atendimento à Mulher é o 180.' },
  { re: /\b(maternidade|hospital( materno)? infantil|hospital da crianca)\b/, nome: /Materno Infantil|Hospital da Crian/, titulo: 'Maternidade e hospital infantil' }
];

const gbGrupo = [
  { re: /\bcreches?\b|\bproinfancia\b|\beducacao infantil\b/, tipo: 'creche', grupo: /Creches/ },
  { re: /\bescolas?\b/, tipo: 'escola', grupo: /Rede Municipal - Escolas|Rede Estadual/ }
];

const gbSemCabecalho = (t) => t.replace(/^\*\*Bairro [^\n]+\*\*\n\n/, '').split('\n\nPrecisa de atendimento')[0];
const gbPartes = [
  { id: 'cras', re: /\bcras\b/, f: (b) => bvSuasDoBairro('CRAS', b, gbCtx.base) },
  { id: 'creas', re: /\bcreas\b/, f: (b) => bvSuasDoBairro('CREAS', b, gbCtx.base) },
  { id: 'ubs', re: /\bubs\b|\bposto de saude\b/, f: (b) => respostaDeSaudeMentalTerritorio('UBS do ' + b) },
  { id: 'psi', re: /\bpsicolog[oa]\b|\bpsicologia\b/, f: (b) => respostaDeSaudeMentalTerritorio('psicólogo no bairro ' + b) },
  { id: 'caps', re: /\bcaps\b/, f: (b) => respostaDeSaudeMentalTerritorio('CAPS do bairro ' + b) },
  { id: 'ct', re: /\bconselho tutelar\b/, f: (b) => respostaDeTerritorioCT('conselho tutelar do bairro ' + b) },
  { id: 'dp', re: /\bdelegacia\b|\bdistrito policial\b/, f: (b) => respostaDeDistritoPolicial('distrito policial do bairro ' + b) }
];
const GB_ASSUNTOS = /\b(cras|creas|ubs|posto de saude|psicologo|psicologa|psicologia|caps|conselho tutelar|delegacia|distrito policial)\b/g;
const GB_REDE = /\b(rede|encaminho|encaminhar|referencias?)\b/;
let gbCtx = {};

// CRAS, Conselho Tutelar etc. de um bairro, uma parte ou várias; "para onde encaminho quem mora no X?" traz todas.
function gbDoBairro(n, bairro) {
  let partes = gbPartes.filter((p) => p.re.test(n));
  const rede = !partes.length && GB_REDE.test(n);
  if (!rede && !partes.length) return null;
  if (gbSobra(n, gbBairroRe(bairro), GB_ASSUNTOS).length) return null;
  // "telefone do CRAS Cauamé" é a unidade pelo nome (ficha própria e as do app), não o território
  if (/\b(telefone|contato|horario)\b/.test(n) || new RegExp('\\b(cras|creas) ' + gbNorm(bairro) + '\\b').test(n)) return null;
  if (rede) partes = gbPartes;
  // sozinhos, UBS, psicólogo, CAPS e Conselho Tutelar seguem o caminho próprio
  else if (partes.length === 1 && /^(ubs|psi|caps|ct)$/.test(partes[0].id)) return null;
  const blocos = partes.map((p) => {
    const r = gbTentar(p.f, bairro);
    if (!r) return null;
    if (p.id === 'dp' && r.tipoTerritorio === 'nao-consta') return 'Não há Distrito Policial cadastrado para este bairro.';
    let t = gbSemCabecalho(r.texto);
    if (rede) t = t.split('\n').filter((l) => !/^- (Observação|Horário):|^(A escolha depende|Confirme a agenda|Em bairro grande|Em endereço de divisa)/.test(l)).join('\n').replace(/^\*\*(Atendimento psicológico|CAPS de referência)[^\n]*\n\n/, (m) => m).trim();
    return t;
  }).filter(Boolean);
  return blocos.length ? { texto: (rede ? '**Rede de referência do bairro ' + bairro + '**' : '**Bairro ' + bairro + '**') + '\n\n' + blocos.join('\n\n'), bairro } : null;
}

export function respostaDeBalcao(texto, fichas, base) {
  const n = gbNorm(texto);
  if (!n || n.split(' ').length > 18) return null;
  const bairro = gbBairro(n);
  gbCtx = { base: base || [] };
  if (/\bcaps (infantil|i|infanto ?juvenil)\b/.test(n) && !gbSobra(n, /\bcaps (infantil|i|infanto ?juvenil)\b/).length) {
    return { texto: 'Boa Vista não tem CAPS infantil (CAPSi). O **CAPS II** atende crianças a partir de 4 anos.\n\n**CAPS II**\n- Endereço: R. Pavão, 295 - Mecejana, Boa Vista-RR\n- Telefone: (95) 3624-2384' };
  }
  if (bairro && /\b(cadunico|cadastro unico)\b/.test(n) && !gbSobra(n, gbBairroRe(bairro), /\b(cadunico|cadastro unico)\b/).length) {
    const r = gbTentar((v) => bvSuasDoBairro('CRAS', v, gbCtx.base), bairro);
    if (r) return { texto: 'O CadÚnico é feito no CRAS que atende o bairro.\n\n' + r.texto, bairro };
  }
  if (bairro) { const doBairro = gbDoBairro(n, bairro); if (doBairro) return doBairro; }
  for (const s of GB_SERVICOS) {
    if (!s.re.test(n) || gbSobra(n, s.re, bairro ? gbBairroRe(bairro) : /$^/).length) continue;
    const achadas = (fichas || []).filter((u) => s.nome.test(u.nome));
    if (!achadas.length) return null;
    return { texto: '**' + s.titulo + '**\n\n' + achadas.slice(0, 4).map(gbCartao).join('\n\n') + (s.fecho ? '\n\n' + s.fecho : '') };
  }
  for (const g of gbGrupo) {
    const tudo = new RegExp(g.re.source, 'g');
    if (!bairro || !g.re.test(n) || gbSobra(n, gbBairroRe(bairro), tudo, /\b(municipal|municipais|estadual|estaduais|publicas?)\b/g).length) continue;
    const achadas = DIRETORIO_BOA_VISTA.filter((u) => g.grupo.test(u.grupo) && (gbVariantes(bairro).some((v) => gbNorm(u.bairro) === gbNorm(v) || (!u.bairro && gbNorm(u.endereco).includes(gbNorm(v))))) && (!/estadua/.test(n) || u.grupo === 'Rede Estadual') && (!/municipa/.test(n) || /Municipal/.test(u.grupo)));
    if (!achadas.length) return { texto: 'Não há ' + g.tipo + ' cadastrada no bairro **' + bairro + '**.', bairro };
    return { texto: '**' + (g.tipo === 'creche' ? 'Creches' : 'Escolas') + ' no bairro ' + bairro + '** (' + achadas.length + ')\n\n' + achadas.map(gbCartao).join('\n\n'), bairro };
  }
  return null;
}

// "e o telefone?" e "e no Buritis?" depois de uma resposta local. anterior = { pergunta, texto }.
export function continuacaoDeBalcao(texto, anterior) {
  if (!anterior) return null;
  const n = gbNorm(texto);
  const campo = /^e (?:o |a |qual o |qual a )?(telefone|endereco|horario|contato)(?: dela| dele| de la)?$/.exec(n);
  if (campo) {
    const rotulo = { telefone: 'Telefone', contato: 'Telefone', endereco: 'Endereço', horario: 'Horário' }[campo[1]];
    const blocos = anterior.texto.split('\n\n').filter((b) => /^\*\*[^\n]+\*\*\n- /.test(b));
    if (!blocos.length) return null;
    return { resposta: blocos.map((b) => {
      const linhas = b.split('\n');
      return linhas[0] + '\n' + (linhas.find((l) => l.startsWith('- ' + rotulo + ':')) || '- ' + rotulo + ': não há cadastro');
    }).join('\n\n') };
  }
  const outro = /^e (?:no |na |o |a |do |da |em |para o |pro )?(?:bairro )?(.+)$/.exec(n);
  if (!outro) return null;
  const novo = GB_BAIRROS.find((b) => gbNorm(b) === outro[1]);
  const antigo = gbBairro(gbNorm(anterior.pergunta));
  if (!novo || !antigo) return null;
  return { pergunta: gbNorm(anterior.pergunta).replace(gbBairroRe(antigo), gbNorm(novo)) };
}
