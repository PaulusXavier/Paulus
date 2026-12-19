// Mede a qualidade da busca LOCAL (sem IA, sem rede): cada caso é uma pergunta de quem trabalha no CRAS e o(s) documento(s) esperado(s).
// Uso: node scripts/avaliar-local.mjs [--detalhe]
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { criarIndice, buscarFontes, K_PADRAO } from '../shared/busca.mjs';
import { consultaDoPedido, classificarPedido, trechosParaOPedido } from '../shared/pedido.mjs';
import { consultaLocal } from '../shared/interpretacao-local.mjs';
import { paraBusca } from '../shared/idioma.mjs';

const base = JSON.parse(readFileSync(new URL('../knowledge/conhecimento.json', import.meta.url), 'utf8'));
const indice = criarIndice(base);

// Mesmo caminho do cliente (buscarComInterpretacao em client/paulus.mjs).
export function buscarComoOCliente(t, hist = []) {
  const modo = classificarPedido(t, hist);
  const b = (consultaDoPedido(t, hist, modo) + ' ' + paraBusca(t)).trim();
  const opcoes = { k: trechosParaOPedido(modo, t, K_PADRAO), modo };
  const achados = buscarFontes(indice, b, opcoes);
  if (achados.length && achados.some(a => a.aderencia !== 'baixa')) return achados;
  if (modo !== 'normal' && modo !== 'seguimento') return achados;
  let extra = ''; try { extra = consultaLocal(t, hist, null); } catch (e) { extra = ''; }
  if (!extra) return achados;
  const novos = buscarFontes(indice, (b + ' ' + extra).trim(), opcoes);
  return novos.some(a => a.aderencia !== 'baixa') || !achados.length ? novos : achados;
}

export const CASOS = JSON.parse(readFileSync(new URL('./avaliar-local-casos.json', import.meta.url), 'utf8'));

// Roda todos os casos e devolve { n, top1, top4, vazios, falhas } (frações de 0 a 1).
export function avaliar(casos = CASOS) {
  let top1 = 0, top4 = 0, vazios = 0; const falhas = [];
  for (const c of casos) {
    const docs = buscarComoOCliente(c.q).map(x => x.trecho.doc);
    const esperado = Array.isArray(c.esperado) ? c.esperado : [c.esperado];
    const bate = d => esperado.some(e => d === e || d.startsWith(e));
    if (!docs.length) vazios++;
    if (docs.length && bate(docs[0])) top1++;
    if (docs.some(bate)) top4++; else falhas.push({ q: c.q, esperado, obtido: docs });
  }
  const n = casos.length;
  return { n, top1: top1 / n, top4: top4 / n, vazios, falhas };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const r = avaliar();
  console.log(`casos=${r.n}  top1=${(100 * r.top1).toFixed(1)}%  top4=${(100 * r.top4).toFixed(1)}%  vazios=${r.vazios}`);
  for (const f of r.falhas) console.log('FALHA:', f.q, '\n   esperado:', f.esperado.join(' | '), '\n   obtido  :', f.obtido.join(', ') || '(nada)');
}
