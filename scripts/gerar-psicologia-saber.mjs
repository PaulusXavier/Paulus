// Gera shared/psicologia-saber-dados.mjs: o conhecimento de psicologia que o chat usa NO APARELHO (sem IA, sem rede, sem cota).
// Fontes: habilidades/psicologia-*, psicopatologia-*, psicodiagnostico-*, avaliacao-psicologica-*, psicometria-*, psicossocial-*
// e as seções do guia knowledge/documentos/psicologia-guia-apoio.md. Uso: npm run gerar:psicologia
// Todo roteiro novo dessas famílias entra sozinho na próxima geração (o pretest já roda este script).

import { readFileSync, writeFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { lerHabilidade } from '../shared/habilidades.mjs';

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), '..');
const GRUPOS = [
  ['psicologia', 'Psicologia geral'],
  ['psicopatologia', 'Psicopatologia'],
  ['psicodiagnostico', 'Psicodiagnóstico'],
  ['avaliacao-psicologica', 'Avaliação psicológica'],
  ['psicometria', 'Psicometria'],
  ['psicossocial', 'Psicologia social e comunitária']
];
// Roteiros de COMO rodar análise (programa do aparelho, código R e Python): não são conceito e disputariam perguntas como "o que é alfa de Cronbach".
const FORA = new Set(['psicometria-no-aparelho', 'psicometria-codigo-python', 'psicometria-codigo-r']);

export function montarSaber() {
  const pasta = join(RAIZ, 'habilidades');
  const saida = [];
  for (const arq of readdirSync(pasta).filter((f) => f.endsWith('.md')).sort()) {
    const g = GRUPOS.find(([p]) => arq.startsWith(p + '-'));
    if (!g) continue;
    const bruto = readFileSync(join(pasta, arq), 'utf8');
    const h = lerHabilidade(bruto, arq);
    if (FORA.has(h.id)) continue;
    const linhas = h.instrucoes.split(/\r?\n/).map((l) => l.replace(/^\s*-\s*/, '').trim()).filter(Boolean);
    const q = (bruto.match(/^quando:\s*(.+)$/m) || [, ''])[1].trim();
    saida.push({ i: h.id, n: h.nome, g: g[1], q: q, l: linhas });
  }
  const guia = readFileSync(join(RAIZ, 'knowledge', 'documentos', 'psicologia-guia-apoio.md'), 'utf8').replace(/<!--[\s\S]*?-->/g, '');
  for (const p of guia.split(/^## /m).slice(1)) {
    const nl = p.indexOf('\n');
    const titulo = p.slice(0, nl).trim();
    const corpo = p.slice(nl + 1).split(/\n{2,}/).map((x) => x.replace(/\*\*/g, '').replace(/\s+/g, ' ').trim()).filter(Boolean);
    if (!corpo.length) continue;
    saida.push({ i: 'guia-' + titulo.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, ''), n: 'Guia de estudo: ' + titulo, g: 'Guia de estudo', q: '', l: corpo });
  }
  return saida;
}

export function gerarConteudo(lista) {
  const cab = '// GERADO por scripts/gerar-psicologia-saber.mjs (npm run gerar:psicologia). Não edite: altere habilidades/*.md e rode o script.\n// Conhecimento de psicologia que o chat usa no aparelho (shared/psicologia-local.mjs). i=id, n=nome, g=grupo, q=gatilhos, l=linhas.\n';
  return cab + 'export const PSL_SABER = ' + JSON.stringify(lista) + ';\n';
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const lista = montarSaber();
  writeFileSync(join(RAIZ, 'shared', 'psicologia-saber-dados.mjs'), gerarConteudo(lista));
  const porGrupo = {};
  for (const x of lista) porGrupo[x.g] = (porGrupo[x.g] || 0) + 1;
  console.log(lista.length + ' entradas de psicologia em shared/psicologia-saber-dados.mjs:', JSON.stringify(porGrupo));
}
