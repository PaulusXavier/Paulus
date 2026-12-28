/* Paulus — análise de segurança, dentro da tela "Estado do Paulus". Tudo no aparelho: nada é enviado.
 * Não é antivírus: um site não enxerga outros aplicativos nem os arquivos do celular. Olha só o próprio Paulus
 * e o texto que a pessoa colar (o link nunca é aberto). A conferência dos arquivos do app é a Autoavaliação (saude.js). */
(function () {
  'use strict';
  var SCRIPTS_OK = ['https://www.gstatic.com'];
  var CURTOS = /^(bit\.ly|tinyurl\.com|t\.co|goo\.gl|is\.gd|cutt\.ly|encurtador\.com\.br|rb\.gy|ow\.ly|l1nq\.com|abre\.ai)$/;
  var MARCAS = [
    ['gov.br', /gov[-.]?br/, /(^|\.)gov\.br$/], ['Caixa', /caixa/, /(^|\.)(caixa\.gov\.br|caixa\.com\.br)$/],
    ['INSS', /inss/, /(^|\.)gov\.br$/], ['Banco do Brasil', /bancodobrasil/, /(^|\.)bb\.com\.br$/],
    ['Itaú', /itau/, /(^|\.)itau\.com\.br$/], ['Bradesco', /bradesco/, /(^|\.)(bradesco\.com\.br|bradesco)$/], ['Santander', /santander/, /(^|\.)santander\.com(\.br)?$/],
    ['Mercado Pago', /mercadopago/, /(^|\.)mercadopago\.com(\.br)?$/], ['WhatsApp', /whatsapp/, /(^|\.)(whatsapp\.com|whatsapp\.net)$/],
    ['Nubank', /nubank/, /(^|\.)nubank\.com\.br$/], ['Correios', /correios/, /(^|\.)correios\.com\.br$/]];
  var SINAIS = [
    [3, /senha|c[oó]digo (de )?(verifica|confirma|seguran)|c[oó]digo que (voc[eê] )?(recebeu|chegou)|\btoken\b/i, 'Fala em senha ou código de verificação.'],
    [3, /\.apk\b|instale (o|este) (app|aplicativo)|acesso remoto|anydesk|teamviewer/i, 'Pede para instalar aplicativo ou dar acesso ao aparelho.'],
    [2, /\bpix\b|transfer[eê]ncia|\bboleto\b|dep[oó]sito|taxa de libera/i, 'Fala em pagamento, Pix ou boleto.'],
    [2, /urgente|imediatamente|[uú]ltima chance|hoje mesmo|ser[aá] (bloquead|cancelad|suspens)/i, 'Cria pressa ou ameaça bloqueio.'],
    [2, /pr[eê]mio|voc[eê] (foi )?(ganhou|sorteado|contemplado)|valor(es)? a receber|dinheiro esquecido/i, 'Promete prêmio ou dinheiro.'],
    [2, /mudei de n[uú]mero|meu n[uú]mero novo|me empresta/i, 'Parece alguém se passando por conhecido.']];

  function analisarTexto(texto) {
    var t = String(texto || '').slice(0, 5000), pontos = 0, motivos = [];
    function marca(p, m) { if (motivos.indexOf(m) < 0) { pontos += p; motivos.push(m); } }
    SINAIS.forEach(function (s) { if (s[1].test(t)) marca(s[0], s[2]); });
    var links = t.match(/(https?:\/\/[^\s<>"]+|\b(?:[a-z0-9\u00e0-\u00ff-]+\.)+(?:com|br|net|org|top|xyz|click|info|online|site|shop|ly|gd|ai)\b[^\s<>"]*)/gi) || [];
    links.forEach(function (l) {
      var u;
      try { u = new URL(/^https?:/i.test(l) ? l : 'https://' + l); } catch (e) { return; }
      var d = u.hostname.toLowerCase().replace(/\.$/, '');
      if (/^http:/i.test(l)) marca(1, 'Link sem proteção (http).');
      if (u.username) marca(4, 'O link tem "@": o site verdadeiro é o que vem depois dele.');
      if (/^\d+\.\d+\.\d+\.\d+$/.test(d)) marca(4, 'O link usa número no lugar do nome do site.');
      if (/(^|\.)xn--/.test(d)) marca(4, 'O endereço usa letras que imitam outras.');
      if (CURTOS.test(d)) marca(2, 'Link encurtado: esconde o destino.');
      if (/\.(top|xyz|click|online|site|shop)$/.test(d)) marca(2, 'Terminação de endereço comum em golpes.');
      if (/\.(apk|exe|msi|scr|bat)$/i.test(u.pathname)) marca(5, 'O link baixa um programa. Não instale.');
      var parecido = d.replace(/0/g, 'o').replace(/3/g, 'e').replace(/5/g, 's'), comI = parecido.replace(/1/g, 'i'), comL = parecido.replace(/1/g, 'l');
      MARCAS.forEach(function (m) { if (!m[2].test(d) && [d, comI, comL].some(function (x) { return m[1].test(x); })) marca(4, 'Usa ou imita o nome ' + m[0] + ', mas o endereço não é o oficial.'); });
    });
    return { nivel: pontos >= 5 ? 'ruim' : pontos >= 2 ? 'aviso' : 'ok', motivos: motivos, links: links.length };
  }

  // env: { scripts:[url], quadros:[url], origem, sws:[url], dados:{chave:valor}, seguro, cofre, bloqueios:[texto] }
  function avaliar(env) {
    var itens = [];
    function item(nivel, texto) { itens.push({ nivel: nivel, texto: texto }); }
    function deFora(u) { try { var o = new URL(u, env.origem).origin; return o !== env.origem && SCRIPTS_OK.indexOf(o) < 0; } catch (e) { return true; } }
    var fora = env.scripts.concat(env.quadros).filter(deFora);
    item(fora.length ? 'ruim' : 'ok', fora.length ? 'Há código ou quadro de fora na página: ' + fora.slice(0, 3).join(', ').slice(0, 200) : 'Nenhum script ou quadro de origem estranha.');
    var sws = env.sws.filter(function (u) { return deFora(u) || !/\/sw\.js$/.test(u.split('?')[0]); });
    item(sws.length ? 'ruim' : 'ok', sws.length ? 'Há um guardador offline que não é o do Paulus.' : 'Nenhum guardador offline estranho.');
    var sus = Object.keys(env.dados).filter(function (k) { return /<script\b|<iframe\b|javascript:|<[^>]+\son(error|load)\s*=/i.test(env.dados[k]); });
    item(sus.length ? 'aviso' : 'ok', sus.length ? 'Texto com cara de código em dado salvo (' + sus.join(', ') + '). Pode ser algo que você mesmo colou.' : 'Não achei código nos dados legíveis.');
    item(env.seguro ? 'ok' : 'ruim', env.seguro ? 'Conexão protegida.' : 'Conexão sem proteção: não digite senha aqui.');
    item(env.cofre ? 'ok' : 'aviso', env.cofre ? 'Cofre dos dados criado.' : 'Cofre não criado neste aparelho.');
    item(env.bloqueios.length ? 'aviso' : 'ok', env.bloqueios.length ? 'O navegador bloqueou ' + env.bloqueios.length + ' tentativa(s) desde que o app abriu (pode ser extensão): ' + env.bloqueios.slice(-3).join(', ') : 'Nenhum bloqueio desde que o app abriu.');
    if (env.permissoes && env.permissoes.length) item('aviso', 'Liberado para o Paulus: ' + env.permissoes.join(', ') + '. Se não usa, desligue nas permissões do site, no navegador.');
    return itens;
  }

  var bloqueios = [];
  if (typeof document !== 'undefined') document.addEventListener('securitypolicyviolation', function (e) {
    if (bloqueios.length < 40) bloqueios.push(String(e.violatedDirective).split(' ')[0] + ' ' + String(e.blockedURI).split('?')[0].slice(0, 60));
  });

  function resumo(itens) {
    function n(x) { return itens.filter(function (i) { return i.nivel === x; }).length; }
    if (n('ruim')) return { nivel: 'ruim', texto: n('ruim') + ' problema(s) para resolver agora.' };
    if (n('aviso')) return { nivel: 'aviso', texto: n('aviso') + ' ponto(s) para conferir.' };
    return { nivel: 'ok', texto: 'Nada estranho nos pontos verificados.' };
  }
  function permissoes() {
    if (!navigator.permissions) return Promise.resolve([]);
    var nomes = [['camera', 'câmera'], ['microphone', 'microfone'], ['geolocation', 'localização'], ['notifications', 'notificações']];
    return Promise.all(nomes.map(function (p) {
      return navigator.permissions.query({ name: p[0] }).then(function (r) { return r.state === 'granted' ? p[1] : ''; }, function () { return ''; });
    })).then(function (l) { return l.filter(Boolean); });
  }

  function coletar() {
    var dados = {};
    try {
      for (var i = 0; i < localStorage.length; i++) { var k = localStorage.key(i); if (/^(paulus|agenda|notas)/i.test(k)) dados[k] = String(localStorage.getItem(k)).slice(0, 200000); }
    } catch (e) { /* armazenamento indisponível */ }
    function lista(sel) { return Array.prototype.map.call(document.querySelectorAll(sel), function (x) { return x.src; }); }
    var regs = navigator.serviceWorker ? navigator.serviceWorker.getRegistrations().catch(function () { return []; }) : Promise.resolve([]);
    return Promise.all([regs, permissoes()]).then(function (x) {
      var r = x[0];
      return { scripts: lista('script[src]'), quadros: lista('iframe[src^="http"]'), origem: location.origin, dados: dados, seguro: !!window.isSecureContext,
        cofre: dados['paulus.cofre'] !== undefined, bloqueios: bloqueios, permissoes: x[1],
        sws: r.map(function (g) { var w = g.active || g.waiting || g.installing; return w ? w.scriptURL : ''; }).filter(Boolean) };
    });
  }

  var PASSOS = [
    'Fez Pix: conteste já no app do seu banco (Mecanismo Especial de Devolução, MED). O prazo é de até 80 dias, mas quanto antes, melhor. A devolução não é garantida.',
    'Passou senha ou cartão: troque a senha pelo app ou site oficial e peça o bloqueio do cartão.',
    'Passou o código do WhatsApp: tente entrar de novo com o seu número e avise seus contatos.',
    'Instalou um aplicativo: desligue a internet, desinstale e, de outro aparelho, troque as senhas.',
    'Guarde prints e comprovantes e registre um boletim de ocorrência.'];

  function el(tag, props) { var e = document.createElement(tag); Object.keys(props || {}).forEach(function (k) { e[k] = props[k]; }); return e; }
  function dica(nivel, texto) { return el('p', { className: 'es-dica ' + nivel, textContent: (nivel === 'ok' ? '✓ ' : '⚠ ') + texto }); }
  function botao(texto, fn) { var d = el('div', { className: 'es-acoes' }), b = el('button', { type: 'button', textContent: texto }); b.addEventListener('click', fn); d.appendChild(b); return d; }
  function montar(caixa) {
    if (caixa.firstChild) return;
    var res = el('div'), ver = el('div'), campo = el('textarea', { rows: 4, placeholder: 'Cole aqui o link ou a mensagem' });
    res.setAttribute('aria-live', 'polite'); ver.setAttribute('aria-live', 'polite'); campo.setAttribute('aria-label', 'Link ou mensagem suspeita');
    campo.style.cssText = 'width:100%;box-sizing:border-box;margin-top:14px;padding:10px;border-radius:10px;background:transparent;color:inherit;font:inherit';
    caixa.appendChild(el('h3', { textContent: 'Análise de segurança' }));
    caixa.appendChild(botao('Analisar o Paulus', function () {
      res.textContent = '';
      coletar().then(function (env) {
        var itens = avaliar(env), geral = resumo(itens);
        res.textContent = '';
        res.appendChild(dica(geral.nivel, geral.texto));
        itens.forEach(function (i) { res.appendChild(dica(i.nivel, i.texto)); });
        res.appendChild(el('p', { className: 'es-rod', textContent: 'Isto não é um antivírus: não examina o celular nem outros aplicativos.' }));
      }).catch(function () { res.appendChild(dica('aviso', 'Não consegui terminar a análise neste navegador.')); });
    }));
    caixa.appendChild(res); caixa.appendChild(campo);
    caixa.appendChild(botao('Verificar golpe', function () {
      ver.textContent = '';
      if (!campo.value.trim()) { ver.appendChild(dica('aviso', 'Cole um link ou uma mensagem primeiro.')); return; }
      var r = analisarTexto(campo.value);
      ver.appendChild(dica(r.nivel, r.nivel === 'ruim' ? 'Fortes sinais de golpe. Não clique nem responda.' : r.nivel === 'aviso' ? 'Há sinais de atenção. Confirme por um canal oficial.' : 'Não achei sinais conhecidos, o que não garante que seja seguro.'));
      r.motivos.forEach(function (m) { ver.appendChild(el('p', { className: 'es-er', textContent: m })); });
    }));
    caixa.appendChild(ver);
    var ajuda = el('div'); ajuda.hidden = true;
    PASSOS.forEach(function (t) { ajuda.appendChild(el('p', { className: 'es-er', textContent: t })); });
    var abre = botao('Caí num golpe. O que faço?', function () { ajuda.hidden = !ajuda.hidden; abre.firstChild.setAttribute('aria-expanded', String(!ajuda.hidden)); });
    abre.firstChild.setAttribute('aria-expanded', 'false');
    caixa.appendChild(abre); caixa.appendChild(ajuda);
  }
  window.PaulusSeguranca = { montar: montar, _teste: { analisarTexto: analisarTexto, avaliar: avaliar } };
})();
