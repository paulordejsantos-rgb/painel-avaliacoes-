/* ============================================================
   Suporte por chamados: regras que não dependem da tela.
   Usado por assets/js/portal-suporte.js (portal do dono e suporte.html).
   Os mesmos limites são conferidos no banco (migracoes/2026-12-17_suporte_chamados.sql).
   ============================================================ */
(function () {
  'use strict';

  var ASSUNTOS = [
    { id: 'cardapio', nome: 'Cardápio' },
    { id: 'pedidos', nome: 'Pedidos e mesas' },
    { id: 'avaliacoes', nome: 'Avaliações' },
    { id: 'cobranca', nome: 'Cobrança e plano' },
    { id: 'outro', nome: 'Outro' }
  ];
  var SITUACOES = [
    { id: 'aberto', nome: 'Aberto' },
    { id: 'andamento', nome: 'Em andamento' },
    { id: 'resolvido', nome: 'Resolvido' }
  ];

  function nomeDe(lista, id) {
    for (var i = 0; i < lista.length; i++) if (lista[i].id === id) return lista[i].nome;
    return id || '';
  }

  function numero(n) { return 'SUP-' + String(n).padStart(6, '0'); }

  function limpo(t) { return String(t == null ? '' : t).replace(/\s+/g, ' ').trim(); }

  function validar(d) {
    d = d || {};
    if (!ASSUNTOS.some(function (a) { return a.id === d.assunto; })) return { ok: false, erro: 'Escolha o assunto.' };
    var t = limpo(d.titulo);
    if (t.length < 3) return { ok: false, erro: 'Escreva um título com pelo menos 3 letras.' };
    if (t.length > 80) return { ok: false, erro: 'O título pode ter até 80 letras.' };
    var m = String(d.mensagem == null ? '' : d.mensagem).trim();
    if (!m.length) return { ok: false, erro: 'Escreva a mensagem.' };
    if (m.length > 2000) return { ok: false, erro: 'A mensagem pode ter até 2.000 letras.' };
    return { ok: true };
  }

  function semAcento(t) {
    return String(t == null ? '' : t).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  }

  function filtrar(lista, f) {
    f = f || {};
    var busca = semAcento(f.busca).trim();
    var digitos = busca.replace(/^sup-?/, '').replace(/^0+/, '');
    return lista.filter(function (c) {
      if (f.casa && c.restaurante !== f.casa) return false;
      if (f.situacao && c.situacao !== f.situacao) return false;
      if (!busca) return true;
      if (/^\d+$/.test(digitos) && String(c.numero) === digitos) return true;
      return semAcento(c.titulo).indexOf(busca) >= 0;
    });
  }

  function ordenar(lista) {
    return lista.slice().sort(function (a, b) { return Date.parse(b.atualizado_em) - Date.parse(a.atualizado_em); });
  }

  function esc(t) {
    return String(t == null ? '' : t).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function quando(iso) {
    var p = {};
    new Intl.DateTimeFormat('pt-BR', { timeZone: 'America/Sao_Paulo', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
      .formatToParts(new Date(iso)).forEach(function (x) { p[x.type] = x.value; });
    return p.day + '/' + p.month + '/' + p.year + ' ' + p.hour + ':' + p.minute;
  }

  var Suporte = {
    ASSUNTOS: ASSUNTOS, SITUACOES: SITUACOES, nomeDe: nomeDe, numero: numero, limpo: limpo,
    validar: validar, filtrar: filtrar, ordenar: ordenar, esc: esc, quando: quando
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = Suporte;
  else window.Suporte = Suporte;
})();
