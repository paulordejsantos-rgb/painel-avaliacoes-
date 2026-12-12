/* ============================================================
   Cálculos do Dashboard (dashboard.html): transforma as linhas
   lidas do Supabase nos números da tela. Só funções puras, sem
   banco nem DOM. Testado em tests/dashboard.test.js.
   ============================================================ */
(function (raiz) {
  'use strict';

  var ETAPAS_FUNIL = [
    { estagio: 'novo_lead', rotulo: 'Novo lead' },
    { estagio: 'contato_feito', rotulo: 'Contato feito' },
    { estagio: 'proposta_enviada', rotulo: 'Proposta enviada' },
    { estagio: 'contrato_assinado', rotulo: 'Contrato assinado' },
    { estagio: 'cliente_ativo', rotulo: 'Cliente ativo' },
    { estagio: 'cliente_inativo', rotulo: 'Cliente inativo' },
    { estagio: 'perdido', rotulo: 'Perdido' }
  ];
  var FORA_DA_NEGOCIACAO = ['cliente_ativo', 'cliente_inativo', 'perdido'];
  var SITUACOES = [
    { status: 'pago', rotulo: 'Pago' },
    { status: 'pendente', rotulo: 'Pendente' },
    { status: 'atrasado', rotulo: 'Atrasado' }
  ];

  function num(v) {
    var n = Number(v);
    return v === null || v === undefined || v === '' || isNaN(n) ? 0 : n;
  }
  function centavos(v) { return Math.round(v * 100) / 100; }
  function soma(lista, campo) {
    return centavos((lista || []).reduce(function (t, x) { return t + num(x[campo]); }, 0));
  }
  function media(lista, campo) {
    var vals = (lista || []).map(function (x) { return x[campo]; })
      .filter(function (v) { return v !== null && v !== undefined && v !== '' && !isNaN(Number(v)); })
      .map(Number);
    if (!vals.length) return null;
    return Math.round(vals.reduce(function (a, b) { return a + b; }, 0) / vals.length * 10) / 10;
  }
  function porNome(a, b) { return a.localeCompare(b, 'pt-BR'); }

  function formatarReais(v) {
    if (v === null || v === undefined || v === '') return '—';
    var partes = num(v).toFixed(2).split('.');
    return 'R$ ' + partes[0].replace(/\B(?=(\d{3})+(?!\d))/g, '.') + ',' + partes[1];
  }

  function formatarNota(v) {
    if (v === null || v === undefined || v === '') return '—';
    return num(v).toFixed(1).replace('.', ',');
  }

  function montarFunil(contatos) {
    return ETAPAS_FUNIL.map(function (e) {
      var daEtapa = (contatos || []).filter(function (c) { return c.estagio === e.estagio; });
      return {
        estagio: e.estagio, rotulo: e.rotulo, contatos: daEtapa.length,
        implantacao: soma(daEtapa, 'valor_estimado'), mensal: soma(daEtapa, 'valor_mensal')
      };
    });
  }

  function resumir(dados) {
    dados = dados || {};
    var contatos = dados.contatos || [];
    var cobrancas = dados.cobrancas || [];
    var emAberto = cobrancas.filter(function (c) { return c.status === 'pendente' || c.status === 'atrasado'; });
    return {
      avaliacoes: (dados.avaliacoes || []).length,
      notaDigital: media(dados.avaliacoes, 'nota_digital'),
      pedidos: (dados.pedidos || []).length,
      vendas: soma(dados.pedidos, 'total'),
      negociacoes: contatos.filter(function (c) { return FORA_DA_NEGOCIACAO.indexOf(c.estagio) < 0; }).length,
      clientesAtivos: contatos.filter(function (c) { return c.estagio === 'cliente_ativo'; }).length,
      aReceber: soma(emAberto, 'valor'),
      atrasado: soma(cobrancas.filter(function (c) { return c.status === 'atrasado'; }), 'valor'),
      conversas: (dados.conversas || []).length
    };
  }

  function avaliacoesPorRestaurante(avaliacoes, restaurantes) {
    return (restaurantes || []).map(function (nome) {
      var daCasa = (avaliacoes || []).filter(function (a) { return a.restaurante === nome; });
      return {
        restaurante: nome, avaliacoes: daCasa.length,
        digital: media(daCasa, 'nota_digital'),
        tradicional: media(daCasa, 'nota_tradicional'),
        estabelecimento: media(daCasa, 'nota_estabelecimento')
      };
    }).sort(function (a, b) { return b.avaliacoes - a.avaliacoes || porNome(a.restaurante, b.restaurante); });
  }

  function operacaoPorRestaurante(operacao, comandas, pedidos) {
    return (operacao || []).map(function (o) {
      var cs = (comandas || []).filter(function (c) { return c.restaurante === o.restaurante; });
      var ps = (pedidos || []).filter(function (p) { return p.restaurante === o.restaurante; });
      return {
        restaurante: o.restaurante, mesas: num(o.num_mesas),
        modo: o.demonstracao ? 'Demonstração' : 'Cliente',
        comandas: cs.length,
        abertas: cs.filter(function (c) { return !c.fechada_em; }).length,
        pedidos: ps.length, vendas: soma(ps, 'total')
      };
    }).sort(function (a, b) { return porNome(a.restaurante, b.restaurante); });
  }

  function cobrancasPorStatus(cobrancas) {
    return SITUACOES.map(function (s) {
      var daSituacao = (cobrancas || []).filter(function (c) { return c.status === s.status; });
      return { status: s.status, rotulo: s.rotulo, quantidade: daSituacao.length, valor: soma(daSituacao, 'valor') };
    });
  }

  // Conversas = telefones distintos em whatsapp_mensagens (a tabela
  // whatsapp_conversas não tem política de leitura para o painel).
  function contarConversas(mensagens) {
    var vistos = {};
    (mensagens || []).forEach(function (m) { if (m.telefone) vistos[m.telefone] = true; });
    return Object.keys(vistos).length;
  }

  var api = {
    ETAPAS_FUNIL: ETAPAS_FUNIL, contarConversas: contarConversas, formatarReais: formatarReais, formatarNota: formatarNota,
    montarFunil: montarFunil, resumir: resumir, avaliacoesPorRestaurante: avaliacoesPorRestaurante,
    operacaoPorRestaurante: operacaoPorRestaurante, cobrancasPorStatus: cobrancasPorStatus
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else raiz.Dashboard = api;
})(typeof window !== 'undefined' ? window : this);
