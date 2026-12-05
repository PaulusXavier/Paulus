// Menu de gráficos: a pessoa anexa a tabela e escreve só "gráficos" (ou "que gráficos dá para fazer?").
// O Paulus lê as colunas, descobre o que faz sentido e devolve botões; cada botão é um pedido completo
// que os gráficos locais já entendem. Tudo no aparelho: sem IA, sem rede, sem gravar a tabela.
import { psiLerTabela, psiNorm } from './psicometria.mjs';
import { tabelaLimpar } from './tabela-limpa.mjs';

const gmNorm = (s) => psiNorm(String(s || '')).replace(/[^a-z0-9\s]/g, ' ').replace(/\s+/g, ' ').trim();

// Palavras de conversa que não dizem QUAL gráfico a pessoa quer. Se sobrar alguma coisa além delas
// (um tipo de gráfico, o nome de uma coluna, "por mês"...), o pedido é específico e não abre o menu.
const GM_FOLGA = new Set(('grafico graficos chart charts visualizacao visualizacoes grafica graficas plot plots ' +
  'quais qual que o a os as um uma uns umas de da do das dos em no na nos nas com sem por para pra ' +
  'opcoes opcao possibilidades possibilidade sugestoes sugestao ideias ideia tipos tipo modelos modelo ' +
  'posso pode podem podemos poderia dar da da fazer faz fazem fazer faca fale criar crie criem gerar gere ver veja mostrar mostre mostra ' +
  'listar liste abrir abra chamar chame quero queria gostaria preciso precisava ' +
  'me mim eu voce ja so apenas somente soh tudo todos todas todo toda ' +
  'essa esta esse este isso isto aqui ali dessa desta desse deste ' +
  'tabela tabelas planilha planilhas dados dado base arquivo anexo anexei anexada anexado ' +
  'possiveis disponiveis existentes melhores melhor recomendados recomendado recomende sugira sugerir sugere ' +
  'tem ha existe existem como e ou se favor por favor ai oi ola paulus ' +
  'ajuda ajude ajudar escolher escolha mais outros outras outro outra ' +
  'interessantes interessante uteis util boas bons bom legais legal').split(/\s+/));

export function graficoMenuEhPedido(texto) {
  const n = gmNorm(texto);
  if (!n || n.length > 140) return false;
  if (!/\b(grafico|graficos|chart|charts|visualizacao|visualizacoes|grafica|graficas)\b/.test(n)) return false;
  if (/\b(o que e|que e|significa|conceito|definicao|define|serve para|para que serve|historia|origem)\b/.test(n)) return false;   // pergunta sobre o conceito, não pedido de menu
  return n.split(' ').every((p) => GM_FOLGA.has(p));
}

// "gráficos de Departamento" / "gráficos de idade e salário": menu só com o que usa essas colunas.
// Só vale no plural/“opções”: "gráfico de Departamento" (singular) continua desenhando direto.
const GM_TIPOS = /\b(barras?|colunas?|pizza|rosca|linhas?|histograma|dispersao|boxplot|violino|pareto|treemap|calor|empilhad\w*|area|radar|funil|cascata|mapa|matriz|bolhas?|densidade|waffle|sankey|previsao|gantt|ranking|divergentes?)\b/;
function gmFoco(texto, tabela) {
  const n = gmNorm(texto);
  if (!/\b(graficos|opcoes|possibilidades|tipos|sugestoes)\b/.test(n) || GM_TIPOS.test(n)) return null;
  // nome da coluna sem o que vem entre parênteses: "Salário (R$)" também vale como "salário"
  const chaves = (c) => gmNorm(String(c.nome).replace(/\([^)]*\)/g, ' '));
  const men = tabela.colunas.filter((c) => { const k = chaves(c); return k && new RegExp('(^| )' + k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '( |$)').test(n); });
  if (!men.length) return null;
  const nomes = new Set();
  men.forEach((c) => chaves(c).split(' ').forEach((w) => w && nomes.add(w)));
  const sobra = n.split(' ').filter((w) => !GM_FOLGA.has(w) && !nomes.has(w) && w !== 'r');
  return sobra.length ? null : men;
}

