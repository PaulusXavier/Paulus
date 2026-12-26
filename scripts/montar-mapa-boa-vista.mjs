// Monta o modelo 3D de Boa Vista (modelos/mapa-boa-vista-3d-didatico-v1.html): um arquivo único, sem biblioteca e sem rede.
//
//   node scripts/montar-mapa-boa-vista.mjs [saida.html]
//
// Não precisa baixar nada: usa o que o Paulus já traz.
//   shared/mapa-bairros-geo.mjs  contorno dos bairros (OpenStreetMap, ODbL; simplificado; não é o limite oficial da Prefeitura)
//   shared/mapa-bairros.mjs      lugares com nome no OpenStreetMap, por bairro e categoria (contagem; não é cadastro oficial)
//   scripts/modelos/mapa-boa-vista.dados.json  fatos da cidade (Censo 2022, plano de 1944...) e notas de bairro, com a fonte
//   scripts/modelos/mapa-boa-vista.modelo.html gabarito (marcador /*__DADOS__*/null)
// O bairro é ligado aos lugares SÓ pelo nome (sem acento, caixa, "Doutor"/"Dr.", número por extenso) e pelas grafias que o próprio
// contorno traz; "Jardim X" nunca vira "X". O que não achar (loteamentos, conjuntos, zona rural) fica contado à parte, nunca inventado.
//   shared/diretorio-boa-vista.mjs  unidades e serviços públicos (nome, tipo, endereço da unidade), ligados ao bairro pelo nome
// Só unidades públicas e contagem por bairro; nada de pessoa, família ou endereço de residência.

import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { MAPA_BAIRROS_GEO } from '../shared/mapa-bairros-geo.mjs';
import { MAPA_BAIRROS } from '../shared/mapa-bairros.mjs';
import { MAPA_FISICO } from '../shared/mapa-bairros-fisico.mjs';
import { DIRETORIO_BOA_VISTA as DIRETORIO_COMPLETO } from '../shared/diretorio-boa-vista.mjs';
import { ehPainelDeAtendimento } from '../shared/resposta-local.mjs';
import { territoriosCT } from '../shared/territorio-ct.mjs';
import { distritosPoliciais } from '../shared/distrito-policial.mjs';
import { territoriosSaudeMental } from '../shared/saude-mental-territorio.mjs';
import { coberturaCras } from '../shared/equipe-cras-cristiana.mjs';
// painel de atendimento (Atendimento CRAS / CAS) não é equipamento: sai da contagem e do mapa e é listado à parte
const DIRETORIO_BOA_VISTA = DIRETORIO_COMPLETO.filter((e) => !ehPainelDeAtendimento(e));
export const PAINEIS_ATENDIMENTO = DIRETORIO_COMPLETO.filter(ehPainelDeAtendimento);
import { pontoDeRotulo, simplificar } from './montar-mapa-roraima.mjs';

const AQUI = dirname(fileURLToPath(import.meta.url));
const KM = 0.0011132; // 1 unidade plana do contorno ≈ 1,1132 m (1e5 unidades por grau; 1° ≈ 111,32 km)

export function chave(s) {
  let t = String(s).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  t = t.replace(/\btrinta e um\b/g, '31').replace(/\btreze\b/g, '13');
  return t.replace(/^bairro (?:d[aeo]s? )?/, '').replace(/^(?:doutor|dr) /, '').trim();   // "Doutor Silvio Leite" = "Silvio Leite"
}

// nomes curtos só para o rótulo no mapa (a ficha mostra o nome inteiro)
const CURTO = {
  'Vila dos Suboficiais e Sargentos da Aeronáutica': 'Vila Suboficiais',
  'Sítios de Recreio Jardim América': 'Jardim América',
  'Profª. Aracelis Souto Maior': 'Araceli Souto Maior',
  'Murilo Teixeira Cidade': 'Murilo T. Cidade',
  'Vila Militar do Exército': 'Vila Militar',
  'Nossa Senhora Aparecida': 'N. S. Aparecida',
  'Senador Hélio Campos': 'Hélio Campos',
  'Doutor Airton Rocha': 'Airton Rocha'
};

export function slug(s) { return String(s).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, ''); }

const pares = (f) => { const r = []; for (let i = 0; i < f.length; i += 2) r.push([f[i], f[i + 1]]); return r; };
function areaPlana(anel) { // shoelace em unidades planas
  let s = 0;
  for (let i = 0, j = anel.length - 1; i < anel.length; j = i++) s += anel[j][0] * anel[i][1] - anel[i][0] * anel[j][1];
  return Math.abs(s) / 2;
}


