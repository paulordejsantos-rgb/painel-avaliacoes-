/* ============================================================
   Regras da autoinstalação do cliente (A Casa & Designer).
   Usado pelo portal do restaurante (aba Instalação) e pela aba
   Instalação do painel. Sem dependências; testado em
   tests/instalacao-cliente.test.js (npm test).
   Spec: docs/superpowers/specs/2026-12-10-autoinstalacao-cliente-design.md
   ============================================================ */
(function (raiz) {
  'use strict';

  var DIA = 86400000;
  var PRAZO_INSTALAR_DIAS = 15;
  var CARENCIA_DIAS = 30;
  var PARADO_DIAS = 7;
  var AVISO_FIM_DIAS = 5;
  var WHATSAPP = '(21) 99098-0965';

  // Os mesmos 8 ids estão na função SQL marcar_passo_instalacao
  // (migracoes/2026-12-10_instalacao_cliente.sql). Mudou aqui, mude lá.
  var PASSOS_CLIENTE = [
    { id: 'conferir_cardapio', titulo: 'Confira o seu cardápio no celular',
      comoFazer: 'Abra o link do seu cardápio no celular e confira nomes dos pratos, preços e fotos. Se algo estiver errado, mande para a gente pelo WhatsApp que corrigimos.' },
    { id: 'imprimir_qrcodes', titulo: 'Imprima os QR Codes',
      comoFazer: 'Na aba Documentos deste portal, baixe o arquivo dos QR Codes e imprima. Tem um QR Code para cada mesa.' },
    { id: 'qrcode_mesas', titulo: 'Coloque um QR Code em cada mesa',
      comoFazer: 'Deixe o QR Code num lugar fácil de ver, como um display de mesa ou adesivo. Evite lugares com reflexo forte.' },
    { id: 'testar_mesa', titulo: 'Teste numa mesa com o seu celular',
      comoFazer: 'Aponte a câmera do celular para o QR Code, abra o cardápio e experimente: ligue a janela de Libras e a narração por voz.' },
    { id: 'mostrar_equipe', titulo: 'Mostre o cardápio para a equipe',
      comoFazer: 'Reúna garçons e atendentes por alguns minutos e mostre como o cliente abre o cardápio pelo QR Code.' },
    { id: 'treinar_acessibilidade', titulo: 'Ensine a equipe a apresentar a acessibilidade',
      comoFazer: 'Mostre à equipe os botões de Libras, narração por voz, tamanho da letra e contraste, para que saibam oferecer ao cliente que precisar.' },
    { id: 'salvar_whatsapp', titulo: 'Salve o WhatsApp de suporte',
      comoFazer: 'Salve o número ' + WHATSAPP + ' como "A Casa & Designer — Suporte". Atendemos em dias úteis, das 10h às 18h.' },
    { id: 'cardapio_funcionando', titulo: 'Cardápio funcionando no salão',
      comoFazer: 'Marque este passo quando os clientes já estiverem usando o cardápio. A partir daqui contam os seus 30 dias sem mensalidade.' }
  ];

  var SLUG_POR_RESTAURANTE = {
    'Pizzaria Premium': 'pizzaria-premium',
    'The Burger Foundry': 'burger-foundry',
    'Bistrô Elegante': 'bistro-elegante',
    'Peso & Sabor': 'peso-e-sabor'
  };

  function urlPortal(restaurante) {
    return 'https://painel.acasaedesigner.com/' + SLUG_POR_RESTAURANTE[restaurante] + '/';
  }

  function progressoCliente(passos) {
    var p = passos || {};
    var feitos = PASSOS_CLIENTE.filter(function (x) { return !!p[x.id]; }).length;
    return { feitos: feitos, total: PASSOS_CLIENTE.length, pct: Math.round(feitos * 100 / PASSOS_CLIENTE.length) };
  }

  function inicioCarencia(liberadoEm, passos) {
    if (!liberadoEm) return null;
    var limite = Date.parse(liberadoEm) + PRAZO_INSTALAR_DIAS * DIA;
    var marcado = passos && passos.cardapio_funcionando ? Date.parse(passos.cardapio_funcionando) : Infinity;
    return new Date(Math.min(limite, marcado));
  }

  function fimCarencia(inicio) {
    return new Date(inicio.getTime() + CARENCIA_DIAS * DIA);
  }

  function alertasCliente(reg, hoje) {
    var alertas = [];
    if (!reg || !reg.liberado_em) return alertas;
    var agora = hoje.getTime();
    var passos = reg.passos || {};
    if (progressoCliente(passos).feitos < PASSOS_CLIENTE.length) {
      var ultima = Date.parse(reg.liberado_em);
      Object.keys(passos).forEach(function (k) {
        var t = Date.parse(passos[k]);
        if (t > ultima) ultima = t;
      });
      if (agora - ultima >= PARADO_DIAS * DIA) alertas.push('parado_7_dias');
    }
    var fim = fimCarencia(inicioCarencia(reg.liberado_em, passos)).getTime();
    if (agora < fim && fim - agora <= AVISO_FIM_DIAS * DIA) alertas.push('fim_carencia_5_dias');
    return alertas;
  }

  function emailManual(dados) {
    var assunto = 'Seu cardápio digital está liberado — ' + dados.restaurante;
    var linhas = [
      'Olá' + (dados.nomeContato ? ', ' + dados.nomeContato : '') + '!',
      '',
      'Que bom ter o ' + dados.restaurante + ' com a gente. Seu cardápio digital está liberado para instalação.',
      '',
      'Acesse o seu portal: ' + urlPortal(dados.restaurante),
      'Login: ' + dados.emailDono + ' (a senha eu envio separadamente pelo WhatsApp).',
      '',
      'No portal, abra a aba "Instalação" e siga os passos, marcando cada um:'
    ];
    PASSOS_CLIENTE.forEach(function (p, i) { linhas.push((i + 1) + '. ' + p.titulo); });
    linhas.push(
      '',
      'Você tem até 15 dias para instalar. Quando marcar o último passo, começam os seus 30 dias sem mensalidade.',
      '',
      'Qualquer dúvida, fale comigo pelo WhatsApp ' + WHATSAPP + ', em dias úteis, das 10h às 18h.',
      '',
      'Paulo — A Casa & Designer',
      'contato@acasaedesigner.com'
    );
    var corpo = linhas.join('\n');
    return {
      assunto: assunto,
      corpo: corpo,
      mailto: 'mailto:' + encodeURIComponent(dados.emailDono).replace(/%40/g, '@') + '?subject=' + encodeURIComponent(assunto) + '&body=' + encodeURIComponent(corpo)
    };
  }

  // Confere os dados do dono antes de liberar. Devolve a mensagem de erro ou null.
  function validarDadosDono(o) {
    if (!o.restaurante) return 'Escolha o portal do restaurante.';
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(o.email || '')) return 'Informe um e-mail válido.';
    var lead = o.leads.filter(function (l) { return l.id === o.leadId; })[0] || {};
    var reg = lead.restaurante && o.instPorRest[lead.restaurante];
    if (reg && reg.liberado_em && lead.restaurante !== o.restaurante) {
      return 'A instalação deste cliente já foi liberada no portal ' + lead.restaurante + '. O portal não pode ser trocado.';
    }
    var outro = o.leads.filter(function (l) { return l.id !== o.leadId && l.restaurante === o.restaurante; })[0];
    if (outro) return 'Este portal já está ligado a outro cliente: ' + (outro.nome_restaurante || outro.nome_contato || 'sem nome') + '.';
    return null;
  }

  var api = {
    validarDadosDono: validarDadosDono,
    PASSOS_CLIENTE: PASSOS_CLIENTE,
    SLUG_POR_RESTAURANTE: SLUG_POR_RESTAURANTE,
    urlPortal: urlPortal,
    progressoCliente: progressoCliente,
    inicioCarencia: inicioCarencia,
    fimCarencia: fimCarencia,
    alertasCliente: alertasCliente,
    emailManual: emailManual
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else raiz.InstalacaoCliente = api;
})(typeof window !== 'undefined' ? window : this);