const gmEhData = (c) => c.tipo === 'cat' && c.valores.filter((v) => v != null).length >= 3 && c.valores.filter((v) => v != null).every((v) => /^\d{1,2}[\/.-]\d{1,2}[\/.-]\d{2,4}$|^\d{4}-\d{2}-\d{2}/.test(String(v).trim()));
const gmEhNome = (c) => /(^| )(nome|name|sobrenome|email|e mail|telefone|cpf|nis|endereco)( |$)/.test(c.norm || '');

function gmClassificar(tabela) {
  const util = tabela.colunas.filter((c) => !c.pii && !c.id && !gmEhNome(c));
  const n = tabela.n;
  const datas = util.filter(gmEhData);
  const nums = util.filter((c) => c.tipo === 'num' && c.nUnicos > 1 && c.norm !== 'ano');
  // categoria útil para gráfico: poucos grupos (2 a 12) e que se repetem (não é quase um por linha)
  const cats = util.filter((c) => c.tipo === 'cat' && !datas.includes(c) && c.nUnicos >= 2 && c.nUnicos <= 12 && (n < 8 || c.nUnicos <= n * 0.7));
  // melhores primeiro: 3–6 grupos são os mais legíveis
  const pontua = (c) => Math.abs(c.nUnicos - 4.5);
  cats.sort((a, b) => pontua(a) - pontua(b));
  // coluna de valor (dinheiro, total...) é a que faz sentido SOMAR; idade, nota e afins só fazem média
  const somavel = nums.find((c) => /(^| )(valor|salario|renda|receita|custo|preco|total|pagamento|despesa|gasto|faturamento|quantia|montante|beneficio|quantidade|participantes)( |$)/.test(c.norm || ''));
  return { util, datas, nums, cats, n, somavel };
}

function gmGranularidade(col) {
  const meses = col.valores.filter((v) => v != null).map((v) => { const m = /^(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{2,4})$/.exec(String(v).trim()); if (m) return (Number(m[3]) < 100 ? 2000 + Number(m[3]) : Number(m[3])) * 12 + Number(m[2]); const i = /^(\d{4})-(\d{2})/.exec(String(v).trim()); return i ? Number(i[1]) * 12 + Number(i[2]) : null; }).filter((x) => x != null);
  if (!meses.length) return 'mes';
  const span = Math.max(...meses) - Math.min(...meses) + 1;
  return span <= 18 ? 'mes' : span <= 60 ? 'trimestre' : 'ano';
}

