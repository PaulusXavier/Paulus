// Compreensão dos gráficos: o Paulus explica cada gráfico que sabe desenhar. Tudo no aparelho, sem IA e sem rede.
//
//   graficoCompreensaoResponder(texto)  "o que é um boxplot?", "como ler um mapa de calor?", "diferença entre pizza e barras" -> { tipo, texto, ... } ou null
//   graficoComoLer(grafico)             bloco "Como ler este gráfico" para acompanhar um desenho pronto (string, ou '' se não há ficha)
//   graficoFichaDe(grafico)             a ficha que corresponde a um gráfico devolvido pelo motor (usa grafico.tipo e variantes) ou null
//
// As fichas ficam em shared/grafico-fichas*.mjs. Regra: na dúvida devolve null e o pedido segue o caminho de sempre.
import { GFI_GRUPOS } from './grafico-fichas-1.mjs';
import { GFI_FICHAS } from './grafico-fichas.mjs';

const GCP_norm = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9\s]/g, ' ').replace(/\s+/g, ' ').trim();

const GCP_RE_EXPLICA = /\b(?:o que (?:e|sao|significa|quer dizer|mostra|representa)|como (?:ler|leio|le|se le|interpretar|interpreto|entender|entendo)|para que serve|pra que serve|quando (?:usar|uso|devo usar|e bom usar)|explique|explica|explicar|me explique|me explica|interpretacao d[eo]|leitura d[eo]|diferenca entre|compar(?:e|ar) (?:o|a|os|as)?)\b/;
const GCP_RE_DIFERENCA = /\b(?:diferenca|diferencas|difere|comparar|compare|versus|vs|ou)\b/;
// frases de gráfico que ainda não têm ficha: melhor não responder do que explicar o gráfico errado ("barras de erro" não é "barras")
const GCP_OUTROS = ['barras de erro', 'grafico de erro'];

const GCP_INDICE = GFI_FICHAS.map((f) => ({ f: f, aps: f.ap.map(GCP_norm).concat([GCP_norm(f.nome)]) }));

function GCP_achar(n) {
  const achados = [];
  for (const it of GCP_INDICE) {
    let melhor = 0;
    for (const a of it.aps) { if (a && n.indexOf(a) >= 0 && new RegExp('(?:^|\\s)' + a.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '(?:s|es)?(?:\\s|$)').test(n)) melhor = Math.max(melhor, a.length); }
    if (melhor) achados.push({ f: it.f, n: melhor });
  }
  // "barras" dentro de "colunas empilhadas"/"mapa de calor": fica só o apelido mais longo que cobre o trecho
  const finais = achados.filter((x) => !achados.some((y) => y !== x && y.n > x.n && y.f.ap.concat([y.f.nome]).some((a) => GCP_norm(a).indexOf(GCP_norm(x.f.ap[0])) >= 0 && GCP_norm(a) !== GCP_norm(x.f.ap[0]))));
  return finais.sort((a, b) => b.n - a.n).map((x) => x.f);
}

const GCP_maius = (s) => String(s).charAt(0).toUpperCase() + String(s).slice(1);

function GCP_texto(f) {
  let t = '**' + f.nome + '** (grupo: ' + GFI_GRUPOS[f.g] + ')\n\n**O que é.** ' + f.o + '\n\n**Como ler.**\n' + f.l.map((x) => '- ' + x).join('\n') + '\n\n**Quando usar.** ' + f.u + '\n\n**Cuidados.**\n' + f.c.map((x) => '- ' + x).join('\n');
  t += '\n\n**O que a tabela precisa ter:** ' + f.req + '.';
  if (f.par && f.par.length) { const nomes = f.par.map((id) => { const p = GFI_FICHAS.find((x) => x.id === id); return p ? p.nome : null; }).filter(Boolean); if (nomes.length) t += '\n**Parecidos para comparar:** ' + nomes.join(', ') + '.'; }
  if (f.liv) t += '\n**No livro de Dancey e Reidy:** ' + f.liv + '.';
  t += '\n\nPara ver na sua tabela, anexe-a e peça, por exemplo: “' + f.ex + '”.';
  return t;
}

function GCP_comparar(a, b) {
  let t = '**' + a.nome + ' × ' + b.nome + '**\n\n- **' + a.nome + ':** ' + a.o + ' Use para: ' + GCP_minus(a.u) + '\n- **' + b.nome + ':** ' + b.o + ' Use para: ' + GCP_minus(b.u);
  t += '\n\n**Cuidado ao escolher:** ' + a.c[0] + ' / ' + b.c[0];
  return t;
}
function GCP_minus(s) { s = String(s); return s.charAt(0).toLowerCase() + s.slice(1); }

export function graficoCompreensaoResponder(texto) {
  const bruto = String(texto == null ? '' : texto);
  const n = GCP_norm(bruto);
  if (!n || n.split(' ').length > 18) return null;
  if (!GCP_RE_EXPLICA.test(n)) return null;
  if (GCP_OUTROS.some((o) => n.indexOf(o) >= 0)) return null;
  const achadas = GCP_achar(n);
  if (!achadas.length) return null;
  let texto2;
  if (achadas.length >= 2 && (/\bdiferenca\b|\bversus\b|\bvs\b|\bcompar/.test(n) || GCP_RE_DIFERENCA.test(n))) texto2 = GCP_comparar(achadas[0], achadas[1]);
  else texto2 = GCP_texto(achadas[0]);
  return { tipo: 'grafico-ajuda', texto: texto2, analise: 'grafico', sensivel: false, fontes: [], avisos: ['Explicação feita neste aparelho, sem IA e sem rede.'], pergunta: '', docs: [], ficha: achadas[0].id };
}

// Do que o motor devolve (grafico.tipo e variantes) para o id da ficha.
export function graficoFichaId(g) {
  if (!g || typeof g !== 'object') return '';
  const t = g.tipo, ti = GCP_norm(g.titulo);
  if (t === 'pizza') return g.rosca ? 'rosca' : 'pizza';
  if (t === 'colunas') return g.pct100 ? 'colunas100' : g.empilhado ? 'empilhadas' : 'colunas';
  if (t === 'mapabv') return g.vista === '3d' ? 'mapa3d' : 'mapabv';
  if (t === 'dispersao') return /^bolhas/.test(ti) ? 'bolhas' : 'dispersao';
  if (t === 'linhas') return g.degraus ? 'degraus' : /^media movel/.test(ti) ? 'mediamovel' : 'linhas';
  if (t === 'linha') return 'linha';
  return String(t || '');
}

export function graficoFichaDe(g) {
  const id = graficoFichaId(g);
  return GFI_FICHAS.find((f) => f.id === id) || null;
}

export function graficoComoLer(g) {
  const f = graficoFichaDe(g);
  if (!f) return '';
  return '**Como ler este gráfico (' + f.nome + ')**\n' + f.l.map((x) => '- ' + x).join('\n') + '\n**Cuidado:** ' + f.c[0];
}
