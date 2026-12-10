const { test } = require('node:test');
const assert = require('node:assert/strict');
const OP = require('../assets/js/operacao.js');

test('ESTADOS_PEDIDO na ordem do spec', () => {
  assert.deepEqual(OP.ESTADOS_PEDIDO, ['recebido', 'preparando', 'pronto', 'entregue']);
  OP.ESTADOS_PEDIDO.forEach(e => assert.ok(OP.ROTULO_ESTADO[e]));
});
test('proximoEstado anda um passo e para em entregue', () => {
  assert.equal(OP.proximoEstado('recebido'), 'preparando');
  assert.equal(OP.proximoEstado('preparando'), 'pronto');
  assert.equal(OP.proximoEstado('pronto'), 'entregue');
  assert.equal(OP.proximoEstado('entregue'), null);
  assert.equal(OP.proximoEstado('xyz'), null);
});
test('validarItens recusa adulteração', () => {
  const ok = { nome: 'Margherita', qtd: 2, preco: 59.9 };
  assert.equal(OP.validarItens([ok]), null);
  assert.equal(OP.validarItens([{ ...ok, obs: 'sem cebola' }]), null);
  assert.equal(OP.validarItens([{ ...ok, preco: 0 }]), null);
  for (const ruim of [[], [{ ...ok, preco: -1 }], [{ ...ok, qtd: 0 }], [{ ...ok, qtd: 51 }],
                      [{ ...ok, qtd: 1.5 }], [{ ...ok, nome: '' }], [{ ...ok, nome: 'x'.repeat(81) }],
                      [{ ...ok, obs: 'x'.repeat(201) }], [{ ...ok, preco: 1000.01 }], [{ ...ok, preco: '10' }],
                      Array(51).fill(ok), null, [null]])
    assert.equal(OP.validarItens(ruim), 'itens_invalidos');
});
test('totalItens soma qtd*preco em centavos', () => {
  assert.equal(OP.totalItens([{ nome: 'a', qtd: 3, preco: 0.1 }, { nome: 'b', qtd: 1, preco: 59.9 }]), 60.2);
  assert.equal(OP.totalItens([]), 0);
});
test('mesaDaUrl só aceita inteiro positivo', () => {
  assert.equal(OP.mesaDaUrl('?mesa=3'), 3);
  assert.equal(OP.mesaDaUrl('?x=1&mesa=12'), 12);
  for (const s of ['', '?mesa=', '?mesa=0', '?mesa=-1', '?mesa=abc', '?mesa=3.5', '?x=1', '?mesa=3a'])
    assert.equal(OP.mesaDaUrl(s), null, s);
});
test('codigoValido exige 4 dígitos', () => {
  assert.ok(OP.codigoValido('0482'));
  for (const c of ['482', '48210', 'abcd', ' 4821', '', null, undefined]) assert.equal(OP.codigoValido(c), false);
});
test('gradeMesas marca abertas e conta avisos pendentes', () => {
  const g = OP.gradeMesas(3, [{ mesa: 2, fechada_em: null }, { mesa: 3, fechada_em: '2026-12-10T10:00:00Z' }],
                            [{ mesa: 2, atendido_em: null }, { mesa: 2, atendido_em: '2026-12-10T10:00:00Z' }]);
  assert.deepEqual(g, [{ mesa: 1, aberta: false, avisos: 0 }, { mesa: 2, aberta: true, avisos: 1 }, { mesa: 3, aberta: false, avisos: 0 }]);
});
test('formatarBRL usa vírgula e ponto de milhar', () => {
  assert.equal(OP.formatarBRL(1234.5), 'R$ 1.234,50');
  assert.equal(OP.formatarBRL(0), 'R$ 0,00');
  assert.equal(OP.formatarBRL(1234567.891), 'R$ 1.234.567,89');
});
test('minutosDesde nunca negativo', () => {
  const agora = new Date('2026-12-10T12:10:30Z');
  assert.equal(OP.minutosDesde('2026-12-10T12:00:00Z', agora), 10);
  assert.equal(OP.minutosDesde('2026-12-10T12:20:00Z', agora), 0);
});
test('MENSAGEM_ERRO cobre todas as chaves das funções do banco', () => {
  for (const k of ['mesa_fechada', 'codigo_errado', 'bloqueada', 'itens_invalidos', 'limite', 'mesa_inexistente'])
    assert.ok(OP.MENSAGEM_ERRO[k], k);
});