// Candidatos: { grupo, rotulo, pedido }. Cada um é testado de verdade antes de virar botão.
function gmCandidatos(cl) {
  const L = [];
  const { cats, nums, datas } = cl;
  const add = (grupo, rotulo, pedido) => L.push({ grupo, rotulo, pedido });
  cats.slice(0, 3).forEach((c) => add('Comparar grupos', 'Barras: quantos por ' + c.nome, `gráfico de barras de contagem de ${c.nome}`));
  if (cats[0] && nums[0]) add('Comparar grupos', `Barras: média de ${nums[0].nome} por ${cats[0].nome}`, `gráfico de barras de média de ${nums[0].nome} por ${cats[0].nome}`);
  if (cl.somavel) add('Comparar grupos', `Barras: soma de ${cl.somavel.nome} por ${(cats[1] || cats[0] || {}).nome}`, `gráfico de barras de soma de ${cl.somavel.nome} por ${(cats[1] || cats[0] || {}).nome}`);
  if (cats[0]) add('Comparar grupos', 'Pareto: ' + cats[0].nome, `pareto de ${cats[0].nome}`);
  // coluna de bairro costuma ter mais de 12 nomes (fora de `cats`): o mapa pintado de Boa Vista é testado de verdade e só vira botão se os nomes baterem com o contorno
  cl.util.filter((c) => c.tipo === 'cat' && c.nUnicos >= 3 && /(^| )(bairros?|localidades?)( |$)/.test(c.norm || '')).slice(0, 1).forEach((c) => add('Proporções', 'Mapa de Boa Vista: ' + c.nome, `mapa de Boa Vista de contagem por ${c.nome}`));
  // idem para o mapa de Roraima: coluna de município (ou cidade) com nomes que batem com os 15 contornos
  cl.util.filter((c) => c.tipo === 'cat' && c.nUnicos >= 2 && /(^| )(municipios?|cidades?)( |$)/.test(c.norm || '')).slice(0, 1).forEach((c) => add('Proporções', 'Mapa de Roraima: ' + c.nome, `mapa de Roraima de contagem por ${c.nome}`));
  cats.filter((c) => c.nUnicos <= 8).slice(0, 2).forEach((c) => add('Proporções', 'Pizza: ' + c.nome, `gráfico de pizza de ${c.nome}`));
  cats.filter((c) => c.nUnicos <= 8).slice(0, 1).forEach((c) => add('Proporções', 'Rosca: ' + c.nome, `rosca de ${c.nome}`));
  cats.filter((c) => c.nUnicos <= 10).slice(0, 1).forEach((c) => add('Proporções', 'Treemap: ' + c.nome, `treemap de contagem por ${c.nome}`));
  nums.slice(0, 2).forEach((c) => add('Distribuição de números', 'Histograma: ' + c.nome, `histograma de ${c.nome}`));
  if (nums[0] && cats[0]) add('Distribuição de números', `Boxplot: ${nums[0].nome} por ${cats[0].nome}`, `boxplot de ${nums[0].nome} por ${cats[0].nome}`);
  if (nums[0] && cats[0]) add('Distribuição de números', `Violino: ${nums[0].nome} por ${cats[0].nome}`, `violino de ${nums[0].nome} por ${cats[0].nome}`);
  if (nums[0] && cats[0]) add('Comparar grupos', `Divergente: média de ${nums[0].nome} por ${cats[0].nome}`, `barras divergentes de média de ${nums[0].nome} por ${cats[0].nome}`);
  if (nums.length >= 2) add('Relação entre números', `Dispersão: ${nums[0].nome} e ${nums[1].nome}`, `dispersão de ${nums[0].nome} e ${nums[1].nome} com tendência`);
  if (nums.length >= 3) add('Relação entre números', 'Matriz de correlação', 'matriz de correlação');
  if (nums.length >= 2 && cats[0]) add('Relação entre números', `Dispersão por ${cats[0].nome}`, `dispersão de ${nums[0].nome} e ${nums[1].nome} por ${cats[0].nome} com tendência`);
  if (datas[0]) {
    // com poucos registros espalhados por muitos meses, a linha mensal fica cheia de zeros: a gmGranularidade acompanha o período
    const g = gmGranularidade(datas[0]);
    const nomeG = { mes: 'mês', trimestre: 'trimestre', ano: 'ano' }[g];
    add('Ao longo do tempo', `Linha: registros por ${nomeG}`, `gráfico de linhas de contagem de ${datas[0].nome} por ${nomeG}`);
    if (g !== 'ano') add('Ao longo do tempo', 'Barras: registros por ano', `gráfico de barras de contagem de ${datas[0].nome} por ano`);
    if (cats[0]) add('Ao longo do tempo', `Linhas por ${nomeG} e ${cats[0].nome}`, `gráfico de linhas de contagem de ${datas[0].nome} por ${nomeG} e ${cats[0].nome}`);
    if (nums[0]) add('Ao longo do tempo', `Linha: média de ${nums[0].nome} por ano`, `gráfico de linhas de média de ${nums[0].nome} por ano de ${datas[0].nome}`);
    add('Ao longo do tempo', `Previsão: registros por ${nomeG}`, `previsão de contagem de ${datas[0].nome} por ${nomeG}`);
    if (cats[0]) add('Ao longo do tempo', `Ranking no tempo: ${cats[0].nome}`, `ranking ao longo do tempo de contagem de ${datas[0].nome} por ${nomeG} e ${cats[0].nome}`);
  }
  if (cats.length >= 2) {
    add('Cruzar duas categorias', `Colunas empilhadas: ${cats[0].nome} por ${cats[1].nome}`, `colunas empilhadas de ${cats[0].nome} por ${cats[1].nome}`);
    add('Cruzar duas categorias', `Mapa de calor: ${cats[0].nome} por ${cats[1].nome}`, `mapa de calor de ${cats[0].nome} por ${cats[1].nome}`);
  }
  if (cats.length >= 2 && cl.somavel) add('Cruzar duas categorias', `Colunas empilhadas: soma de ${cl.somavel.nome} por ${cats[0].nome} e ${cats[1].nome}`, `colunas empilhadas de soma de ${cl.somavel.nome} por ${cats[0].nome} e ${cats[1].nome}`);
  return L;
}