// ------------------------------------------------------------------ equipamentos do diretório público do Paulus
// Unidades e serviços (nome, tipo, endereço da UNIDADE; nunca residência), ligados ao bairro do contorno pelo nome do bairro que o diretório
// traz ou, na falta dele, pelo bairro escrito no endereço. Só liga por nome inteiro; o que não casar vai para uma lista à parte, sem chute.
export const EQ_CATS = [
  { id: 'saude', nome: 'Saúde' }, { id: 'educ', nome: 'Educação' }, { id: 'social', nome: 'Assistência social', curto: 'Assist. social' },
  { id: 'seg', nome: 'Segurança pública e defesa civil', curto: 'Segurança' }, { id: 'just', nome: 'Justiça e defensoria', curto: 'Justiça' },
  { id: 'dir', nome: 'Direitos, proteção e migração', curto: 'Direitos e proteção' }, { id: 'trab', nome: 'Trabalho, renda e qualificação', curto: 'Trabalho e renda' },
  { id: 'doc', nome: 'Documentos e previdência', curto: 'Documentos' }, { id: 'serv', nome: 'Habitação, transporte, abastecimento e finanças', curto: 'Habitação e transporte' }
];
const sa = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
// um grupo do diretório → uma área. Cada área responde a "que tipo de necessidade esse lugar atende?"
const GRUPO_CAT = {
  // saúde
  'atencao basica': 'saude', 'ubs (boa vista)': 'saude', 'caps (boa vista)': 'saude', 'hospitais': 'saude', 'urgencia e atencao hospitalar': 'saude',
  'gestao e vigilancia em saude': 'saude', 'saude indigena (dsei)': 'saude', 'saude, reabilitacao e medicamentos': 'saude',
  'autismo (tea) e neurodesenvolvimento': 'saude', 'clinicas-escola de psicologia': 'saude',
  // educação
  'rede estadual': 'educ', 'rede municipal - escolas': 'educ', 'rede municipal - creches e proinfancia': 'educ', 'ensino superior': 'educ', 'gestao e secretarias': 'educ',
  // assistência social
  'cras': 'social', 'cras (boa vista)': 'social', 'creas (boa vista)': 'social', 'cas': 'social', 'outros equipamentos socioassistenciais': 'social',
  'atendimento e beneficios eventuais': 'social', 'abrigos de gestao estadual (setrabes/dpse)': 'social', 'acolhimento institucional': 'social',
  'atencao a pessoa idosa': 'social', 'programas para pessoa idosa': 'social', 'programas socioeducativos (criancas e adolescentes)': 'social',
  'restaurante cidadao (setrabes)': 'social', 'gestao e coordenacao': 'social',
  // segurança pública e defesa civil
  'policia militar de roraima': 'seg', 'distritos policiais': 'seg', 'delegacias especializadas': 'seg', 'delegacias e unidades federais': 'seg',
  'corpo de bombeiros militar de roraima': 'seg', 'defesa civil': 'seg', 'guarda civil municipal': 'seg',
  // justiça e defensoria
  'juridico e defensoria': 'just',
  // direitos, proteção e migração
  'conselhos': 'dir', 'conselhos municipais de direitos': 'dir', 'rede de protecao a crianca e ao adolescente': 'dir', 'rede de protecao a mulher': 'dir', 'migracao e refugio': 'dir',
  // trabalho, renda e qualificação
  'trabalho, emprego e renda': 'trab',
  // documentos e previdência
  'documentacao': 'doc', 'documentacao e direitos da pessoa com deficiencia': 'doc', 'previdencia e inss': 'doc', 'beneficios assistenciais e previdenciarios (inss)': 'doc',
  // habitação, transporte, abastecimento e finanças
  'habitacao': 'serv', 'mobilidade e transporte': 'serv', 'producao, abastecimento e doacao de alimentos': 'serv', 'tarifas sociais e utilidades domesticas': 'serv', 'bancos': 'serv'
};
export function categoriaDoGrupo(grupo) {
  const g = sa(grupo);
  if (GRUPO_CAT[g]) return GRUPO_CAT[g];
  // grupo novo no diretório: melhor palpite pelo nome (a ordem importa: o mais específico primeiro)
  if (/conselho|protecao|migracao|refugio/.test(g)) return 'dir';
  if (/delegacia|distrito pol|policia|bombeiro|defesa civil|guarda/.test(g)) return 'seg';
  if (/jurid|defensoria|tribunal|ministerio publico|justica/.test(g)) return 'just';
  if (/clinica|ubs|atencao basica|caps|hospita|urgencia|saude|autismo/.test(g)) return 'saude';
  if (/escola|creche|ensino|rede estadual|secretarias/.test(g)) return 'educ';
  if (/cras|creas|abrigo|acolhimento|restaurante cidadao|beneficios eventuais|socioeduc|idos|socioassist/.test(g)) return 'social';
  if (/trabalho|emprego|aprendiz|qualificacao|profissionaliz/.test(g)) return 'trab';
  if (/documenta|inss|previdenc|beneficios assist/.test(g)) return 'doc';
  return 'serv';
}
const ABREV = [[/^sen\.? /i, 'Senador '], [/^gov\.? /i, 'Governador '], [/^dr\.? /i, 'Doutor '], [/^profa?\.? /i, 'Professora ']];
// grafias do diretório que são o mesmo bairro do contorno (nunca "Jardim X" → "X")
const SINONIMO = { 'santa teresa': 'Santa Tereza', 'governador aquilino mota duarte': 'Distrito Industrial' };
const soBairro = (e) => { if (String(e.bairro || '').trim()) return ''; const t = String(e.endereco || '').replace(/,?\s*Boa Vista\s*-?\s*RR\s*$/i, '').trim(); return /\d|,/.test(t) ? '' : t; };
// pedaços do endereço que podem ser o bairro (de trás para frente), sem CEP, número, cidade ou observação entre parênteses
function pedacos(end) {
  return String(end || '').replace(/\([^)]*\)/g, ' ').split(/\s+[-–]\s+|,|;/).map((x) => x.trim()).filter((x) => x && !/\d|^boa vista|^rr$|^cep/i.test(x)).reverse();
}
// idx: Map(chave do nome -> posição do bairro no contorno). Devolve a posição ou null.
export function bairroDoEquipamento(e, idx) {
  const tenta = (nome) => {
    let t = String(nome || '').trim(); if (!t) return null;
    if (idx.has(chave(t))) return idx.get(chave(t));
    for (const [re, por] of ABREV) if (re.test(t)) { const u = t.replace(re, por); if (idx.has(chave(u))) return idx.get(chave(u)); t = u; }
    const sin = SINONIMO[chave(t)]; if (sin && idx.has(chave(sin))) return idx.get(chave(sin));
    return null;
  };
  const direto = tenta(e.bairro); if (direto != null) return direto;
  const so = soBairro(e); if (so) { const r = tenta(so); if (r != null) return r; }
  for (const pd of pedacos(e.endereco)) { const r = tenta(pd); if (r != null) return r; }   // bairro vazio ou com erro (CEP no lugar): procura o nome inteiro de um bairro entre os pedaços do endereço
  return null;
}
// endereço curto da unidade para a ficha (sem cidade, CEP nem observações)
export function enderecoCurto(e) {
  if (soBairro(e)) return '';
  let t = String(e.endereco || '').replace(/\([^)]*\)/g, '').replace(/^.*?\s-\s(?=(?:Av|R|Rua|Avenida|Travessa|Praça|Rod|BR|Via|Vicinal)\b)/i, '')
    .replace(/,?\s*Boa Vista\s*-?\s*RR.*$/i, '').replace(/,?\s*CEP.*$/i, '').replace(/,?\s*\d{5}-?\d{0,3}\s*$/, '').replace(/\s+/g, ' ').trim();
  t = t.replace(/\s*[-–,]\s*$/, '').replace(/\s+de$/i, '');
  if (/confirmar|^diversas/i.test(t)) return '';
  return t.length > 70 ? t.slice(0, 67).replace(/[\s,;-]+\S*$/, '') + '…' : t;
}
// grupos do diretório (CRAS, CREAS, Abrigos...), na ordem em que aparecem: cada equipamento guarda só o número do seu grupo (4º campo)
// e o mapa usa o texto do grupo na busca "Destacar no mapa" (digitar CRAS, CREAS, abrigos...).
export const EQ_GRUPOS = [...new Set(DIRETORIO_BOA_VISTA.map((e) => String(e.grupo || '').trim()))];
export function ligarEquipamentos(geo, idx) {
  const eq = geo.map(() => []), sem = [];
  DIRETORIO_BOA_VISTA.forEach((e) => {
    const cat = categoriaDoGrupo(e.grupo), gi = EQ_GRUPOS.indexOf(String(e.grupo || '').trim()), reg = [e.nome, cat, enderecoCurto(e), gi], i = bairroDoEquipamento(e, idx);
    if (i == null) { const b = String(e.bairro || soBairro(e) || '').trim(); sem.push([e.nome, cat, reg[2], b.length > 40 || /confirmar/i.test(b) ? '' : b, gi]); } else eq[i].push(reg);
  });
  const ordem = EQ_CATS.map((c) => c.id);
  eq.forEach((l) => l.sort((a, b) => ordem.indexOf(a[1]) - ordem.indexOf(b[1]) || a[0].localeCompare(b[0], 'pt-BR')));
  return { eq, sem };
}


