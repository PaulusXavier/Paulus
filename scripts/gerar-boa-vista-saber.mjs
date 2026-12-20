// Gera shared/boa-vista-dados.mjs: o que o Paulus "aprende" de Boa Vista para responder SEM IA (shared/boa-vista-saber.mjs).
//   node scripts/gerar-boa-vista-saber.mjs
//
// Duas fontes, ambas já dentro do repositório (nada de rede):
//   1. LUGARES: nomes de avenidas, pontes, rios, igarapés, lagos e praças do mapa físico (OpenStreetMap, ODbL), cada um com os bairros por onde passa
//      ou em que fica, calculados aqui (ponto dentro do contorno dos bairros de mapa-bairros-geo.mjs). A geometria não vai para o arquivo gerado.
//   2. ROTEIROS: os fatos das habilidades de Boa Vista (habilidades/boa-vista-*, mapa-boa-vista-*, cras-roraima-contexto).
//      Habilidade é instrução para a IA; aqui só ficam as frases que são FATO (as que mandam a IA fazer algo, como "diga", "use", "não dê", ficam de fora).
//
// Gerado e versionado, como shared/mapa-bairros.mjs. Rode de novo quando mudar o mapa ou uma dessas habilidades (npm run build já roda).

import { readFileSync, writeFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { MAPA_BAIRROS_GEO } from '../shared/mapa-bairros-geo.mjs';
import { FISICO_VIAS, FISICO_RIOS, FISICO_PARQUES, FISICO_AGUAS, FISICO_META } from '../shared/mapa-bairros-fisico.mjs';

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), '..');
const SAIDA = join(RAIZ, 'shared/boa-vista-dados.mjs');

// ------------------------------------------------------------------ lugares

function dentro(x, y, anel) {
  let c = false;
  for (let i = 0, j = anel.length - 2; i < anel.length; i += 2) {
    const xi = anel[i], yi = anel[i + 1], xj = anel[j], yj = anel[j + 1];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c;
    j = i;
  }
  return c;
}
const BAIRROS = MAPA_BAIRROS_GEO.bairros;
function bairroDe(x, y) {
  for (const b of BAIRROS) {
    for (const parte of b.p) {
      if (dentro(x, y, parte[0])) {
        if (parte.slice(1).some((buraco) => dentro(x, y, buraco))) continue;
        return b.n;
      }
    }
  }
  return null;
}
function pontosDe(p) { const l = []; for (let i = 0; i + 1 < p.length; i += 2) l.push([p[i], p[i + 1]]); return l; }
// Bairros tocados por uma linha, na ordem em que a linha os atravessa (amostra um ponto a cada ~60 m).
function bairrosDaLinha(partes) {
  const ordem = [];
  for (const p of partes) {
    const pts = pontosDe(p);
    for (let i = 0; i < pts.length; i++) {
      const a = pts[i], b = pts[i + 1] || a;
      const passos = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 55));
      for (let k = 0; k < passos; k++) {
        const bairro = bairroDe(a[0] + ((b[0] - a[0]) * k) / passos, a[1] + ((b[1] - a[1]) * k) / passos);
        if (bairro && !ordem.includes(bairro)) ordem.push(bairro);
      }
    }
  }
  return ordem;
}
function centroide(anel) {
  const pts = pontosDe(anel);
  return [pts.reduce((s, q) => s + q[0], 0) / pts.length, pts.reduce((s, q) => s + q[1], 0) / pts.length];
}

const mapa = new Map(); // "tipo|nome" -> { n, t, partes: [], ponte }
function juntar(t, n, parte, extra) {
  const nome = String(n || '').trim();
  if (!nome) return;
  const k = t + '|' + nome.toLowerCase();
  if (!mapa.has(k)) mapa.set(k, { n: nome, t: t, partes: [], ponte: false });
  const r = mapa.get(k);
  r.partes.push(parte);
  if (extra && extra.ponte) r.ponte = true;
}
const CLASSE = ['tronco', 'primária', 'secundária'];
for (const v of FISICO_VIAS) {
  if (!v.n) continue;
  // Ponte é a que se chama ponte ou viaduto. Avenida com trecho em ponte ou viaduto continua avenida (com a marca p).
  const t = /^(?:ponte|viaduto)\b/i.test(v.n) ? 'ponte' : /^rodovia|^br-/i.test(v.n) ? 'rodovia' : 'via';
  juntar(t, v.n, v.p, { ponte: !!v.b });
  const r = mapa.get(t + '|' + v.n.toLowerCase()); r.classe = CLASSE[v.c] || '';
}
for (const r of FISICO_RIOS) if (r.n) juntar(r.k === 'i' || /^igarap/i.test(r.n) ? 'igarapé' : 'rio', r.n, r.p);
for (const a of FISICO_AGUAS) if (a.n) for (const anel of a.p) juntar(/^rio\b/i.test(a.n) ? 'rio' : /^igarap/i.test(a.n) ? 'igarapé' : 'lago', a.n, anel);
const lugares = [];
for (const r of mapa.values()) {
  const bairros = bairrosDaLinha(r.partes);
  const item = { n: r.n, t: r.t };
  if (r.classe) item.c = r.classe;
  if (r.ponte && r.t !== 'ponte') item.p = 1;
  if (bairros.length) item.b = bairros.slice(0, 14);
  lugares.push(item);
}
// Praças e parques: um ponto (centro do polígono) por nome.
const pracas = new Map();
for (const q of FISICO_PARQUES) {
  if (!q.n) continue;
  const anel = q.p[0];
  const [cx, cy] = centroide(anel);
  const bairro = bairroDe(cx, cy);
  const k = q.n.toLowerCase();
  if (!pracas.has(k)) pracas.set(k, { n: q.n, t: /parque/i.test(q.n) ? 'parque' : 'praça', b: bairro ? [bairro] : [] });
  else if (bairro && !pracas.get(k).b.includes(bairro)) pracas.get(k).b.push(bairro);
}
for (const p of pracas.values()) { const o = { n: p.n, t: p.t }; if (p.b.length) o.b = p.b; lugares.push(o); }
lugares.sort((a, b) => a.t.localeCompare(b.t) || a.n.localeCompare(b.n, 'pt-BR'));

