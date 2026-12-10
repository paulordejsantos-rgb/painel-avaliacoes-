/* ============================================================
   Aba "Instalação" do Portal do restaurante.
   Depende de assets/js/instalacao-cliente.js (window.InstalacaoCliente)
   e do client Supabase da página. O dono só lê a própria linha de
   instalacao_cliente e marca passos pela função marcar_passo_instalacao.
   ============================================================ */
(function () {
  'use strict';
  var IC = window.InstalacaoCliente;

  function dataBR(d) {
    return d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric' });
  }

  function render(el, reg, aoMarcar) {
    if (!reg || !reg.liberado_em) {
      el.innerHTML =
        '<div class="inst-vazio"><h3>Instalação ainda não liberada</h3>' +
        '<p>Seu acesso à instalação é liberado depois da assinatura do contrato. ' +
        'Dúvidas? Fale com a gente pelo WhatsApp (21) 99098-0965, em dias úteis, das 10h às 18h.</p></div>';
      return;
    }
    var passos = reg.passos || {};
    var prog = IC.progressoCliente(passos);
    var limite = new Date(Date.parse(reg.liberado_em) + 15 * 86400000);
    var inicio = IC.inicioCarencia(reg.liberado_em, passos);
    var fim = IC.fimCarencia(inicio);

    var html =
      '<div class="inst-topo">' +
        '<div><h2>Instalação do seu cardápio</h2>' +
        '<p>Siga os passos e marque cada um quando terminar. A gente acompanha daqui.</p></div>' +
        '<div class="inst-prog"><strong>' + prog.feitos + ' de ' + prog.total + ' passos</strong>' +
        '<div class="inst-barra"><span style="width:' + prog.pct + '%"></span></div></div>' +
      '</div>' +
      '<div class="inst-datas">' +
        '<div><span>Prazo para instalar</span><strong>até ' + dataBR(limite) + '</strong></div>' +
        '<div><span>Seus 30 dias sem mensalidade</span><strong>' + dataBR(inicio) + ' a ' + dataBR(fim) + '</strong></div>' +
      '</div>' +
      '<ol class="inst-passos">';
    IC.PASSOS_CLIENTE.forEach(function (p, i) {
      var feito = !!passos[p.id];
      html +=
        '<li class="inst-passo' + (feito ? ' feito' : '') + '">' +
          '<label><input type="checkbox" data-passo="' + p.id + '"' + (feito ? ' checked' : '') + '>' +
          '<span class="inst-num">' + (i + 1) + '</span>' +
          '<span class="inst-txt"><strong>' + p.titulo + '</strong><small>' + p.comoFazer + '</small></span></label>' +
        '</li>';
    });
    html += '</ol>';
    el.innerHTML = html;

    el.querySelectorAll('input[data-passo]').forEach(function (cb) {
      cb.addEventListener('change', function () { aoMarcar(cb); });
    });
  }

  window.carregarInstalacaoPortal = async function (sb, restaurante) {
    var el = document.getElementById('instalacao-container');
    el.innerHTML = '<div class="loading">Carregando...</div>';
    var res = await sb.from('instalacao_cliente').select('*').eq('restaurante', restaurante).maybeSingle();
    if (res.error) {
      el.innerHTML = '<div class="inst-vazio"><p>Não foi possível carregar a instalação. Tente de novo em instantes.</p></div>';
      return;
    }
    var reg = res.data;

    async function aoMarcar(cb) {
      cb.disabled = true;
      var r = await sb.rpc('marcar_passo_instalacao', { p_passo: cb.dataset.passo, p_feito: cb.checked });
      if (r.error) {
        cb.checked = !cb.checked;
        cb.disabled = false;
        alert('Não foi possível salvar este passo. Tente de novo ou fale com a gente pelo WhatsApp.');
        return;
      }
      reg.passos = r.data;
      render(el, reg, aoMarcar);
    }

    render(el, reg, aoMarcar);
  };
})();