// ------------------------------------------------------------------ territórios de atendimento (v0.78.0)
// Conselho Tutelar, Distrito Policial e macroárea de saúde (com CAPS e UBS de referência): listas explícitas do diretório do Argo SUAS,
// espelhadas em shared/. Cada bairro entra por nome inteiro (ou pelas poucas grafias abaixo, conferidas à mão: o mesmo bairro escrito de
// outro jeito na lista). O que não casar vai para semContorno, nunca é chutado por vizinhança. Só unidade pública; nada de pessoa.
export const APELIDO_TERR = {
  'helio campos': 'Senador Hélio Campos', 'jardim olimpico': 'Olímpico', 'dos estados': 'Estados', 'bairro dos estados': 'Estados',
  'nossa senhora da aparecida': 'Nossa Senhora Aparecida', 'aparecida': 'Nossa Senhora Aparecida', 'loteamento joao de barro': 'João de Barro',
  'governador aquilino mota duarte distrito industrial': 'Distrito Industrial', 'governador aquilino mota duarte': 'Distrito Industrial',
  'murilo teixeira': 'Murilo Teixeira Cidade', 'araceli souto maior': 'Profª. Aracelis Souto Maior'
};
export function ligarTerritorios(geo, idx) {
  const achar = (n) => { const k = chave(n); let i = idx.get(k); if (i == null && APELIDO_TERR[k]) i = idx.get(chave(APELIDO_TERR[k])); return i; };
  const montar = (id, nome, curto, fonte, itens) => {
    const por = new Array(geo.length).fill(0), saida = [];
    itens.forEach((it, j) => {
      const nomes = [], sem = [];
      it.bairros.forEach((n) => { const i = achar(n); if (i == null) sem.push(n); else if (por[i] && por[i] !== j + 1) sem.push(n + ' (já em outro território desta camada)'); else { por[i] = j + 1; if (!nomes.includes(geo[i].n)) nomes.push(geo[i].n); } });
      saida.push({ nome: it.nome, info: it.info, det: it.det, bairros: nomes, semContorno: sem });
    });
    return { camada: { id, nome, curto, fonte, itens: saida }, por };
  };
  const limpa = (t) => String(t || '').replace(/\s+/g, ' ').trim();
  const ct = montar('ct', 'Conselho Tutelar', 'Conselho Tutelar', 'Territórios dos Conselhos Tutelares: lista do diretório do Argo SUAS. Confirme com o Conselho Tutelar em caso de dúvida, principalmente em endereços na divisa.',
    territoriosCT.map((c) => ({ nome: 'Conselho Tutelar ' + c.id, info: limpa(c.address.replace(/, Boa Vista-RR/, '')), det: [limpa(c.address), 'Telefone: ' + c.phone, 'Horário: ' + c.hours], bairros: c.bairros })));
  const dp = montar('dp', 'Distrito Policial', 'Distrito Policial', 'Circunscrições dos Distritos Policiais: lista do diretório do Argo SUAS. Não substitui orientação policial; em emergência, 190. Confirme com a Polícia Civil.',
    distritosPoliciais.map((d) => ({ nome: d.id + ' Distrito Policial', info: limpa(d.address.replace(/, Boa Vista-RR.*$/, '')), det: [limpa(d.address), limpa(d.phones), 'Segunda a sexta, 07:30 às 19:30 (conforme o diretório do Argo)'], bairros: d.bairros })));
  const { caps, macroareas, ubs } = territoriosSaudeMental;
  const macro = montar('macro', 'Macroárea de saúde', 'Macroárea de saúde', 'Macroáreas, CAPS e UBS: listas explícitas do Argo SUAS (cadastro consultado). A lista de UBS é a que tem atendimento psicológico identificado; macroárea sem UBS não quer dizer sem atenção básica. Não confirma agenda nem profissional: ligue antes de encaminhar.',
    Object.entries(macroareas).map(([k, bs]) => {
      const c = caps.filter((x) => x.areas.includes(+k)), u = ubs.filter((x) => x.macro === +k);
      return { nome: 'Macroárea ' + k, info: 'CAPS de referência: ' + c.map((x) => x.name).join(', ') + (u.length ? ' · ' + u.length + (u.length === 1 ? ' UBS' : ' UBS') + ' com psicologia' : ' · nenhuma UBS com psicologia no cadastro'),
        det: c.map((x) => x.name + ': ' + limpa(x.address) + ' · ' + x.phone).concat(u.map((x) => x.name + ': ' + limpa(x.address.replace(/, Boa Vista-RR.*$/, '')) + (/^n[aã]o consta/i.test(x.phone) ? '' : ' · ' + x.phone))), bairros: bs };
    }));
  // Território do CRAS Cristiana Vicente Nunes (v0.86.0): só cobertura por bairro, sem nome de técnico. Fixa e itinerante podem coincidir: três grupos exclusivos.
  const { fixa, volante, unidade } = coberturaCras, kf = new Set(fixa.map(chave)), kv = new Set(volante.map(chave));
  const cras = montar('cras', 'Território do ' + unidade, 'CRAS ' + unidade.replace(/^CRAS /, ''), 'Cobertura do ' + unidade + ' por bairro: lista do Argo SUAS (equipe fixa e atendimento itinerante). Só existe dado deste CRAS: bairro cinza não é "sem CRAS", é fora desta lista e pode ser de outro CRAS. Confirme com a coordenação.', [
    { nome: 'Equipe fixa', info: 'Bairros de referência da equipe técnica fixa', det: ['Atendimento no CRAS e acompanhamento (PAIF) pela equipe fixa.'], bairros: fixa.filter((n) => !kv.has(chave(n))) },
    { nome: 'Fixa e itinerante', info: 'Equipe fixa e atendimento itinerante', det: ['Itinerante: ' + coberturaCras.volanteDesc], bairros: fixa.filter((n) => kv.has(chave(n))) },
    { nome: 'Só itinerante', info: 'Atendimento itinerante (áreas de difícil acesso)', det: ['Itinerante: ' + coberturaCras.volanteDesc], bairros: volante.filter((n) => !kf.has(chave(n))) }
  ]);
  return { camadas: [ct.camada, dp.camada, macro.camada, cras.camada], por: { ct: ct.por, dp: dp.por, macro: macro.por, cras: cras.por } };
}

