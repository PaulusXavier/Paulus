/* Paulus — abre e fecha o "Mapa e rotas" (tela cheia do console). Toda a lógica do mapa está em mapa-rotas.js. */
(function () {
  'use strict';
  var abrir = document.getElementById('mr'), dlg = document.getElementById('mp-dialog'), fechar = document.getElementById('mp-fechar');
  if (!abrir || !dlg) return;
  function mostrar() {
    if (!dlg.open) { try { dlg.showModal(); } catch (e) { dlg.setAttribute('open', ''); } }
    document.documentElement.classList.add('mp-aberto');   // sem "puxar para atualizar" do Android enquanto o mapa está aberto
    // celular: abre direto no mapa em tela inteira
    setTimeout(function () { try { var s = document.getElementById('mapaRotas'); if (window.matchMedia('(max-width: 1023px)').matches && !s.classList.contains('is-tela-cheia')) document.getElementById('mapaTelaCheia').click(); } catch (e) { /* fica a tela normal */ } }, 60);
    // o mapa só mede o tamanho com a tela já visível
    setTimeout(function () { try { window.dispatchEvent(new Event('resize')); } catch (e) { /* ok */ } }, 120);
    // computador: o cursor já cai na busca (no celular não, para o teclado não cobrir o mapa)
    setTimeout(function () { try { if (!(window.matchMedia && window.matchMedia('(pointer:coarse)').matches) && window.innerWidth >= 1024) { var b = document.getElementById('mapaBusca'); if (b && !b.value) b.focus(); } } catch (e) { /* ok */ } }, 200);
  }
  dlg.addEventListener('close', function () { document.documentElement.classList.remove('mp-aberto'); });
  abrir.addEventListener('click', mostrar);
  if (fechar) fechar.addEventListener('click', function () { try { dlg.close(); } catch (e) { dlg.removeAttribute('open'); try { dlg.dispatchEvent(new Event('close')); } catch (e2) { /* ok */ } } });
  // ao abrir o link de rota (#paulus-rota=...) o mapa já abre sozinho
  if (/paulus-rota=/.test(location.hash || '')) setTimeout(mostrar, 400);
  window.PaulusMapaAbrir = mostrar;
})();
