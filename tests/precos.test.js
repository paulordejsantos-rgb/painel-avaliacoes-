const { test } = require('node:test');
const assert = require('node:assert/strict');
const P = require('../assets/js/precos.js');

test('tabela tem os dois planos com os valores do contrato', () => {
  assert.deepEqual(P.PLANOS.map(p => p.nome), ['Profissional', 'Premium']);
  assert.deepEqual(P.valoresDoPlano('Profissional'), { implantacao: 2000, mensal: 300 });
  assert.deepEqual(P.valoresDoPlano('Premium'), { implantacao: 3000, mensal: 450 });
});

test('plano desconhecido ou vazio não preenche nada', () => {
  assert.equal(P.valoresDoPlano(''), null);
  assert.equal(P.valoresDoPlano('Essencial'), null);
  assert.equal(P.valoresDoPlano(undefined), null);
});

test('moeda no formato brasileiro', () => {
  assert.equal(P.formatarReais(2000), 'R$ 2.000');
  assert.equal(P.formatarReais(450), 'R$ 450');
});