export function montarDados(base) {
  const geo = MAPA_BAIRROS_GEO.bairros.filter((b) => !b.f);
  const fora = MAPA_BAIRROS_GEO.bairros.filter((b) => b.f).map((b) => b.n);
  const [x0, y0, x1, y1] = MAPA_BAIRROS_GEO.caixa, cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
  // índice nome -> bairro do contorno
  const idx = new Map();
  geo.forEach((b, i) => { [b.n].concat(b.a || []).forEach((n) => { const k = chave(n); if (k && !idx.has(k)) idx.set(k, i); }); });
  const { eq, sem: eqSem } = ligarEquipamentos(geo, idx);
  // zona histórica (divisão do Plano Diretor de 1991, tabela do Censo 2000): liga SÓ pelo nome inteiro; o que não casa fica em semContorno, nunca é chutado
  const zonaDe = new Array(geo.length).fill(null), zonas = [];
  for (const z of base.zonas || []) {
    const nomes = [], sem = [];
    for (const n of z.bairros) { const i = idx.get(chave(n)); if (i == null) sem.push(n); else { zonaDe[i] = z.nome; nomes.push(geo[i].n); } }
    zonas.push({ nome: z.nome, info: z.info, bairros: nomes, semContorno: sem });
  }
  const terr = ligarTerritorios(geo, idx);
  const lugares = new Array(geo.length).fill(null), semContorno = [];
  let ligados = 0, soltos = 0;
  Object.entries(MAPA_BAIRROS.bairros).forEach(([nome, v]) => {
    const i = idx.get(chave(nome));
    if (i == null) { semContorno.push({ nome, t: v.t }); soltos += v.t; return; }
    const e = lugares[i] || { t: 0, c: {} };
    e.t += v.t; Object.entries(v.c).forEach(([k, n]) => { e.c[k] = (e.c[k] || 0) + n; });
    lugares[i] = e; ligados += v.t;
  });
  const fisB = fisicoPorBairro(geo);
  const bairros = geo.map((b, i) => {
    const partes = b.p.map((p) => {
      const pts = pares(p[0]).map(([x, y]) => [+((x - cx) * KM).toFixed(3), +(-(y - cy) * KM).toFixed(3)]);
      return simplificar(pts.concat([pts[0]]), 0.008).slice(0, -1);
    });
    const area = b.p.reduce((s, p) => s + areaPlana(pares(p[0])) - p.slice(1).reduce((u, h) => u + areaPlana(pares(h)), 0), 0) * KM * KM;
    const maior = partes.reduce((a, p) => (areaPlana(p) > areaPlana(a) ? p : a), partes[0]);
    const o = { id: slug(b.n), nome: b.n, partes, rotulo: pontoDeRotulo(maior.concat([maior[0]])).map((v) => +v.toFixed(3)), areaKm2: +area.toFixed(2), n: lugares[i] };
    if (CURTO[b.n]) o.rot = CURTO[b.n];
    if (eq[i].length) o.eq = eq[i];                           // equipamentos do diretório público ligados a este bairro
    if (b.a && b.a.length) o.al = b.a;                      // outras grafias, para ligar a tabela do usuário pelo nome
    const nota = base.notas[b.n]; if (nota) o.nota = nota;
    if (zonaDe[i]) o.zona = zonaDe[i];
    if (fisB[i]) o.fis = [fisB[i].viasKm, fisB[i].riosKm, fisB[i].verde, fisB[i].agua];   // km de via, km de rio, % parque, % água (OpenStreetMap)
    const tt = {}; for (const id of Object.keys(terr.por)) if (terr.por[id][i]) tt[id] = terr.por[id][i];
    if (Object.keys(tt).length) o.terr = tt;                  // índice (1, 2, 3...) do território de cada camada em que o bairro consta
    return o;
  });
  const ids = new Set(bairros.map((b) => b.id));
  if (ids.size !== bairros.length) throw new Error('id de bairro repetido');
  for (const n of Object.keys(base.notas)) if (!bairros.some((b) => b.nome === n)) throw new Error('nota para bairro que não existe no contorno: ' + n);
  return {
    v: 1, territorios: terr.camadas, fonte: base.fonte, dataLugares: MAPA_BAIRROS.data, cidade: base.cidade, categorias: Object.keys(MAPA_BAIRROS.categorias), totalLugares: MAPA_BAIRROS.total,
    ligados, soltos, semContorno: semContorno.sort((a, b) => b.t - a.t), foraDoQuadro: fora,
    eqCats: EQ_CATS, eqGrupos: EQ_GRUPOS, eqPaineis: PAINEIS_ATENDIMENTO.map((e) => [e.nome, enderecoCurto(e), String(e.bairro || '').trim()]), eqTotal: DIRETORIO_BOA_VISTA.length, eqLigados: eq.reduce((n, l) => n + l.length, 0), eqSem, zonas, bairros,
    fisico: { fonte: MAPA_FISICO.fonte, lido: MAPA_FISICO.lido, c: [cx, cy], km: KM, caixa: [x0 - 2500, y0 - 2500, x1 + 2500, y1 + 2500], v: MAPA_FISICO.vias.map((x) => [x.c, x.b ? 1 : 0, x.t ? 1 : 0, x.n || '', x.p]), r: MAPA_FISICO.rios.map((x) => [x.k, x.t ? 1 : 0, x.n || '', x.p]), a: MAPA_FISICO.aguas.map((x) => x.p), p: MAPA_FISICO.parques.map((x) => [x.n || '', x.p]) }
  };
}

