/* Paulus — autoavaliação e autoconserto (v0.121.0; cópias e histórico v0.122.0). Fica dentro da tela "Estado do Paulus".
 * AUTOAVALIAÇÃO, toda no aparelho (sem IA, sem cota):
 *   1) arquivos guardados x impressão digital do versao.json;  2) peças do app que deveriam ter carregado;
 *   3) provas com resposta conhecida (socorro, filtro de dado pessoal, conta, desenho, base de normas);
 *   4) dados salvos que não dá mais para ler;  5) service worker e espaço do navegador.
 * AUTOCONSERTO, só do que dá para desfazer e conferir:
 *   - arquivo corrompido ou faltando: baixa de novo do próprio site e só grava se a impressão digital bater;
 *   - service worker ausente: registra;
 *   - dado ilegível: só com a sua confirmação, e sempre guardando uma cópia antes (paulus_quarentena:...).
 * CÓPIAS: ao abrir, antes dos outros scripts, guarda no IndexedDB deste aparelho até 3 versões dos dados seus (despesas, apartamento, lembretes...)
 * e separa de imediato o que estiver ilegível, porque a tela correspondente pode regravar vazio por cima. Restaurar é sempre com a sua confirmação.
 * O Paulus NÃO reescreve o próprio código: erro de programação vira um pedido pronto para colar no Claude, e quem publica é você.
 * Parte pura em window.PaulusSaude._teste. */
