// Pedido de "filmes em cartaz": reconhece a frase e monta a resposta com o que o Worker leu dos sites dos cinemas de Boa Vista. Sem IA.
// Nomes com prefixo flm/FLM (o build concatena os módulos em um arquivo só).
const flmSemAcento = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
// Palavras que podem acompanhar o pedido; qualquer outra (ex.: "escrever", "roteiro", "psicologia") deixa a frase para a IA.
const FLM_LIVRES = new Set(('paulus me mostre mostra mostrar diga fale traga trazer procure busque buscar quero queria gostaria ver saber ' +
  'quais qual quem sao e eh as os o a de do da dos das no na nos nas em por favor pode poderia voce que ' +
  'filme filmes cinema cinemas cartaz programacao sessao sessoes horario horarios hoje agora hoje passando passa esta estao ' +
  'tem ter rolando exibicao exibindo semana fim de boa vista rr cidade aqui ai pra para ir ' +
  'algum alguma um uma bom bons assistir ta tao infantil infantis crianca criancas livre so apenas com ' +
  'animacao desenho terror acao comedia drama aventura suspense romance ficcao fantasia documentario ' +
  'cine araujo super k superk yanomax patio roraima estreia estreias amanha dublado dublados legendado legendados').split(' '));
const FLM_CINEMAS = [['superk', /\bsuper ?k\b/, 'no Cine Super K'], ['araujo', /\b(araujo|patio)\b/, 'no Cine Araújo'], ['yanomax', /\byanomax\b/, 'no Cine Yanomax']];
// os sites escrevem o mesmo gênero de formas diferentes (o Araújo usa "Horror" e "Thriller")
const FLM_SINONIMOS = { terror: ['terror', 'horror'], suspense: ['suspense', 'thriller'] };
const flmTemGenero = (generos, g) => (FLM_SINONIMOS[flmSemAcento(g)] || [flmSemAcento(g)]).some((x) => flmSemAcento(generos).includes(x));
const FLM_GENEROS = { animacao: 'animação', desenho: 'animação', terror: 'terror', acao: 'ação', comedia: 'comédia', drama: 'drama', aventura: 'aventura', suspense: 'suspense', romance: 'romance', ficcao: 'ficção', fantasia: 'fantasia', documentario: 'documentário' };

export function flmPedido(texto) {
  let apos = '';
  const semHora = flmSemAcento(texto).replace(/\b(?:depois|apos|a partir) d[aeo]s? (\d{1,2})(?:(?::|h)(\d{2}))? ?(?:h|horas)?(?![\w:])/, (m, h, min) => { if (Number(h) > 23) return m; apos = h.padStart(2, '0') + ':' + (min || '00'); return ' '; });
  const t = semHora.replace(/[?.!,;:]/g, ' ').replace(/\s+/g, ' ').trim();
  if (!t || t.length > 90) return null;
  const palavras = t.split(' ');
  if (palavras.length > 14 || palavras.some((p) => !FLM_LIVRES.has(p))) return flmPorNome(t);
  // precisa citar filme, cinema ou cartaz; "sessão" ou "programação" sozinhas podem ser outra coisa (sessão de grupo, programação do CRAS)
  if (!/\b(filmes?|cinemas?|cartaz)\b/.test(t)) return null;
  const filtro = {};
  const cine = FLM_CINEMAS.find((x) => x[1].test(t)); if (cine) filtro.cinema = cine[0];
  const g = t.split(' ').find((p) => Object.hasOwn(FLM_GENEROS, p)); if (g) filtro.genero = FLM_GENEROS[g];
  if (/\b(infanti[lr]|infantis|criancas?|livre)\b/.test(t)) filtro.livre = true;
  if (/\bestreias?\b/.test(t)) filtro.estreia = true;
  if (apos) filtro.apos = apos;
  if (/\bamanha\b/.test(t)) filtro.dia = 'amanha';
  const v = /\b(dublad|legendad)os?\b/.exec(t); if (v) filtro.versao = v[1] === 'dublad' ? 'dub' : 'leg';
  return Object.keys(filtro).length ? { fonte: 'cinemas', filtro: filtro } : { fonte: 'cinemas' };
}

