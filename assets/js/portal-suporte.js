/* ============================================================
   Tela de Suporte por chamados, em #suporte-container.
   modo 'cliente': aba Suporte do portal do restaurante (<casa>/index.html).
   modo 'admin':   suporte.html, com todas as casas.
   Depende de assets/js/suporte.js (window.Suporte) e do client Supabase.
   Grava só pelas funções abrir_chamado, responder_chamado e
   mudar_situacao_chamado (migracoes/2026-12-17_suporte_chamados.sql).
   ============================================================ */
(function () {
  'use strict';
  var S = window.Suporte, esc = S.esc;
  var WHATSAPP = '(21) 99098-0965', LINK_ZAP = 'https://wa.me/5521990980965';

  var sb = null, modo = 'cliente', casa = null, chamados = [], atual = null, mensagens = [], ocupado = false, geracao = 0;

  function el(id) { return document.getElementById(id); }
  function caixa() { return el('suporte-container'); }
  function admin() { return modo === 'admin'; }

  function recado(texto) {
    var r = el('sp-recado');
    if (!r) { r = document.createElement('div'); r.id = 'sp-recado'; r.className = 'sp-recado'; r.setAttribute('role', 'status'); document.body.appendChild(r); }
    r.textContent = texto; r.classList.add('ver');
    clearTimeout(recado.t); recado.t = setTimeout(function () { r.classList.remove('ver'); }, 5000);
  }

  function erroBanco() {
    return 'Não foi possível falar com o suporte agora. Tente de novo em instantes ou chame no WhatsApp ' + WHATSAPP + '.';
  }

  function tagSituacao(s) {
    return '<span class="sp-tag sp-' + esc(s) + '">' + esc(S.nomeDe(S.SITUACOES, s)) + '</span>';
  }

  // Quem precisa agir: o cliente vê "Respondido"; o Paulo vê "Aguardando você".
  function aviso(c) {
    if (c.situacao === 'resolvido') return '';
    if (admin() && c.ultima_de === 'cliente') return '<span class="sp-alerta">Aguardando você</span>';
    if (!admin() && c.ultima_de === 'suporte') return '<span class="sp-alerta">Nova resposta</span>';
    return '';
  }

  function prazo() {
    return '<p class="sp-prazo">Respondemos em dias úteis, das 10h às 18h. Se for urgente, chame no WhatsApp ' +
      '<a href="' + LINK_ZAP + '" target="_blank" rel="noopener">' + WHATSAPP + '</a>.</p>';
  }

  // ---------- Lista ----------
  function desenharLista() {
    atual = null;
    var conta = function (s) { return chamados.filter(function (c) { return c.situacao === s; }).length; };
    var casas = admin() ? chamados.map(function (c) { return c.restaurante; }).filter(function (v, i, a) { return a.indexOf(v) === i; }).sort() : [];
    caixa().innerHTML =
      '<div class="sp-topo"><div class="main-intro"><h2>' + (admin() ? 'Suporte: chamados das casas' : 'Suporte: meus chamados') + '</h2>' +
        '<p>' + (admin() ? 'Pedidos de ajuda dos donos dos restaurantes. Responda aqui e mude a situação quando resolver.' : 'Peça ajuda à A Casa &amp; Designer e acompanhe a resposta por aqui.') + '</p></div>' +
        (admin() ? '' : '<button type="button" class="sp-btn cheio" data-sp="novo">Abrir chamado</button>') + '</div>' +
      (admin() ? '' : prazo()) +
      '<div class="stats">' +
        kpi('Abertos', conta('aberto'), 'esperando resposta') +
        kpi('Em andamento', conta('andamento'), 'sendo resolvidos') +
        kpi('Resolvidos', conta('resolvido'), 'no total') +
      '</div>' +
      '<div class="filters">' +
        '<input type="search" id="sp-busca" placeholder="Buscar por número ou título" aria-label="Buscar por número ou título" autocomplete="off">' +
        (admin() ? '<select id="sp-casa" aria-label="Filtrar por restaurante"><option value="">Todos os restaurantes</option>' +
          casas.map(function (n) { return '<option>' + esc(n) + '</option>'; }).join('') + '</select>' : '') +
        '<select id="sp-situacao" aria-label="Filtrar por situação"><option value="">Todas as situações</option>' +
          S.SITUACOES.map(function (s) { return '<option value="' + s.id + '">' + s.nome + '</option>'; }).join('') + '</select>' +
        '<span class="count" id="sp-count" role="status"></span>' +
      '</div>' +
      '<div class="table-wrap" id="sp-tabela"></div>';
    ['sp-busca', 'sp-casa', 'sp-situacao'].forEach(function (id) {
      var c = el(id); if (c) c.addEventListener(id === 'sp-busca' ? 'input' : 'change', filtrarLista);
    });
    filtrarLista();
  }

  function kpi(rotulo, n, sub) {
    return '<div class="kpi"><div class="kpi-head"><span class="lbl">' + rotulo + '</span></div><div class="val">' + n + '</div><div class="sub">' + sub + '</div></div>';
  }

  function filtrarLista() {
    var f = { busca: el('sp-busca').value, situacao: el('sp-situacao').value, casa: el('sp-casa') ? el('sp-casa').value : '' };
    var lista = S.ordenar(S.filtrar(chamados, f));
    el('sp-count').textContent = 'Mostrando ' + lista.length + (lista.length === 1 ? ' chamado' : ' chamados');
    if (!lista.length) {
      el('sp-tabela').innerHTML = '<div class="empty">' + (chamados.length ? 'Nenhum chamado com esse filtro.' :
        admin() ? 'Nenhum chamado ainda.' : 'Você ainda não abriu nenhum chamado. Quando precisar de ajuda, toque em “Abrir chamado”.') + '</div>';
      return;
    }
    el('sp-tabela').innerHTML = '<table><thead><tr><th>Chamado</th>' + (admin() ? '<th>Restaurante</th>' : '') +
      '<th>Assunto</th><th>Situação</th><th>Atualizado em</th></tr></thead><tbody>' +
      lista.map(function (c) {
        return '<tr class="item"><td data-label="Chamado"><button type="button" class="sp-abrir" data-sp="ver" data-id="' + esc(c.id) + '">' +
            '<span class="sp-num">' + S.numero(c.numero) + '</span><span class="sp-titulo">' + esc(c.titulo) + '</span></button>' + aviso(c) + '</td>' +
          (admin() ? '<td data-label="Restaurante">' + esc(c.restaurante) + '</td>' : '') +
          '<td data-label="Assunto">' + esc(S.nomeDe(S.ASSUNTOS, c.assunto)) + '</td>' +
          '<td data-label="Situação">' + tagSituacao(c.situacao) + '</td>' +
          '<td class="muted" data-label="Atualizado em">' + S.quando(c.atualizado_em) + '</td></tr>';
      }).join('') + '</tbody></table>';
  }

  // ---------- Abrir chamado ----------
  function desenharNovo() {
    caixa().innerHTML =
      '<button type="button" class="sp-voltar" data-sp="lista">← Voltar para os chamados</button>' +
      '<div class="main-intro"><h2>Abrir chamado</h2><p>Conte o que aconteceu. Você recebe o número do chamado na hora.</p></div>' +
      '<form class="sp-form" id="sp-form" novalidate>' +
        '<label for="sp-assunto">Assunto</label>' +
        '<select id="sp-assunto" required><option value="">Escolha o assunto</option>' +
          S.ASSUNTOS.map(function (a) { return '<option value="' + a.id + '">' + a.nome + '</option>'; }).join('') + '</select>' +
        '<label for="sp-titulo-campo">Título</label>' +
        '<input id="sp-titulo-campo" maxlength="80" required placeholder="Ex.: preço errado no cardápio" autocomplete="off">' +
        '<label for="sp-mensagem">Mensagem</label>' +
        '<textarea id="sp-mensagem" maxlength="2000" rows="6" required aria-describedby="sp-letras" placeholder="Conte o que aconteceu, em qual tela e desde quando."></textarea>' +
        '<small id="sp-letras" class="sp-letras">0 de 2.000 letras</small>' +
        '<p class="sp-erro" id="sp-erro" role="alert"></p>' +
        '<div class="sp-acoes"><button type="submit" class="sp-btn cheio" id="sp-enviar">Enviar chamado</button>' +
        '<button type="button" class="sp-btn" data-sp="lista">Cancelar</button></div>' +
      '</form>' + prazo();
    var msg = el('sp-mensagem');
    msg.addEventListener('input', function () { el('sp-letras').textContent = msg.value.length.toLocaleString('pt-BR') + ' de 2.000 letras'; });
    el('sp-form').addEventListener('submit', enviarNovo);
    el('sp-assunto').focus();
  }

  async function enviarNovo(e) {
    e.preventDefault();
    if (ocupado) return;
    var d = { assunto: el('sp-assunto').value, titulo: el('sp-titulo-campo').value, mensagem: el('sp-mensagem').value };
    var v = S.validar(d);
    if (!v.ok) { el('sp-erro').textContent = v.erro; return; }
    ocupado = true; el('sp-enviar').disabled = true; el('sp-enviar').textContent = 'Enviando...';
    var r = await sb.rpc('abrir_chamado', { p_restaurante: casa, p_assunto: d.assunto, p_titulo: S.limpo(d.titulo), p_mensagem: d.mensagem.trim() });
    ocupado = false;
    if (r.error || !r.data || !r.data.ok) {
      el('sp-enviar').disabled = false; el('sp-enviar').textContent = 'Enviar chamado';
      el('sp-erro').textContent = r.data && r.data.erro === 'dados_invalidos' ? 'Confira o assunto, o título e a mensagem.' : erroBanco();
      return;
    }
    recado('Chamado ' + S.numero(r.data.numero) + ' aberto. Respondemos em dias úteis, das 10h às 18h.');
    await carregar();
    abrirChamado(r.data.id);
  }

  // ---------- Um chamado ----------
  async function abrirChamado(id) {
    var c = chamados.filter(function (x) { return x.id === id; })[0];
    if (!c) return;
    atual = c; mensagens = [];
    var g = ++geracao;
    caixa().innerHTML = '<div class="loading">Carregando...</div>';
    var r = await sb.from('chamado_mensagens').select('*').eq('chamado_id', id).order('criado_em', { ascending: true });
    if (g !== geracao) return;
    if (r.error) { caixa().innerHTML = '<div class="empty">' + erroBanco() + '</div>'; return; }
    mensagens = r.data || [];
    desenharChamado();
  }

  function quem(m) {
    if (m.autor === 'suporte') return admin() ? 'Você (A Casa &amp; Designer)' : 'A Casa &amp; Designer';
    return admin() ? esc(atual.restaurante) : 'Você';
  }

  function desenharChamado() {
    var c = atual;
    caixa().innerHTML =
      '<button type="button" class="sp-voltar" data-sp="lista">← Voltar para os chamados</button>' +
      '<div class="sp-cabeca"><div><span class="sp-num">' + S.numero(c.numero) + '</span>' +
        '<h2>' + esc(c.titulo) + '</h2>' +
        '<p class="muted">' + esc(S.nomeDe(S.ASSUNTOS, c.assunto)) + (admin() ? ' · ' + esc(c.restaurante) : '') + ' · aberto em ' + S.quando(c.criado_em) + '</p></div>' +
        '<div class="sp-situacao">' + (admin()
          ? '<label for="sp-mudar">Situação</label><select id="sp-mudar">' + S.SITUACOES.map(function (s) {
              return '<option value="' + s.id + '"' + (s.id === c.situacao ? ' selected' : '') + '>' + s.nome + '</option>'; }).join('') + '</select>'
          : tagSituacao(c.situacao)) + '</div></div>' +
      '<ol class="sp-conversa" aria-label="Conversa do chamado">' + mensagens.map(function (m) {
        return '<li class="sp-msg ' + (m.autor === 'suporte' ? 'de-suporte' : 'de-cliente') + '"><div class="sp-msg-quem">' + quem(m) +
          ' <span>' + S.quando(m.criado_em) + '</span></div><p>' + esc(m.texto) + '</p></li>';
      }).join('') + '</ol>' +
      '<form class="sp-form" id="sp-responder" novalidate>' +
        '<label for="sp-resposta">' + (admin() ? 'Responder ao restaurante' : 'Responder') + '</label>' +
        (!admin() && c.situacao === 'resolvido' ? '<p class="sp-dica">Este chamado foi resolvido. Se você responder, ele volta a ficar aberto.</p>' : '') +
        '<textarea id="sp-resposta" maxlength="2000" rows="4" required></textarea>' +
        '<p class="sp-erro" id="sp-erro" role="alert"></p>' +
        '<div class="sp-acoes"><button type="submit" class="sp-btn cheio" id="sp-enviar">Enviar resposta</button></div>' +
      '</form>' + (admin() ? '' : prazo());
    el('sp-responder').addEventListener('submit', responder);
    if (admin()) el('sp-mudar').addEventListener('change', mudarSituacao);
  }

  async function responder(e) {
    e.preventDefault();
    if (ocupado) return;
    var texto = el('sp-resposta').value.trim();
    if (!texto) { el('sp-erro').textContent = 'Escreva a resposta.'; return; }
    ocupado = true; el('sp-enviar').disabled = true; el('sp-enviar').textContent = 'Enviando...';
    var r = await sb.rpc('responder_chamado', { p_id: atual.id, p_texto: texto });
    ocupado = false;
    if (r.error || !r.data || !r.data.ok) {
      el('sp-enviar').disabled = false; el('sp-enviar').textContent = 'Enviar resposta';
      el('sp-erro').textContent = erroBanco();
      return;
    }
    recado('Resposta enviada.');
    var id = atual.id;
    await carregar();
    abrirChamado(id);
  }

  async function mudarSituacao() {
    var sel = el('sp-mudar'), antes = atual.situacao;
    sel.disabled = true;
    var r = await sb.rpc('mudar_situacao_chamado', { p_id: atual.id, p_situacao: sel.value });
    sel.disabled = false;
    if (r.error || !r.data || !r.data.ok) { sel.value = antes; recado('Não foi possível mudar a situação. Tente de novo.'); return; }
    atual.situacao = sel.value;
    recado('Situação: ' + S.nomeDe(S.SITUACOES, sel.value) + '.');
    carregar(true);
  }

  // ---------- Dados ----------
  async function carregar(semDesenhar) {
    var g = ++geracao;
    var q = sb.from('chamados').select('*');
    if (!admin()) q = q.eq('restaurante', casa);
    var r = await q.order('atualizado_em', { ascending: false });
    if (g !== geracao && !semDesenhar) return false;
    if (r.error) { if (!semDesenhar) caixa().innerHTML = '<div class="empty">' + erroBanco() + '</div>'; return false; }
    chamados = r.data || [];
    if (atual) atual = chamados.filter(function (x) { return x.id === atual.id; })[0] || atual;
    return true;
  }

  function cliques(e) {
    var b = e.target.closest('[data-sp]');
    if (!b || !caixa().contains(b)) return;
    var a = b.dataset.sp;
    if (a === 'novo') desenharNovo();
    else if (a === 'lista') { geracao++; desenharLista(); }
    else if (a === 'ver') abrirChamado(b.dataset.id);
  }

  async function abrir(cliente, opcoes) {
    sb = cliente; modo = opcoes.modo === 'admin' ? 'admin' : 'cliente'; casa = opcoes.restaurante || null;
    var c = caixa(); if (!c) return;
    if (!c.dataset.ligado) { c.addEventListener('click', cliques); c.dataset.ligado = '1'; }
    c.innerHTML = '<div class="loading">Carregando...</div>';
    if (await carregar()) desenharLista();
  }

  function fechar() {
    geracao++; sb = null; casa = null; chamados = []; atual = null; mensagens = []; ocupado = false;
    var c = caixa(); if (c) c.innerHTML = '';
  }

  // Simulação local para conferir a tela sem tocar no banco.
  function falso(dados) {
    function consulta(linhas) {
      var q = { r: linhas.slice() };
      q.select = function () { return q; };
      q.eq = function (k, v) { q.r = q.r.filter(function (x) { return x[k] === v; }); return q; };
      q.order = function () { return q; };
      q.then = function (ok) { return Promise.resolve({ data: q.r.slice(), error: null }).then(ok); };
      return q;
    }
    var agora = function () { return new Date().toISOString(); };
    return {
      from: function (t) { return consulta(t === 'chamados' ? dados.chamados : dados.mensagens); },
      rpc: async function (nome, a) {
        window.SuportePainel.chamadas.push([nome, a]);
        var autor = admin() ? 'suporte' : 'cliente';
        if (nome === 'abrir_chamado') {
          var n = dados.chamados.reduce(function (m, c) { return Math.max(m, c.numero); }, 0) + 1, id = 'teste-' + n;
          dados.chamados.push({ id: id, numero: n, restaurante: a.p_restaurante, assunto: a.p_assunto, titulo: a.p_titulo, situacao: 'aberto', ultima_de: autor, criado_em: agora(), atualizado_em: agora() });
          dados.mensagens.push({ chamado_id: id, autor: autor, texto: a.p_mensagem, criado_em: agora() });
          return { data: { ok: true, id: id, numero: n }, error: null };
        }
        var c = dados.chamados.filter(function (x) { return x.id === a.p_id; })[0];
        if (nome === 'responder_chamado') {
          dados.mensagens.push({ chamado_id: c.id, autor: autor, texto: a.p_texto, criado_em: agora() });
          c.ultima_de = autor; c.atualizado_em = agora();
          if (autor === 'cliente' && c.situacao === 'resolvido') c.situacao = 'aberto';
          return { data: { ok: true, situacao: c.situacao }, error: null };
        }
        c.situacao = a.p_situacao; c.atualizado_em = agora();
        return { data: { ok: true }, error: null };
      }
    };
  }

  window.SuportePainel = {
    abrir: abrir,
    fechar: fechar,
    chamadas: [],
    mostrarParaTeste: function (dados, opcoes) {
      return abrir(falso({ chamados: dados.chamados.slice(), mensagens: dados.mensagens.slice() }), opcoes);
    }
  };
})();