// ------------------------------------------------------------------ camada física (vias principais, rios, lagos e parques do OpenStreetMap)
// Estatística por bairro medida no próprio desenho: comprimento de via e de rio que cai dentro do contorno, e % da área do contorno coberta por parque ou água
// (amostra em grade de ~28 m). Só vale para o que o export do OpenStreetMap traz (vias de 3 classes; rua de bairro não está nele).
// Bairro que sai da área do export, ou que fica longe do quadro da cidade, fica SEM número (null): nunca vira zero.
const EXPORT_X = [-9999, 47117];   // área coberta pelo export (plano do mapa); a leitura certa é feita pelo gerador, aqui só protege contra bairro de fora
function anelContem(a, x, y) {
  let c = false;
  for (let i = 0, j = a.length - 2; i < a.length; j = i, i += 2) {
    if ((a[i + 1] > y) !== (a[j + 1] > y) && x < (a[j] - a[i]) * (y - a[i + 1]) / (a[j + 1] - a[i + 1]) + a[i]) c = !c;
  }
  return c;
}
const poligonoContem = (aneis, x, y) => anelContem(aneis[0], x, y) && !aneis.slice(1).some((h) => anelContem(h, x, y));
function caixaDe(a) { let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9; for (let i = 0; i < a.length; i += 2) { x0 = Math.min(x0, a[i]); x1 = Math.max(x1, a[i]); y0 = Math.min(y0, a[i + 1]); y1 = Math.max(y1, a[i + 1]); } return [x0, y0, x1, y1]; }
function indice(polis) { return polis.map((aneis) => ({ aneis, c: caixaDe(aneis[0]) })); }
const dentroDeAlgum = (ind, x, y) => ind.some((q) => x >= q.c[0] && x <= q.c[2] && y >= q.c[1] && y <= q.c[3] && poligonoContem(q.aneis, x, y));

