// Gera dist/trecho-regras.js (script clássico, window.VerbusTrecho) a partir de shared/pii.mjs e shared/trecho.mjs.
// Copie o arquivo para js/trecho-regras.js no Verbus. Uso: node scripts/gerar-trecho-verbus.mjs
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';

const raiz = new URL('../', import.meta.url);
const ler = (p) => readFileSync(new URL(p, raiz), 'utf8').replace(/^import .*$/gm, '').replace(/^export (?=(?:async )?(?:function|const|let))/gm, '');
const saida = `/* GERADO por scripts/gerar-trecho-verbus.mjs (projeto Paulus). Não edite aqui. */
window.VerbusTrecho = (function () {
'use strict';
${ler('shared/pii.mjs')}
${ler('shared/trecho.mjs')}
return { MAX_TRECHO, TAREFAS, conferirTrecho, limparSaida, avisosDaSugestao };
})();
`;
mkdirSync(new URL('dist/', raiz), { recursive: true });
writeFileSync(new URL('dist/trecho-regras.js', raiz), saida);
console.log('dist/trecho-regras.js gerado');