const GM_MAX_BOTOES = 22;
const GM_GRUPOS = ['Comparar grupos', 'Proporções', 'Distribuição de números', 'Relação entre números', 'Ao longo do tempo', 'Cruzar duas categorias'];

// tentar(pedido) -> resposta de gráfico com svg, ou algo sem svg. O cliente passa a mesma cadeia que usa para desenhar.
// ctx (opcional): { aba, abas } quando o arquivo tem várias abas; os botões levam “na aba X” para continuar nela.
export function graficoMenuResponder(texto, conteudoTabela, tentar, ctx) {
  if (!conteudoTabela || !String(conteudoTabela).trim()) return null;   // sem tabela, o gráfico simples explica como anexar
  const generico = graficoMenuEhPedido(texto);
  if (!generico && !/\bgraficos\b|\bopcoes\b|\bpossibilidades\b|\btipos\b|\bsugestoes\b/.test(gmNorm(texto))) return null;
  const limpa = tabelaLimpar(String(conteudoTabela));
  const tabela = psiLerTabela(limpa.texto, { leve: true });
  if (!tabela) return null;
  const foco = generico ? null : gmFoco(texto, tabela);
  if (!generico && !foco) return null;
  const cl = gmClassificar(tabela);

  const funciona = typeof tentar === 'function' ? (p) => { try { const r = tentar(p, limpa.texto); return !!(r && r.svg); } catch (e) { return false; } } : () => true;
  let todos = gmCandidatos(cl);
  if (foco) {
    // colunas de categoria com muitos grupos não entram no menu geral, mas quem pediu a coluna pode querer ver (barras dos maiores)
    foco.filter((c) => c.tipo === 'cat' && !cl.cats.includes(c) && !gmEhData(c) && c.nUnicos >= 2).forEach((c) => todos.push({ grupo: 'Comparar grupos', rotulo: 'Barras: quantos por ' + c.nome, pedido: `gráfico de barras de contagem de ${c.nome}` }));
    todos = todos.filter((c) => foco.some((f) => c.pedido.indexOf(f.nome) >= 0));
  }
  const boas = todos.filter((c) => funciona(c.pedido));
  const vistos = new Set(), unicas = boas.filter((c) => { const k = c.pedido; if (vistos.has(k)) return false; vistos.add(k); return true; }).slice(0, GM_MAX_BOTOES);

  const nCol = tabela.colunas.length;
  const partes = [];
  const lidas = `Li a tabela: ${tabela.n} linha(s) e ${nCol} coluna(s) úteis.`;
  const extras = [];
  if (limpa.acimaRemovidas) extras.push(`ignorei ${limpa.acimaRemovidas} linha(s) de título acima do cabeçalho`);
  if (limpa.abaixoRemovidas - (limpa.totaisRemovidos || 0) > 0) extras.push(`ignorei ${limpa.abaixoRemovidas - (limpa.totaisRemovidos || 0)} linha(s) de nota abaixo dos dados`);
  if (limpa.datas.length) extras.push(`converti as datas do Excel em ${limpa.datas.join(', ')}`);
  if (limpa.datasHora && limpa.datasHora.length) extras.push(`usei só a data (sem a hora) em ${limpa.datasHora.join(', ')}`);
  if (limpa.numeros && limpa.numeros.length) extras.push(`li como número ${limpa.numeros.join(', ')} (tirei R$, % e separadores de milhar)`);
  if (limpa.totaisRemovidos) extras.push(`deixei de fora ${limpa.totaisRemovidos} linha(s) de total, para não contar duas vezes`);
  if (limpa.preenchidas && limpa.preenchidas.length) extras.push(`repeti os valores das células mescladas em ${limpa.preenchidas.join(', ')}`);
  if (limpa.renomeadas && limpa.renomeadas.length) extras.push(`numerei os títulos repetidos (${limpa.renomeadas.join(', ')})`);
  if (limpa.colunasVaziasRemovidas) extras.push(`tirei ${limpa.colunasVaziasRemovidas} coluna(s) vazia(s)`);
  if (foco) partes.push('Gráficos possíveis com ' + foco.map((c) => c.nome).join(' e ') + ':');
  partes.push(lidas + (extras.length ? ' Para isso, ' + extras.join('; ') + '.' : ''));

  const resumo = [];
  if (cl.cats.length) resumo.push('categorias: ' + cl.cats.map((c) => c.nome).join(', '));
  if (cl.nums.length) resumo.push('números: ' + cl.nums.map((c) => c.nome).join(', '));
  if (cl.datas.length) resumo.push('datas: ' + cl.datas.map((c) => c.nome).join(', '));
  if (resumo.length) partes.push('Encontrei ' + resumo.join(' · ') + '.');
  const sensiveis = tabela.avisos.filter((a) => /identificar pessoas/.test(a)).length;
  if (sensiveis) partes.push('Deixei de fora as colunas que identificam pessoas (nome, e-mail, telefone).');

  if (!unicas.length) {
    partes.push('Não achei combinações de colunas que rendam um gráfico legível (preciso de ao menos uma coluna de categorias com poucos grupos, ou duas colunas numéricas). Você ainda pode pedir direto, por exemplo: “histograma de ” seguido do nome de uma coluna numérica.');
    return { tipo: 'grafico', menu: true, texto: partes.join('\n\n'), opcoesGrafico: [], sensivel: true, fontes: [], avisos: tabela.avisos.slice(), pergunta: '', docs: [] };
  }
  partes.push('Toque em um gráfico para ver. Cada um é calculado e desenhado aqui no aparelho, sem enviar a tabela à IA e sem gastar cota. Também dá para escrever do seu jeito, por exemplo: “barras de contagem de ' + (cl.cats[0] ? cl.cats[0].nome : 'uma coluna') + ' onde ' + (cl.nums[0] ? cl.nums[0].nome + ' > ' + Math.round(cl.nums[0].valores.filter(Number.isFinite).reduce((a, b) => a + b, 0) / Math.max(1, cl.nums[0].valores.filter(Number.isFinite).length)) : 'valor > 10') + '”.');

  const aba = ctx && ctx.aba ? ctx.aba : null, abas = ctx && Array.isArray(ctx.abas) ? ctx.abas : [];
  if (aba) partes.splice(1, 0, 'Aba usada: ' + aba + '.');
  if (abas.length > 1) partes.push('Este arquivo tem mais de uma aba (' + abas.join(', ') + '). Para outra, escreva por exemplo “gráficos da aba ' + (abas.find((a) => a !== (aba || abas[0])) || abas[1]) + '”.');
  const sufixo = aba ? ' na aba ' + aba : '';
  unicas.forEach((c) => { c.pedido = c.pedido + sufixo; });
  const opcoes = GM_GRUPOS.map((g) => ({ grupo: g, itens: unicas.filter((c) => c.grupo === g).map((c) => ({ rotulo: c.rotulo, pedido: c.pedido })) })).filter((g) => g.itens.length);
  const outras = abas.filter((a) => a !== (aba || abas[0]));
  if (outras.length) opcoes.push({ grupo: 'Outras abas', itens: outras.map((a) => ({ rotulo: 'Gráficos da aba ' + a, pedido: 'gráficos da aba ' + a })) });
  return { tipo: 'grafico', menu: true, analise: 'menu', texto: partes.join('\n\n'), opcoesGrafico: opcoes, sensivel: true, fontes: [], avisos: tabela.avisos.slice(), pergunta: '', docs: [] };
}