export function fisicoPorBairro(geo, fis = MAPA_FISICO) {
  const bs = geo.map((b) => ({ partes: indice(b.p), caixa: caixaDe(b.p.flatMap((pt) => pt[0])), longe: !!b.f }));
  const noBairro = (i, x, y) => bs[i].partes.some((q) => x >= q.c[0] && x <= q.c[2] && y >= q.c[1] && y <= q.c[3] && poligonoContem(q.aneis, x, y));
  const acha = (x, y) => { for (let i = 0; i < bs.length; i++) { const c = bs[i].caixa; if (x >= c[0] && x <= c[2] && y >= c[1] && y <= c[3] && noBairro(i, x, y)) return i; } return -1; };
  const vias = new Array(bs.length).fill(0), rios = new Array(bs.length).fill(0);
  const ao_longo = (linhas, acc) => linhas.forEach((l) => {
    for (let k = 0; k + 3 < l.p.length; k += 2) {
      const ax = l.p[k], ay = l.p[k + 1], bx = l.p[k + 2], by = l.p[k + 3], len = Math.hypot(bx - ax, by - ay), n = Math.max(1, Math.round(len / 5)), passo = len / n;
      for (let u = 0; u < n; u++) { const t = (u + 0.5) / n, i = acha(ax + (bx - ax) * t, ay + (by - ay) * t); if (i >= 0) acc[i] += passo * KM; }
    }
  });
  ao_longo(fis.vias.filter((v) => !v.t), vias);       // via em túnel ou bueiro não entra na medida
  ao_longo(fis.rios, rios);
  const parques = indice(fis.parques.map((p) => p.p)), aguas = indice(fis.aguas.map((p) => p.p));
  return bs.map((b, i) => {
    const c = b.caixa;
    if (b.longe || c[0] < EXPORT_X[0] || c[2] > EXPORT_X[1]) return null;
    let n = 0, v = 0, a = 0; const G = 25;
    for (let y = Math.ceil(c[1] / G) * G; y <= c[3]; y += G) for (let x = Math.ceil(c[0] / G) * G; x <= c[2]; x += G) {
      if (!noBairro(i, x, y)) continue; n++;
      if (dentroDeAlgum(parques, x, y)) v++; if (dentroDeAlgum(aguas, x, y)) a++;
    }
    return { viasKm: +vias[i].toFixed(2), riosKm: +rios[i].toFixed(2), verde: n ? +(100 * v / n).toFixed(2) : 0, agua: n ? +(100 * a / n).toFixed(2) : 0 };
  });
}

