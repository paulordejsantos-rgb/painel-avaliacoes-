const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path');
const H = require('../assets/js/hoje.js');
const raiz = path.join(__dirname, '..');

test('a casa vem da pasta do portal', () => {
  assert.equal(H.casaDaPagina('/pizzaria-premium/index.html'), 'Pizzaria Premium');
  assert.equal(H.casaDaPagina('/peso-e-sabor/'), 'Peso & Sabor');
  assert.equal(H.casaDaPagina('/bistro-elegante'), 'Bistrô Elegante');
  for (const p of ['/', '/index.html', '/constructor/', '/outra-casa/index.html', '']) assert.equal(H.casaDaPagina(p), null);
});
test('as pastas existem e são as mesmas da instalação', () => {
  const inst = fs.readFileSync(path.join(raiz, 'assets/js/instalacao-cliente.js'), 'utf8');
  for (const [pasta, casa] of Object.entries(H.CASA_POR_PASTA)) {
    assert.ok(fs.existsSync(path.join(raiz, pasta, 'index.html')), pasta);
    assert.ok(inst.includes(pasta) && inst.includes(casa), casa);
  }
});
test('os quatro portais continuam iguais', () => {
  const t = Object.keys(H.CASA_POR_PASTA).map(p => fs.readFileSync(path.join(raiz, p, 'index.html'), 'utf8'));
  assert.equal(t.length, 4); assert.equal(new Set(t).size, 1);
});
