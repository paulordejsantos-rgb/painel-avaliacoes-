const { test } = require('node:test');
const assert = require('node:assert/strict');
const H = require('../assets/js/hoje.js');
const em = s => new Date(s);

test('o dia do restaurante vira às 5h de Brasília', () => {
  assert.deepEqual(H.diaDoRestaurante(em('2026-12-14T00:40:00-03:00')), { ano: 2026, mes: 12, dia: 13 });
  assert.deepEqual(H.diaDoRestaurante(em('2026-12-14T05:00:00-03:00')), { ano: 2026, mes: 12, dia: 14 });
  assert.equal(H.inicioDoDia(em('2026-12-14T00:40:00-03:00')).toISOString(), '2026-12-13T08:00:00.000Z');
});

test('resumo soma vendas, mesas, esperas, horas e pratos', () => {
  const r = H.resumoDoDia({
    comandas: [{ id: 'a' }, { id: 'b' }],
    pedidos: [
      { total: '100.10', criado_em: '2026-12-13T19:05:00-03:00', pronto_em: '2026-12-13T19:25:00-03:00', itens: [{ nome: 'Margherita', qtd: 2, preco: 45 }, { nome: 'Água', qtd: 1, preco: 10.1 }] },
      { total: 50.2, criado_em: '2026-12-13T21:00:00-03:00', pronto_em: null, itens: [{ nome: 'Margherita', qtd: 1, preco: 50.2 }] }
    ],
    avisos: [
      { tipo: 'garcom', criado_em: '2026-12-13T19:00:00-03:00', atendido_em: '2026-12-13T19:03:00-03:00' },
      { tipo: 'festa', criado_em: '2026-12-13T19:00:00-03:00', atendido_em: '2026-12-13T20:00:00-03:00' }
    ]
  });
  assert.equal(r.mesas, 2); assert.equal(r.vendas, 150.3); assert.equal(r.pedidos, 2);
  assert.equal(r.espera, 20); assert.equal(r.atendimento, 3);
  assert.deepEqual(r.horas, [['19h', 1], ['20h', 0], ['21h', 1]]);
  assert.deepEqual(r.pratos[0], { nome: 'Margherita', qtd: 3, valor: 140.2 });
});
test('horas passam da meia-noite na ordem certa', () => {
  const p = h => ({ total: 1, criado_em: h, itens: [] });
  assert.deepEqual(H.resumoDoDia({ comandas: [], avisos: [], pedidos: [p('2026-12-14T00:10:00-03:00'), p('2026-12-13T23:10:00-03:00')] }).horas, [['23h', 1], ['0h', 1]]);
});
test('dia sem movimento não inventa número', () => {
  const r = H.resumoDoDia({ comandas: [], pedidos: [], avisos: [] });
  assert.equal(r.espera, null); assert.equal(r.atendimento, null); assert.deepEqual(r.horas, []); assert.deepEqual(r.pratos, []);
});

test('urgentes: chamados abertos, festa, pedido atrasado e nota baixa', () => {
  const agora = em('2026-12-13T21:00:00-03:00');
  const u = H.urgentes({
    avisos: [
      { id: 1, comanda_id: 'a', tipo: 'garcom', mesa: 7, criado_em: '2026-12-13T20:56:00-03:00' },
      { id: 2, comanda_id: 'a', tipo: 'conta', mesa: 2, criado_em: '2026-12-13T20:50:00-03:00', atendido_em: '2026-12-13T20:51:00-03:00' },
      { id: 3, comanda_id: 'a', tipo: 'festa', festa: 'noivado', segredo: true, mesa: 9, criado_em: '2026-12-13T20:59:00-03:00' },
      { id: 4, comanda_id: 'fechada', tipo: 'garcom', mesa: 5, criado_em: '2026-12-13T20:10:00-03:00' }
    ],
    comandas: [{ id: 'a' }, { id: 'fechada', fechada_em: '2026-12-13T20:20:00-03:00' }],
    pedidos: [
      { id: 5, comanda_id: 'a', mesa: 4, estado: 'preparando', criado_em: '2026-12-13T20:29:00-03:00' },
      { id: 6, comanda_id: 'a', mesa: 4, estado: 'recebido', criado_em: '2026-12-13T20:50:00-03:00' },
      { id: 7, comanda_id: 'a', mesa: 4, estado: 'entregue', criado_em: '2026-12-13T20:00:00-03:00' }
    ],
    avaliacoes: [
      { id: 8, nota_digital: 5, nota_tradicional: 2, sugestao: 'Fria', created_at: '2026-12-13T20:10:00-03:00' },
      { id: 9, nota_estabelecimento: 1, cuidado_em: '2026-12-13T20:30:00-03:00', created_at: '2026-12-13T20:10:00-03:00' },
      { id: 10, nota_estabelecimento: 3, created_at: '2026-12-13T20:10:00-03:00' }
    ],
    presentes: { noivado: 'flor' }
  }, agora);
  assert.deepEqual(u.map(x => x.tipo + x.id), ['festa3', 'aviso1', 'atraso5', 'avaliacao8']);
  assert.match(u[0].texto, /surpresa/i); assert.match(u[0].texto, /Flor e cartão/);
  assert.match(u[1].texto, /4 minutos/); assert.match(u[2].texto, /31 minutos/);
  assert.equal(u.find(x => x.tipo === 'atraso').botao, null);
});

