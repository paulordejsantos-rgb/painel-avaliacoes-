/* ============================================================
   Aba Hoje do portal do restaurante: busca os dados e desenha.
   As regras (contas, textos, datas) ficam em assets/js/hoje.js.
   A página chama HojePortal.abrir(sb, restaurante).
   Spec: docs/superpowers/specs/2026-12-13-tela-hoje-comemoracoes-design.md
   ============================================================ */
(function () {
  'use strict';
  // Casas com a aba Hoje ligada. Casa nova: acrescente aqui depois de conferir que ela grava pedidos.
  var CASAS = ['Pizzaria Premium', 'The Burger Foundry', 'Bistrô Elegante'];
  var H = window.Hoje;
  var sb = null, restaurante = '', d = null, pessoa = null, canal = null, timer = null, espera = null, agoraTeste = null;
  var geral = false;   // true no CRM do administrador (crm.html): contatos de todas as casas, sem a tela Hoje

  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return '&#' + c.charCodeAt(0) + ';'; }); }
  function el(id) { return document.getElementById(id); }
  function reais(v) { return v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' }); }
  function agora() { return agoraTeste || new Date(); }
  function plural(n, um, varios) { return n + ' ' + (n === 1 ? um : varios); }

  // ---------- Dados ----------
  async function carregarGeral() {
    var r = await Promise.all([
      sb.from('operacao_restaurantes').select('restaurante,plano'),
      sb.from('comemoracoes').select('id,restaurante,tipo,nome,dia,mes,whatsapp,parabens_em,aceite_em'),
      sb.from('presentes_casa').select('*')
    ]);
    if (r.some(function (x) { return x.error; })) {
      if (d) aviso('Sem conexão. Os dados podem estar desatualizados.'); else erroCrm();
      return;
    }
    d = { planos: {}, presentesDasCasas: {}, comemoracoes: r[1].data };
    r[0].data.forEach(function (x) { d.planos[x.restaurante] = x.plano; });
    r[2].data.forEach(function (x) { d.presentesDasCasas[x.restaurante] = x; });
    desenharCrm();
  }
  function erroCrm() {
    crmHtml = '';
    el('crm-container').innerHTML = '<div class="empty">Não foi possível carregar os clientes. <button type="button" class="hj-btn" data-hj="recarregar">Tentar de novo</button></div>';
  }
  async function carregar() {
    if (geral) return carregarGeral();
    var inicio = H.inicioDoDia(agora());
    var mes = new Date(inicio.getTime() - 30 * 86400000).toISOString();
    var i = inicio.toISOString();
    var r = await Promise.all([
      sb.from('operacao_restaurantes').select('plano,cortesia').eq('restaurante', restaurante).maybeSingle(),
      sb.from('comandas').select('id,mesa,aberta_em,fechada_em,valor_pago,cortesia,cortesia_tipo,cortesia_festa,motivo_diferenca').eq('restaurante', restaurante).gte('aberta_em', i),
      sb.from('pedidos').select('id,comanda_id,mesa,itens,total,estado,criado_em,pronto_em').eq('restaurante', restaurante).gte('criado_em', i),
      sb.from('avisos').select('id,comanda_id,mesa,tipo,festa,segredo,criado_em,atendido_em').eq('restaurante', restaurante).gte('criado_em', i),
      sb.from('avaliacoes').select('id,nota_digital,nota_tradicional,nota_estabelecimento,sugestao,created_at,cuidado_em').eq('restaurante', restaurante).gte('created_at', mes),
      sb.from('comemoracoes').select('id,tipo,nome,dia,mes,whatsapp,parabens_em,aceite_em').eq('restaurante', restaurante),
      sb.from('presentes_casa').select('*').eq('restaurante', restaurante).maybeSingle()
    ]);
    if (r.some(function (x) { return x.error; })) {
      if (d) aviso('Sem conexão. Os dados podem estar desatualizados.');
      else el('hoje-container').innerHTML = '<div class="empty">Não foi possível carregar a tela Hoje. <button type="button" class="hj-btn" data-hj="recarregar">Tentar de novo</button></div>';
      if (!d) erroCrm();
      return;
    }
    d = { plano: (r[0].data || {}).plano || 'profissional', cortesia: !!(r[0].data || {}).cortesia, comandas: r[1].data, pedidos: r[2].data, avisos: r[3].data,
          avaliacoes: r[4].data, comemoracoes: r[5].data, presentes: r[6].data || {} };
    desenharCrm();
    var foco = document.activeElement;                    // não fecha a lista de presentes na mão do dono
    if (foco && foco.dataset && (foco.dataset.presente || foco.dataset.limite)) return;
    desenhar();
  }
  function agendar() { clearTimeout(espera); espera = setTimeout(carregar, 300); }

  async function rpc(nome, args) {
    var r = await sb.rpc(nome, args);
    if (r.error) { aviso('Não foi possível salvar. Tente de novo.'); return false; }
    return true;
  }

  // ---------- Tela ----------
  function desenhar() {
    var t = agora(), dia = H.diaDoRestaurante(t), r = H.resumoDoDia(d);
    var hora = new Date(t.getTime() - 3 * 3600000).getUTCHours();
    var saudacao = hora >= 5 && hora < 12 ? 'Bom dia' : hora >= 12 && hora < 18 ? 'Boa tarde' : 'Boa noite';
    var data = new Date(Date.UTC(dia.ano, dia.mes - 1, dia.dia)).toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' });
    el('hoje-container').innerHTML =
      '<div class="hj-ola"><h2>' + saudacao + '! ' + (r.mesas ? 'Hoje sua casa recebeu <em>' + plural(r.mesas, 'mesa', 'mesas') + '.</em>' : 'Sua casa está pronta para <em>receber.</em>') + '</h2>' +
        '<p>' + esc(data.charAt(0).toUpperCase() + data.slice(1)) + ', às ' + t.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit', timeZone: 'America/Sao_Paulo' }) + '</p></div>' +
      '<dl class="hj-numeros">' +
        numero('Vendas pelo cardápio', reais(r.vendas), r.pedidos && r.mesas ? 'média de ' + reais(r.vendas / r.mesas) + ' por mesa' : 'ainda sem pedidos') +
        numero('Pedidos', r.pedidos, 'feitos na mesa') +
        numero('Espera na cozinha', r.espera == null ? '—' : r.espera + ' min', r.espera == null ? 'nenhum prato pronto ainda' : 'do pedido até ficar pronto') +
        numero('Garçom atende em', r.atendimento == null ? '—' : r.atendimento + ' min', r.atendimento == null ? 'nenhum chamado atendido ainda' : 'depois que a mesa chama') +
      '</dl><div class="hj-grade">' + blocoUrgentes(H.urgentes(dadosUrgentes(t), t)) + blocoElogio() + blocoFestas(dia) + blocoContas() + blocoHoras(r) + blocoPratos(r) + '</div>';
  }

  function dadosUrgentes(t) {
    var semana = t.getTime() - 7 * 86400000;
    return Object.assign({}, d, { avaliacoes: d.avaliacoes.filter(function (a) { return new Date(a.created_at).getTime() >= semana; }) });
  }

  function numero(rotulo, valor, nota) { return '<div><dt>' + rotulo + '</dt><dd>' + valor + '<small>' + nota + '</small></dd></div>'; }

  function blocoUrgentes(u) {
    return '<section class="hj-bloco hj-largo hj-urgente"><h3>Precisa de você agora</h3>' +
      (u.length ? '<p>' + plural(u.length, 'aviso em aberto', 'avisos em aberto') + '</p><ul class="hj-lista">' + u.map(function (x) {
        return '<li><div class="hj-q"><b>' + esc(x.titulo) + '</b><span>' + esc(x.texto) + '</span></div>' +
          (x.botao ? '<button type="button" class="hj-btn cheio" data-hj="resolver" data-tipo="' + x.tipo + '" data-id="' + esc(x.id) + '">' + x.botao + '</button>' : '') + '</li>';
      }).join('') + '</ul>' : '<p class="hj-ok">✓ Tudo em dia. Nenhum cliente esperando por você.</p>') + '</section>';
  }

  function blocoElogio() {
    var e = H.elogio(d.avaliacoes);
    if (!e) return '';
    return '<section class="hj-bloco hj-largo hj-elogio"><div><h3>Um carinho para a equipe</h3><blockquote>“' + esc(e.sugestao.trim()) + '”</blockquote></div>' +
      '<a class="hj-btn" target="_blank" rel="noopener" href="https://wa.me/?text=' + encodeURIComponent('Equipe, olha o que um cliente escreveu sobre a gente:\n\n“' + e.sugestao.trim() + '”\n\nObrigado pelo carinho de vocês!') + '">Mostrar à equipe</a></section>';
  }

  function blocoFestas(dia) {
    var premium = d.plano === 'premium', l = H.proximas(d.comemoracoes, dia, d.plano);
    var mes = new Date(Date.UTC(dia.ano, dia.mes - 1, 1)).toLocaleDateString('pt-BR', { month: 'long', timeZone: 'UTC' });
    return '<section class="hj-bloco hj-largo"><h3>' + (premium ? 'Comemorações de ' + mes + ' e dos próximos 7 dias' : 'Comemorações de hoje e dos próximos 7 dias') + '</h3>' +
      '<p>Só aparece quem deixou o contato e aceitou receber mensagem</p>' +
      (l.length ? '<ul class="hj-lista">' + l.map(function (c) {
        var q = new Date(c.quando), f = c.faltam;
        var quando = f === 0 ? H.FESTAS[c.tipo].hoje : f === 1 ? 'É amanhã' : f > 1 ? 'Faltam ' + f + ' dias' : 'Já passou';
        return '<li><div class="hj-dia' + (f === 0 ? ' hoje' : '') + '"><strong>' + q.getUTCDate() + '</strong>' + q.toLocaleDateString('pt-BR', { month: 'short', timeZone: 'UTC' }) + '</div>' +
          '<div class="hj-q"><b>' + esc(c.nome) + '</b><span>' + H.FESTAS[c.tipo].rotulo + ' · ' + quando + '</span></div>' +
          (c.enviado ? '<span class="hj-ok">✓ Parabéns enviado</span>' : '<button type="button" class="hj-btn' + (f === 0 ? ' cheio' : '') + '" data-hj="carta" data-id="' + esc(c.id) + '" aria-label="Preparar parabéns para ' + esc(c.nome) + '">Preparar parabéns</button>') +
          '<button type="button" class="hj-btn discreto" data-hj="apagar" data-id="' + esc(c.id) + '" aria-label="Apagar o contato de ' + esc(c.nome) + '">Apagar</button></li>';
      }).join('') + '</ul>' : '<p class="hj-vazio">Nenhuma data neste período. Convide os clientes a tocar em “Comemorar” no cardápio.</p>') +
      '<div class="hj-presentes"><h4>Presentes da casa</h4><p>Escolha o que a equipe leva à mesa em cada comemoração</p><div class="hj-tres">' +
        Object.keys(H.FESTAS).map(function (t) {
          return '<label>' + H.FESTAS[t].rotulo + '<select data-presente="' + t + '">' + opcoes(t, d.presentes[t]) + '</select></label>';
        }).join('') + '</div>' + (d.cortesia ? blocoLimites() : '') + '</div></section>';
  }
  function opcoes(tipo, atual) {
    var p = H.presente(tipo, atual).id;
    return H.PRESENTES[tipo].map(function (x) { return '<option value="' + x.id + '"' + (x.id === p ? ' selected' : '') + '>' + x.nome + '</option>'; }).join('');
  }

  // Quanto a casa pode dar por mesa. O Caixa não passa destes valores (conferido no banco).
  function blocoLimites() {
    var p = d.presentes, campo = function (id, rotulo, valor, desligado) {
      return '<label>' + rotulo + '<input data-limite="' + id + '" inputmode="decimal" autocomplete="off" value="' + Number(valor).toFixed(2).replace('.', ',') + '"' + (desligado ? ' disabled' : '') + '></label>';
    };
    return '<h4 class="hj-sub">Limite de cortesia por mesa</h4><p>O Caixa não consegue passar destes valores. Os convidados pagam normalmente.</p>' +
      '<div class="hj-tres">' + campo('limite_presente', 'Presente, até (R$)', p.limite_presente) +
      '<label class="hj-liga"><input type="checkbox" data-limite="consumo_ligado"' + (p.consumo_ligado ? ' checked' : '') + '>Oferecer também o consumo de quem comemora</label>' +
      campo('limite_consumo', 'Consumo, até (R$)', p.limite_consumo, !p.consumo_ligado) + '</div>';
  }

  function blocoContas() {
    if (!d.cortesia) return '';
    var r = H.contasDoDia(d.comandas, d.pedidos);
    return '<section class="hj-bloco hj-largo"><h3>Cortesias da casa</h3>' +
      (r.lista.length ? '<p>Hoje a casa deu ' + reais(r.cortesias) + ' em cortesias' + (r.faltou ? ' e ' + reais(r.faltou) + ' ficaram sem pagar' : '') + '</p>' +
        '<ul class="hj-lista">' + r.lista.map(function (x) {
          return '<li><div class="hj-q"><b>Mesa ' + esc(x.mesa) + '</b><span>' + esc(x.texto) + '</span></div><strong>' + reais(x.valor) + '</strong></li>';
        }).join('') + '</ul>' : '<p class="hj-vazio">Nenhuma cortesia hoje, e nenhuma conta fechada abaixo do consumo.</p>') + '</section>';
  }

  function blocoHoras(r) {
    var corpo = '<p class="hj-vazio">O gráfico aparece quando chegar o primeiro pedido.</p>';
    if (r.horas.length) {
      var max = Math.max.apply(null, r.horas.map(function (h) { return h[1]; }));
      var pico = r.horas.filter(function (h) { return h[1] === max; })[0];
      corpo = '<ul class="hj-colunas">' + r.horas.map(function (h) {
        return '<li title="' + h[0] + ': ' + plural(h[1], 'pedido', 'pedidos') + '"><span>' + h[1] + '</span><i style="height:' + Math.round(h[1] / max * 130) + 'px"></i><b>' + h[0] + '</b></li>';
      }).join('') + '</ul><p>O maior movimento foi às ' + pico[0] + ', com ' + plural(pico[1], 'pedido', 'pedidos') + '.</p>';
    }
    return '<section class="hj-bloco"><h3>Pedidos por hora</h3><p>Hoje, pelo cardápio digital</p>' + corpo + '</section>';
  }

  function blocoPratos(r) {
    var corpo = r.pratos.length ? '<ul class="hj-barras">' + r.pratos.map(function (p) {
      return '<li title="' + esc(p.nome) + ': ' + reais(p.valor) + '"><span>' + esc(p.nome) + '</span><div><i style="width:' + (p.qtd / r.pratos[0].qtd * 100) + '%"></i></div><strong>' + p.qtd + '</strong></li>';
    }).join('') + '</ul>' : '<p class="hj-vazio">Os pratos aparecem quando chegar o primeiro pedido.</p>';
    return '<section class="hj-bloco"><h3>Os mais pedidos</h3><p>Unidades vendidas hoje</p>' + corpo + '</section>';
  }

  // ---------- Aba CRM: quem deixou o contato no cardápio (os mesmos dados da tela Hoje) ----------
  var crmHtml = '';
  function desenharCrm() {
    if (!d) return;
    var dia = H.diaDoRestaurante(agora()), todos = geral ? H.clientesDasCasas(d.comemoracoes, dia, d.planos) : H.clientes(d.comemoracoes, dia, d.plano);
    if (geral && el('crm-casa').value) todos = H.filtrarClientes(todos, '', '', el('crm-casa').value);   // os números também são da casa escolhida
    var lista = H.filtrarClientes(todos, el('crm-busca').value, el('crm-tipo').value);
    var mesAtual = function (iso) { var x = H.diaDoRestaurante(new Date(iso)); return x.ano === dia.ano && x.mes === dia.mes; };
    var perto = todos.filter(function (p) { return p.festas[0].faltam <= 30; }).length;
    var kpi = function (rotulo, valor, nota) { return '<div class="kpi"><div class="kpi-head"><div class="lbl">' + rotulo + '</div></div><div class="val">' + valor + '</div><div class="sub">' + nota + '</div></div>'; };
    el('crm-stats').innerHTML = kpi('Clientes', todos.length, 'deixaram o contato') +
      kpi('Neste mês', todos.filter(function (p) { return mesAtual(p.desde); }).length, 'cadastros feitos no cardápio') +
      kpi('Vão comemorar', perto, 'nos próximos 30 dias');
    el('crm-count').textContent = 'Mostrando ' + plural(lista.length, 'cliente', 'clientes');
    var html = !todos.length ? '<div class="empty">Nenhum cliente ainda. ' + (geral ? 'Quem' : 'Convide as mesas a tocar em “Comemorar” no cardápio: quem') + ' deixar o contato ' + (geral ? 'em “Comemorar” no cardápio ' : '') + 'aparece aqui.</div>'
      : !lista.length ? '<div class="empty">Nenhum cliente encontrado com essa busca.</div>'
      : '<table><thead><tr><th class="crm-col-nome">Cliente</th>' + (geral ? '<th>Restaurante</th>' : '') + '<th>WhatsApp</th><th class="crm-col-festas">Comemorações</th><th>Cadastro</th></tr></thead><tbody>' + lista.map(linhaCrm).join('') + '</tbody></table>';
    if (html === crmHtml) return;                         // a atualização de cada minuto não tira o foco de ninguém
    crmHtml = html; el('crm-container').className = ''; el('crm-container').innerHTML = html;
  }
  function linhaCrm(p) {
    return '<tr class="item"><td data-label="Cliente"><span class="crm-nome">' + esc(p.nome) + '</span></td>' + (geral ? '<td data-label="Restaurante">' + esc(p.restaurante) + '</td>' : '') +
      '<td data-label="WhatsApp"><span class="crm-fone">' + esc(H.telefone(p.whatsapp)) + '</span></td><td data-label="Comemorações">' +
      p.festas.map(function (f) {
        var data = new Date(Date.UTC(2024, f.mes - 1, f.dia)).toLocaleDateString('pt-BR', { day: 'numeric', month: 'long', timeZone: 'UTC' });
        var quando = f.faltam === 0 ? 'é hoje!' : f.faltam === 1 ? 'é amanhã' : 'faltam ' + f.faltam + ' dias';
        return '<div class="crm-festa"><div>' + H.FESTAS[f.tipo].rotulo + '<small>' + data + ' · ' + quando + '</small></div>' +
          (f.enviado ? '<span class="hj-ok">✓ Parabéns enviado</span>' : f.podeParabens ? '<button type="button" class="hj-btn" data-hj="carta" data-id="' + esc(f.id) + '" aria-label="Preparar parabéns para ' + esc(f.nome) + '">Preparar parabéns</button>' : '') +
          '<button type="button" class="hj-btn discreto" data-hj="apagar" data-id="' + esc(f.id) + '" aria-label="Apagar ' + H.FESTAS[f.tipo].rotulo.toLowerCase() + ' de ' + esc(f.nome) + '">Apagar</button></div>';
      }).join('') + '</td><td class="muted" data-label="Cadastro">' + new Date(p.desde).toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo' }) + '</td></tr>';
  }

  // ---------- Mensagem de parabéns ----------
  function montarCarta() {
    if (el('hj-carta')) return;
    var dlg = document.createElement('dialog');
    dlg.id = 'hj-carta'; dlg.className = 'hj-carta'; dlg.setAttribute('aria-labelledby', 'hj-carta-titulo');
    dlg.innerHTML = '<h2 id="hj-carta-titulo"></h2>' +
      '<label>Presente da casa (você escolhe)<select id="hj-mimo"></select></label>' +
      '<label>Mensagem (pode mudar à vontade)<textarea id="hj-texto" rows="8"></textarea></label>' +
      '<div class="hj-acoes"><a class="hj-btn cheio" id="hj-zap" target="_blank" rel="noopener">Abrir no WhatsApp</a>' +
      '<button type="button" class="hj-btn" data-hj="enviei">Já enviei</button><button type="button" class="hj-btn" data-hj="fechar">Fechar</button></div>';
    document.body.appendChild(dlg);
    el('hj-mimo').addEventListener('change', escrever);
    el('hj-texto').addEventListener('input', ligar);
    var faixa = document.createElement('div');
    faixa.id = 'hj-recado'; faixa.className = 'hj-recado'; faixa.setAttribute('role', 'status');
    document.body.appendChild(faixa);
  }
  function escrever() { el('hj-texto').value = H.mensagem(pessoa, pessoa.restaurante || restaurante, el('hj-mimo').value); ligar(); }
  function ligar() { el('hj-zap').href = H.linkWhatsApp(pessoa.whatsapp, el('hj-texto').value); }

  var tRecado;
  function aviso(t) {
    var r = el('hj-recado'); if (!r) return;
    r.textContent = t; r.classList.add('ver');
    clearTimeout(tRecado); tRecado = setTimeout(function () { r.classList.remove('ver'); }, 4500);
  }

  // ---------- Ações ----------
  document.addEventListener('click', async function (e) {
    var b = e.target.closest('[data-hj]'); if (!b) return;
    var acao = b.dataset.hj, id = b.dataset.id;
    if (acao === 'recarregar') return carregar();
    if (acao === 'fechar') return el('hj-carta').close();
    if (acao === 'carta') {
      pessoa = d.comemoracoes.find(function (c) { return c.id === id; }); if (!pessoa) return;
      el('hj-carta-titulo').textContent = 'Parabéns para ' + pessoa.nome;
      el('hj-mimo').innerHTML = opcoes(pessoa.tipo, (geral ? d.presentesDasCasas[pessoa.restaurante] || {} : d.presentes)[pessoa.tipo]);
      escrever(); el('hj-carta').showModal(); return;
    }
    if (acao === 'apagar') {
      var c = d.comemoracoes.find(function (x) { return x.id === id; });
      if (!c || !confirm('Apagar o contato de ' + c.nome + '? Não dá para desfazer.')) return;
    }
    b.disabled = true;
    var ok = acao === 'enviei' ? await rpc('marcar_parabens', { p_id: pessoa.id })
      : acao === 'apagar' ? await rpc('apagar_comemoracao', { p_id: id })
      : b.dataset.tipo === 'avaliacao' ? await rpc('cuidar_avaliacao', { p_id: id })
      : await rpc('atender_aviso', { p_aviso: id });
    b.disabled = false;
    if (!ok) return;
    if (acao === 'enviei') { el('hj-carta').close(); aviso('Pronto! ' + pessoa.nome + ' ficou como parabéns enviado.'); }
    if (acao === 'apagar') aviso('Contato apagado.');
    carregar();
  });

  document.addEventListener('change', async function (e) {
    var t = e.target.dataset && e.target.dataset.presente; if (!t) return;
    var s = e.target, novo = s.value, antes = H.presente(t, d.presentes[t]).id;
    if (await rpc('escolher_presente', { p_restaurante: restaurante, p_tipo: t, p_presente: novo })) {
      d.presentes[t] = novo; aviso('Presente escolhido: ' + H.presente(t, novo).nome + '.');
    } else s.value = antes;
  });

  document.addEventListener('change', async function (e) {
    var campo = e.target.dataset && e.target.dataset.limite; if (!campo) return;
    var novo = Object.assign({}, d.presentes), el0 = e.target, v;
    if (campo === 'consumo_ligado') v = el0.checked;
    else {
      var t = el0.value.trim().replace(/^R\$\s*/, '');
      v = t === '' ? NaN : Number(t.indexOf(',') >= 0 ? t.replace(/\./g, '').replace(',', '.') : t);
      if (!(v >= 0 && v <= 5000)) { aviso('Digite um valor entre 0 e 5.000. Ex.: 100,00'); el0.value = Number(d.presentes[campo]).toFixed(2).replace('.', ','); return; }
    }
    novo[campo] = v;
    if (await rpc('configurar_cortesia', { p_restaurante: restaurante, p_limite_presente: Number(novo.limite_presente),
      p_consumo_ligado: !!novo.consumo_ligado, p_limite_consumo: Number(novo.limite_consumo) })) {
      d.presentes = novo;
      aviso(campo !== 'consumo_ligado' ? 'Limite guardado: ' + reais(v) + ' por mesa.' : v ? 'Consumo de quem comemora ligado.' : 'Consumo de quem comemora desligado.');
      if (campo === 'consumo_ligado') document.querySelector('[data-limite=limite_consumo]').disabled = !v;
    } else if (campo === 'consumo_ligado') el0.checked = !v;
    else el0.value = Number(d.presentes[campo]).toFixed(2).replace('.', ',');
  });

  // ---------- Liga e desliga ----------
  async function abrir(cliente, casa) {
    sb = cliente; restaurante = casa; montarCarta();
    await carregar();
    if (canal) return;
    var s = await sb.auth.getSession(), token = s.data && s.data.session && s.data.session.access_token;
    if (token) await sb.realtime.setAuth(token);
    canal = sb.channel('hoje-' + Date.now());
    ['comandas', 'pedidos', 'avisos'].forEach(function (t) {
      canal.on('postgres_changes', { event: '*', schema: 'public', table: t, filter: 'restaurante=eq.' + casa }, agendar);
    });
    canal.subscribe();
    timer = setInterval(carregar, 60000);   // atualiza os minutos e cobre evento perdido
  }
  function fechar() {
    clearInterval(timer); clearTimeout(espera);
    if (canal) { sb.removeChannel(canal); canal = null; }
    d = null; if (el('hoje-container')) el('hoje-container').innerHTML = '';
    crmHtml = ''; ['crm-stats', 'crm-container', 'crm-count'].forEach(function (id) { el(id).innerHTML = ''; });
    ['crm-busca', 'crm-tipo', 'crm-casa'].forEach(function (id) { if (el(id)) el(id).value = ''; });
  }

  // CRM do administrador: lê de novo cada vez que a aba é aberta.
  async function abrirGeral(cliente) {
    sb = cliente; geral = true; montarCarta();
    await carregar();
  }

  window.HojePortal = {
    abrirGeral: abrirGeral,
    temHoje: function (casa) { return CASAS.indexOf(casa) >= 0; }, abrir: abrir, fechar: fechar, filtrarCrm: desenharCrm,
    // Ver a tela sem senha (CLAUDE.md, "Como testar sem senha"): dados de exemplo, nada vai ao banco.
    mostrarParaTeste: function (casa, dados, quando) {
      restaurante = casa; d = dados; agoraTeste = quando ? new Date(quando) : null;
      sb = { rpc: async function (n, a) { window.HojePortal.chamadas.push([n, a]); return { error: null }; },
             from: function () { throw new Error('teste não lê o banco'); } };
      geral = !!dados.planos;                         // com planos por casa: CRM do administrador
      carregar = async function () { if (!geral) desenhar(); desenharCrm(); };
      montarCarta(); carregar();
    },
    chamadas: []
  };
})();