// "que horas passa o filme Duna?", "tem Duna no cinema amanhã?": exige "filme" ou "cinema" na frase, para "que horas passa o ônibus" seguir para a IA.
function flmPorNome(t) {
  if (!/\b(filme|cinema)\b/.test(t)) return null;
  const m = /^(?:paulus )?(?:(?:que horas|que hora|quando|onde) (?:que )?(?:passa|vai passar|esta passando|ta passando)|(?:qual )?(?:o )?horarios? (?:de|do|da)|tem sessao (?:de|do|da)|tem) (.+)$/.exec(t);
  if (!m) return null;
  const amanha = /\bamanha\b/.test(m[1]);
  const nome = m[1].replace(/\b(?:no|em) cinema\b|\bno cine \w+\b|\b(?:hoje|amanha|em cartaz)\b/g, ' ').replace(/^ *(?:o |a )?(?:filme )?/, '').replace(/\s+/g, ' ').trim();
  if (nome.length < 3 || /^(?:algum|alguma|um|uma|filmes?|sessao|sessoes)\b/.test(nome) || (!/\bfilme\b/.test(t) && !/\bcinema\b/.test(t))) return null;
  return { fonte: 'cinemas', filtro: Object.assign({ titulo: nome }, amanha ? { dia: 'amanha' } : {}) };
}

// Aplica o filtro pedido ao que o Worker leu. Filme sem a informação (gênero, classificação ou horário) fica de fora, e a resposta avisa.
export function flmFiltrar(d, filtro) {
  if (!filtro || !d || !d.cinemas) return d;
  const amanha = filtro.dia === 'amanha';
  const daSessao = (s) => (!filtro.apos || s.hora >= filtro.apos) && (!filtro.versao || (s.versoes || []).includes(filtro.versao));
  const comSessao = amanha || filtro.apos || filtro.versao;
  const serve = (f) => (!filtro.titulo || flmChave(f.titulo).includes(flmChave(filtro.titulo))) && (!filtro.genero || flmTemGenero(f.generos, filtro.genero)) && (!filtro.livre || flmClasse(f.classificacao) === 'livre') &&
    (!filtro.estreia || f.estreia) && (!comSessao || (f.sessoes || []).some((s) => daSessao(s) && !s.esgotado));
  const cine = FLM_CINEMAS.find((x) => x[0] === filtro.cinema);
  const cinemas = d.cinemas.filter((c) => !filtro.cinema || c.id === filtro.cinema).map((c) => {
    if (c.status !== 'ok') return c;
    const doDia = amanha ? c.filmes.map((f) => Object.assign({}, f, { sessoes: f.amanha || [], sessoesHoje: null })) : c.filmes;
    const filmes = doDia.filter(serve).map((f) => (comSessao ? Object.assign({}, f, { sessoes: f.sessoes.filter(daSessao) }) : f));
    return Object.assign({}, c, { filmes: filmes, status: filmes.length ? 'ok' : 'sem_filtro' });
  });
  const rotulo = [filtro.titulo ? 'filme “' + filtro.titulo + '”' : '', amanha ? 'amanhã' : '', filtro.versao === 'dub' ? 'dublado' : filtro.versao === 'leg' ? 'legendado' : '', filtro.genero, filtro.livre ? 'classificação livre' : '', filtro.estreia ? 'estreias' : '', filtro.apos ? 'a partir das ' + filtro.apos : '', cine ? cine[2] : ''].filter(Boolean).join(' · ');
  const incompleto = filtro.genero || filtro.livre || filtro.estreia || comSessao;
  return Object.assign({}, d, { cinemas: cinemas, diaSessoes: amanha ? 'Amanhã' : 'Hoje', filtro: rotulo, avisoFiltro: incompleto ? 'Nem todo site informa gênero, classificação, estreia, horário ou versão; filme sem essa informação ficou de fora.' : '' });
}

// Chave para reconhecer o mesmo filme com grafias diferentes entre os cinemas ("DUNA: PARTE 3" x "Duna - Parte Três").
const FLM_NUM = { um: '1', uma: '1', dois: '2', duas: '2', tres: '3', quatro: '4', cinco: '5', seis: '6' };
export function flmChave(titulo) {
  return flmSemAcento(titulo).replace(/[^a-z0-9 ]/g, ' ').split(/\s+/).filter(Boolean).map((p) => FLM_NUM[p] || p).join(' ');
}