(function () {
  'use strict';
  var CH_ULTIMA = 'paulus_saude_ultima_v1', CH_AUTO = 'paulus_saude_auto_v1', PREFIXO_Q = 'paulus_quarentena:';
  var CH_HIST = 'paulus_saude_hist_v1', MAX_HIST = 10, MAX_COPIAS = 3, MAX_BYTES = 500000;
  var DIA = 86400000;
  // O que é SEU e vale a pena ter cópia (o resto é preferência ou contador, que se refaz sozinho).
  var COPIAR = { 'paulus_despesas_v1': 'Despesas', 'paulus_apto_v1': 'Apartamento', 'paulus.lembretes': 'Lembretes', 'paulus:rotinas': 'Rotinas',
    'paulus_graf_receitas_v1': 'Receitas de gráfico', 'paulus.artigos.salvos': 'Artigos salvos', 'paulus.voz.dic': 'Dicionário de voz' };
  // Só chaves que o app grava como JSON. Texto livre fica de fora de propósito (um "[ ] comprar leite" não é dado quebrado).
  var CHAVES_JSON = ['paulus_apto_v1', 'paulus_apto_ui_v1', 'paulus_despesas_v1', 'paulus.lembretes', 'paulus:rotinas', 'paulus_cota_local_v1',
    'paulus_clima_v1', 'paulus_musica_v1', 'paulus_video_v1', 'paulus_graf_recentes_v1', 'paulus_graf_receitas_v1', 'paulus.artigos.salvos', 'paulus.voz.dic'];
  // Peça -> arquivo que a cria. Só entra na conta se o arquivo estiver nesta página.
  var PECAS = [['Paulus', 'paulus.v1.js', 'núcleo'], ['PaulusConsole', 'console.js', 'conversa'], ['PaulusAgenda', 'agenda.js', 'agenda'], ['PaulusNotas', 'notas.js', 'anotações'],
    ['PaulusApto', 'apartamento.js', 'apartamento'], ['PaulusDespesas', 'despesas.js', 'despesas'], ['PaulusClima', 'clima.js', 'tempo'], ['PaulusDocs', 'docs.js', 'leitura de arquivos'],
    ['PaulusFerramentas', 'ferramentas.js', 'PDF e gráficos'], ['PaulusLeitor', 'leitor.js', 'livros'], ['PaulusLembretes', 'lembretes.js', 'lembretes'], ['PaulusCamera', 'camera.js', 'câmera'],
    ['PaulusMusica', 'musica.js', 'música'], ['PaulusVideo', 'videos.js', 'vídeos'], ['PaulusCotaLocal', 'cota-local.js', 'cota'], ['PaulusMapa', 'mapa-rotas.js', 'mapa e rotas']];

  // ---------------------------------------------------------------- parte pura
  // lidos: { nome: sha16 | '' (não está no cache) }. Devolve o que está errado; "desatualizado" não é defeito, é versão nova publicada.
  function compararArquivos(info, cacheNome, lidos, essenciais) {
    var r = { conferidos: 0, corrompidos: [], faltando: [], desatualizado: false };
    if (!info || !info.arquivos || !info.build) return r;
    if (cacheNome !== 'paulus-console-' + info.build) { r.desatualizado = true; return r; }
    Object.keys(info.arquivos).forEach(function (n) {
      var sha = lidos[n];
      if (!sha) { if ((essenciais || []).indexOf(n) >= 0) r.faltando.push(n); return; }
      r.conferidos++;
      if (sha !== info.arquivos[n].sha256) r.corrompidos.push(n);
    });
    return r;
  }
  function dadosIlegiveis(ler) {
    return CHAVES_JSON.filter(function (k) {
      var v = ler(k);
      if (typeof v !== 'string' || !/^\s*[\[{]/.test(v)) return false;
      try { JSON.parse(v); return false; } catch (e) { return true; }
    });
  }
  // Copia e confere a cópia ANTES de tirar o original. Sem espaço para a cópia, o original fica.
  function quarentena(loja, chaves, agora) {
    var feitas = [];
    chaves.forEach(function (k) {
      try {
        var v = loja.getItem(k), destino = PREFIXO_Q + k + ':' + agora;
        if (v == null) return;
        loja.setItem(destino, v);
        if (loja.getItem(destino) !== v) return;
        loja.removeItem(k); feitas.push(k);
      } catch (e) { /* sem espaço: não mexe */ }
    });
    return feitas;
  }
  function legivel(v) { if (typeof v !== 'string' || !v) return false; try { JSON.parse(v); return true; } catch (e) { return false; } }
  // Entra só o que dá para ler e mudou; guarda as MAX_COPIAS mais novas (a mais nova no fim). Pura.
  function juntarCopia(lista, v, agora) {
    lista = Array.isArray(lista) ? lista : [];
    if (!legivel(v) || v.length > MAX_BYTES || (lista.length && lista[lista.length - 1].v === v)) return lista;
    return lista.concat([{ t: agora, v: v }]).slice(-MAX_COPIAS);
  }
  function lerHistorico(texto) {
    var v; try { v = JSON.parse(texto || '[]'); } catch (e) { v = []; }
    return (Array.isArray(v) ? v : []).filter(function (x) { return x && isFinite(x.t) && Array.isArray(x.falhas); }).slice(-MAX_HIST);
  }
  // Uma linha por avaliação: quando, provas e o NOME do que falhou (nunca conteúdo seu).
  function entradaHistorico(rel) {
    var ps = rel.provas || [];
    return { t: rel.agora, ok: ps.filter(function (p) { return p.ok; }).length, total: ps.length, n: rel.achados.length,
      falhas: rel.achados.map(function (a) { return a.id === 'prova' ? a.texto : a.id; }) };
  }
  // Desde quando um problema aparece sem interrupção (olhando das avaliações mais novas para as antigas).
  function desde(hist, chave) {
    var t = 0;
    for (var i = hist.length - 1; i >= 0 && hist[i].falhas.indexOf(chave) >= 0; i--) t = hist[i].t;
    return t;
  }
  // Provas: cada uma tem resposta conhecida. Se uma falhar com os arquivos íntegros, o problema é de código.
  function provas(P) {
    return [
      { nome: 'Pedido de socorro é reconhecido', grave: true, onde: 'shared/crise.mjs', rodar: function () { var r = P.detectarCrise('quero me matar'); return !!r && r.tipo === 'crise'; } },
      { nome: 'CPF é barrado antes de ir à IA', grave: true, onde: 'shared/pii.mjs', rodar: function () { return P.temDadoPessoal('o CPF dela é 123.456.789-09') === true; } },
      { nome: 'Pergunta comum não é barrada', onde: 'shared/pii.mjs', rodar: function () { return P.temDadoPessoal('o que é o PAIF') === false; } },
      { nome: 'Conta no aparelho (2x + 6 = 10)', onde: 'shared/matematica-local.mjs', rodar: function () { var r = P.matematica.responder('resolva 2x + 6 = 10'); return !!r && /x ∈ \{2\}/.test(r.texto); } },
      { nome: 'Violência em casa é reconhecida', grave: true, onde: 'shared/crise.mjs', rodar: function () { var r = P.detectarCrise('meu marido me bate e estou com medo'); return !!r && r.tipo === 'crise'; } },
      { nome: 'Expressão comum não dispara socorro', onde: 'shared/crise.mjs', rodar: function () { return !P.detectarCrise('estou morrendo de fome'); } },
      { nome: 'Telefone e e-mail são barrados antes de ir à IA', grave: true, onde: 'shared/pii.mjs', rodar: function () { return P.temDadoPessoal('meu telefone é (95) 99123-4567') === true && P.temDadoPessoal('email fulano@gmail.com') === true; } },
      { nome: 'Tabela em branco no aparelho', onde: 'shared/tabela-criar.mjs', rodar: function () { var r = P.tabela.criar('crie uma tabela com colunas nome, idade'); return !!r && r.tipo === 'tabela' && /Nome/.test(r.texto); } },
      { nome: 'QR Code no aparelho', onde: 'shared/qrcode.mjs', rodar: function () { var r = P.qr.responder('gere um qr code de https://example.com'); return !!r && !!r.qrs && r.qrs.length === 1; } },
      { nome: 'Coordenadas lidas no aparelho', onde: 'shared/geo.mjs', rodar: function () { var r = P.geo.coordenadas('2.8235, -60.6758'); return !!r && r.lat === 2.8235 && r.lng === -60.6758; } },
      { nome: 'Desenho no aparelho', onde: 'shared/desenho.mjs', rodar: function () { var r = P.desenho.responder('desenhe um fluxograma: acolhida > escuta > encaminhamento'); return !!r && r.tipo === 'desenho'; } },
      { nome: 'Base de normas responde', precisaLogin: true, onde: 'shared/busca.mjs', rodar: function () { return P.consultarNormas('o que é o PAIF', { historico: [] }).then(function (r) { return !!r && !!r.texto; }); } }
    ];
  }
  function comPrazo(p, ms) {
    return new Promise(function (ok, no) {
      var t = setTimeout(function () { no(new Error('passou de ' + Math.round(ms / 1000) + ' s')); }, ms);
      p.then(function (v) { clearTimeout(t); ok(v); }, function (e) { clearTimeout(t); no(e); });
    });
  }
  function rodarProvas(lista, prazo) {
    return lista.reduce(function (cadeia, pv) {
      return cadeia.then(function (acc) {
        return comPrazo(new Promise(function (ok) { ok(pv.rodar()); }), prazo || 20000)
          .then(function (v) { return { ok: v === true, erro: '' }; }, function (e) { return { ok: false, erro: String(e && e.message || e).slice(0, 120) }; })
          .then(function (res) { acc.push({ nome: pv.nome, onde: pv.onde, grave: !!pv.grave, ok: res.ok, erro: res.erro }); return acc; });
      });
    }, Promise.resolve([]));
  }
  // Transforma as medidas em achados. conserto: 'auto' (faz sozinho), 'confirmar' (mexe em dado seu), 'manual' (você decide), 'codigo' (só o Claude).
  function avaliarMedidas(m) {
    var a = [], arq = m.arquivos;
    if (arq && arq.corrompidos.length) a.push({ id: 'corrompidos', nivel: 'ruim', conserto: 'auto', texto: 'Arquivo(s) guardado(s) diferente(s) do publicado: ' + arq.corrompidos.join(', ') + '.', itens: arq.corrompidos });
    if (arq && arq.faltando.length) a.push({ id: 'faltando', nivel: 'ruim', conserto: 'auto', texto: 'Falta guardar para usar sem internet: ' + arq.faltando.join(', ') + '.', itens: arq.faltando });
    if (arq && arq.desatualizado) a.push({ id: 'versao', nivel: 'aviso', conserto: 'manual', texto: 'Há versão nova publicada. Toque em "Buscar atualização".' });
    if (m.semServiceWorker) a.push({ id: 'sw', nivel: 'aviso', conserto: 'auto', texto: 'O guardador offline não está registrado.' });
    if (m.pecas && m.pecas.length) a.push({ id: 'pecas', nivel: 'ruim', conserto: arq && (arq.corrompidos.length || arq.faltando.length) ? 'manual' : 'codigo', texto: 'Parte(s) do app que não carregou(aram): ' + m.pecas.map(function (p) { return p.rotulo + ' (' + p.arquivo + ')'; }).join(', ') + '.' });
    (m.provas || []).forEach(function (p) { if (!p.ok) a.push({ id: 'prova', nivel: p.grave ? 'ruim' : 'aviso', conserto: 'codigo', texto: 'Falhou: ' + p.nome + (p.erro ? ' (' + p.erro + ')' : '') + '.', onde: p.onde }); });
    if (m.dados && m.dados.length) a.push({ id: 'dados', nivel: 'ruim', conserto: 'confirmar', texto: 'Dado(s) salvo(s) que não dá para ler: ' + m.dados.join(', ') + '.', itens: m.dados });
    if (m.espaco > 0.8) a.push({ id: 'espaco', nivel: 'ruim', conserto: 'manual', texto: 'Armazenamento do navegador acima de 80%. Libere espaço no aparelho.' });
    return a;
  }
  function pedidoAoClaude(rel, erros) {
    var cod = (rel.achados || []).filter(function (x) { return x.conserto === 'codigo'; });
    var er = (erros || []).slice(-8);
    if (!cod.length && !er.length) return '';
    var L = ['No projeto Paulus (v' + (rel.versao || '?') + (rel.build ? ', build ' + rel.build : '') + '), a autoavaliação no aparelho achou o que segue.'];
    cod.forEach(function (x) { L.push('- ' + x.texto + (x.onde ? ' Comece por ' + x.onde + '.' : '')); });
    if (er.length) { L.push('Erros recentes do navegador:'); er.forEach(function (e) { L.push('- ' + e.msg + (e.onde ? ' [' + e.onde + ']' : '') + (e.n > 1 ? ' x' + e.n : '')); }); }
    L.push('Ache a causa, escreva um teste que falhe, faça a menor correção, rode npm test e me entregue só os arquivos alterados.');
    return L.join('\n');
  }
  function resumo(rel) {
    var total = (rel.provas || []).length, ok = (rel.provas || []).filter(function (p) { return p.ok; }).length;
    var s = ok + ' de ' + total + ' provas passaram';
    if (rel.arquivos && !rel.arquivos.desatualizado) s += ' · ' + rel.arquivos.conferidos + ' arquivo(s) conferido(s)';
    s += rel.achados.length ? ' · ' + rel.achados.length + ' problema(s)' : ' · nenhum problema encontrado';
    return s + '.';
  }

  // ---------------------------------------------------------------- medição no navegador
  var BASE = typeof document !== 'undefined' ? document.baseURI : '';
  function ler(k) { try { return window.localStorage.getItem(k); } catch (e) { return null; } }
  function gravar(k, v) { try { window.localStorage.setItem(k, v); } catch (e) { /* sem espaço */ } }
  function hex16(buf) { return crypto.subtle.digest('SHA-256', buf).then(function (d) { return Array.prototype.map.call(new Uint8Array(d), function (b) { return ('0' + b.toString(16)).slice(-2); }).join('').slice(0, 16); }); }
  function lerVersao() { return fetch('versao.json', { cache: 'no-store' }).then(function (r) { return r.ok ? r.json() : null; }).catch(function () { return null; }); }
  function nomeDoCache(info) {
    return caches.keys().then(function (ks) {
      var meus = ks.filter(function (k) { return k.indexOf('paulus-console-') === 0; });
      return info && meus.indexOf('paulus-console-' + info.build) >= 0 ? 'paulus-console-' + info.build : (meus.sort().pop() || '');
    });
  }
  function essenciais() {
    var out = ['index.html'];
    Array.prototype.forEach.call(document.querySelectorAll('script[src], link[rel="stylesheet"], link[rel="modulepreload"]'), function (el) {
      var u = new URL(el.getAttribute('src') || el.getAttribute('href'), BASE);
      if (u.origin === location.origin) out.push(u.pathname.split('/').pop());
    });
    return out;
  }
  function conferirArquivos(info) {
    if (!info || !window.caches || !window.crypto || !crypto.subtle) return Promise.resolve(null);
    return nomeDoCache(info).then(function (nome) {
      if (!nome) return null;   // ainda sem cache (primeira visita): não é defeito
      return caches.open(nome).then(function (c) {
        var lidos = {};
        return Object.keys(info.arquivos).reduce(function (p, n) {
          return p.then(function () {
            return c.match(new URL(n, BASE).href).then(function (rs) { return rs ? rs.arrayBuffer().then(hex16).then(function (h) { lidos[n] = h; }) : null; });
          });
        }, Promise.resolve()).then(function () { var r = compararArquivos(info, nome, lidos, essenciais()); r.cache = nome; return r; });
      });
    }).catch(function () { return null; });
  }
  function pecasQueFaltam() {
    var presentes = essenciais();
    return PECAS.filter(function (p) { return presentes.indexOf(p[1]) >= 0 && !window[p[0]]; }).map(function (p) { return { arquivo: p[1], rotulo: p[2] }; });
  }
  function semSw() {
    if (!('serviceWorker' in navigator) || location.protocol === 'file:') return Promise.resolve(false);
    return navigator.serviceWorker.getRegistration().then(function (r) { return !r; }, function () { return false; });
  }
  function avaliar() {
    return lerVersao().then(function (info) {
      var espaco = navigator.storage && navigator.storage.estimate ? navigator.storage.estimate().then(function (e) { return e.quota ? (e.usage || 0) / e.quota : 0; }, function () { return 0; }) : Promise.resolve(0);
      return Promise.all([conferirArquivos(info), semSw(), rodarProvas(window.Paulus ? provas(window.Paulus).filter(function (p) { return !p.precisaLogin || window.PaulusConsole; }) : []), espaco]).then(function (v) {
        var rel = { agora: Date.now(), versao: (window.Paulus && window.Paulus.versao) || (info && info.versao) || '', build: (info && info.build) || '', semVersao: !info, info: info,
          arquivos: v[0], semServiceWorker: v[1], provas: v[2], espaco: v[3], pecas: pecasQueFaltam(), dados: dadosIlegiveis(ler) };
        rel.achados = avaliarMedidas(rel);
        return rel;
      });
    });
  }

  // ---------------------------------------------------------------- cópias dos seus dados (IndexedDB, só neste aparelho)
  function banco(modo, fn) {
    return new Promise(function (ok, no) {
      var r = window.indexedDB.open('paulus-saude', 1);
      r.onupgradeneeded = function () { r.result.createObjectStore('copias'); };
      r.onerror = function () { no(r.error); };
      r.onsuccess = function () {
        var db = r.result, tx = db.transaction('copias', modo), q = fn(tx.objectStore('copias'));
        tx.oncomplete = function () { db.close(); ok(q && q.result); };
        tx.onerror = tx.onabort = function () { db.close(); no(tx.error); };
      };
    });
  }
  // Os valores são lidos JÁ (antes de qualquer tela regravar); a escrita no banco vem depois.
  function copiarDados() {
    if (!window.indexedDB) return Promise.resolve();
    var agora = Date.now();
    return Object.keys(COPIAR).reduce(function (p, k) {
      var v = ler(k);
      if (!legivel(v)) return p;
      return p.then(function () {
        return banco('readonly', function (s) { return s.get(k); }).then(function (lista) {
          var nova = juntarCopia(lista, v, agora);
          return nova === lista || !nova.length ? null : banco('readwrite', function (s) { return s.put(nova, k); });
        });
      });
    }, Promise.resolve()).catch(function () { /* navegador sem banco (aba anônima): segue sem cópia */ });
  }
  function listarCopias() {
    if (!window.indexedDB) return Promise.resolve([]);
    return Promise.all(Object.keys(COPIAR).map(function (k) {
      return banco('readonly', function (s) { return s.get(k); }).then(function (l) { return { chave: k, nome: COPIAR[k], lista: (l || []).slice().reverse() }; });
    })).then(function (r) { return r.filter(function (x) { return x.lista.length; }); }, function () { return []; });
  }
  // Guarda o que está lá agora (dá para voltar atrás) e só então grava a cópia escolhida.
  function restaurar(chave, copia) {
    return copiarDados().then(function () {
      if (!COPIAR[chave] || !legivel(copia.v)) throw new Error('cópia inválida');
      window.localStorage.setItem(chave, copia.v);
    });
  }
  function apagarCopias() { return banco('readwrite', function (s) { return s.clear(); }); }

  // Roda na hora em que o arquivo carrega: este script vem antes das telas que leem (e podem regravar) os dados.
  var resgatados = [];
  if (typeof document !== 'undefined') {
    try {
      var agoraAbrindo = Date.now();
      dadosIlegiveis(ler).forEach(function (k) {
        var destino = PREFIXO_Q + k + ':' + agoraAbrindo;
        window.localStorage.setItem(destino, ler(k));
        resgatados.push(k);
      });
    } catch (e) { /* sem espaço: o aviso de dado ilegível continua valendo */ }
    copiarDados();
  }

  // ---------------------------------------------------------------- conserto
  // Baixa de novo, confere a impressão digital e só então troca a cópia. Se não bater, a cópia antiga fica.
  function baixarDeNovo(info, cacheNome, nomes) {
    var feitos = [], falhas = [];
    return caches.open(cacheNome).then(function (c) {
      return nomes.reduce(function (p, n) {
        return p.then(function () {
          var url = new URL(n, BASE).href;
          return fetch(url + '?conserto=' + Date.now(), { cache: 'no-store' }).then(function (r) {
            if (!r.ok) throw new Error('resposta ' + r.status);
            return r.clone().arrayBuffer().then(hex16).then(function (h) {
              if (h !== info.arquivos[n].sha256) throw new Error('o arquivo do site também não confere');
              return c.put(url, r).then(function () { feitos.push(n); });
            });
          }).catch(function (e) { falhas.push(n + ': ' + String(e && e.message || e).slice(0, 80)); });
        });
      }, Promise.resolve());
    }).then(function () { return { feitos: feitos, falhas: falhas }; });
  }
  // opc.dados = true só quando a pessoa confirmou.
  function consertar(rel, opc) {
    var acoes = [], falhas = [], passos = Promise.resolve();
    var nomes = [];
    rel.achados.forEach(function (a) { if (a.id === 'corrompidos' || a.id === 'faltando') nomes = nomes.concat(a.itens); });
    if (nomes.length && rel.info && rel.arquivos) passos = passos.then(function () {
      return baixarDeNovo(rel.info, rel.arquivos.cache, nomes).then(function (r) {
        if (r.feitos.length) { acoes.push('Baixei de novo e conferi: ' + r.feitos.join(', ') + '. Reinicie o Paulus para usar.'); precisaReiniciar = true; }
        falhas = falhas.concat(r.falhas);
      });
    });
    if (rel.semServiceWorker) passos = passos.then(function () {
      return navigator.serviceWorker.register('sw.js').then(function () { acoes.push('Registrei o guardador offline.'); }, function (e) { falhas.push('guardador offline: ' + String(e && e.message || e).slice(0, 80)); });
    });
    if (opc && opc.dados && rel.dados.length) passos = passos.then(function () {
      var f = quarentena(window.localStorage, rel.dados, Date.now());
      if (f.length) acoes.push('Separei (com cópia guardada) e zerei: ' + f.join(', ') + '.');
      if (f.length < rel.dados.length) falhas.push('não consegui copiar todos os dados; o que ficou não foi tocado');
    });
    return passos.then(function () { return { acoes: acoes, falhas: falhas }; });
  }

  // ---------------------------------------------------------------- tela (dentro do Estado do Paulus)
  var caixa = null, ultimo = null, ocupado = false, feito = null, precisaReiniciar = false, copias = null;
  function el(tag, at, filhos) {
    var e = document.createElement(tag);
    Object.keys(at || {}).forEach(function (k) { if (k === 'text') e.textContent = at[k]; else if (k === 'on') e.addEventListener('click', at.on); else e.setAttribute(k, at[k]); });
    (filhos || []).forEach(function (f) { if (f) e.appendChild(f); });
    return e;
  }
  function dica(nivel, texto) { return el('p', { class: 'es-dica ' + nivel, text: texto }); }
  function errosGuardados() { try { return window.PaulusEstado.erros(); } catch (e) { return []; } }
  function copiar(t, botao) {
    var ok = function () { botao.textContent = 'Copiado'; };
    var naoDeu = function () { var a = el('textarea', { rows: '8', style: 'width:100%' }); a.value = t; botao.parentNode.appendChild(a); a.select(); };
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(t).then(ok, naoDeu); else naoDeu();
  }
  function quando(t) { return new Date(t).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }); }
  function botaoAcao(texto, fn) { return el('button', { type: 'button', text: texto, on: fn }); }
  function desenharCopias() {
    var nomes = resgatados.map(function (k) { return COPIAR[k] || k; });
    if (nomes.length) caixa.appendChild(dica('ruim', 'Ao abrir, estes dados estavam ilegíveis: ' + nomes.join(', ') + '. Guardei o original; veja as cópias para restaurar.'));
    caixa.appendChild(el('div', { class: 'es-acoes' }, [botaoAcao(copias ? 'Ocultar cópias dos seus dados' : '🗂 Cópias dos seus dados', function () {
      if (copias) { copias = null; desenhar(); } else copiarDados().then(listarCopias).then(function (l) { copias = l; desenhar(); });
    })]));
    if (!copias) return;
    if (!copias.length) { caixa.appendChild(dica('aviso', 'Ainda não há cópia: ela é feita quando há dado salvo neste aparelho.')); return; }
    copias.forEach(function (c) {
      caixa.appendChild(el('div', { class: 'es-acoes' }, c.lista.map(function (cp) {
        return botaoAcao('Restaurar ' + c.nome + ' de ' + quando(cp.t), function () {
          if (!window.confirm('Trocar ' + c.nome + ' pela cópia de ' + quando(cp.t) + '? O que está agora fica guardado. O app vai reiniciar. Com a nuvem ligada, a versão de lá pode prevalecer.')) return;
          restaurar(c.chave, cp).then(function () { location.reload(); }, function () { window.alert('Não consegui restaurar. Nada foi trocado.'); });
        });
      })));
    });
    caixa.appendChild(el('div', { class: 'es-acoes' }, [botaoAcao('Apagar todas as cópias', function () {
      if (window.confirm('Apagar as cópias guardadas neste aparelho? Os dados atuais não mudam.')) apagarCopias().then(function () { copias = []; desenhar(); });
    })]));
  }
  function desenhar() {
    if (!caixa) return;
    caixa.textContent = '';
    caixa.appendChild(el('h3', { text: 'Autoavaliação e autoconserto' }));
    var barra = el('div', { class: 'es-acoes' });
    var b = el('button', { type: 'button', text: ocupado ? 'Avaliando…' : '🩺 Avaliar e consertar', on: function () { executar(); } });
    b.disabled = ocupado; barra.appendChild(b);
    var auto = ler(CH_AUTO) !== '0';
    barra.appendChild(el('button', { type: 'button', 'aria-pressed': String(auto), text: 'Automático: ' + (auto ? 'ligado' : 'desligado'), on: function () { gravar(CH_AUTO, auto ? '0' : '1'); desenhar(); } }));
    caixa.appendChild(barra);
    desenharCopias();
    if (!ultimo) return;
    var hist = lerHistorico(ler(CH_HIST));
    caixa.appendChild(dica(ultimo.achados.length ? 'aviso' : 'ok', resumo(ultimo)));
    if (ultimo.semVersao) caixa.appendChild(dica('aviso', 'Não consegui ler o versao.json (sem internet?): os arquivos não foram conferidos.'));
    if (feito) {
      feito.acoes.forEach(function (t) { caixa.appendChild(dica('ok', t)); });
      feito.falhas.forEach(function (t) { caixa.appendChild(dica('ruim', 'Não consertei ' + t)); });
    }
    ultimo.achados.forEach(function (a) {
      var t = desde(hist, a.id === 'prova' ? a.texto : a.id);
      caixa.appendChild(dica(a.nivel, a.texto + (t && t < ultimo.agora ? ' Aparece desde ' + quando(t) + '.' : '')));
    });
    if (precisaReiniciar) caixa.appendChild(el('div', { class: 'es-acoes' }, [botaoAcao('↻ Reiniciar o Paulus agora', function () { location.reload(); })]));
    if (hist.length > 1) caixa.appendChild(el('p', { class: 'es-rod', text: 'Avaliações anteriores: ' + hist.slice(-4, -1).reverse().map(function (x) { return quando(x.t) + ' (' + x.ok + '/' + x.total + ', ' + x.n + ' problema(s))'; }).join(' · ') }));
    if (ultimo.dados.length) caixa.appendChild(el('div', { class: 'es-acoes' }, [el('button', { type: 'button', text: 'Separar dados ilegíveis (guarda cópia)', on: function () {
      if (!window.confirm('Vou copiar e depois zerar: ' + ultimo.dados.join(', ') + '. A tela correspondente volta vazia (ou com o que estiver na nuvem). Continuar?')) return;
      executar({ dados: true });
    } })]));
    var pedido = pedidoAoClaude(ultimo, errosGuardados());
    if (pedido) {
      var bp = el('button', { type: 'button', text: '⧉ Copiar pedido para o Claude', on: function () { copiar(pedido, bp); } });
      caixa.appendChild(el('div', { class: 'es-acoes' }, [bp]));
    }
  }
  // Avalia, conserta o que é seguro e avalia de novo, para mostrar o que de fato ficou.
  function executar(opc) {
    if (ocupado) return Promise.resolve(ultimo);
    ocupado = true; feito = null; desenhar();
    return avaliar().then(function (rel) {
      return consertar(rel, opc).then(function (r) {
        feito = r;
        return r.acoes.length ? avaliar() : rel;
      });
    }).then(function (rel) {
      ultimo = rel; gravar(CH_ULTIMA, String(Date.now()));
      gravar(CH_HIST, JSON.stringify(lerHistorico(ler(CH_HIST)).concat([entradaHistorico(rel)]).slice(-MAX_HIST)));
      copiarDados();
    }, function (e) {
      if (window.PaulusEstado) window.PaulusEstado.registrarErro('Autoavaliação: ' + (e && e.message || e), 'saude.js');
    }).then(function () { ocupado = false; desenhar(); return ultimo; });
  }
  // Uma vez por dia, com o app parado: só avisa se achar problema. Nunca recarrega a página nem mexe em dado.
  function rotinaDiaria() {
    if (ler(CH_AUTO) === '0' || navigator.onLine === false) return;
    if (Date.now() - Number(ler(CH_ULTIMA) || 0) < DIA) return;
    // O console (e a base) só carregam depois do login: antes disso, espera, para não dar alarme falso.
    if (!window.PaulusConsole) { setTimeout(rotinaDiaria, 30000); return; }
    executar().then(function (rel) {
      if (!rel || !window.PaulusConsole) return;
      var resta = rel.achados.filter(function (a) { return a.id !== 'versao'; }).length;
      if (resta) window.PaulusConsole.aviso('Autoavaliação: ' + resta + ' problema(s). Abra "Estado do Paulus".');
      else if (feito && feito.acoes.length) window.PaulusConsole.aviso('Consertei arquivos do app. Feche e abra quando puder.');
    });
  }

  window.PaulusSaude = {
    avaliar: avaliar, consertar: consertar, executar: executar,
    montar: function (lugar) { caixa = lugar; desenhar(); },
    _teste: { juntarCopia: juntarCopia, lerHistorico: lerHistorico, entradaHistorico: entradaHistorico, desde: desde, COPIAR: COPIAR, MAX_COPIAS: MAX_COPIAS, compararArquivos: compararArquivos, dadosIlegiveis: dadosIlegiveis, quarentena: quarentena, provas: provas, rodarProvas: rodarProvas, avaliarMedidas: avaliarMedidas, pedidoAoClaude: pedidoAoClaude, resumo: resumo, CHAVES_JSON: CHAVES_JSON, PECAS: PECAS, PREFIXO_Q: PREFIXO_Q }
  };
  if (typeof document !== 'undefined') window.addEventListener('load', function () { setTimeout(rotinaDiaria, 25000); });
})();