// ------------------------------------------------------------------ ordens em português (caixa "Ordem" e IA do Paulus)
// O interpretador (shared/mapa-ordens.mjs) e a execução (scripts/modelos/mapa-ordens-exec.js) entram no mapa no marcador /*__ORDENS__*/.
// O gabarito só precisa do marcador, da caixa na barra de cima e do CSS; "--instalar-ordens" coloca os três (sem duplicar)
// em qualquer versão do gabarito, para o caso de ele ser trocado por uma versão mais nova do mapa.
export const ORDENS_MARCA = '/*__ORDENS__*/';
export const CENAS_MARCA = '/*__CENAS__*/';
export const VIASROTA_MARCA = '/*__VIASROTA__*/';   // rota pelas vias principais (scripts/modelos/mapa-vias-rota.js)
export const APRESDADOS_MARCA = '/*__APRESDADOS__*/';   // apresentação dos dados colocados (scripts/modelos/mapa-apresenta-dados.js)
export const PAINEL_MARCA = '/*__PAINEL__*/';   // aba Painel: resumo, histograma, cruzamento de camadas e exportação (scripts/modelos/mapa-painel.js)
export const ROTAS_MARCA = '/*__ROTAS__*/';   // painel Rotas (scripts/modelos/mapa-rotas.js; único trecho com rede, com plano B local)
export const COMPARAR_MARCA = '/*__COMPARAR__*/';   // vizinhos, comparação entre dois bairros, distribuição na legenda e link da vista (scripts/modelos/mapa-comparar.js)
const ORDENS_CSS = `  /* ---------- ordens em português ---------- */
  .ordem { position: relative; display: flex; align-items: center; gap: 6px; flex: 1 1 230px; max-width: 400px; min-height: 52px; padding: 6px 8px 6px 14px; border-radius: var(--radius); }
  .ordem input { flex: 1; min-width: 0; background: transparent; border: 0; outline: 0; color: var(--text); font: inherit; font-size: .9375rem; padding: 8px 2px; -webkit-user-select: text; user-select: text; }
  .ordem input::placeholder { color: var(--muted); }
  .ordem:focus-within { box-shadow: 0 0 0 3px var(--accent); }
  .ordem .btn { min-height: 38px; padding: 2px 14px; }
  .ordem-msg { position: absolute; left: 0; right: 0; top: calc(100% + 6px); padding: 10px 14px; font-size: .9375rem; line-height: 1.4; color: var(--text); border-radius: var(--radius); z-index: 30; -webkit-user-select: text; user-select: text; }
  .ordem-msg[hidden] { display: none; }
`;
const ORDENS_FORM = '<form class="ordem glass" id="ordem" role="search" autocomplete="off"><input id="ordemQ" type="text" enterkeyhint="send" maxlength="300" placeholder="Dê uma ordem: destaque as escolas" aria-label="Dar uma ordem ao mapa, por exemplo: destaque as escolas, mostre a população, vá para o Centro"><button class="btn" type="submit">Ir</button><div class="ordem-msg glass" id="ordemMsg" role="status" aria-live="polite" hidden></div></form>';

export function instalarOrdensNoGabarito(g) {
  if (g.includes(ORDENS_MARCA)) return g;
  const antes = (t, ancora, novo, ultimo) => {
    const i = ultimo ? t.lastIndexOf(ancora) : t.indexOf(ancora);
    if (i < 0) throw new Error('gabarito sem o ponto de encaixe: ' + ancora);
    return t.slice(0, i) + novo + t.slice(i);
  };
  let h = antes(g, '</style>', ORDENS_CSS);
  h = antes(h, '<button class="topbtn so-cel" id="bDestAbrir"', ORDENS_FORM + '\n  ');
  const fim = h.lastIndexOf('requestAnimationFrame(laco);\n</script>');
  return fim >= 0 ? h.slice(0, fim) + ORDENS_MARCA + '\n' + h.slice(fim) : antes(h, '</script>', ORDENS_MARCA + '\n', true);
}

