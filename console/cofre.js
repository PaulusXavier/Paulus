/* Cofre: cifra dados pessoais (ChaCha20-Poly1305; chave por PBKDF2-SHA256, 600 mil). Senha esquecida = dado perdido.
   Fica aberto até o navegador fechar: a senha nunca é gravada; as chaves derivadas ficam no localStorage, cifradas por uma chave que só existe num cookie de sessão. */
(function () {
'use strict';
function argoChaChaBlock(key32, counter, nonce12) {
  const s = new Uint32Array(16);
  s[0] = 0x61707865; s[1] = 0x3320646e; s[2] = 0x79622d32; s[3] = 0x6b206574;
  const kv = new DataView(key32.buffer, key32.byteOffset, 32);
  for (let i = 0; i < 8; i++) s[4 + i] = kv.getUint32(i * 4, true);
  s[12] = counter >>> 0;
  const nv = new DataView(nonce12.buffer, nonce12.byteOffset, 12);
  s[13] = nv.getUint32(0, true); s[14] = nv.getUint32(4, true); s[15] = nv.getUint32(8, true);
  const x = new Uint32Array(s);
  const qr = (a, b, c, d) => {
    x[a] = (x[a] + x[b]) >>> 0; x[d] ^= x[a]; x[d] = (x[d] << 16) | (x[d] >>> 16);
    x[c] = (x[c] + x[d]) >>> 0; x[b] ^= x[c]; x[b] = (x[b] << 12) | (x[b] >>> 20);
    x[a] = (x[a] + x[b]) >>> 0; x[d] ^= x[a]; x[d] = (x[d] << 8) | (x[d] >>> 24);
    x[c] = (x[c] + x[d]) >>> 0; x[b] ^= x[c]; x[b] = (x[b] << 7) | (x[b] >>> 25);
  };
  for (let r = 0; r < 10; r++) {
    qr(0, 4, 8, 12); qr(1, 5, 9, 13); qr(2, 6, 10, 14); qr(3, 7, 11, 15);
    qr(0, 5, 10, 15); qr(1, 6, 11, 12); qr(2, 7, 8, 13); qr(3, 4, 9, 14);
  }
  const out = new Uint8Array(64), ov = new DataView(out.buffer);
  for (let i = 0; i < 16; i++) ov.setUint32(i * 4, (x[i] + s[i]) >>> 0, true);
  return out;
}
function argoChaChaXor(key32, counter, nonce12, data) {
  const out = new Uint8Array(data.length);
  for (let off = 0; off < data.length; off += 64, counter++) {
    const ks = argoChaChaBlock(key32, counter, nonce12);
    const n = Math.min(64, data.length - off);
    for (let i = 0; i < n; i++) out[off + i] = data[off + i] ^ ks[i];
  }
  return out;
}
function argoPoly1305(key32, msg) {
  const le = (b, o, n) => { let v = 0n; for (let i = n - 1; i >= 0; i--) v = (v << 8n) | BigInt(b[o + i]); return v; };
  const P = (1n << 130n) - 5n;
  const clamp = 0x0ffffffc0ffffffc0ffffffc0fffffffn;
  const r = le(key32, 0, 16) & clamp, sKey = le(key32, 16, 16);
  let acc = 0n;
  for (let off = 0; off < msg.length; off += 16) {
    const n = Math.min(16, msg.length - off);
    const blk = le(msg, off, n) | (1n << BigInt(8 * n));
    acc = ((acc + blk) * r) % P;
  }
  let tag = (acc + sKey) & ((1n << 128n) - 1n);
  const out = new Uint8Array(16);
  for (let i = 0; i < 16; i++) { out[i] = Number(tag & 0xffn); tag >>= 8n; }
  return out;
}
function argoAeadMacData(ct) {
  const pad = (16 - (ct.length % 16)) % 16;
  const m = new Uint8Array(ct.length + pad + 16);
  m.set(ct, 0);
  const dv = new DataView(m.buffer);
  dv.setUint32(ct.length + pad + 8, ct.length >>> 0, true); // aad=0 | len(ct) 64-bit LE
  dv.setUint32(ct.length + pad + 12, Math.floor(ct.length / 4294967296), true);
  return m;
}
function argoAeadSeal(key32, nonce12, plain) {
  const polyKey = argoChaChaBlock(key32, 0, nonce12).subarray(0, 32);
  const ct = argoChaChaXor(key32, 1, nonce12, plain);
  const tag = argoPoly1305(polyKey, argoAeadMacData(ct));
  const out = new Uint8Array(ct.length + 16);
  out.set(ct, 0); out.set(tag, ct.length);
  return out;
}
function argoAeadOpen(key32, nonce12, sealed) {
  if (sealed.length < 16) return null;
  const ct = sealed.subarray(0, sealed.length - 16), tag = sealed.subarray(sealed.length - 16);
  const polyKey = argoChaChaBlock(key32, 0, nonce12).subarray(0, 32);
  const exp = argoPoly1305(polyKey, argoAeadMacData(ct));
  let diff = 0; for (let i = 0; i < 16; i++) diff |= exp[i] ^ tag[i];
  if (diff !== 0) return null;
  return argoChaChaXor(key32, 1, nonce12, ct);
}

var META='paulus.cofre', base=null, chaves={}, sal='', hooks=[], liberar, pronto=new Promise(function(r){liberar=r;});
var te=new TextEncoder(), td=new TextDecoder();
function b64(u){var s='';for(var i=0;i<u.length;i++)s+=String.fromCharCode(u[i]);return btoa(s);}
function de(s){return Uint8Array.from(atob(s),function(c){return c.charCodeAt(0);});}
function env(v){try{var o=JSON.parse(v);return o&&o.cofre===1?o:null;}catch(e){return null;}}
function derivar(s,k){return crypto.subtle.deriveBits({name:'PBKDF2',hash:'SHA-256',salt:de(s),iterations:600000},k||base,256).then(function(x){return chaves[s]=new Uint8Array(x);});}
function selar(t){var n=crypto.getRandomValues(new Uint8Array(12));return JSON.stringify({cofre:1,s:sal,n:b64(n),c:b64(argoAeadSeal(chaves[sal],n,te.encode(t)))});}
function abrir(v){var o=env(v);if(!o)return v;var p=chaves[o.s]&&argoAeadOpen(chaves[o.s],de(o.n),de(o.c));if(!p)throw new Error('cofre');return td.decode(p);}
// ---- lembrar até o navegador fechar ----
var SESSAO='paulus.cofre.sessao', SAIS='paulus.cofre.sais', COOKIE='paulus_cofre', espera=null;
function caminho(){return typeof location==='undefined'?'/':location.pathname.replace(/[^\/]*$/,'')||'/';}
function cookie(v,extra){document.cookie=COOKIE+'='+v+'; path='+caminho()+'; SameSite=Strict'+(typeof location!=='undefined'&&location.protocol==='https:'?'; Secure':'')+(extra||'');}
function lerCookie(){var m=(typeof document!=='undefined'&&document.cookie||'').match(new RegExp('(?:^|; )'+COOKIE+'=([^;]+)'));return m?m[1]:'';}
function sais(){try{var l=JSON.parse(localStorage.getItem(SAIS)||'[]');return Array.isArray(l)?l:[];}catch(e){return [];}}
function anotarSal(s){var l=sais();if(l.indexOf(s)<0){l.push(s);try{localStorage.setItem(SAIS,JSON.stringify(l.slice(-8)));}catch(e){}}}
function lembrar(){
  if(typeof document==='undefined'||!sal)return;
  try{
    var c=lerCookie(), k=c?de(c):crypto.getRandomValues(new Uint8Array(32)), n=crypto.getRandomValues(new Uint8Array(12)), o={sal:sal,chaves:{}};
    Object.keys(chaves).forEach(function(s){o.chaves[s]=b64(chaves[s]);});
    cookie(b64(k)); if(lerCookie()!==b64(k))return; // cookies bloqueados: segue pedindo a senha
    localStorage.setItem(SESSAO,JSON.stringify({n:b64(n),c:b64(argoAeadSeal(k,n,te.encode(JSON.stringify(o))))}));
  }catch(e){}
}
function esquecer(){try{localStorage.removeItem(SESSAO);if(typeof document!=='undefined')cookie('','; Max-Age=0');}catch(e){}}
function restaurar(){
  try{
    var c=lerCookie(), g=localStorage.getItem(SESSAO), m=localStorage.getItem(META);
    if(!c||!g||!m){if(g)esquecer();return false;}
    var j=JSON.parse(g), p=argoAeadOpen(de(c),de(j.n),de(j.c)), o=p&&JSON.parse(td.decode(p));
    if(!o){esquecer();return false;}
    Object.keys(o.chaves).forEach(function(s){chaves[s]=de(o.chaves[s]);});
    abrir(m); sal=o.sal; liberar(); return true;
  }catch(e){chaves={};sal='';esquecer();return false;}
}
// dado cifrado com um sal novo (outro aparelho) depois de restaurar: só a senha resolve
function pedirSenha(){
  if(!espera){var ok;espera={p:new Promise(function(r){ok=r;})};espera.ok=ok;tela();}
  return espera.p;
}
function abrirAsync(v){return pronto.then(function(){
  var o=v&&env(v); if(!o||chaves[o.s])return abrir(v);
  anotarSal(o.s);
  return (base?Promise.resolve():pedirSenha()).then(function(){return chaves[o.s]||derivar(o.s);}).then(function(){lembrar();return abrir(v);});
});}
function destrancar(senha){
  var m=localStorage.getItem(META), o=m&&env(m), antes={base:base,chaves:chaves,sal:sal}, k;
  return crypto.subtle.importKey('raw',te.encode(senha),'PBKDF2',false,['deriveBits']).then(function(x){
    k=x; chaves={}; var s=o?o.s:b64(crypto.getRandomValues(new Uint8Array(16)));
    return derivar(s,k).then(function(){ if(o)abrir(m); base=k; sal=s; if(!o)localStorage.setItem(META,selar('ok'));
      return Promise.all(sais().filter(function(x){return x!==s;}).map(function(x){return derivar(x,k);})); })
    .then(function(){ lembrar(); hooks.forEach(function(f){try{f();}catch(e){}}); liberar(); if(espera){espera.ok();espera=null;} });
  }).catch(function(e){base=antes.base;chaves=antes.chaves;sal=antes.sal;throw e;});
}
function trancar(){esquecer();base=null;chaves={};sal='';}
// apaga as cópias de segurança antigas, em claro, do que agora é cifrado
function limparCopias(){ if(!window.indexedDB)return; var r=indexedDB.open('paulus-saude',1);
  r.onupgradeneeded=function(){r.result.createObjectStore('copias');};
  r.onsuccess=function(){var t=r.result.transaction('copias','readwrite');['paulus_despesas_v1','paulus_apto_v1','paulus.lembretes'].forEach(function(k){t.objectStore('copias').delete(k);});t.oncomplete=function(){r.result.close();};};
}
function tela(){
  var novo=!localStorage.getItem(META), d=document.createElement('dialog');
  d.setAttribute('aria-label','Senha do cofre');
  d.style.cssText='visibility:visible;max-width:320px;padding:20px;border-radius:14px;background:#08161c;color:#e8fbff;border:1px solid #37e6ff';
  d.innerHTML='<form><p>'+(novo?'Crie a senha do cofre (10+ caracteres). Se esquecer, não há como recuperar os dados.':'Digite a senha do cofre.')+'</p><input type="password" aria-label="Senha" required minlength="'+(novo?10:1)+'">'+(novo?'<input type="password" aria-label="Repita a senha" required>':'')+'<button type="submit">Abrir</button><p role="alert"></p></form>';
  [].forEach.call(d.querySelectorAll('input,button'),function(x){x.style.cssText='visibility:visible;display:block;width:100%;box-sizing:border-box;margin:8px 0;padding:12px;font-size:16px';});
  var f=d.firstChild, a=d.querySelector('[role=alert]');
  f.onsubmit=function(ev){ev.preventDefault();var i=f.querySelectorAll('input');
    if(novo&&i[0].value!==i[1].value){a.textContent='As senhas não conferem.';return;}
    a.textContent='Abrindo…';destrancar(i[0].value).then(function(){d.close();d.remove();limparCopias();},function(){a.textContent='Senha incorreta.';});};
  d.oncancel=function(ev){ev.preventDefault();}; d.onclose=function(){if(!base&&d.isConnected)d.showModal();};
  document.body.appendChild(d); d.showModal();
}
window.PaulusCofre={selar:selar,abrir:abrir,abrirAsync:abrirAsync,destrancar:destrancar,pronto:pronto,aberto:function(){return !!sal;},cifrado:function(v){return !!env(v);},aoAbrir:function(f){hooks.push(f);if(sal)setTimeout(f,0);},trancar:trancar};
if(typeof document!=='undefined'&&!restaurar()){ if(document.body)tela(); else document.addEventListener('DOMContentLoaded',tela); }
})();
