// Mini-app em HTML único, gerado NO APARELHO, sem IA, sem rede e sem cota ("crie um app de checklist de visita com: documentos; endereço; ...").
// A pessoa recebe um arquivo .html que abre em qualquer navegador, funciona offline e não envia nada a lugar nenhum.
//
// Modelos: renda per capita, checklist, contador/placar, sorteio, cronômetro/temporizador, lista de presença e ficha (campos → texto).
// O texto da frase só PREENCHE o modelo (título, itens, minutos); o código do app é sempre o do modelo, nunca texto da pessoa. Todo texto
// vai para o HTML escapado e para o script como JSON com "<" escapado. validarMiniApp confere o resultado (sem rede, sem eval, tamanho).
//
// Só reconhece quando o pedido deixa claro que é um APP/ferramenta (verbo de criar + nome do modelo, ou palavra "app/ferramenta/página"
// com o modelo). "faça um checklist de visita" sem a palavra app continua indo à IA, que escreve o texto do checklist.

export const MAX_BYTES_MINIAPP = 60000;
const MINI_MAX_ITENS = 30;
const MINI_MAX_ITEM = 60;

// bytes em UTF-8 sem depender de TextEncoder (que falta em alguns ambientes de teste)
function miniBytes(s) { let n = 0; for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); n += c < 0x80 ? 1 : c < 0x800 ? 2 : (c >= 0xd800 && c <= 0xdbff) ? (i++, 4) : 3; } return n; }
function miniSem(s) { return String(s == null ? '' : s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase(); }

const MINI_VERBO = /\b(faca|faz|fazer|crie|cria|criar|monte|montar|gere|gerar|construa|construir|desenvolva|programe|preciso de|quero|me d[aeê])\b/;
const MINI_APP = /\b(app|apps|aplicativo|miniapp|mini app|mini-app|html|pagina|ferramenta|site|programinha|pagina web)\b/;

// modelo → { chave: gatilho, exigeApp: precisa da palavra "app/ferramenta/..." junto, titulo }
const MINI_MODELOS = [
  { id: 'renda', re: /\brenda per capita\b/, exigeApp: false, titulo: 'Renda per capita', extra: /\bcalculadora\b|\bcalcular\b/ },
  { id: 'checklist', re: /\b(checklist|lista de verificacao|lista de conferencia)\b/, exigeApp: true, titulo: 'Checklist' },
  { id: 'presenca', re: /\b(lista de presenca|chamada)\b/, exigeApp: true, titulo: 'Lista de presença' },
  { id: 'sorteio', re: /\b(sorteador|sorteio|sortear)\b/, exigeApp: false, titulo: 'Sorteio' },
  { id: 'cronometro', re: /\b(cronometro|temporizador|timer)\b/, exigeApp: false, titulo: 'Cronômetro' },
  { id: 'contador', re: /\b(contador|placar)\b/, exigeApp: false, titulo: 'Contador' },
  { id: 'ficha', re: /\b(formulario|ficha)\b/, exigeApp: true, titulo: 'Ficha' }
];

function miniLimparItem(s) {
  return String(s).replace(/[<>`]/g, '').replace(/\s+/g, ' ').trim().replace(/[.:]+$/, '').slice(0, MINI_MAX_ITEM).trim();
}

// Itens: o que vem depois de ":" ou de "com (os) itens/campos/nomes...", separado por ";", vírgula, quebra de linha ou " e " final.
function miniLerItens(original) {
  const t = String(original);
  let resto = '';
  const m2 = /:\s*([\s\S]+)$/.exec(t);
  if (m2) resto = m2[1];
  else {
    const m = /\b(?:com|contendo|incluindo|tendo)\s+(?:(?:os|as|o|a)\s+)?(?:(?:itens|item|campos|campo|nomes|participantes|contadores|categorias|pessoas)\s*)?:?\s*([\s\S]+)$/i.exec(t);
    if (m) resto = m[1];
  }
  if (!resto) return [];
  // ";" e quebra de linha separam itens inteiros (podem ter " e " dentro). Só em lista por vírgula ou sem separador o " e " final separa o último item.
  let partes;
  if (/[;\n]/.test(resto)) partes = resto.split(/[;\n]/);
  else {
    partes = resto.split(/,(?!\d)/);
    const u = partes[partes.length - 1].trim(), e = /^(.*\S)\s+e\s+(\S.*)$/i.exec(u);
    if (e && !/\d\s*e\s*\d/.test(u)) partes.splice(partes.length - 1, 1, e[1], e[2]);
  }
  const vistos = new Set(), out = [];
  for (const p of partes) {
    const it = miniLimparItem(p.replace(/^[-*•\d.)\s]+/, ''));
    if (!it || vistos.has(miniSem(it))) continue;
    vistos.add(miniSem(it)); out.push(it);
    if (out.length >= MINI_MAX_ITENS) break;
  }
  return out;
}

// Título: "de/para/da/do <assunto>" logo depois do nome do modelo, até "com" ou ":".
function miniLerTitulo(original, modelo) {
  const m = new RegExp('(?:' + modelo.re.source.replace(/\\b/g, '') + ')[^,;:]*?\\b(?:de|para|da|do|dos|das)\\s+([^:;,]+?)(?=\\s+(?:com|contendo|incluindo|tendo)\\b|[:;,]|$)', 'i').exec(miniSem(original));
  if (!m) return modelo.titulo;
  const cap = m[m.length - 1];   // o gatilho do modelo pode ter um grupo próprio: o assunto é sempre o último
  // volta ao texto original (com acento) pela posição: o NFD só tira marcas, então os índices batem quando o texto é pré-composto
  const ini = m.index + m[0].length - cap.length;
  const mesmoTamanho = String(original).normalize('NFD').replace(/[\u0300-\u036f]/g, '').length === String(original).length;
  const t = miniLimparItem(mesmoTamanho ? String(original).slice(ini, ini + cap.length) : cap);
  return t ? (modelo.titulo + ': ' + t.charAt(0).toUpperCase() + t.slice(1)).slice(0, 70) : modelo.titulo;
}

function miniLerMinutos(original) {
  const m = /(\d{1,3})\s*(?:min\b|minutos?)/i.exec(String(original));
  const n = m ? parseInt(m[1], 10) : 0;
  return n >= 1 && n <= 180 ? n : 0;
}

// Devolve { modelo, titulo, itens, minutos } ou null. Não decide nada sobre dado pessoal: o filtro do Paulus roda antes.
export function pedidoDeMiniApp(texto) {
  const original = String(texto || '').trim();
  if (!original || original.length > 600) return null;
  const t = miniSem(original);
  if (!MINI_VERBO.test(t)) return null;
  const app = MINI_APP.test(t);
  for (const m of MINI_MODELOS) {
    if (!m.re.test(t)) continue;
    if (m.id === 'renda') { if (!(app || m.extra.test(t))) continue; }
    else if (m.exigeApp && !app) continue;
    else if (!m.exigeApp && !app && !/\b(app|aplicativo|ferramenta|calculadora|um|uma)\b/.test(t)) continue;
    return { modelo: m.id, titulo: miniLerTitulo(original, m), itens: miniLerItens(original), minutos: m.id === 'cronometro' ? miniLerMinutos(original) : 0 };
  }
  return null;
}

// ---------------------------------------------------------------- HTML
function miniEsc(s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
function miniJson(o) { return JSON.stringify(o).replace(/</g, '\\u003c').replace(/>/g, '\\u003e').replace(/&/g, '\\u0026').replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029'); }

const MINI_CSS = ':root{--bg:#f6f8fa;--pn:#fff;--tx:#14202b;--mu:#5b6b7a;--ac:#0b6e8a;--ac2:#e3f3f8;--bd:#d3dce4;--ok:#1a7f4b}' +
  '@media(prefers-color-scheme:dark){:root{--bg:#0d1620;--pn:#142231;--tx:#e6eef5;--mu:#9bb0c2;--ac:#4fc3e0;--ac2:#10303c;--bd:#27405a;--ok:#5fd39a}}' +
  '*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--tx);font:16px/1.5 system-ui,-apple-system,Segoe UI,Roboto,sans-serif}' +
  'main{max-width:640px;margin:0 auto;padding:16px 16px 40px}h1{font-size:1.35rem;margin:8px 0 14px}' +
  '.pn{background:var(--pn);border:1px solid var(--bd);border-radius:12px;padding:14px;margin:0 0 12px}' +
  'label{display:block;font-weight:600;margin:10px 0 4px}input,textarea,select{width:100%;font:inherit;color:inherit;background:var(--bg);border:1px solid var(--bd);border-radius:8px;padding:10px;min-height:44px}' +
  'textarea{min-height:110px;resize:vertical}button{font:inherit;font-weight:600;min-height:44px;padding:8px 16px;border-radius:10px;border:1px solid var(--ac);background:var(--ac);color:#fff;cursor:pointer}' +
  'button.s{background:transparent;color:var(--ac)}button:focus-visible,input:focus-visible,textarea:focus-visible{outline:3px solid var(--ac);outline-offset:2px}' +
  '.ln{display:flex;gap:8px;align-items:center;flex-wrap:wrap}.ln>input{flex:1;min-width:0}.it{display:flex;gap:10px;align-items:center;padding:8px 0;border-bottom:1px solid var(--bd)}' +
  '.it input[type=checkbox]{width:24px;height:24px;min-height:0;flex:none}.it span{flex:1;overflow-wrap:anywhere}.it.f span{text-decoration:line-through;color:var(--mu)}' +
  '.g{font-size:2.4rem;font-weight:700;text-align:center;margin:8px 0;font-variant-numeric:tabular-nums}.m{color:var(--mu);font-size:.9rem}.ok{color:var(--ok);font-weight:700}' +
  '.res{font-size:1.15rem;margin:10px 0;overflow-wrap:anywhere}.ac{display:flex;gap:8px;flex-wrap:wrap;margin-top:10px}footer{color:var(--mu);font-size:.8rem;margin-top:18px}' +
  '@media print{body{background:#fff;color:#000}button,.np{display:none!important}.pn{border-color:#999}}';

function miniPagina(titulo, corpo, script, slug, init) {
  return '<!doctype html>\n<html lang="pt-BR">\n<head>\n<meta charset="utf-8">\n<meta name="viewport" content="width=device-width,initial-scale=1">\n' +
    '<meta http-equiv="Content-Security-Policy" content="default-src \'none\'; style-src \'unsafe-inline\'; script-src \'unsafe-inline\'; img-src data:">\n' +
    '<title>' + miniEsc(titulo) + '</title>\n<style>' + MINI_CSS + '</style>\n</head>\n<body>\n<main>\n<h1>' + miniEsc(titulo) + '</h1>\n' + corpo +
    '\n<footer class="np">Feito pelo Paulus. Funciona sem internet e não envia nada: o que você digita fica neste aparelho.</footer>\n</main>\n' +
    '<script>\n"use strict";\nvar INIT=' + miniJson(init) + ',CH="paulus-miniapp-' + slug + '";\n' + MINI_HELPERS + script + '\n</script>\n</body>\n</html>\n';
}

const MINI_HELPERS =
  'function $(i){return document.getElementById(i)}\n' +
  'function guardar(o){try{localStorage.setItem(CH,JSON.stringify(o))}catch(e){}}\n' +
  'function ler(){try{var s=localStorage.getItem(CH);return s?JSON.parse(s):null}catch(e){return null}}\n' +
  'function copiar(t,av){var ok=function(){if(av)av.textContent="Copiado."};var no=function(){if(av)av.textContent="Não consegui copiar; selecione e copie à mão."};' +
  'try{navigator.clipboard.writeText(t).then(ok,no)}catch(e){no()}}\n' +
  'function num(s){s=String(s).replace(/R\\$|\\s/g,"");if(!s)return NaN;if(s.indexOf(",")>=0)s=s.replace(/\\./g,"").replace(",",".");else if(/^\\d{1,3}(\\.\\d{3})+$/.test(s))s=s.replace(/\\./g,"");return Number(s)}\n' +
  'function brl(n){return n.toLocaleString("pt-BR",{style:"currency",currency:"BRL"})}\n' +
  'function sorteio(n){var a=new Uint32Array(1),lim=Math.floor(4294967296/n)*n;do{crypto.getRandomValues(a)}while(a[0]>=lim);return a[0]%n}\n' +
  'function el(t,c,x){var e=document.createElement(t);if(c)e.className=c;if(x!=null)e.textContent=x;return e}\n';

const MINI_CORPO = {
  renda:
    '<div class="pn"><label for="rendas">Rendas da família (uma por linha ou separadas por ponto e vírgula)</label>' +
    '<textarea id="rendas" placeholder="1.412,00&#10;800,00"></textarea>' +
    '<label for="pess">Número de pessoas na família</label><input id="pess" type="number" min="1" step="1" inputmode="numeric">' +
    '<label for="ref">Comparar com este valor (R$, opcional)</label><input id="ref" inputmode="decimal" placeholder="digite o valor de referência vigente">' +
    '<div class="ac"><button id="calc" type="button">Calcular</button><button id="lim" type="button" class="s">Limpar</button></div></div>' +
    '<div class="pn" aria-live="polite"><div id="res" class="res">Preencha os campos e toque em Calcular.</div><div id="det" class="m"></div></div>' +
    '<p class="m">Só faz a conta (renda total ÷ pessoas). Confira na norma vigente quais rendas entram e qual é o valor de referência.</p>',
  checklist:
    '<div class="pn"><div class="ln"><input id="novo" placeholder="Novo item" maxlength="80" aria-label="Novo item"><button id="add" type="button">Adicionar</button></div></div>' +
    '<div class="pn"><div id="lista"></div><p id="prog" class="m" aria-live="polite"></p>' +
    '<div class="ac np"><button id="zer" type="button" class="s">Desmarcar tudo</button><button id="cop" type="button" class="s">Copiar como texto</button><button id="imp" type="button" class="s">Imprimir</button></div><p id="av" class="m"></p></div>',
  presenca:
    '<div class="pn np"><label for="nomes">Nomes (um por linha)</label><textarea id="nomes"></textarea>' +
    '<label for="dia">Data</label><input id="dia" type="date"><div class="ac"><button id="mon" type="button">Montar lista</button></div></div>' +
    '<div class="pn"><div id="lista"></div><p id="prog" class="m" aria-live="polite"></p>' +
    '<div class="ac np"><button id="cop" type="button" class="s">Copiar resumo</button><button id="imp" type="button" class="s">Imprimir</button></div><p id="av" class="m"></p></div>',
  contador:
    '<div class="pn"><div id="lista"></div><div class="ln np" style="margin-top:10px"><input id="novo" placeholder="Novo contador" maxlength="60" aria-label="Novo contador"><button id="add" type="button">Adicionar</button></div></div>' +
    '<div class="pn"><div class="m">Total</div><div id="tot" class="g" aria-live="polite">0</div><div class="ac np"><button id="zer" type="button" class="s">Zerar tudo</button><button id="cop" type="button" class="s">Copiar resumo</button></div><p id="av" class="m"></p></div>',
  sorteio:
    '<div class="pn"><label for="nomes">Nomes (um por linha)</label><textarea id="nomes"></textarea>' +
    '<label for="qtd">Quantos sortear</label><input id="qtd" type="number" min="1" value="1" inputmode="numeric">' +
    '<div class="ac"><button id="sor" type="button">Sortear</button><button id="emb" type="button" class="s">Embaralhar a ordem</button><button id="rep" type="button" class="s">Recomeçar</button></div></div>' +
    '<div class="pn" aria-live="polite"><div id="res" class="res">O resultado aparece aqui.</div><div id="ja" class="m"></div></div>',
  cronometro:
    '<div class="pn"><div id="tela" class="g" aria-live="off">00:00</div><div id="est" class="m" style="text-align:center" aria-live="polite"></div>' +
    '<div class="ln np"><label for="min" style="margin:0">Minutos</label><input id="min" type="number" min="1" max="180" inputmode="numeric" style="max-width:110px"><select id="modo" aria-label="Modo" style="max-width:190px"><option value="t">Temporizador (contagem regressiva)</option><option value="c">Cronômetro (conta para cima)</option></select></div>' +
    '<div class="ac np"><button id="ini" type="button">Iniciar</button><button id="pau" type="button" class="s">Pausar</button><button id="zer" type="button" class="s">Zerar</button></div></div>',
  ficha:
    '<div class="pn" id="campos"></div><div class="pn np"><div class="ac"><button id="cop" type="button">Copiar como texto</button><button id="imp" type="button" class="s">Imprimir</button><button id="lim" type="button" class="s">Limpar</button></div><p id="av" class="m"></p>' +
    '<p class="m">Esta ficha não guarda nada: ao fechar a página, o que foi digitado some. Não coloque dados de pessoas atendidas em arquivo que circula.</p></div>'
};

const MINI_SCRIPT = {
  renda:
    'function somar(){var p=$("rendas").value.split(/[;\\n]/),s=0,n=0;for(var i=0;i<p.length;i++){if(!p[i].trim())continue;var v=num(p[i]);if(isNaN(v)||v<0)return null;s+=v;n++}return{soma:s,n:n}}\n' +
    '$("calc").onclick=function(){var r=somar(),pe=parseInt($("pess").value,10),res=$("res"),det=$("det");det.textContent="";' +
    'if(!r){res.textContent="Há um valor de renda que não entendi. Use números como 1.412,00.";return}' +
    'if(!pe||pe<1){res.textContent="Informe quantas pessoas há na família (1 ou mais).";return}' +
    'var pc=r.soma/pe;res.textContent="Renda per capita: "+brl(pc);det.textContent=brl(r.soma)+" ÷ "+pe+" pessoa"+(pe>1?"s":"")+(r.n?" ("+r.n+" renda"+(r.n>1?"s":"")+" somada"+(r.n>1?"s":"")+")":"");' +
    'var rf=$("ref").value.trim();if(rf){var v=num(rf);if(!isNaN(v)){var d=document.createElement("div");d.textContent=pc<v?"Fica abaixo de "+brl(v)+".":pc>v?"Fica acima de "+brl(v)+".":"É igual a "+brl(v)+".";det.appendChild(d)}}};\n' +
    '$("lim").onclick=function(){$("rendas").value="";$("pess").value="";$("ref").value="";$("res").textContent="Preencha os campos e toque em Calcular.";$("det").textContent=""};\n',
  checklist:
    'var itens=(ler()||{itens:INIT.itens.map(function(t){return{t:t,f:false}})}).itens;\n' +
    'function salvar(){guardar({itens:itens})}\n' +
    'function pintar(){var L=$("lista");L.textContent="";var f=0;itens.forEach(function(it,i){var d=el("div","it"+(it.f?" f":""));var c=document.createElement("input");c.type="checkbox";c.checked=it.f;c.setAttribute("aria-label",it.t);' +
    'c.onchange=function(){it.f=c.checked;salvar();pintar()};var s=el("span",null,it.t);var b=el("button","s","Remover");b.className="s np";b.setAttribute("aria-label","Remover "+it.t);b.onclick=function(){itens.splice(i,1);salvar();pintar()};' +
    'd.appendChild(c);d.appendChild(s);d.appendChild(b);L.appendChild(d);if(it.f)f++});' +
    '$("prog").textContent=itens.length?f+" de "+itens.length+" feitos"+(f===itens.length?". Tudo conferido.":""):"Nenhum item ainda. Adicione acima."}\n' +
    'function adicionar(){var v=$("novo").value.trim().slice(0,80);if(!v)return;itens.push({t:v,f:false});$("novo").value="";salvar();pintar();$("novo").focus()}\n' +
    '$("add").onclick=adicionar;$("novo").onkeydown=function(e){if(e.key==="Enter"){e.preventDefault();adicionar()}};\n' +
    '$("zer").onclick=function(){itens.forEach(function(i){i.f=false});salvar();pintar()};\n' +
    '$("cop").onclick=function(){copiar(document.title+"\\n"+itens.map(function(i){return(i.f?"[x] ":"[ ] ")+i.t}).join("\\n"),$("av"))};\n' +
    '$("imp").onclick=function(){window.print()};pintar();\n',
  presenca:
    'var est=ler()||{nomes:INIT.itens.join("\\n"),dia:"",lista:[]};\n' +
    '$("nomes").value=est.nomes;$("dia").value=est.dia||new Date().toISOString().slice(0,10);\n' +
    'function salvar(){guardar(est)}\n' +
    'function pintar(){var L=$("lista");L.textContent="";var p=0;est.lista.forEach(function(it){var d=el("div","it"+(it.p?"":""));var c=document.createElement("input");c.type="checkbox";c.checked=it.p;c.setAttribute("aria-label","Presente: "+it.n);' +
    'c.onchange=function(){it.p=c.checked;salvar();pintar()};d.appendChild(c);d.appendChild(el("span",null,it.n));L.appendChild(d);if(it.p)p++});' +
    '$("prog").textContent=est.lista.length?p+" presentes de "+est.lista.length+" ("+(est.lista.length-p)+" ausentes)":"Digite os nomes e toque em Montar lista."}\n' +
    '$("mon").onclick=function(){est.nomes=$("nomes").value;est.dia=$("dia").value;var vistos={};est.lista=est.nomes.split("\\n").map(function(s){return s.trim().slice(0,80)}).filter(function(s){if(!s||vistos[s])return false;vistos[s]=1;return true}).slice(0,200).map(function(n){return{n:n,p:false}});salvar();pintar()};\n' +
    '$("cop").onclick=function(){var d=$("dia").value.split("-").reverse().join("/"),p=est.lista.filter(function(i){return i.p}),a=est.lista.filter(function(i){return!i.p});' +
    'copiar(document.title+" — "+d+"\\nPresentes ("+p.length+"): "+(p.map(function(i){return i.n}).join(", ")||"—")+"\\nAusentes ("+a.length+"): "+(a.map(function(i){return i.n}).join(", ")||"—"),$("av"))};\n' +
    '$("imp").onclick=function(){window.print()};pintar();\n',
  contador:
    'var cs=(ler()||{cs:INIT.itens.map(function(n){return{n:n,v:0}})}).cs;\n' +
    'function salvar(){guardar({cs:cs})}\n' +
    'function pintar(){var L=$("lista");L.textContent="";var t=0;cs.forEach(function(c,i){t+=c.v;var d=el("div","it");d.appendChild(el("span",null,c.n));var m=el("button","s","−");m.setAttribute("aria-label","Diminuir "+c.n);m.onclick=function(){if(c.v>0)c.v--;salvar();pintar()};' +
    'var v=el("strong",null,String(c.v));v.style.minWidth="2.5em";v.style.textAlign="center";v.style.fontSize="1.4rem";var p=el("button",null,"+");p.setAttribute("aria-label","Aumentar "+c.n);p.onclick=function(){c.v++;salvar();pintar()};' +
    'var r=el("button","s np","✕");r.setAttribute("aria-label","Remover "+c.n);r.onclick=function(){cs.splice(i,1);salvar();pintar()};d.appendChild(m);d.appendChild(v);d.appendChild(p);d.appendChild(r);L.appendChild(d)});$("tot").textContent=String(t)}\n' +
    'function adicionar(){var v=$("novo").value.trim().slice(0,60);if(!v)return;cs.push({n:v,v:0});$("novo").value="";salvar();pintar()}\n' +
    '$("add").onclick=adicionar;$("novo").onkeydown=function(e){if(e.key==="Enter"){e.preventDefault();adicionar()}};\n' +
    '$("zer").onclick=function(){if(!confirm("Zerar todos os contadores?"))return;cs.forEach(function(c){c.v=0});salvar();pintar()};\n' +
    '$("cop").onclick=function(){copiar(document.title+"\\n"+cs.map(function(c){return c.n+": "+c.v}).join("\\n")+"\\nTotal: "+$("tot").textContent,$("av"))};pintar();\n',
  sorteio:
    'var feitos=[];$("nomes").value=INIT.itens.join("\\n");\n' +
    'function nomes(){var v={};return $("nomes").value.split("\\n").map(function(s){return s.trim()}).filter(function(s){if(!s||v[s])return false;v[s]=1;return true})}\n' +
    'function ja(){$("ja").textContent=feitos.length?"Já sorteados: "+feitos.join(", "):""}\n' +
    '$("sor").onclick=function(){var r=nomes().filter(function(n){return feitos.indexOf(n)<0}),q=Math.max(1,parseInt($("qtd").value,10)||1),sai=[];' +
    'if(!r.length){$("res").textContent="Todos já foram sorteados. Toque em Recomeçar.";return}' +
    'while(sai.length<q&&r.length){var k=sorteio(r.length);sai.push(r.splice(k,1)[0])}feitos=feitos.concat(sai);$("res").textContent=sai.join(", ");ja()};\n' +
    '$("emb").onclick=function(){var a=nomes();for(var i=a.length-1;i>0;i--){var j=sorteio(i+1),t=a[i];a[i]=a[j];a[j]=t}$("res").textContent=a.map(function(n,i){return(i+1)+". "+n}).join("  ")||"Digite os nomes."};\n' +
    '$("rep").onclick=function(){feitos=[];$("res").textContent="O resultado aparece aqui.";ja()};\n',
  cronometro:
    'var rod=false,fim=0,ini=0,acum=0,rest=0,tid=0;$("min").value=INIT.minutos||10;\n' +
    'function fmt(ms){var s=Math.max(0,Math.ceil(ms/1000)),h=Math.floor(s/3600),m=Math.floor(s%3600/60),x=s%60,p=function(n){return n<10?"0"+n:""+n};return(h?h+":":"")+p(m)+":"+p(x)}\n' +
    'function modo(){return $("modo").value}\n' +
    'function tela(){var t=$("tela");if(modo()==="t"){var r=rod?fim-Date.now():rest;t.textContent=fmt(r)}else{t.textContent=fmt((rod?Date.now()-ini:0)+acum)}document.title=t.textContent+" — "+INIT.titulo}\n' +
    'function bip(){try{var A=window.AudioContext||window.webkitAudioContext,c=new A(),o=c.createOscillator(),g=c.createGain();o.connect(g);g.connect(c.destination);g.gain.value=.15;o.frequency.value=880;o.start();setTimeout(function(){o.stop();c.close()},900)}catch(e){}}\n' +
    'function tic(){tela();if(modo()==="t"&&rod&&Date.now()>=fim){rod=false;rest=0;clearInterval(tid);$("est").textContent="Tempo esgotado.";tela();bip()}}\n' +
    'function zerar(){rod=false;clearInterval(tid);acum=0;rest=(parseInt($("min").value,10)||1)*60000;$("est").textContent="";tela()}\n' +
    '$("ini").onclick=function(){if(rod)return;if(modo()==="t"){if(rest<=0)rest=(parseInt($("min").value,10)||1)*60000;fim=Date.now()+rest}else{ini=Date.now()}rod=true;$("est").textContent=modo()==="t"?"Contando...":"Cronometrando...";clearInterval(tid);tid=setInterval(tic,200);tic()};\n' +
    '$("pau").onclick=function(){if(!rod)return;if(modo()==="t")rest=fim-Date.now();else acum+=Date.now()-ini;rod=false;clearInterval(tid);$("est").textContent="Pausado.";tela()};\n' +
    '$("zer").onclick=zerar;$("min").onchange=zerar;$("modo").onchange=zerar;zerar();\n',
  ficha:
    'var C=$("campos"),cs=INIT.itens.length?INIT.itens:["Data","Local","Observações"];\n' +
    'cs.forEach(function(n,i){var l=el("label",null,n);l.setAttribute("for","c"+i);var e=/observa|descri|relat|anota|motivo|encaminh/i.test(n)?document.createElement("textarea"):document.createElement("input");e.id="c"+i;C.appendChild(l);C.appendChild(e)});\n' +
    'function texto(){return document.title+"\\n"+cs.map(function(n,i){return n+": "+($("c"+i).value.trim()||"—")}).join("\\n")}\n' +
    '$("cop").onclick=function(){copiar(texto(),$("av"))};$("imp").onclick=function(){window.print()};\n' +
    '$("lim").onclick=function(){cs.forEach(function(n,i){$("c"+i).value=""})};\n'
};

// ---------------------------------------------------------------- API
// Gera { nome, titulo, html, bytes, modelo } a partir de { modelo, titulo, itens, minutos }.
export function gerarMiniApp(pedido) {
  const modelo = MINI_MODELOS.find(function (m) { return m.id === pedido.modelo; });
  if (!modelo) return null;
  const titulo = String(pedido.titulo || modelo.titulo).slice(0, 70);
  const itens = (pedido.itens || []).map(miniLimparItem).filter(Boolean).slice(0, MINI_MAX_ITENS);
  const padrao = { contador: ['Atendimentos'], checklist: [], presenca: [], sorteio: [], ficha: [] };
  const lista = itens.length ? itens : (padrao[modelo.id] || []);
  const slug = modelo.id + '-' + (miniSem(titulo).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'app');
  const html = miniPagina(titulo, MINI_CORPO[modelo.id], MINI_SCRIPT[modelo.id], slug, { titulo: titulo, itens: lista, minutos: pedido.minutos || 0 });
  return { nome: slug + '.html', titulo: titulo, html: html, bytes: miniBytes(html), modelo: modelo.id };
}

// Conferência do HTML antes de entregar (vale também para qualquer HTML que venha de fora no futuro): nada de rede, eval, frames, formulário que envia, nem tamanho absurdo.
const MINI_PROIBIDO = [
  [/https?:\/\//i, 'endereço de internet'], [/\/\/[a-z0-9.-]+\.[a-z]{2,}/i, 'endereço sem protocolo'],
  [/\b(fetch|XMLHttpRequest|WebSocket|EventSource|sendBeacon|importScripts|SharedWorker|ServiceWorker)\b/, 'acesso à rede'],
  [/\beval\s*\(|\bnew\s+Function\b|\bFunction\s*\(|\bimport\s*\(|document\.write/, 'execução dinâmica de código'],
  [/<\s*(iframe|object|embed|link|base|frame|applet|meta\s+http-equiv\s*=\s*["']?refresh)\b/i, 'elemento que carrega conteúdo externo'],
  [/<\s*form\b[^>]*\baction\s*=/i, 'formulário que envia dados'], [/\bsrc\s*=\s*["'](?!data:)/i, 'recurso externo (src)'], [/\bhref\s*=\s*["']/i, 'link'],
  [/\bwindow\.open\b|\blocation\s*[.=]|\bdocument\.cookie\b|\bnavigator\.sendBeacon\b/, 'navegação ou cookie']
];
export function validarMiniApp(html) {
  const problemas = [];
  const s = String(html || '');
  if (miniBytes(s) > MAX_BYTES_MINIAPP) problemas.push('arquivo grande demais');
  if (!/<meta http-equiv="Content-Security-Policy" content="default-src 'none'/.test(s)) problemas.push('falta a política de segurança');
  // a política só vale uma vez: o texto dela contém o apóstrofo de 'none', então procura os padrões fora dela
  const semCsp = s.replace(/<meta http-equiv="Content-Security-Policy"[^>]*>/, '');
  for (const par of MINI_PROIBIDO) if (par[0].test(semCsp)) problemas.push(par[1]);
  return { ok: problemas.length === 0, problemas: problemas };
}

const MINI_AVISO_ABRIR = 'Baixe o arquivo e abra no navegador (duplo toque no arquivo). Funciona sem internet.';
const MINI_NOME = { renda: 'calculadora de renda per capita', checklist: 'checklist', presenca: 'lista de presença', contador: 'contador', sorteio: 'sorteador', cronometro: 'cronômetro/temporizador', ficha: 'ficha' };

// Resposta para o Paulus: null se não for pedido de mini-app. Nunca lança.
export function respostaDeMiniApp(texto) {
  let p = null, app = null;
  try { p = pedidoDeMiniApp(texto); app = p ? gerarMiniApp(p) : null; } catch (e) { return null; }
  if (!app) return null;
  const v = validarMiniApp(app.html);
  if (!v.ok) return null;   // nunca entrega arquivo que não passou na conferência; o pedido segue para a IA
  const linhas = ['Montei um mini-app (' + MINI_NOME[app.modelo] + '): "' + app.titulo + '".', MINI_AVISO_ABRIR];
  if (p.itens.length && app.modelo !== 'renda' && app.modelo !== 'cronometro') linhas.push('Já veio com ' + p.itens.length + ' ' + (p.itens.length === 1 ? 'item' : 'itens') + ' da sua frase; dá para adicionar, remover e editar dentro do app.');
  else if (app.modelo === 'checklist' || app.modelo === 'presenca' || app.modelo === 'sorteio') linhas.push('Veio vazio: digite os itens dentro do app. Para já vir preenchido, peça de novo com "com: item 1; item 2; ...".');
  if (app.modelo === 'cronometro' && p.minutos) linhas.push('Começa em ' + p.minutos + ' minuto' + (p.minutos > 1 ? 's' : '') + '.');
  return {
    tipo: 'miniapp', texto: linhas.join('\n'), miniapp: { nome: app.nome, titulo: app.titulo, html: app.html, bytes: app.bytes, modelo: app.modelo },
    fontes: [], avisos: ['Gerado neste aparelho, sem IA e sem rede. O arquivo não envia dados a lugar nenhum.'], pergunta: '', docs: []
  };
}
