// Pedido de "filmes em cartaz": reconhece a frase e monta a resposta com o que o Worker leu dos sites dos cinemas de Boa Vista. Sem IA.
// Nomes com prefixo flm/FLM (o build concatena os módulos em um arquivo só).
const flmSemAcento = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
// Palavras que podem acompanhar o pedido; qualquer outra (ex.: "escrever", "roteiro", "psicologia") deixa a frase para a IA.
const FLM_LIVRES = new Set(('paulus me mostre mostra mostrar diga fale traga trazer procure busque buscar quero queria gostaria ver saber ' +
  'quais qual quem sao e eh as os o a de do da dos das no na nos nas em por favor pode poderia voce que ' +
  'filme filmes cinema cinemas cartaz programacao sessao sessoes horario horarios hoje agora hoje passando passa esta estao ' +
  'tem ter rolando exibicao exibindo semana fim de boa vista rr cidade aqui ai pra para ir').split(' '));

export function flmPedido(texto) {
  const t = flmSemAcento(texto).replace(/[?.!,;:]/g, ' ').replace(/\s+/g, ' ').trim();
  if (!t || t.length > 90) return null;
  const palavras = t.split(' ');
  if (palavras.length > 14 || palavras.some((p) => !FLM_LIVRES.has(p))) return null;
  // precisa citar filme, cinema ou cartaz; "sessão" ou "programação" sozinhas podem ser outra coisa (sessão de grupo, programação do CRAS)
  if (!/\b(filmes?|cinemas?|cartaz)\b/.test(t)) return null;
  return { fonte: 'cinemas' };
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
  if (!comFilmes.length) {
    const links = cinemas.map((c) => `- [${flmLimpa(c.nome)}](${c.url})`).join('\n');
    return 'Não consegui ler os filmes em cartaz agora (os sites dos cinemas não responderam ou não têm sessões publicadas). Veja direto:\n\n' + links;
  }
  const quando = [d.dia, d.atualizado ? `atualizado às ${d.atualizado} (horário de Boa Vista)` : ''].filter(Boolean).join(' · ');
  const blocos = cinemas.map((c) => {
    const cab = `#### [${flmLimpa(c.nome)}](${c.url})`;
    if (c.status === 'falhou') return cab + '\n\nO site não respondeu agora. Toque no nome para abrir.';
    if (c.status === 'sem_sessoes' || !(c.filmes || []).length) return cab + '\n\nSem sessões publicadas neste site agora. Toque no nome para conferir.';
    const emCartaz = c.filmes.filter((f) => !f.preVenda), preVenda = c.filmes.filter((f) => f.preVenda);
    const linha = (f) => {
      const meta = [flmClasse(f.classificacao), f.generos, f.duracao].filter(Boolean).map(flmLimpa).join(' · ');
      const nome = f.url ? `[${flmCapital(f.titulo)}](${f.url})` : flmCapital(f.titulo);
      const sess = (f.sessoes || []).length
        ? '\n  - Hoje: ' + f.sessoes.map((s) => s.hora + (s.esgotado ? ' (esgotado)' : '')).join(', ')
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
  const falhas = cinemas.length - comFilmes.length;
  return ['### Filmes em cartaz em Boa Vista', quando, resumo, blocos.join('\n\n'),
    'Programação sujeita a alteração sem aviso. Toque no filme para ver horários e comprar.' + (falhas ? (falhas === 1 ? ' Um dos sites não trouxe sessões agora.' : ` ${falhas} sites não trouxeram sessões agora.`) : '')
  ].filter(Boolean).join('\n\n');
}
