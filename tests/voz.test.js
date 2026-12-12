const test = require('node:test');
const assert = require('node:assert/strict');
const Voz = require('../assets/js/voz.js');

const v = (name, lang) => ({ name, lang });

test('prefere voz natural masculina em português do Brasil (tom de narrador)', () => {
  const escolhida = Voz.escolherVoz([
    v('Google português do Brasil', 'pt-BR'),
    v('Microsoft Francisca Online (Natural) - Portuguese (Brazil)', 'pt-BR'),
    v('Microsoft Antonio Online (Natural) - Portuguese (Brazil)', 'pt-BR'),
    v('Google US English', 'en-US')
  ]);
  assert.equal(escolhida.name, 'Microsoft Antonio Online (Natural) - Portuguese (Brazil)');
});

test('sem voz natural, prefere a do Google em pt-BR à voz comum do sistema', () => {
  const escolhida = Voz.escolherVoz([v('Microsoft Maria - Portuguese (Brazil)', 'pt-BR'), v('Google português do Brasil', 'pt-BR')]);
  assert.equal(escolhida.name, 'Google português do Brasil');
});

test('no iPhone, prefere o Felipe (masculino) à Luciana', () => {
  assert.equal(Voz.escolherVoz([v('Luciana', 'pt-BR'), v('Felipe', 'pt-BR')]).name, 'Felipe');
});

test('pt-BR vence pt-PT; sem português nenhum, devolve null', () => {
  assert.equal(Voz.escolherVoz([v('Joana', 'pt-PT'), v('Luciana', 'pt_BR')]).name, 'Luciana');
  assert.equal(Voz.escolherVoz([v('Samantha', 'en-US')]), null);
  assert.equal(Voz.escolherVoz(null), null);
});

test('ritmo e tom são mais lentos e graves que o padrão', () => {
  assert.ok(Voz.RITMO < 1 && Voz.RITMO >= 0.8);
  assert.ok(Voz.TOM < 1 && Voz.TOM >= 0.8);
});