// ------------------------------------------------------------------ roteiros

const PREFIXOS = /^(?:boa-vista-|mapa-boa-vista-|cras-roraima-contexto)/;
// Frase que fala com a IA (instrução, meta-comentário sobre a base) e não com o fato. O critério é de tudo ou nada: se UMA frase do item
// é instrução, o item inteiro fica de fora (cortar só a frase deixava o fato pela metade). Os fatos completos já estão nos trechos da base.
const RE_INSTRUCAO = /(?:\b(?:diga|digam|dizer|use|usem|usar|peça|pedir|mande|mandar|cite|citar|avise|avisar|indique|indicar|ajude|explique|explicar|oriente|orientar|pergunte|perguntar|traga|trazer|confira|conferir|confirme|veja|ver|lembre|leve|respeite|articule|acolha|agregue|nunca|sempre|considere|pense|descreva|imponha|aplique|traça|aparelho|chute|invente)\b|\bnão (?:dê|dar|afirme|chute|invente|cite|prometa|diga|mapeie|faça|use|confunda|estime|opine|ofereça|trate|imponha|aplique|dá|deve|sabe)\b|\bpapel:|\bse (?:a|o) pessoa\b|\bquando (?:as fontes|faltar)\b|\b(?:os|nos) trechos\b|\b(?:da|na|a|à) base\b|\bbase de apoio\b|\bo paulus\b|\bem capital, o território\b|\bao pensar\b)/i;
// Itens que falam do que o Paulus sabe, de onde vem ou de como usar no trabalho: não são fato sobre a cidade.
const RE_ROTULO_META = /^(?:fontes?|sabe|n[ãa]o sabe|para conferir|efeito para o trabalho|acesso|orientar a pessoa|visita e rota|atendimento|territ[óo]rio do cras|mapa de dados|regra pr[áa]tica|uso no suas|ideia central: boa vista é planejada)/i;

function frases(texto) {
  // quebra em ". " preservando abreviações e números ("5.687 km²", "Av. Ene Garcez")
  return String(texto).split(/(?<=[a-zçãõáéíóúâêô0-9%)²"])\.\s+(?=[A-ZÁÉÍÓÚÂÊÔÃÕÇ"(0-9])/).map((s) => s.trim()).filter(Boolean);
}
const roteiros = [];
for (const arq of readdirSync(join(RAIZ, 'habilidades')).sort()) {
  const id = arq.replace(/\.md$/, '');
  if (!PREFIXOS.test(id)) continue;
  const md = readFileSync(join(RAIZ, 'habilidades', arq), 'utf8').replace(/^\uFEFF/, '');
  const m = /^---\r?\n([\s\S]*?)\r?\n---\r?\n([\s\S]*)$/.exec(md);
  if (!m) continue;
  const nome = (/^nome:\s*(.+)$/m.exec(m[1]) || [, id])[1].trim();
  for (const linha of m[2].replace(/<!--[\s\S]*?-->/g, '').split(/\r?\n/)) {
    if (!/^- /.test(linha)) continue;
    const corpo = linha.slice(2).trim();
    if (/^Papel:/i.test(corpo) || RE_ROTULO_META.test(corpo)) continue;
    const fs = frases(corpo);
    if (fs.some((f) => RE_INSTRUCAO.test(f)) || corpo.length < 40) continue;
    roteiros.push({ id: id + '#' + (roteiros.filter((r) => r.id.startsWith(id + '#')).length + 1), nome: nome, texto: corpo });
  }
}

// ------------------------------------------------------------------ saída

const cab = '// GERADO por scripts/gerar-boa-vista-saber.mjs. Não edite à mão.\n' +
  '// LUGARES: avenidas, pontes, rios, igarapés, lagos e praças de Boa Vista com os bairros por onde passam (OpenStreetMap, ODbL, © colaboradores do OpenStreetMap;\n' +
  '//   colaborativo, incompleto, só vias de 3 classes: rua de bairro não está). ROTEIROS: frases de fato das habilidades de Boa Vista (sem as instruções para a IA).\n';
const linhas = (arr) => '[\n' + arr.map((x) => JSON.stringify(x)).join(',\n') + '\n]';
writeFileSync(SAIDA, cab +
  'export const BV_LUGARES_META = ' + JSON.stringify({ fonte: FISICO_META.fonte, lido: FISICO_META.lido }) + ';\n' +
  'export const BV_LUGARES = ' + linhas(lugares) + ';\n' +
  'export const BV_ROTEIROS = ' + linhas(roteiros) + ';\n');
console.log('boa-vista-dados.mjs: ' + lugares.length + ' lugares, ' + roteiros.length + ' frases de roteiro (' + (readFileSync(SAIDA).length / 1024).toFixed(0) + ' KB)');