test('elogio é o comentário mais recente de quem só deu nota 4 ou 5', () => {
  const a = (sugestao, nd, ne, created_at) => ({ sugestao, nota_digital: nd, nota_tradicional: ne, created_at });
  assert.equal(H.elogio([a('Velho', 5, 5, '2026-12-01'), a('Novo', 5, 4, '2026-12-10'), a('Misto', 5, 1, '2026-12-12'), a('  ', 5, 5, '2026-12-13')]).sugestao, 'Novo');
  assert.equal(H.elogio([]), null);
});

const C = (nome, dia, mes, extra) => ({ id: nome, nome, dia, mes, tipo: 'aniversario', ...extra });
test('Profissional vê hoje e 7 dias; Premium vê o mês e os próximos 7', () => {
  const l = [C('passou', 4, 12), C('hoje', 13, 12), C('sete', 20, 12), C('oito', 21, 12), C('jan', 2, 1)];
  const hoje = { ano: 2026, mes: 12, dia: 13 };
  assert.deepEqual(H.proximas(l, hoje, 'profissional').map(x => x.nome), ['hoje', 'sete']);
  assert.deepEqual(H.proximas(l, hoje, 'premium').map(x => x.nome), ['passou', 'hoje', 'sete', 'oito']);
  const fim = H.proximas(l, { ano: 2026, mes: 12, dia: 28 }, 'profissional');
  assert.deepEqual(fim.map(x => [x.nome, x.faltam]), [['jan', 5]]);
});
test('29 de fevereiro é lembrado em 28 nos anos comuns', () => {
  assert.equal(H.proximas([C('bi', 29, 2)], { ano: 2027, mes: 2, dia: 28 }, 'profissional')[0].faltam, 0);
  assert.equal(H.proximas([C('bi', 29, 2)], { ano: 2028, mes: 2, dia: 28 }, 'profissional')[0].faltam, 1);
});
test('parabéns enviado vale só para a data deste ano', () => {
  const hoje = { ano: 2026, mes: 12, dia: 13 };
  assert.equal(H.proximas([C('a', 13, 12, { parabens_em: '2026-12-12T12:00:00Z' })], hoje, 'profissional')[0].enviado, true);
  assert.equal(H.proximas([C('a', 13, 12, { parabens_em: '2025-12-13T12:00:00Z' })], hoje, 'profissional')[0].enviado, false);
});

test('mensagem usa o presente e fala com casal no plural', () => {
  const m = H.mensagem({ nome: 'Ana e João', tipo: 'casamento' }, 'Pizzaria Premium', 'brinde');
  assert.match(m, /Ana e João/); assert.match(m, /com ou sem álcool/); assert.match(m, /receber vocês/);
  const s = H.mensagem({ nome: 'Lúcia', tipo: 'aniversario' }, 'Pizzaria Premium', 'nenhum');
  assert.doesNotMatch(s, /próxima visita/); assert.match(s, /receber você /);
});
test('link do WhatsApp leva o 55 e o texto codificado', () => {
  assert.equal(H.linkWhatsApp('21987654321', 'Oi, Lú & cia'), 'https://wa.me/5521987654321?text=Oi%2C%20L%C3%BA%20%26%20cia');
});
test('presentes do JS são os mesmos aceitos pelo banco', () => {
  const sql = require('node:fs').readFileSync(require('node:path').join(__dirname, '../migracoes/2026-12-13_comemoracoes.sql'), 'utf8');
  for (const t of Object.keys(H.PRESENTES)) {
    const chaves = H.PRESENTES[t].map(p => `'${p.id}'`).join(',');
    assert.ok(sql.replace(/\s/g, '').includes(`${t}=any(array[${chaves}])`), t);
  }
});
