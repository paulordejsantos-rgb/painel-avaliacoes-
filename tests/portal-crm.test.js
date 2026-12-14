const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path');
const H = require('../assets/js/hoje.js');
const ler = p => fs.readFileSync(path.join(__dirname, '..', p), 'utf8');
const HOJE = { ano: 2026, mes: 12, dia: 14 };
const c = (id, nome, tipo, dia, mes, whatsapp, extra) => Object.assign({ id, nome, tipo, dia, mes, whatsapp, parabens_em: null, aceite_em: '2026-12-01T22:00:00Z' }, extra);

test('CRM junta as datas da mesma pessoa e ordena pela data mais próxima', () => {
  const l = H.clientes([
    c('1', 'Zélia', 'aniversario', 10, 12, '21900000001'),
    c('2', 'Ana', 'aniversario', 20, 12, '21900000002'),
    c('3', 'Ana e Rui', 'casamento', 2, 3, '21900000002', { aceite_em: '2026-12-05T22:00:00Z' })
  ], HOJE, 'profissional');
  assert.deepEqual(l.map(x => x.nome), ['Ana e Rui', 'Zélia']);      // vale o nome do último cadastro
  assert.deepEqual(l[0].festas.map(f => [f.id, f.faltam]), [['2', 6], ['3', 78]]);
  assert.equal(l[0].desde, '2026-12-05T22:00:00Z');
  assert.equal(l[1].festas[0].faltam, 361);                           // já passou: conta o ano que vem
});

test('CRM só oferece os parabéns perto da data, como a pessoa aceitou', () => {
  const lista = [c('1', 'A', 'aniversario', 14, 12, '21900000001'), c('2', 'B', 'aniversario', 21, 12, '21900000002'),
    c('3', 'C', 'aniversario', 22, 12, '21900000003'), c('4', 'D', 'aniversario', 5, 1, '21900000004'),
    c('5', 'E', 'aniversario', 15, 12, '21900000005', { parabens_em: '2026-12-14T15:00:00Z' })];
  const pode = plano => H.clientes(lista, HOJE, plano).flatMap(x => x.festas).filter(f => f.podeParabens).map(f => f.id);
  assert.deepEqual(pode('profissional'), ['1', '2']);
  assert.deepEqual(pode('premium'), ['1', '2', '3']);
  assert.equal(H.clientes(lista, HOJE, 'premium').find(x => x.nome === 'E').festas[0].enviado, true);
});

test('busca do CRM aceita nome sem acento, telefone e tipo de comemoração', () => {
  const l = H.clientes([c('1', 'Zélia', 'aniversario', 10, 12, '21987650001'), c('2', 'Rui', 'noivado', 20, 12, '21900000002')], HOJE, 'premium');
  const n = (b, t) => H.filtrarClientes(l, b, t).map(x => x.nome);
  assert.deepEqual(n('zelia', ''), ['Zélia']);
  assert.deepEqual(n('(21) 98765', ''), ['Zélia']);
  assert.deepEqual(n('', 'noivado'), ['Rui']);
  assert.deepEqual(n('  ', ''), ['Rui', 'Zélia']);
  assert.deepEqual(n('ninguem', ''), []);
});

test('telefone do CRM aparece com DDD', () => {
  assert.equal(H.telefone('21987650001'), '(21) 98765-0001');
  assert.equal(H.telefone('2126010001'), '(21) 2601-0001');
});

test('Avaliações do portal segue a do administrador, sem o que é só dele', () => {
  const t = ler('pizzaria-premium/index.html');
  for (const x of ['class="main-intro"', 'id="panel-desempenho"', 'id="filtro-count"', 'data-label="Notas"', "replace('.', ',')", 'de 5 estrelas', "container.className = ''"]) assert.ok(t.includes(x), x);
  for (const x of ['alternarDestaque', 'filtro-restaurante']) assert.ok(!t.includes(x), x);
  assert.ok(t.indexOf('/assets/css/portal.css') > 0 && t.indexOf('/assets/css/portal.css') < t.indexOf('/assets/css/tema-claro.css'));
});

test('CRM do administrador junta as casas sem misturar clientes nem planos', () => {
  const l = H.clientesDasCasas([
    c('1', 'Ana', 'aniversario', 28, 12, '21900000001', { restaurante: 'Pizzaria Premium' }),
    c('2', 'Ana', 'aniversario', 28, 12, '21900000001', { restaurante: 'Bistrô Elegante' }),
    c('3', 'Rui', 'noivado', 16, 12, '21900000003', { restaurante: 'Pizzaria Premium' })
  ], HOJE, { 'Pizzaria Premium': 'profissional', 'Bistrô Elegante': 'premium' });
  assert.deepEqual(l.map(p => [p.restaurante, p.nome, p.festas[0].podeParabens]),
    [['Pizzaria Premium', 'Rui', true], ['Bistrô Elegante', 'Ana', true], ['Pizzaria Premium', 'Ana', false]]);
  assert.deepEqual(H.filtrarClientes(l, 'ana', '', 'Pizzaria Premium').map(p => p.festas[0].id), ['1']);
});
test('CRM do administrador tem tudo o que o CRM do cliente tem', () => {
  const adm = ler('crm.html'), portal = ler('pizzaria-premium/index.html').split('id="secao-crm"')[1].split('id="secao-documentos"')[0];
  const ids = [...portal.matchAll(/id="(crm-[a-z]+)"/g)].map(m => m[1]);
  assert.ok(ids.length >= 5);
  for (const id of [...ids, 'crm-casa', 'tab-clientes', 'view-clientes']) assert.ok(adm.includes(`id="${id}"`), id);
  for (const f of ['css/portal.css', 'css/hoje.css', 'js/hoje.js', 'js/portal-hoje.js']) assert.ok(adm.includes('assets/' + f), f);
});
