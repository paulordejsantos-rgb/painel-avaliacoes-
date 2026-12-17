const { test } = require('node:test');
const assert = require('node:assert/strict');
const S = require('../assets/js/suporte.js');

test('assuntos e situações combinados com o Paulo', () => {
  assert.deepEqual(S.ASSUNTOS.map(a => a.id), ['cardapio', 'pedidos', 'avaliacoes', 'cobranca', 'outro']);
  assert.deepEqual(S.ASSUNTOS.map(a => a.nome), ['Cardápio', 'Pedidos e mesas', 'Avaliações', 'Cobrança e plano', 'Outro']);
  assert.deepEqual(S.SITUACOES.map(s => s.id + ':' + s.nome), ['aberto:Aberto', 'andamento:Em andamento', 'resolvido:Resolvido']);
});

test('numero tem SUP- e seis dígitos', () => {
  assert.equal(S.numero(1), 'SUP-000001');
  assert.equal(S.numero(1234567), 'SUP-1234567');
});

test('validar recusa o que o banco recusa', () => {
  const bom = { assunto: 'cardapio', titulo: 'Preço errado', mensagem: 'Oi' };
  assert.deepEqual(S.validar(bom), { ok: true });
  assert.equal(S.validar({ ...bom, assunto: '' }).ok, false);
  assert.equal(S.validar({ ...bom, titulo: '  ab  ' }).ok, false);
  assert.equal(S.validar({ ...bom, titulo: 'x'.repeat(81) }).ok, false);
  assert.equal(S.validar({ ...bom, mensagem: '   ' }).ok, false);
  assert.equal(S.validar({ ...bom, mensagem: 'x'.repeat(2001) }).ok, false);
  assert.match(S.validar({ ...bom, titulo: '' }).erro, /título/i);
});

const lista = [
  { numero: 12, titulo: 'Preço da pizza', restaurante: 'Pizzaria Premium', situacao: 'aberto', atualizado_em: '2026-12-10T10:00:00Z' },
  { numero: 3, titulo: 'Avaliação sumiu', restaurante: 'The Burger Foundry', situacao: 'resolvido', atualizado_em: '2026-12-15T10:00:00Z' }
];

test('filtrar acha por número, por título sem acento, por casa e situação', () => {
  assert.deepEqual(S.filtrar(lista, { busca: '12' }).map(c => c.numero), [12]);
  assert.deepEqual(S.filtrar(lista, { busca: 'sup-000012' }).map(c => c.numero), [12]);
  assert.deepEqual(S.filtrar(lista, { busca: 'preco' }).map(c => c.numero), [12]);
  assert.deepEqual(S.filtrar(lista, { busca: 'AVALIACAO' }).map(c => c.numero), [3]);
  assert.deepEqual(S.filtrar(lista, { casa: 'The Burger Foundry' }).map(c => c.numero), [3]);
  assert.deepEqual(S.filtrar(lista, { situacao: 'aberto' }).map(c => c.numero), [12]);
  assert.equal(S.filtrar(lista, {}).length, 2);
});

test('ordenar põe o mais recente primeiro sem mexer na lista original', () => {
  assert.deepEqual(S.ordenar(lista).map(c => c.numero), [3, 12]);
  assert.equal(lista[0].numero, 12);
});

test('esc mostra código como texto', () => {
  assert.equal(S.esc('<script>"x"&\''), '&lt;script&gt;&quot;x&quot;&amp;&#39;');
  assert.equal(S.esc(null), '');
});

test('quando mostra data e hora de Brasília', () => {
  assert.equal(S.quando('2026-12-17T19:30:00Z'), '17/12/2026 16:30');
});
