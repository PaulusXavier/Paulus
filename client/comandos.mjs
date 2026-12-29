// Comandos "/" e botões rápidos de cada app. [comando, rótulo do botão, pedido].
// Pedido terminado em ": " espera a pessoa completar; os outros já são enviados.
// Concatenado por scripts/build.mjs: nomes com prefixo "cmd".
const CMD_APPS = {
  argo: [['unidade', 'Achar unidade', 'telefone e endereço de: '], ['encaminhar', 'Para onde encaminhar', 'para qual serviço encaminhar esta situação (sem nomes): '], ['cadunico', 'Gestão do CadÚnico', 'quem gere o Cadastro Único no município?']],
  anona: [['vigencia', 'Prazo da vigência', 'qual o prazo da vigência atual do acompanhamento das condicionalidades?'], ['repercussao', 'Repercussão', 'o que é a repercussão?'], ['condicionalidades', 'Condicionalidades', 'como funciona o acompanhamento de condicionalidades?']],
  toth: [['registro', 'Estrutura do registro', 'como estruturar o registro de um atendimento?'], ['sigilo', 'Sigilo no registro', 'o que o CFP orienta sobre sigilo no registro?']],
  grafia: [['anotacao', 'Estrutura da anotação', 'como estruturar uma anotação profissional?'], ['revisar', 'Revisar texto', 'revise este texto (sem nomes): ']],
  umbrella: [['paf', 'Revisar objetivo do PAF', 'revise este objetivo do PAF quanto a clareza, prazo e participação da família (sem nomes): '], ['acompanhamento', 'Atendimento × acompanhamento', 'qual a diferença entre atendimento e acompanhamento?']],
  verbus: [['oficio', 'Novo ofício', 'abrir novo ofício'], ['memorando', 'Novo memorando', 'abrir novo memorando'], ['ortografia', 'Ortografia', 'abrir ortografia'], ['abnt', 'Referências ABNT', 'como fazer referências no padrão ABNT?'], ['revisar', 'Revisar texto', 'revise este texto (sem nomes): ']]
};

function cmdSemAcento(t) { return String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase(); }

// Lista do app; com texto começado em "/", só os que combinam.
export function cmdListar(app, texto) {
  const lista = (CMD_APPS[app] || []).map(function (c) { return { comando: '/' + c[0], rotulo: c[1], pedido: c[2], completar: /: $/.test(c[2]) }; });
  if (texto === undefined) return lista;
  const m = /^\/(\S*)$/.exec(String(texto));
  if (!m) return [];
  const busca = cmdSemAcento(m[1]);
  return lista.filter(function (c) { return c.comando.slice(1).indexOf(busca) === 0; });
}

// Liga os botões (em o.botoes) e o menu "/" (em o.menu) à caixa de texto do app. Devolve a função que desliga.
// o = { app, caixa, botoes, menu, enviar(texto) }. Só usa textContent; o visual é o CSS do app (.paulus-cmd).
export function cmdMontar(o) {
  const doc = o.caixa.ownerDocument;
  function usar(c) {
    if (o.menu) o.menu.textContent = '';
    if (c.completar) { o.caixa.value = c.pedido; o.caixa.focus(); }
    else { o.caixa.value = ''; o.enviar(c.pedido); }
  }
  function botao(c, texto) {
    const b = doc.createElement('button');
    b.type = 'button'; b.className = 'paulus-cmd'; b.textContent = texto;
    b.addEventListener('click', function () { usar(c); });
    return b;
  }
  function digitou() {
    if (!o.menu) return;
    o.menu.textContent = '';
    cmdListar(o.app, o.caixa.value).forEach(function (c) { o.menu.appendChild(botao(c, c.comando + ' · ' + c.rotulo)); });
  }
  function tecla(e) {
    const achados = cmdListar(o.app, o.caixa.value);
    if (e.key === 'Escape' && o.menu) o.menu.textContent = '';
    if (e.key !== 'Enter' || e.shiftKey || !achados.length) return;
    e.preventDefault(); e.stopImmediatePropagation();
    usar(achados[0]);
  }
  if (o.botoes) { o.botoes.textContent = ''; cmdListar(o.app).forEach(function (c) { o.botoes.appendChild(botao(c, c.rotulo)); }); }
  o.caixa.addEventListener('input', digitou);
  o.caixa.addEventListener('keydown', tecla, true);
  return function () {
    o.caixa.removeEventListener('input', digitou);
    o.caixa.removeEventListener('keydown', tecla, true);
    if (o.botoes) o.botoes.textContent = '';
    if (o.menu) o.menu.textContent = '';
  };
}