function codigoOrdens() {
  const modulo = readFileSync(join(AQUI, '..', 'shared', 'mapa-ordens.mjs'), 'utf8').replace(/^export /gm, '');
  const exec = readFileSync(join(AQUI, 'modelos', 'mapa-ordens-exec.js'), 'utf8');
  // o interpretador vai dentro de uma função para os nomes dele (norm, distancia...) não esbarrarem nos do mapa
  return '// ---------- ordens em português: interpretador (shared/mapa-ordens.mjs) e execução (scripts/modelos/mapa-ordens-exec.js) ----------\n' +
    'const { interpretarOrdem, sanearAcoes, EXEMPLOS_ORDENS } = (() => {\n' + modulo + '\nreturn { interpretarOrdem, sanearAcoes, EXEMPLOS_ORDENS };\n})();\n' + exec;
}

export function montarHtml(base, gabarito) {
  if (!gabarito.includes('/*__DADOS__*/null')) throw new Error('gabarito sem o marcador /*__DADOS__*/null');
  const h = gabarito.replace('/*__DADOS__*/null', () => JSON.stringify(montarDados(base)));
  const comComparar0 = h.includes(COMPARAR_MARCA) ? h.replace(COMPARAR_MARCA, () => readFileSync(join(AQUI, 'modelos', 'mapa-comparar.js'), 'utf8')) : h;
  const comComparar = comComparar0.includes(VIASROTA_MARCA) ? comComparar0.replace(VIASROTA_MARCA, () => readFileSync(join(AQUI, 'modelos', 'mapa-vias-rota.js'), 'utf8')) : comComparar0;
  const comCenas0 = comComparar.includes(CENAS_MARCA) ? comComparar.replace(CENAS_MARCA, () => readFileSync(join(AQUI, 'modelos', 'mapa-cenas.js'), 'utf8')) : comComparar;
  const comCenas = comCenas0.includes(ROTAS_MARCA) ? comCenas0.replace(ROTAS_MARCA, () => readFileSync(join(AQUI, 'modelos', 'mapa-rotas.js'), 'utf8')) : comCenas0;   // cenas e apresentação (scripts/modelos/mapa-cenas.js)
  const comPainel = comCenas.includes(PAINEL_MARCA) ? comCenas.replace(PAINEL_MARCA, () => readFileSync(join(AQUI, 'modelos', 'mapa-painel.js'), 'utf8')) : comCenas;
  const comDados = comPainel.includes(APRESDADOS_MARCA) ? comPainel.replace(APRESDADOS_MARCA, () => readFileSync(join(AQUI, 'modelos', 'mapa-apresenta-dados.js'), 'utf8')) : comPainel;
  return comDados.includes(ORDENS_MARCA) ? comDados.replace(ORDENS_MARCA, () => codigoOrdens()) : comDados;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const base = JSON.parse(readFileSync(join(AQUI, 'modelos', 'mapa-boa-vista.dados.json'), 'utf8'));
  const caminhoGab = join(AQUI, 'modelos', 'mapa-boa-vista.modelo.html');
  if (process.argv.includes('--instalar-ordens')) {
    const g0 = readFileSync(caminhoGab, 'utf8'), g1 = instalarOrdensNoGabarito(g0);
    if (g1 !== g0) writeFileSync(caminhoGab, g1);
    console.log(g1 !== g0 ? 'Ordens instaladas no gabarito (marcador, caixa na barra e CSS).' : 'O gabarito já tem as ordens.');
    process.exit(0);
  }
  const gab = readFileSync(caminhoGab, 'utf8');
  const destino = process.argv.slice(2).find((x) => !x.startsWith('--')) || join(AQUI, '..', 'modelos', 'mapa-boa-vista-3d-didatico-v1.html');
  const html = montarHtml(base, gab), d = montarDados(base);
  writeFileSync(destino, html);
  console.log('Gerado ' + destino + ' (' + Math.round(html.length / 1024) + ' KB): ' + d.bairros.length + ' bairros, ' + d.bairros.reduce((s, b) => s + b.partes.reduce((a, p) => a + p.length, 0), 0) + ' pontos.');
  console.log('Lugares ligados a bairro com contorno: ' + d.ligados + ' de ' + d.totalLugares + ' (sem contorno: ' + d.soltos + ' em ' + d.semContorno.length + ' nomes); bairros com lugar: ' + d.bairros.filter((b) => b.n).length + ' de ' + d.bairros.length + '.');
}
