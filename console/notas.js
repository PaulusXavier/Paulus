// Anotações do Paulus (lista de compras e lembretes), salvas no Firestore da própria pessoa.
// O navegador fala DIRETO com o Firebase (API REST) usando o token do login; nada passa pelo Worker nem pela IA.
// Caminho: paulus_notas/{uid}/itens/{id}. Regra de segurança: veja docs/NOTAS.md.
(function () {
  'use strict';
  var FS = 'https://firestore.googleapis.com/v1/projects/';
  var cfg = {}, itens = [], carregado = false, carregando = null, ultimaCarga = 0, emVoo = 0, painel = null, P = {}, aberto = false, lista = 'tarefas', filtro = 'todas', busca = '', linhas = new Map(), agendado = false, ultimoNovo = null, focoAntes = null, avisoPendencias = null, avisoDispensado = false, assinaturaAviso = '', listaAvisoDestino = 'tarefas', histMarcado = false, ultimoDeslize = 0;

  // ---------------------------------------------------------------- texto
  // troca letras acentuadas por letras simples SEM mudar o tamanho do texto (os índices continuam valendo)
  function simples(t) { return String(t).toLowerCase().replace(/[áàâãä]/g, 'a').replace(/[éèêë]/g, 'e').replace(/[íìîï]/g, 'i').replace(/[óòôõö]/g, 'o').replace(/[úùûü]/g, 'u').replace(/ç/g, 'c'); }
  function maiuscula(t) { return t.charAt(0).toUpperCase() + t.slice(1); }
  function separar(t, soPontoVirgula) {   // soPontoVirgula: tarefas do painel não se partem em "," nem em " e "
    return String(t).split(soPontoVirgula ? /\s*(?:;|\n)\s*/ : /\s*(?:,|;|\n|\s+e\s+)\s*/i).map(function (s) { return s.replace(/^[\s.\-–•]+|[\s.]+$/g, ''); }).filter(function (s) { return s && s.length <= 120; }).slice(0, 30).map(maiuscula);
  }
  var FIM_LISTA = /\s+(?:n[ao]|em|para a|pra|para|a|da)\s+(?:minha\s+|nossa\s+)?(?:lista(?:\s+de\s+compras)?|anotacoes|compras|agenda|tarefas)\s*$/;
  var CONTEXTO = /\b(lista|anotac|compras|mercado|supermercado|agenda|tarefas?)\b/;

  // devolve null (não é comigo: segue para a IA) ou { acao, itens?, alvo?, todos? }
  function interpretar(texto, o) {
    var orig = String(texto || '').trim(), s = simples(orig).replace(/^(?:paulus[,:]?\s+|por favor[,:]?\s+|pode\s+|poderia\s+)+/, '');
    var base = orig.slice(orig.length - s.length);
    if (!s || s.length > 400) return null;
    var m;
    if (/^(?:(?:o que|quais coisas) (?:eu )?(?:tenho|preciso|devo) (?:(?:que|de) )?fazer|o que esta pendente|pendencias?|(?:minhas?|as) tarefas?(?: pendentes?)?|(?:minhas?|a) agenda|(?:qual|como esta) (?:a )?minha agenda|(?:minhas? )?anotacoes? da agenda|(?:ver|mostr\w+|abr\w+|ler) (?:(?:a|as) )?(?:minhas? )?(?:anotacoes? da agenda|agenda|tarefas?)|(?:quais|que) tarefas? (?:eu )?(?:tenho|preciso) (?:(?:que|de) )?fazer|quais (?:sao )?(?:as )?(?:minhas )?tarefas|o que tenho anotado na agenda)\b/.test(s)) return { acao: 'ver', lista: 'tarefas' };
    if (o && o.modoNota) return { acao: 'add', lista: lista, itens: separar(base.replace(/^(?:adicion\w+|anot\w+|coloc\w+|inclu\w+)\s+/i, '').replace(FIM_LISTA, '')) };
    if ((m = /^(?:apag\w+|limp\w+|remov\w+|exclu\w+|tir\w+)\s+(?:todas?\s+)?(?:as\s+|os\s+|todos\s+os\s+|todas\s+as\s+)?(?:\w+\s+)?(?:conclui\w+|comprad\w+|feit\w+|marcad\w+|riscad\w+)(?:\s+d[ao]\s+(?:minha\s+)?(?:lista|compras|tarefas|agenda))?\s*$/.exec(s))) return { acao: 'apagar_feitos', lista: /taref|agenda/.test(s) ? 'tarefas' : 'compras' };
    if (/^(?:limp\w+|esvazi\w+|apag\w+)\s+(?:toda\s+|tudo\s+d[ao]\s+|tudo\s*$)?(?:a\s+|minha\s+)*(?:lista|tudo|anotacoes|compras)?\s*(?:de compras)?\s*$/.test(s) && CONTEXTO.test(s + ' lista') && /lista|tudo|anotac|compras/.test(s)) return { acao: 'apagar_tudo' };
    if ((m = /^(?:apag\w+|remov\w+|exclu\w+|tir\w+)\s+(.+?)\s+d[ao]\s+(?:minha\s+)?(?:lista|compras|anotacoes|agenda|tarefas)\s*$/.exec(s))) return { acao: 'apagar', lista: /agenda|taref/.test(s) ? 'tarefas' : 'compras', alvo: base.slice(s.indexOf(m[1]), s.indexOf(m[1]) + m[1].length) };
    if ((m = /^(?:ja\s+)?(?:comprei|peguei|risquei|risca\w*)\s+(.+)$/.exec(s))) return { acao: 'feito', lista: 'compras', alvo: base.slice(s.length - m[1].length), todos: /^(?:tudo|todos|tudo isso)$/.test(m[1]) };
    if ((m = /^marc\w+\s+(.+?)\s+como\s+(?:comprad|conclui|pego)\w*\s*$/.exec(s))) return { acao: 'feito', lista: /conclui/.test(s) || /taref|agenda/.test(m[1]) ? 'tarefas' : 'compras', alvo: base.slice(s.indexOf(m[1]), s.indexOf(m[1]) + m[1].length), todos: /^(?:tudo|todos|todas)$/.test(m[1]) };
    if ((m = /^(?:conclui\w*|finaliz\w*|terminei|fiz)\s+(.+?)(?:\s+(?:na|da)\s+(?:minha\s+)?(?:agenda|lista de tarefas|tarefas))?\s*$/.exec(s))) return { acao: 'feito', lista: 'tarefas', alvo: base.slice(s.indexOf(m[1]), s.indexOf(m[1]) + m[1].length), todos: /^(?:tudo|todas? as tarefas)$/.test(m[1]) };
    if ((m = /^(?:adicion\w+|anot\w+|lembra\w*|lembrar|agend\w+|marc\w+|coloc\w+|poe|por|inclu\w+|acrescent\w+|bot\w+)\s+(.+?)(?:\s+(?:na|em|para a|pra)\s+(?:minha )?(?:agenda|lista de tarefas|tarefas))\s*$/.exec(s))) {
      var inicioTarefa = s.indexOf(m[1]);
      var tarefa = separar(base.slice(inicioTarefa, inicioTarefa + m[1].length));
      return tarefa.length ? { acao: 'add', lista: 'tarefas', itens: tarefa } : null;
    }
    if ((m = /^(?:adicion\w+|anot\w+|cria\w*|registra\w*|lembra\w*|lembrar)\s+(?:uma?\s+)?(?:tarefa|lembrete)\s*[:,\-]?\s*(.+)$/.exec(s))) {
      var inicioLembrete = s.indexOf(m[1]);
      var lembrete = separar(base.slice(inicioLembrete, inicioLembrete + m[1].length));
      return lembrete.length ? { acao: 'add', lista: 'tarefas', itens: lembrete } : null;
    }
    if ((m = /^(?:adicion\w+|anot\w+|coloc\w+|poe|por|inclu\w+|acrescent\w+|bot\w+)\s+(.+)$/.exec(s)) && CONTEXTO.test(s)) {
      var inicioItem = s.indexOf(m[1]), fimLista = FIM_LISTA.exec(s.slice(inicioItem));
      var fimItem = fimLista ? inicioItem + fimLista.index : s.length;
      var trecho = base.slice(inicioItem, fimItem);
      var it = separar(trecho.replace(/^(?:na|a|em)\s+(?:minha\s+)?lista\s*(?:de compras)?\s*[:,]?\s*/i, ''));
      return it.length ? { acao: 'add', lista: 'compras', itens: it } : null;
    }
    if ((m = /^(?:nao esquecer de|não esquecer de|lembrar de|lembra de|preciso|tenho que|devo)\s+(.+)$/.exec(s)) && !/\bcomprar\b/.test(m[1])) {
      var afazer = separar(base.slice(s.length - m[1].length));
      return afazer.length ? { acao: 'add', lista: 'tarefas', itens: afazer } : null;
    }
    if ((m = /^(?:preciso comprar|tenho que comprar|nao esquecer de comprar|nao esquecer|lembrar de comprar|lembra de comprar|comprar)\s+(.+)$/.exec(s))) {
      var it2 = separar(base.slice(s.length - m[1].length).replace(FIM_LISTA, ''));
      return it2.length ? { acao: 'add', lista: 'compras', itens: it2 } : null;
    }
    if (s.length < 100 && /^(?:o que (?:ainda )?(?:falta|preciso comprar|tenho que comprar|tem na lista)|(?:ver|mostr\w+|le|ler|leia|abr\w+)\s+(?:a\s+)?(?:minha\s+)?(?:lista|anotacoes)|(?:minha\s+)?lista(?: de compras)?\s*\??$|quais (?:itens|coisas) (?:faltam|tem na lista))/.test(s)) return { acao: 'ver', lista: 'compras' };
    return null;
  }

  // ---------------------------------------------------------------- Firebase (REST)
  function jwt(token) { try { var p = String(token).split('.')[1].replace(/-/g, '+').replace(/_/g, '/'); return JSON.parse(decodeURIComponent(escape(atob(p + '==='.slice((p.length + 3) % 4))))); } catch (e) { return null; } }
  var sessaoMemo = null;
  function sessao() {
    var S = window.PaulusSessao;
    if (!S || !S.firebase || typeof S.token !== 'function') return Promise.reject(new Error('Precisa entrar com o login do Firebase para usar as anotações.'));
    return Promise.resolve(S.token()).then(function (t) {
      if (sessaoMemo && sessaoMemo.t === t) return sessaoMemo;   // o mesmo token não é decodificado de novo
      var c = t && jwt(t);
      if (!c || !c.aud || !(c.user_id || c.sub)) throw new Error('Sessão sem identificação do Firebase. Saia e entre de novo.');
      var uid = c.user_id || c.sub, docs = FS + encodeURIComponent(c.aud) + '/databases/(default)/documents';
      sessaoMemo = { t: t, docs: docs, base: docs + '/paulus_notas/' + encodeURIComponent(uid) + '/itens', nome: 'projects/' + c.aud + '/databases/(default)/documents/paulus_notas/' + uid + '/itens/' };
      return sessaoMemo;
    });
  }
  function chamar(metodo, sufixo, corpo, raiz) {
    return sessao().then(function (s) {
      return fetch((raiz ? s.docs : s.base) + (sufixo || ''), { method: metodo, headers: { Authorization: 'Bearer ' + s.t, 'Content-Type': 'application/json' }, body: corpo ? JSON.stringify(corpo) : undefined }).then(function (r) {
        if (r.status === 403) throw new Error('O Firebase recusou o acesso. Falta publicar a regra das anotações (veja docs/NOTAS.md).');
        if (r.status === 404 && metodo !== 'GET') throw new Error('Esse item não existe mais. Atualize a lista.');
        if (!r.ok) throw new Error('Não consegui falar com o Firebase agora (' + r.status + ').');
        return r.status === 204 ? {} : r.json();
      });
    }).catch(function (e) { throw e && e.message && !/Failed to fetch|NetworkError|Load failed/i.test(e.message) ? e : new Error('Sem conexão com o Firebase. Confira a internet.'); });
  }
  function doc(d) { var f = d.fields || {}; return { id: d.name.split('/').pop(), texto: (f.texto || {}).stringValue || '', lista: (f.lista || {}).stringValue || 'compras', feito: !!(f.feito || {}).booleanValue, criado: Number((f.criado || {}).integerValue || 0) }; }
  function campos(it) { return { texto: { stringValue: it.texto }, lista: { stringValue: it.lista }, feito: { booleanValue: !!it.feito }, criado: { integerValue: String(it.criado || Date.now()) } }; }
  function porCriado(a, b) { return a.criado - b.criado; }

  // Lê tudo (a API entrega em páginas de 300; antes, de 301 em diante os itens sumiam).
  function buscar() {
    var acum = [];
    function pagina(tok) {
      return chamar('GET', '?pageSize=300' + (tok ? '&pageToken=' + encodeURIComponent(tok) : '')).then(function (j) {
        (j.documents || []).forEach(function (d) { acum.push(doc(d)); });
        return j.nextPageToken ? pagina(j.nextPageToken) : acum.sort(porCriado);
      });
    }
    return pagina('');
  }
  function carregar() {
    if (carregado) return Promise.resolve(itens);
    if (carregando) return carregando;
    carregando = buscar().then(function (lst) { itens = lst; carregado = true; ultimaCarga = Date.now(); carregando = null; agendar(); return itens; }, function (e) { carregando = null; throw e; });
    return carregando;
  }
  // Atualização silenciosa (outro aparelho pode ter mexido). Não pisa em gravação em andamento.
  function recarregar() {
    if (carregando || !carregado || emVoo) return Promise.resolve();
    carregando = buscar().then(function (lst) { carregando = null; ultimaCarga = Date.now(); if (!emVoo) { itens = lst; agendar(); } }, function () { carregando = null; });
    return carregando;
  }

  // Gravações: várias de uma vez viram UMA chamada (batchWrite, até 400). Se o lote falhar, cai para uma chamada por item.
  function individual(op, it) {
    var f = '/' + it.id;
    if (op === 'apagar') return chamar('DELETE', f);
    if (op === 'criar') return chamar('PATCH', f, { fields: campos(it) });   // PATCH sem máscara = grava/recria o documento (idempotente)
    if (op === 'editar') return chamar('PATCH', f + '?updateMask.fieldPaths=texto&currentDocument.exists=true', { fields: { texto: { stringValue: it.texto } } });
    return chamar('PATCH', f + '?updateMask.fieldPaths=feito&currentDocument.exists=true', { fields: { feito: { booleanValue: !!it.feito } } });
  }
  function loteUm(op, parte) {
    return sessao().then(function (s) {
      var escritas = parte.map(function (it) {
        var nome = s.nome + it.id;
        if (op === 'apagar') return { delete: nome };
        if (op === 'criar') return { update: { name: nome, fields: campos(it) } };
        return { update: { name: nome, fields: { feito: { booleanValue: !!it.feito } } }, updateMask: { fieldPaths: ['feito'] }, currentDocument: { exists: true } };
      });
      return chamar('POST', ':batchWrite', { writes: escritas }, true).then(function (r) {
        var falhas = [];
        (r.status || []).forEach(function (st, i) { if (st && st.code) falhas.push(parte[i]); });
        return Promise.all(falhas.map(function (it) { return individual(op, it); }));
      }, function () { return Promise.all(parte.map(function (it) { return individual(op, it); })); });
    });
  }
  function lote(op, lst) {
    if (!lst.length) return Promise.resolve();
    emVoo++;
    var partes = [];
    for (var i = 0; i < lst.length; i += 400) partes.push(lst.slice(i, i + 400));
    return Promise.all(partes.map(function (p) { return p.length === 1 ? individual(op, p[0]) : loteUm(op, p); })).then(function () { emVoo--; }, function (e) { emVoo--; ultimaCarga = 0; throw e; });
  }

  // ---------------------------------------------------------------- operações: a tela muda na hora e o Firebase confirma depois (se falhar, desfaz)
  function chave(it) { if (it._st !== it.texto) { it._st = it.texto; it._s = simples(it.texto); } return it._s; }
  function situacao(it) { return it._segura > Date.now() ? !it.feito : it.feito; }   // por ~0,5 s a linha concluída fica no lugar, para o clique dar retorno visual
  function pendentesDe(destino) { var n = 0; for (var i = 0; i < itens.length; i++) if (itens[i].lista === destino && !itens[i].feito) n++; return n; }
  function novoId() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 8); }
  function ineditos(textos, destino) {
    var vistos = Object.create(null);
    itens.forEach(function (i) { if (i.lista === destino && !i.feito) vistos[chave(i)] = 1; });
    return textos.filter(function (t) { var k = simples(t); if (vistos[k]) return false; vistos[k] = 1; return true; });
  }
  function adicionarItens(textos, destino) {
    var base = Date.now(), novos = textos.map(function (t, i) { return { id: novoId(), texto: t, lista: destino, feito: false, criado: base + i }; });
    itens.push.apply(itens, novos); ultimoNovo = novos[novos.length - 1].id; agendar();
    return lote('criar', novos).then(function () { return novos; }, function (e) { var s = new Set(novos); itens = itens.filter(function (x) { return !s.has(x); }); agendar(); throw e; });
  }
  function alternar(it, feito) {
    if (it.feito === feito) return Promise.resolve();
    it.feito = feito; it._segura = Date.now() + 500; setTimeout(agendar, 520); agendar();
    return lote('marcar', [it]).then(null, function (e) { it.feito = !feito; it._segura = 0; agendar(); throw e; });
  }
  function marcarVarios(lst, feito) {
    lst = lst.filter(function (i) { return i.feito !== feito; });
    if (!lst.length) return Promise.resolve([]);
    lst.forEach(function (i) { i.feito = feito; i._segura = 0; }); agendar();
    return lote('marcar', lst).then(function () { return lst; }, function (e) { lst.forEach(function (i) { i.feito = !feito; }); agendar(); throw e; });
  }
  function editarTexto(it, novo) {
    novo = maiuscula(String(novo).replace(/\s+/g, ' ').trim());
    if (!novo || novo.length > 120 || novo === it.texto) return Promise.resolve(false);
    var antes = it.texto; it.texto = novo; agendar();
    return lote('editar', [it]).then(function () { return true; }, function (e) { it.texto = antes; agendar(); throw e; });
  }
  var reciboAtual = null;
  function restaurar(copia) {
    var tem = new Set(itens.map(function (x) { return x.id; })), novos = copia.filter(function (c) { return !tem.has(c.id); });
    itens = itens.concat(novos).sort(porCriado); agendar();
    return lote('criar', novos);
  }
  function apagarComRecibo(lst, rotulo) {
    var copia = lst.map(function (i) { return { id: i.id, texto: i.texto, lista: i.lista, feito: i.feito, criado: i.criado }; }), fora = new Set(lst);
    itens = itens.filter(function (x) { return !fora.has(x); }); agendar();
    return lote('apagar', lst).then(function () {
      var C = window.PaulusConfirmar;
      reciboAtual = C ? C.registrar(rotulo, function () { return restaurar(copia); }) : null;
      return reciboAtual;
    }, function (e) { itens = itens.concat(lst).sort(porCriado); agendar(); throw e; });
  }
  function achar(alvo, destino) { var termos = separar(alvo).map(simples); return itens.filter(function (it) { if (destino && it.lista !== destino) return false; var t = chave(it); return termos.some(function (x) { return x && (t.indexOf(x) >= 0 || x.indexOf(t) >= 0); }); }); }
  function txtLista(destino) {
    destino = destino || lista;
    var grupo = itens.filter(function (i) { return i.lista === destino; });
    var p = grupo.filter(function (i) { return !i.feito; }), f = grupo.filter(function (i) { return i.feito; });
    if (!grupo.length) return destino === 'tarefas' ? 'Não há tarefas anotadas. Pode dizer, por exemplo: "anotar preparar a reunião na agenda".' : 'Sua lista de compras está vazia. Diga: "adicionar leite e pão à lista".';
    var t = destino === 'tarefas'
      ? (p.length ? 'Tarefas por fazer (' + p.length + '):\n' + p.map(function (i) { return '- ' + i.texto; }).join('\n') : 'Não há tarefas pendentes.')
      : (p.length ? 'Falta comprar (' + p.length + '):\n' + p.map(function (i) { return '- ' + i.texto; }).join('\n') : 'Tudo comprado.');
    if (destino === 'tarefas' && p.length) t += '\n\nEstas anotações não têm data ou hora associada.';
    return f.length ? t + '\n\nConcluídas (' + f.length + '): ' + f.map(function (i) { return i.texto; }).join(', ') + '.' : t;
  }

  // ---------------------------------------------------------------- executar (usado por texto, por voz e pelo painel)
  function executar(c) {
    return executarInterno(c).then(function (t) { if (aberto && t && c.origem !== 'painel') status(t); return t; });   // ditado com o painel aberto: a resposta aparece no painel
  }
  function executarInterno(c) {
    reciboAtual = null;
    return carregar().then(function () {
      if (c.acao === 'ver') return txtLista(c.lista || lista);
      if (c.acao === 'add') {
        var destino = c.lista || lista, novos = ineditos(c.itens, destino);
        if (!novos.length) return 'Já está na lista: ' + c.itens.join(', ') + '.';
        return adicionarItens(novos, destino).then(function () { return (destino === 'tarefas' ? 'Anotei na agenda: ' : 'Anotei na lista: ') + novos.join(', ') + '. ' + pendentesDe(destino) + (destino === 'tarefas' ? ' tarefas pendentes.' : ' itens por comprar.'); });
      }
      if (c.acao === 'feito') {
        var a = c.todos ? itens.filter(function (i) { return (!c.lista || i.lista === c.lista) && !i.feito; }) : achar(c.alvo, c.lista).filter(function (i) { return !i.feito; });
        if (!a.length) return 'Não achei "' + c.alvo + '" entre os itens pendentes.';
        return marcarVarios(a, true).then(function () { var tarefas = a.some(function (i) { return i.lista === 'tarefas'; }); var restantes = pendentesDe(tarefas ? 'tarefas' : 'compras'); return (tarefas ? 'Marquei como concluída: ' : 'Marquei como comprada: ') + a.map(function (i) { return i.texto; }).join(', ') + '. ' + (restantes ? (tarefas ? 'Restam ' + restantes + ' tarefas pendentes.' : 'Faltam ' + restantes + ' itens por comprar.') : (tarefas ? 'Não há mais tarefas pendentes.' : 'Não falta mais nada na lista de compras.')); });
      }
      if (c.acao === 'apagar') {
        var b = achar(c.alvo, c.lista);
        if (!b.length) return 'Não achei "' + c.alvo + '" na lista.';
        return apagarComRecibo(b, 'Itens apagados (' + b.length + ')').then(function () { return 'Apaguei: ' + b.map(function (i) { return i.texto; }).join(', ') + '.'; });
      }
      if (c.acao === 'apagar_feitos') {
        var d = itens.filter(function (i) { return i.feito && (!c.lista || i.lista === c.lista); });
        if (!d.length) return 'Não há itens concluídos para apagar.';
        return apagarComRecibo(d, 'Itens concluídos apagados (' + d.length + ')').then(function () { return 'Apaguei ' + d.length + ' item(ns) concluído(s).'; });
      }
      if (c.acao === 'apagar_tudo') {
        var tudo = itens.filter(function (i) { return !c.lista || i.lista === c.lista; });
        if (!tudo.length) return 'A lista já está vazia.';
        if (aberto) mostrar(false);   // a pergunta de confirmação aparece na conversa, que fica atrás do painel
        var C = window.PaulusConfirmar, pergunta = C ? C.pedir('Apagar TODAS as ' + tudo.length + ' anotações? Dá para desfazer logo depois.', { sim: 'Apagar tudo' }) : Promise.resolve(cfg.confirmar ? !!cfg.confirmar('Apagar TODAS as ' + tudo.length + ' anotações?') : false);
        return pergunta.then(function (sim) { if (!sim) return 'Certo, não apaguei nada.'; return apagarComRecibo(tudo, 'Lista apagada (' + tudo.length + ' itens)').then(function () { return 'Lista apagada (' + tudo.length + ' itens).'; }); });
      }
      return '';
    });
  }

  // ---------------------------------------------------------------- redesenho: agrupa várias mudanças num único quadro
  function agendar() {
    if (agendado) return;
    agendado = true;
    if (typeof window.requestAnimationFrame === 'function') window.requestAnimationFrame(descarregar); else setTimeout(descarregar, 0);
  }
  function descarregar() { agendado = false; desenhar(); notificarPendencias(); }

  // ---------------------------------------------------------------- painel (tela cheia)
  function el(tag, at, filhos) { var e = document.createElement(tag); Object.keys(at || {}).forEach(function (k) { if (k === 'text') e.textContent = at[k]; else if (k === 'on') Object.keys(at.on).forEach(function (v) { e.addEventListener(v, at.on[v]); }); else e.setAttribute(k, at[k]); }); (filhos || []).forEach(function (f) { if (f) e.appendChild(f); }); return e; }
  var ICONES = {
    expandir: 'M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5', reduzir: 'M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5',
    fechar: 'M6 6l12 12M18 6L6 18', lapis: 'M4 20h4L19 9l-4-4L4 16v4zM13 7l4 4', lixo: 'M5 7h14M9 7V4h6v3M7 7l1 13h8l1-13', mic: 'M12 3a3 3 0 0 0-3 3v6a3 3 0 0 0 6 0V6a3 3 0 0 0-3-3zM6 11a6 6 0 0 0 12 0M12 17v4M8 21h8', todos: 'M3 12l4 4 8-9M12 16l1.5 1.5L21 8'
  };
  function icone(n) { return '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="' + ICONES[n] + '"/></svg>'; }
  function txt(e, v) { if (e.textContent !== v) e.textContent = v; }
  function plural(n, um, varios) { return n + ' ' + (n === 1 ? um : varios); }
  var statusTimer = 0;
  function status(msg, ehErro, acao) {
    if (!painel) return;
    var s = P.ns; s.textContent = ''; s.className = 'ns' + (ehErro ? ' erro' : '');
    if (msg) s.appendChild(document.createTextNode(msg));
    if (acao) { var b = el('button', { type: 'button', class: 'nd', text: acao.rotulo }); b.addEventListener('click', function () { acao.fazer().then(function (t) { status(t || 'Pronto.'); }, erro); }); s.appendChild(b); }
    clearTimeout(statusTimer);
    if (msg && !ehErro) statusTimer = setTimeout(function () { s.textContent = ''; s.className = 'ns'; }, 10000);
  }
  function erro(e) { status((e && e.message) || String(e), true); }
  function ok() { status(''); }
  function okDesfazer(rec, msg) {
    if (!rec) { status(msg || ''); return; }
    status(msg || 'Apagado.', false, { rotulo: 'Desfazer', fazer: function () { return window.PaulusConfirmar.desfazer(rec.id).then(function (r) { if (!r.ok) throw new Error(r.texto); return r.texto; }); } });
  }

  function notificarPendencias() {
    if (typeof document === 'undefined') return;
    var pendentesTarefas = itens.filter(function (i) { return i.lista === 'tarefas' && !i.feito; });
    var pendentesCompras = itens.filter(function (i) { return i.lista === 'compras' && !i.feito; });
    var assinatura = pendentesTarefas.length + '|' + pendentesCompras.length + '|' + pendentesTarefas.slice(0, 3).concat(pendentesCompras.slice(0, 3)).map(function (i) { return i.texto; }).join('\u0001');
    if (assinatura === assinaturaAviso) return;   // nada mudou no resumo: não mexe no DOM
    assinaturaAviso = assinatura;
    if (!pendentesTarefas.length && !pendentesCompras.length) { if (avisoPendencias) avisoPendencias.hidden = true; return; }
    if (!avisoPendencias) {
      var gruposAviso = el('div', { class: 'nt-grupos' });
      var abrir = el('button', { type: 'button', class: 'nt-abrir', text: 'Abrir pendências' });
      abrir.addEventListener('click', function () { avisoDispensado = true; lista = listaAvisoDestino; mostrar(true); avisoPendencias.hidden = true; });
      var fechar = el('button', { type: 'button', class: 'nt-fechar', text: 'Dispensar', 'aria-label': 'Dispensar aviso de pendências' });
      fechar.addEventListener('click', function () { avisoDispensado = true; avisoPendencias.hidden = true; });
      avisoPendencias = el('section', { id: 'nt-aviso', role: 'region', 'aria-label': 'Resumo das pendências nas anotações' }, [
        el('div', { class: 'nt-topo' }, [el('strong', { class: 'nt-titulo', text: 'Pendências nas anotações' }), fechar]),
        el('p', { class: 'nt-resumo', role: 'status', 'aria-live': 'polite' }), gruposAviso,
        el('p', { class: 'nt-sem-prazo', text: 'As anotações não têm data ou hora associada.' }),
        abrir
      ]);
      document.body.appendChild(avisoPendencias);
    }
    var resumo = [];
    if (pendentesTarefas.length) resumo.push(pendentesTarefas.length + (pendentesTarefas.length === 1 ? ' tarefa na agenda' : ' tarefas na agenda'));
    if (pendentesCompras.length) resumo.push(pendentesCompras.length + (pendentesCompras.length === 1 ? ' item na lista de compras' : ' itens na lista de compras'));
    listaAvisoDestino = pendentesTarefas.length ? 'tarefas' : 'compras';
    avisoPendencias.querySelector('.nt-resumo').textContent = resumo.join(' · ');
    var grupos = avisoPendencias.querySelector('.nt-grupos'); grupos.textContent = '';
    [[ 'Agenda e tarefas', pendentesTarefas ], [ 'Lista de compras', pendentesCompras ]].forEach(function (grupo) {
      if (!grupo[1].length) return;
      var ul = el('ul', { class: 'nt-itens' });
      grupo[1].slice(0, 3).forEach(function (i) { ul.appendChild(el('li', { text: i.texto })); });
      if (grupo[1].length > 3) ul.appendChild(el('li', { class: 'nt-mais', text: 'E mais ' + (grupo[1].length - 3) + '…' }));
      grupos.appendChild(el('div', { class: 'nt-grupo' }, [el('h3', { class: 'nt-grupo-titulo', text: grupo[0] }), ul]));
    });
    avisoPendencias.querySelector('.nt-abrir').textContent = pendentesTarefas.length ? 'Abrir agenda e tarefas' : 'Abrir lista de compras';
    avisoPendencias.hidden = avisoDispensado || aberto;
  }

  // tela cheia do navegador (a camada já cobre a janela toda; isto tira também a barra do navegador)
  var fsProprio = false;
  function fsAtivo() { return !!(document.fullscreenElement || document.webkitFullscreenElement); }
  function fsEntrar() { try { var e = document.documentElement, f = e.requestFullscreen || e.webkitRequestFullscreen; if (f) { fsProprio = true; var r = f.call(e); if (r && r.catch) r.catch(function () { fsProprio = false; }); } } catch (_) { fsProprio = false; } }
  function fsSair() { try { if (fsAtivo()) { var f = document.exitFullscreen || document.webkitExitFullscreen, r = f && f.call(document); if (r && r.catch) r.catch(function () { /* ok */ }); } } catch (_) { /* ok */ } fsProprio = false; }
  function instalado() { try { return !!(window.matchMedia && (window.matchMedia('(display-mode: standalone)').matches || window.matchMedia('(display-mode: fullscreen)').matches)); } catch (_) { return false; } }
  function celular() { try { return window.matchMedia('(pointer:coarse)').matches || window.innerWidth < 700; } catch (_) { return false; } }
  function vibrar(ms) { try { if (navigator.vibrate) navigator.vibrate(ms); } catch (_) { /* sem vibração: tudo bem */ } }
  // dica de gestos: aparece uma única vez no celular, quando já há algo para deslizar
  function dicaToque() {
    if (!celular() || !itens.length) return;
    try { if (localStorage.getItem('paulus.notas.dica')) return; localStorage.setItem('paulus.notas.dica', '1'); } catch (_) { return; }
    status('Dica: deslize um item para a direita para concluir ou para a esquerda para apagar.');
  }
  function prefFs() { try { return localStorage.getItem('paulus.notas.fs') !== '0'; } catch (_) { return true; } }
  function salvarPrefFs(v) { try { localStorage.setItem('paulus.notas.fs', v ? '1' : '0'); } catch (_) { /* sem armazenamento: tudo bem */ } }
  function marcarFs() { if (!P.fs) return; var a = fsAtivo(); if (!a) fsProprio = false; P.fs.setAttribute('aria-pressed', String(a)); P.fs.innerHTML = icone(a ? 'reduzir' : 'expandir'); P.fs.title = a ? 'Sair da tela cheia do navegador' : 'Tela cheia do navegador'; }

  function marcarLinha(r, feito) {   // checkbox, toque no texto e deslize passam por aqui
    r._f = feito; r._c.checked = feito; r.classList.toggle('feito', feito); vibrar(8);
    return alternar(r._it, feito).then(ok, erro);
  }
  // Deslizar a linha: para a direita conclui (ou reabre), para a esquerda apaga (com Desfazer). Só dedo; a rolagem vertical segue normal.
  function ligarDeslize() {
    var L = P.nl, r0 = null, x0 = 0, y0 = 0, dx = 0, ativo = false, id = null, larg = 0, passou = 0;
    function limite() { return Math.min(112, Math.max(76, larg * 0.3)); }
    function limpar(r) { r.classList.remove('arrastando', 'sw-ok', 'sw-del', 'sw-pronto'); r.style.transform = ''; }
    L.addEventListener('pointerdown', function (e) {
      if (e.pointerType !== 'touch' || !e.isPrimary) return;
      var r = e.target.closest && e.target.closest('.ni-l');
      if (!r || r.classList.contains('editando') || e.target.closest('.ne-in')) return;
      r0 = r; x0 = e.clientX; y0 = e.clientY; dx = 0; ativo = false; id = e.pointerId; larg = r.offsetWidth || 320; passou = 0;
    });
    L.addEventListener('pointermove', function (e) {
      if (!r0 || e.pointerId !== id) return;
      var mx = e.clientX - x0, my = e.clientY - y0;
      if (!ativo) {
        if (Math.abs(my) > 12 && Math.abs(my) > Math.abs(mx)) { r0 = null; return; }   // era rolagem vertical
        if (Math.abs(mx) < 14 || Math.abs(mx) < Math.abs(my) * 1.5) return;
        ativo = true; r0.classList.add('arrastando'); try { r0.setPointerCapture(id); } catch (_) { /* ok */ }
      }
      dx = Math.max(-larg * 0.7, Math.min(larg * 0.7, mx));
      r0.style.transform = 'translateX(' + Math.round(dx) + 'px)';
      var lim = limite(), pass = dx >= lim ? 1 : dx <= -lim ? -1 : 0;
      r0.classList.toggle('sw-ok', dx > 6); r0.classList.toggle('sw-del', dx < -6); r0.classList.toggle('sw-pronto', !!pass);
      if (pass !== passou) { passou = pass; if (pass) vibrar(12); }
    });
    function fim(e) {
      if (!r0 || e.pointerId !== id) return;
      var r = r0, d = dx, era = ativo, lim = limite(), cancelado = e.type === 'pointercancel';
      r0 = null; ativo = false;
      if (!era) return;
      ultimoDeslize = Date.now(); limpar(r);
      if (cancelado || !r._it || !r.parentNode) return;
      if (d >= lim) marcarLinha(r, !r._it.feito);
      else if (d <= -lim) { vibrar(15); apagarComRecibo([r._it], 'Item apagado').then(function (rec) { okDesfazer(rec, 'Apagado.'); }, erro); }
    }
    L.addEventListener('pointerup', fim); L.addEventListener('pointercancel', fim);
    L.addEventListener('click', function (e) { if (Date.now() - ultimoDeslize < 400) { e.preventDefault(); e.stopPropagation(); } }, true);   // o dedo que desliza não "clica" no texto
  }

  function criarLinha(it) {
    var r = el('div', { class: 'ni-l', role: 'listitem' });
    r.innerHTML = '<input type="checkbox" class="nk"><label class="np-box"></label><label class="nt"></label><button type="button" class="ne" data-a="editar">' + icone('lapis') + '</button><button type="button" class="nx" data-a="apagar">' + icone('lixo') + '</button>';
    var cx = r.firstChild, id = 'nk-' + it.id;
    cx.id = id; r.children[1].htmlFor = id; r.children[2].htmlFor = id;
    r._c = cx; r._n = r.children[2]; r._e = r.children[3]; r._x = r.children[4];
    return r;
  }
  function atualizarLinha(r, it) {
    r._it = it;
    if (r._f !== it.feito) { r._f = it.feito; r.classList.toggle('feito', it.feito); r._c.checked = it.feito; }
    if (r._t !== it.texto) {
      r._t = it.texto; r._n.textContent = it.texto;
      r._e.setAttribute('aria-label', 'Editar ' + it.texto); r._x.setAttribute('aria-label', 'Apagar ' + it.texto);
      r._e.title = 'Editar'; r._x.title = 'Apagar';
    }
  }
  function desenhar() {
    if (!painel || !aberto) return;
    var cont = { tarefas: 0, compras: 0 }, total = 0, feitos = 0, pend = [], conc = [], i, it, s;
    for (i = 0; i < itens.length; i++) {
      it = itens[i];
      if (!it.feito && cont[it.lista] !== undefined) cont[it.lista]++;
      if (it.lista !== lista) continue;
      total++; if (it.feito) feitos++;
      s = situacao(it);
      if (filtro === 'pendentes' && s) continue;
      if (filtro === 'concluidas' && !s) continue;
      if (busca && chave(it).indexOf(busca) < 0) continue;
      (s ? conc : pend).push(it);
    }
    var visiveis = pend.concat(conc), pendTotal = total - feitos, pct = total ? feitos / total : 0, ehTarefa = lista === 'tarefas';
    P.visiveis = visiveis;
    if (P.busca) { var vb = !celular() || total >= 8 || !!busca; if (P.busca.hidden === vb) P.busca.hidden = !vb; }   // no celular a busca só ocupa espaço quando a lista é longa
    txt(P.h, ehTarefa ? 'Agenda e tarefas' : 'Lista de compras');
    txt(P.sub, plural(pendTotal, 'pendente', 'pendentes') + ' · ' + plural(feitos, 'concluída', 'concluídas'));
    P.tabs.forEach(function (t) { var sel = t.getAttribute('data-lista') === lista; if (t.getAttribute('aria-pressed') !== String(sel)) t.setAttribute('aria-pressed', String(sel)); txt(t.lastChild, String(cont[t.getAttribute('data-lista')])); });
    P.barra.firstChild.style.transform = 'scaleX(' + pct.toFixed(3) + ')'; P.barra.setAttribute('aria-valuenow', String(Math.round(pct * 100)));
    txt(P.pt, total ? feitos + ' de ' + total + ' concluídas (' + Math.round(pct * 100) + '%)' : 'Nada anotado ainda');
    var ph = celular() ? (ehTarefa ? 'Nova tarefa…' : 'Novo item…') : ehTarefa ? 'Nova tarefa — ex.: preparar a reunião' : 'Novo item — ex.: leite, pão e ovos';
    if (P.ni.placeholder !== ph) P.ni.placeholder = ph;
    P.chips.forEach(function (c) { var on = c.getAttribute('data-f') === filtro; if (c.getAttribute('aria-pressed') !== String(on)) c.setAttribute('aria-pressed', String(on)); });
    var pv = 0; pend.forEach(function (x) { if (!x.feito) pv++; });
    txt(P.todas, 'Concluir todas' + (pv ? ' (' + pv + ')' : '')); P.todas.disabled = !pv; P.limpar.disabled = !feitos;
    // reconcilia as linhas: reaproveita, move só o que mudou de lugar e remove o que sobrou (nada é recriado à toa)
    var L = P.nl, cur = L.firstElementChild, r;
    visiveis.forEach(function (x) {
      r = linhas.get(x.id);
      if (!r) { r = criarLinha(x); linhas.set(x.id, r); }
      if (!r.classList.contains('editando')) atualizarLinha(r, x); else r._it = x;
      if (r === cur) cur = cur.nextElementSibling; else L.insertBefore(r, cur);
    });
    while (cur) { var prox = cur.nextElementSibling; linhas.delete(cur._it.id); cur.remove(); cur = prox; }
    if (ultimoNovo) { var nr = linhas.get(ultimoNovo); ultimoNovo = null; if (nr && nr.parentNode === L) { nr.classList.add('novo'); nr.scrollIntoView({ block: 'nearest' }); setTimeout(function () { nr.classList.remove('novo'); }, 1000); } }
    var vazio = '';
    if (!visiveis.length) vazio = total ? (busca ? 'Nada encontrado para essa busca.' : filtro === 'concluidas' ? 'Nenhuma concluída ainda.' : 'Tudo concluído. 🎉') : (ehTarefa ? 'Ainda não há tarefas. Escreva uma acima ou diga: "anotar preparar a reunião na agenda".' : 'Nada na lista. Escreva um item acima ou diga: "adicionar leite e pão à lista".');
    P.nv.hidden = !vazio; txt(P.nv, vazio);
  }

  function trocarLista(l) { if (l === lista) return; lista = l; filtro = 'todas'; busca = ''; if (P.busca) P.busca.value = ''; linhasLimpar(); agendar(); if (P.ni) P.ni.focus(); }
  function linhasLimpar() { linhas.clear(); if (P.nl) P.nl.textContent = ''; }
  function adicionarDoPainel() {
    var t = separar(P.ni.value, lista === 'tarefas'); if (!t.length) return;
    P.ni.value = '';
    if (celular() && (document.activeElement === P.ni || (document.activeElement && document.activeElement.classList.contains('nb')))) P.ni.focus();   // adicionar vários seguidos sem fechar o teclado
    carregar().then(function () {
      var novos = ineditos(t, lista);
      if (!novos.length) { status('Já está na lista: ' + t.join(', ') + '.'); return; }
      return adicionarItens(novos, lista).then(function () { status('Adicionado: ' + novos.join(', ') + '.'); });
    }).then(null, function (e) { P.ni.value = t.join('; '); erro(e); });
  }
  function iniciarEdicao(r) {
    if (r.classList.contains('editando')) return;
    var inp = el('input', { type: 'text', class: 'ne-in', maxlength: '120', 'aria-label': 'Editar: ' + r._it.texto }), pronto = false;
    inp.value = r._it.texto; r.classList.add('editando'); r.insertBefore(inp, r._e); inp.focus(); inp.select();
    function fechar(salvar, voltarFoco) {
      if (pronto) return; pronto = true;
      var novo = inp.value; r.classList.remove('editando'); inp.remove();
      if (salvar) editarTexto(r._it, novo).then(null, erro);
      if (voltarFoco) r._e.focus();
    }
    inp.addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); fechar(true, true); } else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); fechar(false, true); } });
    inp.addEventListener('blur', function () { fechar(true, false); });
  }
  function criarPainel() {
    painel = el('div', { id: 'np', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Agenda e anotações', hidden: '' });
    painel.innerHTML =
      '<div class="np-top"><div class="np-id"><h2 class="np-h"></h2><p class="np-sub" aria-live="polite"></p></div><div class="np-bt">' +
      '<button type="button" class="np-ic" data-a="fs" aria-pressed="false"></button>' +
      '<button type="button" class="np-ic" data-a="fechar" aria-label="Fechar (Esc)" title="Fechar (Esc)">' + icone('fechar') + '</button></div></div>' +
      '<div class="np-corpo"><div class="np-lado">' +
      '<div class="np-tabs" role="group" aria-label="Tipo de anotação"><button type="button" class="np-tab" data-lista="tarefas" aria-pressed="true"><span>Agenda e tarefas</span><b>0</b></button><button type="button" class="np-tab" data-lista="compras" aria-pressed="false"><span>Lista de compras</span><b>0</b></button></div>' +
      '<div class="np-prog"><div class="np-barra" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-label="Progresso das concluídas"><i></i></div><p class="np-pt"></p></div>' +
      '<p class="np-dica">Enter adiciona · em tarefas, separe várias com ponto e vírgula (;) · clique no texto para concluir · Esc fecha</p></div>' +
      '<div class="np-main"><form class="np-add" autocomplete="off"><input type="text" class="ni" maxlength="400" enterkeyhint="send" autocapitalize="sentences" autocomplete="off" aria-label="Nova tarefa ou item de compras"><button type="submit" class="nb">Adicionar</button>' +
      '<button type="button" class="nd" data-a="ditar" title="Dite uma tarefa ou um item da categoria selecionada">' + icone('mic') + '<span>Ditar</span></button></form>' +
      '<div class="np-filtros"><div class="np-chips" role="group" aria-label="Filtrar"><button type="button" class="np-chip" data-f="todas" aria-pressed="true">Todas</button><button type="button" class="np-chip" data-f="pendentes" aria-pressed="false">Pendentes</button><button type="button" class="np-chip" data-f="concluidas" aria-pressed="false">Concluídas</button></div>' +
      '<input type="search" class="np-busca" maxlength="60" placeholder="Buscar…" aria-label="Buscar nas anotações" enterkeyhint="search"></div>' +
      '<div class="nl" role="list"></div><p class="nv" hidden></p>' +
      '<div class="np-rodape"><button type="button" class="nd" data-a="todas">' + '</button><button type="button" class="nd" data-a="limpar">Apagar concluídas</button><p class="ns" role="status" aria-live="polite"></p></div></div></div>';
    var q = function (s) { return painel.querySelector(s); };
    P = { h: q('.np-h'), sub: q('.np-sub'), fs: q('[data-a=fs]'), tabs: [].slice.call(painel.querySelectorAll('.np-tab')), barra: q('.np-barra'), pt: q('.np-pt'), ni: q('.ni'), chips: [].slice.call(painel.querySelectorAll('.np-chip')), busca: q('.np-busca'), nl: q('.nl'), nv: q('.nv'), todas: q('[data-a=todas]'), limpar: q('[data-a=limpar]'), ns: q('.ns'), visiveis: [] };
    marcarFs();
    painel.addEventListener('click', function (e) {
      var b = e.target.closest && e.target.closest('[data-a],[data-lista],[data-f]'); if (!b || !painel.contains(b)) return;
      var a = b.getAttribute('data-a');
      if (b.hasAttribute('data-lista')) return trocarLista(b.getAttribute('data-lista'));
      if (b.hasAttribute('data-f')) { filtro = b.getAttribute('data-f'); return agendar(); }
      var r = b.closest('.ni-l');
      if (a === 'fechar') mostrar(false);
      else if (a === 'fs') { if (fsAtivo()) { salvarPrefFs(false); fsSair(); } else { salvarPrefFs(true); fsEntrar(); } }
      else if (a === 'ditar') { if (cfg.ditar) { status('Fale agora: eu anoto na categoria selecionada.'); cfg.ditar(); } }
      else if (a === 'editar' && r) iniciarEdicao(r);
      else if (a === 'apagar' && r) apagarComRecibo([r._it], 'Item apagado').then(function (rec) { okDesfazer(rec, 'Apagado.'); }, erro);
      else if (a === 'limpar') executar({ acao: 'apagar_feitos', lista: lista, origem: 'painel' }).then(function (t) { okDesfazer(reciboAtual, t); }, erro);
      else if (a === 'todas') {
        var alvo = P.visiveis.filter(function (x) { return !x.feito; });
        marcarVarios(alvo, true).then(function (m) { if (m.length) status(plural(m.length, 'item concluído.', 'itens concluídos.'), false, { rotulo: 'Desfazer', fazer: function () { return marcarVarios(m, false).then(function () { return 'Reabertos.'; }); } }); }, erro);
      }
    });
    painel.addEventListener('change', function (e) { var c = e.target; if (!c.classList || !c.classList.contains('nk')) return; var r = c.closest('.ni-l'); if (!r) return; marcarLinha(r, c.checked); });   // o risco no texto aparece no mesmo instante do clique
    ligarDeslize();
    P.busca.addEventListener('input', function () { busca = simples(P.busca.value.trim()); agendar(); });
    painel.querySelector('.np-add').addEventListener('submit', function (e) { e.preventDefault(); adicionarDoPainel(); });
    document.body.appendChild(painel);
    window.addEventListener('popstate', function () { if (aberto && histMarcado) { histMarcado = false; mostrar(false); } });   // botão/gesto Voltar do Android fecha o painel em vez de sair do app
    document.addEventListener('fullscreenchange', marcarFs); document.addEventListener('webkitfullscreenchange', marcarFs);
    document.addEventListener('keydown', function (e) {
      if (!aberto) return;
      var alvo = e.target;
      if (e.key === 'Escape') {
        if (alvo && alvo.classList && alvo.classList.contains('ne-in')) return;   // a edição trata o próprio Esc
        e.preventDefault(); e.stopPropagation();
        if (alvo === P.busca && P.busca.value) { P.busca.value = ''; busca = ''; agendar(); return; }
        mostrar(false); return;
      }
      if (e.key === 'Tab') {   // o foco fica preso no painel
        var f = [].filter.call(painel.querySelectorAll('button:not([disabled]),input:not([disabled]),[tabindex="0"]'), function (x) { return x.offsetParent !== null; });
        if (!f.length) return;
        var p = f.indexOf(document.activeElement);
        if (e.shiftKey && p <= 0) { e.preventDefault(); f[f.length - 1].focus(); } else if (!e.shiftKey && (p < 0 || p === f.length - 1)) { e.preventDefault(); f[0].focus(); }
      }
    }, true);
  }
  function mostrar(v) {
    if (!painel) criarPainel();
    var abrir = typeof v === 'boolean' ? v : !aberto;
    if (abrir === aberto) { if (abrir && P.ni && !celular()) P.ni.focus(); return; }
    aberto = abrir; painel.hidden = !aberto;
    if (aberto && celular() && !histMarcado) { try { history.pushState({ paulusNotas: 1 }, ''); histMarcado = true; } catch (_) { /* sem histórico: o X fecha */ } }
    else if (!aberto && histMarcado) { histMarcado = false; try { if (history.state && history.state.paulusNotas) history.back(); } catch (_) { /* ok */ } }
    var b = document.getElementById('nt'); if (b) { b.setAttribute('aria-expanded', String(aberto)); b.classList.toggle('on', aberto); }
    if (aberto) {
      focoAntes = document.activeElement;
      if (avisoPendencias) avisoPendencias.hidden = true;
      if (!celular() && prefFs() && !fsAtivo() && !instalado()) fsEntrar();
      desenhar();
      if (!carregado) carregar().then(function () { ok(); dicaToque(); }, erro); else { if (Date.now() - ultimaCarga > 45000) recarregar(); dicaToque(); }
      if (!celular()) P.ni.focus();   // no celular, não abre o teclado sozinho
    } else {
      if (fsProprio) fsSair();
      if (avisoPendencias) { assinaturaAviso = ''; notificarPendencias(); }
      if (focoAntes && focoAntes.focus) { try { focoAntes.focus(); } catch (_) { /* ok */ } } focoAntes = null;
    }
  }
  function init(o) {
    cfg = o || {};
    var b = document.getElementById('nt'); if (b) b.addEventListener('click', function () { mostrar(); });
    document.addEventListener('visibilitychange', function () { if (!document.hidden && aberto && Date.now() - ultimaCarga > 45000) recarregar(); });
    // O script só é carregado depois da autenticação; o aviso é do próprio app, não é uma notificação do sistema.
    carregar().then(null, function () { /* a consola continua utilizável; o painel pode tentar carregar novamente */ });
  }

  window.PaulusNotas = { itens: function () { return itens.map(function (i) { return { texto: i.texto, lista: i.lista, feito: !!i.feito }; }); }, recibo: function () { return reciboAtual; }, init: init, interpretar: interpretar, executar: executar, abrir: mostrar, _simples: simples };
})();
