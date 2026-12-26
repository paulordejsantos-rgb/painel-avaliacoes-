/* ============================================================
   Menu lateral (logo + botões à esquerda) das abas do administrador e
   do portal do cliente, onde cada link (#hoje...) troca a seção na página.
   Pega os links que já existem em header.top .nav-links e leva para
   a lateral: para criar uma aba nova, basta pôr o link no cabeçalho
   das páginas e o ícone aqui. Visual em assets/css/menu-lateral.css.
   Computador: o botão ☰ recolhe e fica guardado. Celular: abre por cima.
   ============================================================ */
(function () {
  'use strict';

  var ICONES = {
    'dashboard.html': '<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>',
    'index.html': '<path d="m12 3 2.8 5.7 6.2.9-4.5 4.4 1.1 6.200L12 17.3 6.4 20.200l1.1-6.200L3 9.600l6.2-.9z"/>',
    'crm.html': '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20a6.5 6.5 0 0 1 13 0M16 4.800a3.5 3.5 0 0 1 0 6.400M18 14.500a6.5 6.5 0 0 1 3.5 5.5"/>',
    'financeiro.html': '<rect x="2.5" y="6" width="19" height="13" rx="2"/><circle cx="12" cy="12.5" r="2.5"/><path d="M6 12.500h.01M18 12.500h.01"/>',
    'leads.html': '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1"/>',
    'instalacao.html': '<path d="m3 6 1.5 1.500L7 5M3 12l1.5 1.500L7 11M3 18l1.5 1.500L7 17M11 6h10M11 12h10M11 18h10"/>',
    'documentos.html': '<path d="M14 3H6a1 1 0 0 0-1 1v16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V8zM14 3v5h5M9 13h6M9 17h6"/>',
    'central.html': '<rect x="3" y="3" width="7.5" height="7.5" rx="1.5"/><rect x="13.5" y="3" width="7.5" height="7.5" rx="1.5"/><rect x="3" y="13.5" width="7.5" height="7.5" rx="1.5"/><rect x="13.5" y="13.5" width="7.5" height="7.5" rx="1.5"/>',
    'notificacoes.html': '<path d="M18 9a6 6 0 0 0-12 0c0 6-2.5 7-2.5 8h17c0-1-2.5-2-2.5-8M10 20.500a2.2 2.2 0 0 0 4 0"/>',
    'whatsapp.html': '<path d="M3.5 20.5 5 16a8.5 8.5 0 1 1 3.2 3.100zM9 10h6M9 13.500h4"/>',
    'suporte.html': '<path d="M4 14v-2a8 8 0 0 1 16 0v2"/><rect x="3" y="13" width="4" height="6" rx="1.5"/><rect x="17" y="13" width="4" height="6" rx="1.5"/><path d="M19 19c0 1.5-1.5 2.5-4 2.5h-2"/>',
    'manual.html': '<path d="M12 6.500C10 5 7 4.5 3 4.500v14c4 0 7 .5 9 2 2-1.5 5-2 9-2v-14c-4 0-7 .5-9 2zM12 6.500v14"/>'
  };
  ICONES['#hoje'] = '<circle cx="12" cy="12" r="4"/><path d="M12 2.5V5M12 19v2.5M2.5 12H5M19 12h2.5M5.3 5.3l1.8 1.8M16.9 16.9l1.8 1.8M5.3 18.7l1.8-1.8M16.9 7.1l1.8-1.8"/>';
  ICONES['#avaliacoes'] = ICONES['index.html'];
  ICONES['#crm'] = ICONES['crm.html'];
  ICONES['#documentos'] = ICONES['documentos.html'];
  ICONES['#instalacao'] = ICONES['instalacao.html'];
  ICONES['#suporte'] = ICONES['suporte.html'];
  if (typeof module !== 'undefined' && module.exports) { module.exports = { ICONES: ICONES }; return; }

  var CHAVE = 'menu_recolhido';
  function svg(d) { return '<svg viewBox="0 0 24 24" aria-hidden="true">' + d + '</svg>'; }
  function celular() { return window.matchMedia('(max-width: 1100px)').matches; }

  function montar() {
    var app = document.getElementById('app'), topo = app && app.querySelector('header.top');
    var links = topo && topo.querySelector('.nav-links');
    if (!links) return;
    var raiz = document.documentElement;

    var lateral = document.createElement('aside');
    lateral.className = 'menu-lateral'; lateral.id = 'menu-lateral';
    var portal = !!links.querySelector('a[href^="#"]');
    var logo = '<img src="/assets/images/logo-casa.svg" width="1020" height="400" alt="A Casa &amp; Designer">';
    lateral.innerHTML = (portal ? '<div class="menu-logo">' + logo + '</div>' : '<a class="menu-logo" href="dashboard.html">' + logo + '</a>') + '<div class="menu-titulo">Menu</div>';
    var nav = document.createElement('nav');
    nav.setAttribute('aria-label', 'Menu do painel');
    nav.appendChild(links); lateral.appendChild(nav);
    links.querySelectorAll('a').forEach(function (a) {
      var nome = a.textContent.trim();
      a.innerHTML = svg(ICONES[a.getAttribute('href')] || '<circle cx="12" cy="12" r="8"/>') + '<span>' + nome + '</span>';
      a.title = nome;
    });
    function marcarAtual() {
      links.querySelectorAll('a').forEach(function (a) {
        if (a.classList.contains('active')) a.setAttribute('aria-current', 'page');
        else a.removeAttribute('aria-current');
      });
    }
    marcarAtual();
    new MutationObserver(marcarAtual).observe(links, { subtree: true, attributeFilter: ['class'] });
    var fundo = document.createElement('div');
    fundo.className = 'menu-fundo';
    app.insertBefore(fundo, app.firstChild); app.insertBefore(lateral, app.firstChild);

    var botao = document.createElement('button');
    botao.type = 'button'; botao.className = 'menu-botao';
    botao.setAttribute('aria-controls', 'menu-lateral');
    botao.innerHTML = svg('<path d="M4 7h16M4 12h16M4 17h16"/>');
    topo.insertBefore(botao, topo.firstChild);

    var recolhido = false;
    try { recolhido = localStorage.getItem(CHAVE) === '1'; } catch (e) {}
    function pintar() {
      raiz.classList.toggle('menu-recolhido', recolhido);
      var aberto = celular() ? app.classList.contains('menu-aberto') : !recolhido;
      botao.setAttribute('aria-expanded', String(aberto));
      botao.setAttribute('aria-label', aberto ? 'Recolher o menu' : 'Abrir o menu');
    }
    function fecharNoCelular() {
      if (!app.classList.contains('menu-aberto')) return;
      app.classList.remove('menu-aberto'); pintar(); botao.focus();
    }
    botao.addEventListener('click', function () {
      if (celular()) {
        app.classList.toggle('menu-aberto'); pintar();
        if (app.classList.contains('menu-aberto')) lateral.querySelector('.nav-links a:not([hidden])').focus();
        return;
      }
      recolhido = !recolhido;
      try { localStorage.setItem(CHAVE, recolhido ? '1' : '0'); } catch (e) {}
      pintar();
    });
    fundo.addEventListener('click', fecharNoCelular);
    if (portal) links.addEventListener('click', function (e) { 
      if (!e.target.closest('a')) return;
      fecharNoCelular();
      if (window.lerDeNovoSeLigada) window.lerDeNovoSeLigada();
    });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape') fecharNoCelular(); });
    window.addEventListener('resize', function () { if (!celular()) app.classList.remove('menu-aberto'); pintar(); });
    raiz.classList.add('tem-menu-lateral');
    if (portal) raiz.classList.add('menu-do-portal');
    pintar();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', montar);
  else montar();
})();
