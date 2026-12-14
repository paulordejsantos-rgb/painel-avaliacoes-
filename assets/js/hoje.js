/* ============================================================
   Regras da tela Hoje e das comemorações (portal do restaurante e
   Caixa). Sem dependências; testado em tests/hoje.test.js (npm test).
   Spec: docs/superpowers/specs/2026-12-13-tela-hoje-comemoracoes-design.md

   Os ids de PRESENTES e de FESTAS são os mesmos da migração
   migracoes/2026-12-13_comemoracoes.sql. Mudou aqui, mude lá.
   ============================================================ */
(function (raiz) {
  'use strict';

  var MINUTO = 60000, DIA = 86400000;
  var BRASILIA = -3 * 60 * MINUTO;    // sem horário de verão desde 2019
  var VIRADA = 5 * 60 * MINUTO;       // o dia do restaurante vai das 5h às 5h
  var MINUTOS_ATRASO = 25;

  var FESTAS = {
    aniversario: { rotulo: 'Aniversário', mesa: 'um aniversário', hoje: 'Faz aniversário hoje!', casal: false,
      voto: 'Feliz aniversário! Que o seu dia seja cheio de carinho e de boa companhia.' },
    casamento: { rotulo: 'Aniversário de casamento', mesa: 'aniversário de casamento', hoje: 'Comemoram hoje!', casal: true,
      voto: 'Feliz aniversário de casamento! Que a história de vocês continue cheia de amor e de boas lembranças.' },
    noivado: { rotulo: 'Noivado', mesa: 'um noivado', hoje: 'Comemoram hoje!', casal: true,
      voto: 'Parabéns pelo noivado! Que esta data seja sempre lembrada com muito amor.' }
  };

  var BRINDE = { id: 'brinde', nome: 'Brinde com ou sem álcool', frase: 'vamos preparar um brinde especial, com ou sem álcool' };
  var FOTO = { id: 'foto', nome: 'Foto do casal impressa', frase: 'vamos tirar uma foto do casal para levar impressa' };
  var NENHUM = { id: 'nenhum', nome: 'Só os parabéns', frase: '' };
  // O primeiro de cada lista é o padrão da casa.
  var PRESENTES = {
    aniversario: [
      { id: 'sobremesa', nome: 'Sobremesa com vela', frase: 'a sobremesa é por nossa conta' },
      { id: 'bebida', nome: 'Uma bebida', frase: 'a sua bebida é por nossa conta' },
      { id: 'cartao', nome: 'Cartão escrito pela equipe', frase: 'um cartão escrito pela nossa equipe espera por você' },
      NENHUM],
    casamento: [BRINDE, { id: 'sobremesa', nome: 'Sobremesa para dois', frase: 'a sobremesa para dois é por nossa conta' }, FOTO, NENHUM],
    noivado: [BRINDE, { id: 'flor', nome: 'Flor e cartão na mesa', frase: 'uma flor e um cartão da equipe esperam por vocês' }, FOTO, NENHUM]
  };

  function presente(tipo, id) {
    var lista = PRESENTES[tipo] || [NENHUM];
    return lista.find(function (p) { return p.id === id; }) || lista[0];
  }

  // ---------- Datas ----------
  function partes(ms) { var d = new Date(ms); return { ano: d.getUTCFullYear(), mes: d.getUTCMonth() + 1, dia: d.getUTCDate() }; }
  function diaDoRestaurante(agora) { return partes(agora.getTime() + BRASILIA - VIRADA); }
  function inicioDoDia(agora) {
    var h = diaDoRestaurante(agora);
    return new Date(Date.UTC(h.ano, h.mes - 1, h.dia) - BRASILIA + VIRADA);
  }
  function horaBrasilia(iso) { return new Date(new Date(iso).getTime() + BRASILIA).getUTCHours(); }
  function minutos(de, ate) { return Math.max(0, Math.floor((new Date(ate) - new Date(de)) / MINUTO)); }
  function tempo(n) { return n === 1 ? '1 minuto' : n + ' minutos'; }

  // ---------- Números do dia ----------
  function media(lista, de, ate) {
    var t = lista.filter(function (x) { return x[ate]; }).map(function (x) { return (new Date(x[ate]) - new Date(x[de])) / MINUTO; });
    return t.length ? Math.round(t.reduce(function (a, b) { return a + b; }, 0) / t.length) : null;
  }

  function resumoDoDia(d) {
    var centavos = 0, pratos = {}, porHora = {};
    d.pedidos.forEach(function (p) {
      centavos += Math.round(Number(p.total) * 100);
      var h = horaBrasilia(p.criado_em);
      var ordem = h < 5 ? h + 24 : h;   // depois da meia-noite ainda é a mesma noite
      porHora[ordem] = (porHora[ordem] || 0) + 1;
      (p.itens || []).forEach(function (i) {
        var x = pratos[i.nome] = pratos[i.nome] || { nome: i.nome, qtd: 0, c: 0 };
        x.qtd += i.qtd; x.c += Math.round(i.preco * 100) * i.qtd;
      });
    });
    var horas = [], chaves = Object.keys(porHora).map(Number);
    if (chaves.length) {
      for (var h = Math.min.apply(null, chaves); h <= Math.max.apply(null, chaves); h++) horas.push([(h % 24) + 'h', porHora[h] || 0]);
    }
    return {
      mesas: d.comandas.length, pedidos: d.pedidos.length, vendas: centavos / 100,
      espera: media(d.pedidos, 'criado_em', 'pronto_em'),
      atendimento: media(d.avisos.filter(function (a) { return a.tipo !== 'festa'; }), 'criado_em', 'atendido_em'),
      horas: horas,
      pratos: Object.keys(pratos).map(function (k) { return { nome: k, qtd: pratos[k].qtd, valor: pratos[k].c / 100 }; })
        .sort(function (a, b) { return b.qtd - a.qtd || a.nome.localeCompare(b.nome, 'pt-BR'); }).slice(0, 5)
    };
  }

  // ---------- Precisa de você agora ----------
  function notas(a) {
    return [a.nota_digital, a.nota_tradicional, a.nota_estabelecimento].filter(function (n) { return n != null; });
  }

  function textoFesta(a, presentes) {
    var p = presente(a.festa, (presentes || {})[a.festa]);
    return (a.segredo ? 'É surpresa! Combine em segredo com quem avisou. ' : '') +
      (p.id === 'nenhum' ? 'Vá à mesa dar os parabéns.' : 'Presente da casa: ' + p.nome + '.');
  }

  function urgentes(d, agora) {
    var abertas = {};
    d.comandas.forEach(function (c) { if (!c.fechada_em) abertas[c.id] = true; });
    var pendentes = d.avisos.filter(function (a) { return !a.atendido_em && abertas[a.comanda_id]; });
    var porData = function (a, b) { return new Date(a.criado_em) - new Date(b.criado_em); };
    var festas = pendentes.filter(function (a) { return a.tipo === 'festa' && FESTAS[a.festa]; }).sort(porData).map(function (a) {
      return { tipo: 'festa', id: a.id, titulo: 'A mesa ' + a.mesa + ' está comemorando ' + FESTAS[a.festa].mesa,
               texto: textoFesta(a, d.presentes), botao: 'Já comemoramos' };
    });
    var chamados = pendentes.filter(function (a) { return a.tipo !== 'festa'; }).sort(porData).map(function (a) {
      return { tipo: 'aviso', id: a.id, titulo: 'A mesa ' + a.mesa + (a.tipo === 'conta' ? ' pediu a conta' : ' chamou o garçom'),
               texto: 'Está esperando há ' + tempo(minutos(a.criado_em, agora)), botao: 'Já atendi' };
    });
    var atrasos = d.pedidos.filter(function (p) {
      return abertas[p.comanda_id] && (p.estado === 'recebido' || p.estado === 'preparando') && minutos(p.criado_em, agora) >= MINUTOS_ATRASO;
    }).sort(porData).map(function (p) {
      return { tipo: 'atraso', id: p.id, titulo: 'O pedido da mesa ' + p.mesa + ' está demorando',
               texto: 'Foi feito há ' + tempo(minutos(p.criado_em, agora)) + '. Este aviso some quando o prato ficar pronto.', botao: null };
    });
    var ruins = d.avaliacoes.filter(function (a) { return !a.cuidado_em && notas(a).length && Math.min.apply(null, notas(a)) <= 2; }).map(function (a) {
      return { tipo: 'avaliacao', id: a.id, titulo: 'Chegou uma avaliação nota ' + Math.min.apply(null, notas(a)),
               texto: a.sugestao && a.sugestao.trim() ? '“' + a.sugestao.trim() + '”' : 'O cliente não deixou comentário.', botao: 'Já cuidei disso' };
    });
    return festas.concat(chamados, atrasos, ruins);
  }

  function elogio(avaliacoes) {
    return avaliacoes.filter(function (a) {
      return a.sugestao && a.sugestao.trim() && notas(a).length && Math.min.apply(null, notas(a)) >= 4;
    }).sort(function (a, b) { return new Date(b.created_at) - new Date(a.created_at); })[0] || null;
  }

  // ---------- Cortesias e contas abaixo do consumo ----------
  var MOTIVOS_DIFERENCA = {
    item_devolvido: 'Item devolvido ou cancelado',
    desconto_dono: 'Desconto autorizado pelo dono',
    saiu_sem_pagar: 'Cliente saiu sem pagar',
    teste: 'Teste do sistema',
    outro: 'Outro motivo'
  };
  var TIPOS_CORTESIA = { presente: 'Presente', consumo: 'Consumo de quem comemora' };

  function contasDoDia(comandas, pedidos) {
    var cent = function (v) { return Math.round(Number(v || 0) * 100); };
    var consumo = {}, cortesias = 0, faltou = 0, lista = [];
    pedidos.forEach(function (p) { consumo[p.comanda_id] = (consumo[p.comanda_id] || 0) + cent(p.total); });
    comandas.forEach(function (c) {
      if (!c.fechada_em) return;
      var dado = cent(c.cortesia), falta = (consumo[c.id] || 0) - cent(c.valor_pago) - dado;
      if (dado > 0) {
        cortesias += dado;
        lista.push({ mesa: c.mesa, valor: dado / 100, texto: 'Cortesia: ' + (TIPOS_CORTESIA[c.cortesia_tipo] || 'Presente') +
          (FESTAS[c.cortesia_festa] ? ' · ' + FESTAS[c.cortesia_festa].rotulo : '') });
      }
      if (falta > 0) {
        faltou += falta;
        lista.push({ mesa: c.mesa, valor: falta / 100, texto: 'Ficou sem pagar: ' + (MOTIVOS_DIFERENCA[c.motivo_diferenca] || 'sem motivo registrado') });
      }
    });
    return { cortesias: cortesias / 100, faltou: faltou / 100, lista: lista };
  }

  // ---------- Comemorações ----------
  function dataNoAno(c, ano) {
    var ultimo = new Date(Date.UTC(ano, c.mes, 0)).getUTCDate();
    return Date.UTC(ano, c.mes - 1, Math.min(c.dia, ultimo));
  }

  function proximas(lista, hoje, plano) {
    var h = Date.UTC(hoje.ano, hoje.mes - 1, hoje.dia);
    return lista.map(function (c) {
      var quando = dataNoAno(c, hoje.ano);
      // Já passou neste ano: conta a do ano que vem, a não ser que seja deste mês (o Premium mostra o mês todo).
      if (quando < h && c.mes !== hoje.mes) quando = dataNoAno(c, hoje.ano + 1);
      var enviado = !!c.parabens_em && Math.abs(new Date(c.parabens_em).getTime() - quando) < 60 * DIA;
      return Object.assign({}, c, { quando: quando, faltam: Math.round((quando - h) / DIA), enviado: enviado });
    }).filter(function (c) {
      return (c.faltam >= 0 && c.faltam <= 7) || (plano === 'premium' && c.mes === hoje.mes);
    }).sort(function (a, b) { return a.quando - b.quando || a.nome.localeCompare(b.nome, 'pt-BR'); });
  }

  // ---------- CRM do restaurante ----------
  // Uma linha por WhatsApp. A pessoa só aceitou mensagem na data: o parabéns abre nos mesmos dias da tela Hoje.
  function clientes(lista, hoje, plano) {
    var h = Date.UTC(hoje.ano, hoje.mes - 1, hoje.dia), porFone = {};
    lista.forEach(function (c) {
      var quando = dataNoAno(c, hoje.ano);
      if (quando < h) quando = dataNoAno(c, hoje.ano + 1);
      var faltam = Math.round((quando - h) / DIA);
      var enviado = !!c.parabens_em && Math.abs(new Date(c.parabens_em).getTime() - quando) < 60 * DIA;
      var perto = faltam <= 7 || (plano === 'premium' && new Date(quando).getUTCMonth() + 1 === hoje.mes && new Date(quando).getUTCFullYear() === hoje.ano);
      var p = porFone[c.whatsapp] = porFone[c.whatsapp] || { whatsapp: c.whatsapp, nome: c.nome, desde: c.aceite_em, festas: [] };
      if (new Date(c.aceite_em) > new Date(p.desde)) { p.nome = c.nome; p.desde = c.aceite_em; }
      p.festas.push({ id: c.id, nome: c.nome, tipo: c.tipo, dia: c.dia, mes: c.mes, faltam: faltam, enviado: enviado, podeParabens: perto && !enviado });
    });
    return Object.keys(porFone).map(function (k) {
      porFone[k].festas.sort(function (a, b) { return a.faltam - b.faltam; });
      return porFone[k];
    }).sort(function (a, b) { return a.festas[0].faltam - b.festas[0].faltam || a.nome.localeCompare(b.nome, 'pt-BR'); });
  }
  // CRM do administrador: cada casa com os seus clientes e o seu plano.
  function clientesDasCasas(lista, hoje, planos) {
    var casas = {};
    lista.forEach(function (c) { (casas[c.restaurante] = casas[c.restaurante] || []).push(c); });
    return Object.keys(casas).reduce(function (todos, casa) {
      return todos.concat(clientes(casas[casa], hoje, planos[casa]).map(function (p) { p.restaurante = casa; return p; }));
    }, []).sort(function (a, b) { return a.festas[0].faltam - b.festas[0].faltam || a.nome.localeCompare(b.nome, 'pt-BR') || a.restaurante.localeCompare(b.restaurante, 'pt-BR'); });
  }
  function semAcento(s) { return String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim(); }
  function filtrarClientes(lista, busca, tipo, casa) {
    var b = semAcento(busca), fone = /^[\d\s()+-]+$/.test(b) ? b.replace(/\D/g, '') : '';
    return lista.filter(function (p) {
      return (!casa || p.restaurante === casa) && (!tipo || p.festas.some(function (f) { return f.tipo === tipo; })) &&
        (!b || p.festas.some(function (f) { return semAcento(f.nome).indexOf(b) >= 0; }) || (fone && p.whatsapp.indexOf(fone) >= 0));
    });
  }
  function telefone(n) { return '(' + n.slice(0, 2) + ') ' + n.slice(2, -4) + '-' + n.slice(-4); }

  function mensagem(c, restaurante, idPresente) {
    var f = FESTAS[c.tipo], p = presente(c.tipo, idPresente);
    return 'Oi, ' + c.nome + '! Aqui é a equipe do restaurante ' + restaurante + '.\n\n' + f.voto +
      (p.frase ? ' Na próxima visita' + (f.casal ? ' de vocês' : '') + ', ' + p.frase + '.' : '') +
      '\n\nVai ser uma alegria receber ' + (f.casal ? 'vocês' : 'você') + ' de novo.';
  }

  function linkWhatsApp(numero, texto) {
    return 'https://wa.me/55' + String(numero).replace(/\D/g, '') + '?text=' + encodeURIComponent(texto);
  }

  // ---------- Portal aberto pelo administrador ----------
  // O dono tem a casa no perfil; o administrador vê a casa da pasta em que abriu o portal.
  var CASA_POR_PASTA = {
    'pizzaria-premium': 'Pizzaria Premium', 'burger-foundry': 'The Burger Foundry',
    'bistro-elegante': 'Bistrô Elegante', 'peso-e-sabor': 'Peso & Sabor'
  };
  function casaDaPagina(caminho) {
    var pasta = String(caminho || '').split('/')[1] || '';
    return Object.prototype.hasOwnProperty.call(CASA_POR_PASTA, pasta) ? CASA_POR_PASTA[pasta] : null;
  }

  var api = {
    CASA_POR_PASTA: CASA_POR_PASTA, casaDaPagina: casaDaPagina,
    FESTAS: FESTAS, PRESENTES: PRESENTES, presente: presente, textoFesta: textoFesta,
    diaDoRestaurante: diaDoRestaurante, inicioDoDia: inicioDoDia, resumoDoDia: resumoDoDia,
    MOTIVOS_DIFERENCA: MOTIVOS_DIFERENCA, TIPOS_CORTESIA: TIPOS_CORTESIA, contasDoDia: contasDoDia,
    urgentes: urgentes, elogio: elogio, proximas: proximas, clientes: clientes, clientesDasCasas: clientesDasCasas, filtrarClientes: filtrarClientes, telefone: telefone, mensagem: mensagem, linkWhatsApp: linkWhatsApp
  };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else raiz.Hoje = api;
})(typeof window !== 'undefined' ? window : this);
