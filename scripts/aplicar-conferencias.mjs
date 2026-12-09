// Aplica no repositório as conferências feitas na tela "Conferir normas" do console.
//
//   npm run conferir:aplicar -- conferencias-paulus.json            troca "revisao: pendente" por "conferido" nos .md
//   npm run conferir:aplicar -- conferencias-paulus.json --simular  só mostra o que mudaria
//
// Depois rode npm run build:conhecimento: o aviso "aguardando conferência" some e o selo muda no app.

import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join, resolve, sep } from 'node:path';
import { lerExportacao } from '../console/conferencia-nucleo.mjs';
import { marcarConferido } from './conferir.mjs';

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), '..');

// Devolve { aplicados, jaConferidos, inexistentes } (listas de nomes). `pasta` = pasta dos .md (padrão: knowledge/documentos).
export function aplicar(exportacao, opc) {
  const o = opc || {}, pasta = resolve(o.pasta || join(RAIZ, 'knowledge', 'documentos'));
  const r = { aplicados: [], jaConferidos: [], inexistentes: [] };
  for (const e of lerExportacao(exportacao).conferencias) {
    const caminho = resolve(pasta, e.doc + '.md');
    if (!caminho.startsWith(pasta + sep)) throw new Error('Caminho fora da pasta de documentos: ' + e.doc);
    if (!existsSync(caminho)) { r.inexistentes.push(e.doc); continue; }
    const md = readFileSync(caminho, 'utf8'), m = marcarConferido(md);
    if (!m.mudou) { r.jaConferidos.push(e.doc); continue; }
    if (!o.simular) writeFileSync(caminho, m.md);
    r.aplicados.push(e.doc);
  }
  return r;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const args = process.argv.slice(2), arq = args.find((a) => a.indexOf('--') !== 0);
  if (!arq) { console.error('Uso: npm run conferir:aplicar -- <conferencias.json> [--simular]'); process.exit(1); }
  if (!existsSync(arq)) { console.error('Não achei ' + arq); process.exit(1); }
  let r;
  try { r = aplicar(readFileSync(arq, 'utf8'), { simular: args.includes('--simular') }); } catch (e) { console.error(e.message); process.exit(1); }
  const sim = args.includes('--simular') ? ' (simulação, nada foi gravado)' : '';
  console.log('Marcados como conferidos' + sim + ': ' + (r.aplicados.join(', ') || 'nenhum'));
  if (r.jaConferidos.length) console.log('Já estavam conferidos: ' + r.jaConferidos.join(', '));
  if (r.inexistentes.length) console.log('Sem arquivo em knowledge/documentos: ' + r.inexistentes.join(', '));
  if (r.aplicados.length && !args.includes('--simular')) console.log('Agora rode: npm run build:conhecimento');
}
