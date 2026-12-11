/* ============================================================
   Tabela de preços da A Casa & Designer (uso interno do painel).
   Usada pela ficha do CRM (preencher valores pelo plano) e pelo cartão
   "Tabela de preços" da Central. Testado em tests/precos.test.js.

   Os valores são os mesmos da Cláusula 1 do contrato
   (04-Documentos-Comerciais/CONTRATO_DE_PRESTACAO_DE_SERVICO_A_CASA_E_DESIGNER.docx)
   e da TABELA_DE_PRECOS_E_PACOTES.docx. Mudou aqui, mude lá.
   O site público mostra "Sob consulta".
   ============================================================ */
(function (raiz) {
  'use strict';

  var PLANOS = [
    { nome: 'Profissional', implantacao: 2000, mensal: 300 },
    { nome: 'Premium', implantacao: 3000, mensal: 450 }
  ];

  function valoresDoPlano(nome) {
    for (var i = 0; i < PLANOS.length; i++) {
      if (PLANOS[i].nome === nome) return { implantacao: PLANOS[i].implantacao, mensal: PLANOS[i].mensal };
    }
    return null;
  }

  function formatarReais(valor) {
    return 'R$ ' + String(Math.round(valor)).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  }

  var api = { PLANOS: PLANOS, valoresDoPlano: valoresDoPlano, formatarReais: formatarReais };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else raiz.Precos = api;
})(typeof window !== 'undefined' ? window : this);
