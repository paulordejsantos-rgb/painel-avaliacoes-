const test = require('node:test');
const assert = require('node:assert/strict');
const D = require('../assets/js/dashboard.js');

test('formatarReais mostra centavos no padrão brasileiro', () => {
  assert.equal(D.formatarReais(1234.5), 'R$ 1.234,50');
  assert.equal(D.formatarReais(0), 'R$ 0,00');
  assert.equal(D.formatarReais('248'), 'R$ 248,00');
  assert.equal(D.formatarReais(null), '—');
});

test('formatarNota usa vírgula e uma casa; sem nota vira traço', () => {
  assert.equal(D.formatarNota(4.5), '4,5');
  assert.equal(D.formatarNota(4), '4,0');
  assert.equal(D.formatarNota(null), '—');
});

test('montarFunil devolve as 7 etapas na ordem, com zeros onde não há contato', () => {
  const funil = D.montarFunil([
    { estagio: 'proposta_enviada', valor_estimado: 3000, valor_mensal: 450 },
    { estagio: 'proposta_enviada', valor_estimado: null, valor_mensal: '300' },
    { estagio: 'cliente_ativo', valor_estimado: 2000, valor_mensal: 300 }
  ]);
  assert.deepEqual(funil.map((e) => e.estagio), ['novo_lead', 'contato_feito', 'proposta_enviada', 'contrato_assinado', 'cliente_ativo', 'cliente_inativo', 'perdido']);
  const proposta = funil.find((e) => e.estagio === 'proposta_enviada');
  assert.deepEqual(proposta, { estagio: 'proposta_enviada', rotulo: 'Proposta enviada', contatos: 2, implantacao: 3000, mensal: 750 });
  assert.equal(funil.find((e) => e.estagio === 'novo_lead').contatos, 0);
});

test('resumir soma o que o dashboard mostra no topo', () => {
  const r = D.resumir({
    avaliacoes: [{ nota_digital: 5 }, { nota_digital: 4 }, { nota_digital: null }],
    contatos: [{ estagio: 'novo_lead' }, { estagio: 'proposta_enviada' }, { estagio: 'cliente_ativo' }, { estagio: 'perdido' }, { estagio: 'cliente_inativo' }],
    pedidos: [{ total: 248 }, { total: '52.5' }],
    cobrancas: [{ status: 'pago', valor: 100 }, { status: 'pendente', valor: 300 }, { status: 'atrasado', valor: 450 }],
    conversas: [{}, {}]
  });
  assert.deepEqual(r, {
    avaliacoes: 3, notaDigital: 4.5, pedidos: 2, vendas: 300.5,
    negociacoes: 2, clientesAtivos: 1, aReceber: 750, atrasado: 450, conversas: 2
  });
});

test('resumir sem dados não quebra: nota fica nula', () => {
  const r = D.resumir({});
  assert.equal(r.avaliacoes, 0);
  assert.equal(r.notaDigital, null);
  assert.equal(r.aReceber, 0);
});

test('avaliacoesPorRestaurante lista todos, mais avaliados primeiro e depois A→Z', () => {
  const linhas = D.avaliacoesPorRestaurante(
    [
      { restaurante: 'Pizzaria Premium', nota_digital: 5, nota_tradicional: 2, nota_estabelecimento: null },
      { restaurante: 'Pizzaria Premium', nota_digital: 4, nota_tradicional: 3, nota_estabelecimento: null }
    ],
    ['Pizzaria Premium', 'The Burger Foundry', 'Bistrô Elegante', 'Peso & Sabor']
  );
  assert.deepEqual(linhas.map((l) => l.restaurante), ['Pizzaria Premium', 'Bistrô Elegante', 'Peso & Sabor', 'The Burger Foundry']);
  assert.deepEqual(linhas[0], { restaurante: 'Pizzaria Premium', avaliacoes: 2, digital: 4.5, tradicional: 2.5, estabelecimento: null });
  assert.equal(linhas[1].avaliacoes, 0);
  assert.equal(linhas[1].digital, null);
});

test('operacaoPorRestaurante cruza comandas e pedidos de cada casa', () => {
  const linhas = D.operacaoPorRestaurante(
    [{ restaurante: 'The Burger Foundry', num_mesas: 12, demonstracao: true }, { restaurante: 'Bistrô Elegante', num_mesas: 8, demonstracao: false }],
    [{ restaurante: 'The Burger Foundry', fechada_em: '2026-12-10T10:00:00Z' }, { restaurante: 'The Burger Foundry', fechada_em: null }],
    [{ restaurante: 'The Burger Foundry', total: 248 }]
  );
  assert.deepEqual(linhas, [
    { restaurante: 'Bistrô Elegante', mesas: 8, modo: 'Cliente', comandas: 0, abertas: 0, pedidos: 0, vendas: 0 },
    { restaurante: 'The Burger Foundry', mesas: 12, modo: 'Demonstração', comandas: 2, abertas: 1, pedidos: 1, vendas: 248 }
  ]);
});

test('contarConversas conta cada telefone uma vez só', () => {
  assert.equal(D.contarConversas([{ telefone: '5521' }, { telefone: '5521' }, { telefone: '5511' }, { telefone: null }]), 2);
  assert.equal(D.contarConversas(null), 0);
});

test('cobrancasPorStatus sempre traz Pago, Pendente e Atrasado', () => {
  const linhas = D.cobrancasPorStatus([{ status: 'pendente', valor: 300 }, { status: 'pendente', valor: '150.5' }]);
  assert.deepEqual(linhas, [
    { status: 'pago', rotulo: 'Pago', quantidade: 0, valor: 0 },
    { status: 'pendente', rotulo: 'Pendente', quantidade: 2, valor: 450.5 },
    { status: 'atrasado', rotulo: 'Atrasado', quantidade: 0, valor: 0 }
  ]);
});