const flmLimpa = (s) => String(s || '').replace(/[\[\]*`>#]/g, '').replace(/\s+/g, ' ').trim();
const flmCapital = (s) => {
  const t = flmLimpa(s);
  // títulos todo em maiúsculas (Cine Super K) viram "Duna: Parte 3"; os que já têm minúsculas ficam como estão
  if (t !== t.toUpperCase()) return t;
  return t.toLowerCase().replace(/(^|[\s:(\-–/])(\p{L})/gu, (m, a, b) => a + b.toUpperCase())
    .replace(/\b(Da|Do|Das|Dos|De|E|A|O|Em|Na|No|Por|Para|Com)\b/g, (m, w, i) => (i === 0 ? m : m.toLowerCase()));
};
const flmClasse = (c) => (!c ? '' : String(c).toUpperCase() === 'L' ? 'livre' : String(c).replace(/^A/i, '') + ' anos');

// d = { dia, atualizado, cinemas: [{ id, nome, url, endereco, status: 'ok'|'sem_sessoes'|'falhou', filmes: [...] }] }
export function flmResposta(d) {
  const cinemas = (d && d.cinemas) || [];
  const comFilmes = cinemas.filter((c) => c.status === 'ok' && (c.filmes || []).length);
  if (!comFilmes.length && cinemas.some((c) => c.status === 'sem_filtro')) {
    return ['Não achei filme para este filtro: ' + d.filtro + '.', d.avisoFiltro, cinemas.map((c) => `- [${flmLimpa(c.nome)}](${c.url})`).join('\n')].filter(Boolean).join('\n\n');
  }
  if (!comFilmes.length) {
    const links = cinemas.map((c) => `- [${flmLimpa(c.nome)}](${c.url})`).join('\n');
    return 'Não consegui ler os filmes em cartaz agora (os sites dos cinemas não responderam ou não têm sessões publicadas). Veja direto:\n\n' + links;
  }
  const quando = [d.dia, d.atualizado ? `atualizado às ${d.atualizado} (horário de Boa Vista)` : ''].filter(Boolean).join(' · ');
  const blocos = cinemas.map((c) => {
    const cab = `#### [${flmLimpa(c.nome)}](${c.url})`;
    if (c.status === 'falhou') return cab + '\n\nO site não respondeu agora. Toque no nome para abrir.';
    if (c.status === 'sem_filtro') return cab + '\n\nNenhum filme deste site atende ao filtro.';
    if (c.status === 'sem_sessoes' || !(c.filmes || []).length) return cab + '\n\nSem sessões publicadas neste site agora. Toque no nome para conferir.';
    const emCartaz = c.filmes.filter((f) => !f.preVenda), preVenda = c.filmes.filter((f) => f.preVenda);
    const linha = (f) => {
      const meta = [flmClasse(f.classificacao), f.generos, f.duracao].filter(Boolean).map(flmLimpa).join(' · ');
      const nome = f.url ? `[${flmCapital(f.titulo)}](${f.url})` : flmCapital(f.titulo);
      const sess = (f.sessoes || []).length
        ? '\n  - ' + (d.diaSessoes || 'Hoje') + ': ' + f.sessoes.map((s) => s.hora + (s.esgotado ? ' (esgotado)' : '')).join(', ')
        : (f.sessoesHoje === 0 ? '\n  - Sem mais sessões hoje' : '');
      return `- **${nome}**${f.estreia ? ' (estreia)' : ''}${meta ? ' — ' + meta : ''}${sess}`;
    };
    const partes = [cab, c.endereco ? flmLimpa(c.endereco) : '', emCartaz.map(linha).join('\n')];
    if (preVenda.length) partes.push('Em pré-venda:\n\n' + preVenda.map(linha).join('\n'));
    return partes.filter(Boolean).join('\n\n');
  });
  // filmes que passam em mais de um cinema
  const cont = new Map();
  for (const c of comFilmes) for (const f of c.filmes.filter((x) => !x.preVenda)) {
    const k = flmChave(f.titulo); const e = cont.get(k) || { titulo: f.titulo, cines: [] };
    if (e.cines.indexOf(c.nome) === -1) e.cines.push(c.nome); cont.set(k, e);
  }
  const total = cont.size;
  const emVarios = [...cont.values()].filter((e) => e.cines.length > 1);
  const resumo = `${total} ${total === 1 ? 'filme' : 'filmes'} em cartaz em Boa Vista` + (emVarios.length ? `; em mais de um cinema: ${emVarios.map((e) => flmCapital(e.titulo)).join(', ')}` : '') + '.';
  const falhas = cinemas.filter((c) => c.status === 'falhou' || c.status === 'sem_sessoes').length;
  return ['### Filmes em cartaz em Boa Vista', quando, d.filtro ? 'Filtro: ' + d.filtro + '.' : '', d.avisoFiltro || '', resumo, blocos.join('\n\n'),
    'Programação sujeita a alteração sem aviso. Toque no filme para ver horários e comprar.' + (falhas ? (falhas === 1 ? ' Um dos sites não trouxe sessões agora.' : ` ${falhas} sites não trouxeram sessões agora.`) : '')
  ].filter(Boolean).join('\n\n');
}

