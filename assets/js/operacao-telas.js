/* ============================================================
   Base comum das telas de operação (Caixa, Cozinha).
   Login, checagem de acesso, carga dos dados, tempo real (Supabase
   Realtime), som/vibração e tela sempre acesa.
   A página chama iniciarTelaOperacao({ restaurante, tela, titulo, render }).
   Spec: docs/superpowers/specs/2026-12-10-operacao-tempo-real-design.md
   ============================================================ */
(function () {
  'use strict';

  var SUPABASE_URL = 'https://chwxepwdsyspcdkalaic.supabase.co';
  var SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImNod3hlcHdkc3lzcGNka2FsYWljIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzY0NjUxOTksImV4cCI6MjA5MjA0MTE5OX0.sCcGeN9AxTBTNDMlOia2JPJR-HRxo2vQDHB6ojhbXWk';
  var sb = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

  var cfg = null;
  var estado = { restaurante: '', numMesas: 0, presentes: {}, comandas: [], pedidos: [], avisos: [], conectado: false };
  var canal = null, timerRecon = null, timerCarga = null, timerRelogio = null, timerSeguranca = null;
  var conhecidos = null;           // ids de pedidos/avisos já vistos (para tocar só no que é novo)
  var audioCtx = null;
  var wakeLock = null;
  var CHAVE_SOM = 'op_som_ativo';
  var CHAVE_HC = 'op_alto_contraste';

  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  async function rpc(nome, args) {
    var r = await sb.rpc(nome, args || {});
    if (r.error) { alert(r.error.message || 'Não foi possível concluir. Tente de novo.'); return null; }
    return r.data;
  }

  // ---------- Casca: login + app ----------
  function montarCasca() {
    var raiz = document.getElementById('op-raiz');
    raiz.innerHTML =
      '<div class="op-login" id="op-login" hidden>' +
        '<form class="op-login-box" id="op-login-form">' +
          '<h1>' + esc(cfg.titulo) + '</h1>' +
          '<p>' + esc(cfg.restaurante) + '</p>' +
          '<input type="email" id="op-email" placeholder="E-mail" autocomplete="username" required>' +
          '<input type="password" id="op-senha" placeholder="Senha" autocomplete="current-password" required>' +
          '<button type="submit" id="op-entrar">Entrar</button>' +
          '<div class="op-login-erro" id="op-login-erro" role="alert"></div>' +
        '</form>' +
      '</div>' +
      '<div class="op-app" id="op-app" hidden>' +
        '<header class="op-topo">' +
          '<div class="op-titulo"><span class="marca-ad">A&amp;D</span><div><strong>' + esc(cfg.titulo) + '</strong>' +
          '<small>' + esc(cfg.restaurante) + '</small></div></div>' +
          '<div class="op-acoes">' +
            '<button type="button" class="op-btn-sec" id="op-som"></button>' +
            '<button type="button" class="op-btn-sec" id="op-hc" aria-pressed="false">◐ Contraste</button>' +
            '<button type="button" class="op-btn-sec" id="op-sair">Sair</button>' +
          '</div>' +
        '</header>' +
        '<div class="op-faixa" id="op-faixa" role="status" hidden>Sem conexão — reconectando…</div>' +
        '<main id="op-conteudo" class="op-conteudo"><p class="op-vazio">Carregando…</p></main>' +
      '</div>';

    document.getElementById('op-login-form').addEventListener('submit', function (e) { e.preventDefault(); fazerLogin(); });
    document.getElementById('op-sair').addEventListener('click', sair);
    document.getElementById('op-som').addEventListener('click', alternarSom);
    document.getElementById('op-hc').addEventListener('click', alternarContraste);
    atualizarBotaoSom();
    if (localStorage.getItem(CHAVE_HC) === '1') alternarContraste();
  }

  async function fazerLogin() {
    var btn = document.getElementById('op-entrar');
    var erro = document.getElementById('op-login-erro');
    erro.textContent = '';
    btn.disabled = true; btn.textContent = 'Entrando…';
    var r = await sb.auth.signInWithPassword({
      email: document.getElementById('op-email').value.trim(),
      password: document.getElementById('op-senha').value
    });
    btn.disabled = false; btn.textContent = 'Entrar';
    if (r.error) { erro.textContent = 'E-mail ou senha inválidos.'; return; }
    entrar();
  }

  async function sair() {
    if (canal) { var velho = canal; canal = null; sb.removeChannel(velho); }
    [timerRecon, timerCarga, timerRelogio, timerSeguranca].forEach(function (t) { clearTimeout(t); clearInterval(t); });
    await sb.auth.signOut();
    location.reload();
  }

  function mostrarLogin() {
    document.getElementById('op-app').hidden = true;
    document.getElementById('op-login').hidden = false;
  }

  async function entrar() {
    var acesso = await sb.rpc('pode_operar', { p_restaurante: cfg.restaurante });
    if (acesso.error || acesso.data !== true) {
      document.getElementById('op-login-erro').textContent = 'Este login não tem acesso a ' + cfg.restaurante + '.';
      await sb.auth.signOut();
      mostrarLogin();
      return;
    }
    document.getElementById('op-login').hidden = true;
    document.getElementById('op-app').hidden = false;

    var r = await sb.from('operacao_restaurantes').select('*').eq('restaurante', cfg.restaurante).maybeSingle();
    estado.numMesas = (r.data && r.data.num_mesas) || 0;
    estado.cortesia = !!(r.data && r.data.cortesia);   // Cortesia da casa ligada neste restaurante

    await recarregar();
    // O tempo real precisa do login ANTES de assinar o canal; sem isso o banco
    // trata a tela como visitante e não manda nenhum pedido (só a recarga de 60 s).
    var sessao = await sb.auth.getSession();
    var token = sessao.data && sessao.data.session && sessao.data.session.access_token;
    if (token && sb.realtime && sb.realtime.setAuth) await sb.realtime.setAuth(token);
    conectar();
    pedirTelaAcesa();
    timerRelogio = setInterval(function () { cfg.render(estado); }, 30000);   // atualiza "há X min"
    timerSeguranca = setInterval(recarregar, 60000);                          // rede de segurança se um evento se perder
  }

  // ---------- Dados ----------
  async function recarregar() {
    var com = await sb.from('comandas').select('*')
      .eq('restaurante', cfg.restaurante).is('fechada_em', null).order('mesa');
    if (com.error) { marcarConexao(false); return; }
    var ids = (com.data || []).map(function (c) { return c.id; });

    var ped = { data: [] }, avi = { data: [] };
    if (ids.length) {
      var res = await Promise.all([
        sb.from('pedidos').select('*').in('comanda_id', ids).order('criado_em'),
        sb.from('avisos').select('*').in('comanda_id', ids).is('atendido_em', null).order('criado_em')
      ]);
      ped = res[0]; avi = res[1];
      if (ped.error || avi.error) { marcarConexao(false); return; }
    }

    // Presente de cada comemoração e limites de cortesia definidos pelo dono.
    if (estado.cortesia || estado.avisos.concat(avi.data || []).some(function (a) { return a.tipo === 'festa'; })) {
      var pre = await sb.from('presentes_casa').select('*').eq('restaurante', cfg.restaurante).maybeSingle();
      if (!pre.error && pre.data) estado.presentes = pre.data;
    }

    estado.restaurante = cfg.restaurante;
    estado.comandas = com.data || [];
    estado.pedidos = ped.data || [];
    estado.avisos = avi.data || [];

    var agora = {};
    estado.pedidos.forEach(function (p) { agora['p' + p.id] = true; });
    estado.avisos.forEach(function (a) { agora['a' + a.id] = true; });
    if (conhecidos) {
      var novo = Object.keys(agora).some(function (k) { return !conhecidos[k]; });
      if (novo) tocarAlerta();
    }
    conhecidos = agora;

    marcarConexao(true);
    cfg.render(estado);
  }

  function agendarCarga() {
    clearTimeout(timerCarga);
    timerCarga = setTimeout(recarregar, 250);
  }

  // ---------- Tempo real ----------
  function conectar() {
    clearTimeout(timerRecon);
    if (canal) { var velho = canal; canal = null; sb.removeChannel(velho); }
    var filtro = 'restaurante=eq.' + cfg.restaurante;
    var este = sb.channel('op-' + cfg.tela + '-' + Date.now());
    canal = este;
    ['comandas', 'pedidos', 'avisos'].forEach(function (t) {
      este.on('postgres_changes', { event: '*', schema: 'public', table: t, filter: filtro }, agendarCarga);
    });
    este.subscribe(function (status) {
      // Remover um canal antigo dispara CLOSED nele: ignora, senão vira laço de reconexão.
      if (este !== canal) return;
      if (status === 'SUBSCRIBED') { marcarConexao(true); agendarCarga(); }
      else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT' || status === 'CLOSED') {
        marcarConexao(false);
        clearTimeout(timerRecon);
        timerRecon = setTimeout(conectar, 5000);
      }
    });
  }

  function marcarConexao(ok) {
    estado.conectado = ok;
    var faixa = document.getElementById('op-faixa');
    if (faixa) faixa.hidden = ok;
  }

  window.addEventListener('offline', function () { marcarConexao(false); });
  window.addEventListener('online', function () { if (cfg && !document.getElementById('op-app').hidden) conectar(); });

  // ---------- Som, vibração, contraste, tela acesa ----------
  function somAtivo() { return localStorage.getItem(CHAVE_SOM) === '1'; }

  function atualizarBotaoSom() {
    var b = document.getElementById('op-som');
    if (!b) return;
    b.textContent = somAtivo() ? '🔔 Som ligado' : '🔕 Ativar som';
    b.setAttribute('aria-pressed', somAtivo() ? 'true' : 'false');
  }

  function alternarSom() {
    if (somAtivo()) { localStorage.setItem(CHAVE_SOM, '0'); }
    else { localStorage.setItem(CHAVE_SOM, '1'); garantirAudio(); bipe(); }
    atualizarBotaoSom();
  }

  function garantirAudio() {
    if (!audioCtx) {
      var C = window.AudioContext || window.webkitAudioContext;
      if (C) audioCtx = new C();
    }
    if (audioCtx && audioCtx.state === 'suspended') audioCtx.resume();
  }

  function bipe() {
    if (!audioCtx) return;
    [0, 0.25].forEach(function (atraso) {
      var o = audioCtx.createOscillator(), g = audioCtx.createGain();
      o.type = 'sine'; o.frequency.value = 880;
      g.gain.setValueAtTime(0.0001, audioCtx.currentTime + atraso);
      g.gain.exponentialRampToValueAtTime(0.4, audioCtx.currentTime + atraso + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, audioCtx.currentTime + atraso + 0.2);
      o.connect(g); g.connect(audioCtx.destination);
      o.start(audioCtx.currentTime + atraso); o.stop(audioCtx.currentTime + atraso + 0.22);
    });
  }

  function tocarAlerta() {
    if (somAtivo()) { garantirAudio(); bipe(); }
    if (navigator.vibrate) navigator.vibrate([200, 100, 200]);
  }

  // O navegador só libera som depois de um toque: qualquer toque na tela reativa o áudio.
  document.addEventListener('pointerdown', function () { if (somAtivo()) garantirAudio(); });

  function alternarContraste() {
    var on = document.body.classList.toggle('hc');
    localStorage.setItem(CHAVE_HC, on ? '1' : '0');
    var b = document.getElementById('op-hc');
    if (b) b.setAttribute('aria-pressed', on ? 'true' : 'false');
  }

  async function pedirTelaAcesa() {
    try {
      if ('wakeLock' in navigator && document.visibilityState === 'visible') {
        wakeLock = await navigator.wakeLock.request('screen');
      }
    } catch (e) { /* sem suporte ou negado: segue sem */ }
  }
  document.addEventListener('visibilitychange', function () {
    if (document.visibilityState === 'visible' && cfg && !document.getElementById('op-app').hidden) {
      pedirTelaAcesa();
      recarregar();
    }
  });

  // ---------- Início ----------
  window.iniciarTelaOperacao = async function (c) {
    cfg = c;
    montarCasca();
    var s = await sb.auth.getSession();
    if (s.data && s.data.session) entrar(); else mostrarLogin();
  };

  // Para testar o visual sem senha (ver CLAUDE.md, "Como testar sem senha"):
  // OperacaoTela.mostrarParaTeste({ numMesas: 12, comandas: [...], pedidos: [...], avisos: [...] })
  function mostrarParaTeste(dados) {
    document.getElementById('op-login').hidden = true;
    document.getElementById('op-app').hidden = false;
    Object.assign(estado, { restaurante: cfg.restaurante, conectado: true }, dados);
    cfg.render(estado);
  }

  window.OperacaoTela = { sb: sb, esc: esc, rpc: rpc, tocarAlerta: tocarAlerta, recarregar: recarregar,
                          mostrarParaTeste: mostrarParaTeste };
})();
