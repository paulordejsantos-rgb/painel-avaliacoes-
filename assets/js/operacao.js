/* ============================================================
   Regras da operação em tempo real (A Casa & Designer).
   Usado pelas telas Caixa e Cozinha. Sem dependências; testado em
   tests/operacao.test.js (npm test).
   Spec: docs/superpowers/specs/2026-12-10-operacao-tempo-real-design.md

   Os limites de validarItens são os mesmos da função SQL fazer_pedido
   (migracoes/2026-12-10_operacao_tempo_real.sql) e as mensagens são as
   mesmas de app/operacao.ts no cardápio. Mudou aqui, mude lá.
   ============================================================ */
(function (raiz) {
  'use strict';

  var ESTADOS_PEDIDO = ['recebido', 'preparando', 'pronto', 'entregue'];
  var ROTULO_ESTADO = { recebido: 'Recebido', preparando: 'Preparando', pronto: 'Pronto', entregue: 'Entregue' };
  var MENSAGEM_ERRO = {
    mesa_fechada: 'Peça ao garçom para abrir a sua mesa.',
    codigo_errado: 'Código incorreto — confira com o garçom.',
    bloqueada: 'Muitas tentativas. Chame o garçom.',
    itens_invalidos: 'Não foi possível enviar este pedido.',
    limite: 'Muitos pedidos seguidos. Aguarde um pouco.',
    mesa_inexistente: 'Mesa não encontrada.'
  };
  var LIM = { itensMax: 50, nomeMax: 80, qtdMax: 50, precoMax: 1000, obsMax: 200 };

  function proximoEstado(estado) {
    var i = ESTADOS_PEDIDO.indexOf(estado);
    return i >= 0 && i < ESTADOS_PEDIDO.length - 1 ? ESTADOS_PEDIDO[i + 1] : null;
  }

  function itemValido(it) {
    if (!it || typeof it !== 'object') return false;
    if (typeof it.nome !== 'string' || it.nome.trim().length < 1 || it.nome.length > LIM.nomeMax) return false;
    if (typeof it.qtd !== 'number' || !Number.isInteger(it.qtd) || it.qtd < 1 || it.qtd > LIM.qtdMax) return false;
    if (typeof it.preco !== 'number' || !isFinite(it.preco) || it.preco < 0 || it.preco > LIM.precoMax) return false;
    if (it.obs != null && (typeof it.obs !== 'string' || it.obs.length > LIM.obsMax)) return false;
    return true;
  }

  function validarItens(itens) {
    if (!Array.isArray(itens) || itens.length < 1 || itens.length > LIM.itensMax) return 'itens_invalidos';
    return itens.every(itemValido) ? null : 'itens_invalidos';
  }

  function totalItens(itens) {
    var centavos = (itens || []).reduce(function (s, it) { return s + Math.round(it.preco * 100) * it.qtd; }, 0);
    return centavos / 100;
  }

  function formatarBRL(v) {
    var centavos = Math.round((Number(v) || 0) * 100);
    var neg = centavos < 0; centavos = Math.abs(centavos);
    var inteiro = String(Math.floor(centavos / 100)).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
    var dec = String(centavos % 100).padStart(2, '0');
    return (neg ? '-' : '') + 'R$ ' + inteiro + ',' + dec;
  }

  function mesaDaUrl(search) {
    var m = /[?&]mesa=([^&]*)/.exec(search || '');
    if (!m || !/^\d+$/.test(m[1])) return null;
    var n = parseInt(m[1], 10);
    return n > 0 ? n : null;
  }

  function codigoValido(c) { return typeof c === 'string' && /^\d{4}$/.test(c); }

  function minutosDesde(iso, agora) {
    var d = ((agora || new Date()).getTime() - new Date(iso).getTime()) / 60000;
    return d > 0 ? Math.floor(d) : 0;
  }

  function gradeMesas(numMesas, comandas, avisos) {
    var grade = [];
    for (var m = 1; m <= numMesas; m++) {
      grade.push({
        mesa: m,
        aberta: (comandas || []).some(function (c) { return c.mesa === m && !c.fechada_em; }),
        avisos: (avisos || []).filter(function (a) { return a.mesa === m && !a.atendido_em; }).length
      });
    }
    return grade;
  }

  // Fechamento com cortesia: as mesmas regras de fechar_mesa no banco
  // (migracoes/2026-12-13_cortesia_da_casa.sql), para avisar antes de enviar.
  // Devolve o que falta corrigir, ou '' se pode fechar.
  function conferirFechamento(c, regras) {
    var cent = function (v) { return Math.round(Number(v || 0) * 100); };
    var consumo = cent(c.consumo), cortesia = cent(c.cortesia);
    if (cortesia > 0) {
      if (!c.tipo) return 'Escolha o que é a cortesia.';
      if (!c.festa) return 'Escolha o que a mesa comemora.';
      if (c.tipo === 'consumo' && !regras.consumo_ligado) return 'O dono não ligou o consumo por conta da casa.';
      var limite = c.tipo === 'consumo' ? regras.limite_consumo : regras.limite_presente;
      if (cortesia > cent(limite)) return 'A cortesia passa do limite do dono, que é ' + formatarBRL(Number(limite)) + ' por mesa.';
      if (cortesia > consumo) return 'A cortesia é maior que o consumo da mesa.';
    }
    var falta = consumo - cent(c.pago) - cortesia;
    if (falta > 0 && !c.motivo) return 'Faltam ' + formatarBRL(falta / 100) + ' para o consumo da mesa. Escolha o motivo.';
    return '';
  }

  var api = {
    ESTADOS_PEDIDO: ESTADOS_PEDIDO, ROTULO_ESTADO: ROTULO_ESTADO, MENSAGEM_ERRO: MENSAGEM_ERRO,
    proximoEstado: proximoEstado, validarItens: validarItens, totalItens: totalItens,
    formatarBRL: formatarBRL, mesaDaUrl: mesaDaUrl, codigoValido: codigoValido,
    minutosDesde: minutosDesde, gradeMesas: gradeMesas,
    conferirFechamento: conferirFechamento
  };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else raiz.Operacao = api;
})(typeof window !== 'undefined' ? window : this);