const flmNomeCine = (n) => flmLimpa(n).replace(/\s*\(Ingresso\.com\)/, '').replace(/^Cine Araújo · /, 'Cine Araújo, ');

// Dados para os cartões do console (estilo MSN, igual às notícias): um cartão por filme, com o pôster, a classificação e os cinemas
// que o exibem (com os horários de hoje, quando o site traz). null se nenhum cinema trouxe filme.
export function flmCartoes(d) {
  const cinemas = (d && d.cinemas) || [];
  const https = (u) => (/^https:\/\//.test(u || '') ? String(u) : '');
  const comFilmes = cinemas.filter((c) => c.status === 'ok' && (c.filmes || []).length);
  if (!comFilmes.length) return null;
  const mapa = new Map();
  for (const c of comFilmes) for (const f of c.filmes) {
    if (!f || !f.titulo) continue;
    const k = flmChave(f.titulo) + (f.preVenda ? '|pre' : '');
    let e = mapa.get(k);
    if (!e) { e = { titulo: flmCapital(f.titulo), url: https(f.url), imagem: '', classificacao: flmClasse(f.classificacao), generos: flmLimpa(f.generos), duracao: flmLimpa(f.duracao), estreia: !!f.estreia, preVenda: !!f.preVenda, cinemas: [] }; mapa.set(k, e); }
    if (!e.imagem) e.imagem = https(f.imagem);
    if (!e.url) e.url = https(f.url);
    if (!e.classificacao) e.classificacao = flmClasse(f.classificacao);
    if (!e.generos) e.generos = flmLimpa(f.generos);
    if (!e.duracao) e.duracao = flmLimpa(f.duracao);
    if (f.estreia) e.estreia = true;
    e.cinemas.push({ nome: flmNomeCine(c.nome), url: https(f.url) || https(c.url), sessoes: (f.sessoes || []).map((s) => s.hora + (s.esgotado ? ' (esgotado)' : '')), semMaisHoje: f.sessoesHoje === 0, versoes: (f.sessoes || []).map((s) => (s.versoes || []).join('/')) });
  }
  // estreias primeiro, depois os que passam em mais de um cinema; pré-venda por último
  const lista = [...mapa.values()].filter((e) => e.url || e.cinemas.some((c) => c.url)).sort((a, b) =>
    (a.preVenda - b.preVenda) || (b.estreia - a.estreia) || (b.cinemas.length - a.cinemas.length));
  if (!lista.length) return null;
  return { diaSessoes: d.diaSessoes || '', dia: d.dia || '', atualizado: d.atualizado || '', filtro: d.filtro || '', avisoFiltro: d.avisoFiltro || '', falhas: cinemas.filter((c) => c.status === 'falhou' || c.status === 'sem_sessoes').length,
    cinemas: cinemas.map((c) => ({ nome: flmNomeCine(c.nome), url: https(c.url), endereco: flmLimpa(c.endereco), status: c.status, motivo: flmLimpa(c.motivo) })),
    filmes: lista.map((e) => Object.assign(e, { url: e.url || e.cinemas.map((c) => c.url).find(Boolean) })) };
}
