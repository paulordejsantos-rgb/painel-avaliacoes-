const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path');
const ler = p => fs.readFileSync(path.join(__dirname, '..', p), 'utf8').replace(/\r/g, '');
const CASAS = { 'pizzaria-premium': 'Pizzaria Premium', 'burger-foundry': 'The Burger Foundry', 'bistro-elegante': 'Bistrô Elegante' };

test('a aba Hoje está ligada nas três casas que gravam pedidos', () => {
  const lista = ler('assets/js/portal-hoje.js').match(/var CASAS = \[(.*?)\]/)[1];
  assert.equal(lista, Object.values(CASAS).map(c => `'${c}'`).join(', '));
});
test('os três Caixas são iguais, só muda o nome da casa', () => {
  const textos = Object.entries(CASAS).map(([pasta, casa]) => {
    const t = ler(pasta + '/caixa.html');
    assert.ok(t.includes(`var RESTAURANTE = '${casa}'`) && t.includes(`<title>Caixa — ${casa}</title>`), casa);
    return t.split(casa).join('CASA');
  });
  assert.equal(new Set(textos).size, 1);
});
