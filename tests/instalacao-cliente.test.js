const { test } = require('node:test');
const assert = require('node:assert/strict');
const IC = require('../assets/js/instalacao-cliente.js');

const iso = (d) => d.toISOString();

test('PASSOS_CLIENTE tem 8 passos e termina em cardapio_funcionando', () => {
  assert.equal(IC.PASSOS_CLIENTE.length, 8);
  assert.deepEqual(IC.PASSOS_CLIENTE.map(p => p.id), [
    'conferir_cardapio', 'imprimir_qrcodes', 'qrcode_mesas', 'testar_mesa',
    'mostrar_equipe', 'treinar_acessibilidade', 'salvar_whatsapp', 'cardapio_funcionando'
  ]);
  IC.PASSOS_CLIENTE.forEach(p => { assert.ok(p.titulo); assert.ok(p.comoFazer); });
});

test('progressoCliente conta só ids conhecidos', () => {
  assert.deepEqual(
    IC.progressoCliente({ conferir_cardapio: '2026-12-01T10:00:00Z', imprimir_qrcodes: '2026-12-02T10:00:00Z', inventado: 'x' }),
    { feitos: 2, total: 8, pct: 25 }
  );
  assert.deepEqual(IC.progressoCliente(null), { feitos: 0, total: 8, pct: 0 });
});

test('inicioCarencia é null sem liberação', () => {
  assert.equal(IC.inicioCarencia(null, {}), null);
});

test('inicioCarencia sem passo 8 = liberado + 15 dias', () => {
  assert.equal(iso(IC.inicioCarencia('2026-12-01T12:00:00Z', {})), '2026-12-16T12:00:00.000Z');
});

test('inicioCarencia usa a marcação do passo 8 quando antes do limite', () => {
  assert.equal(iso(IC.inicioCarencia('2026-12-01T12:00:00Z', { cardapio_funcionando: '2026-12-05T09:00:00Z' })), '2026-12-05T09:00:00.000Z');
});

test('inicioCarencia não passa do limite de 15 dias', () => {
  assert.equal(iso(IC.inicioCarencia('2026-12-01T12:00:00Z', { cardapio_funcionando: '2026-12-20T09:00:00Z' })), '2026-12-16T12:00:00.000Z');
});

test('fimCarencia = início + 30 dias', () => {
  assert.equal(iso(IC.fimCarencia(new Date('2026-12-05T09:00:00Z'))), '2027-01-04T09:00:00.000Z');
});

test('alertasCliente vazio sem liberação', () => {
  assert.deepEqual(IC.alertasCliente({ liberado_em: null, passos: {} }, new Date('2026-12-30T00:00:00Z')), []);
});

test('alerta parado após 7 dias sem atividade', () => {
  const reg = { liberado_em: '2026-12-01T12:00:00Z', passos: { conferir_cardapio: '2026-12-02T12:00:00Z' } };
  assert.ok(IC.alertasCliente(reg, new Date('2026-12-09T13:00:00Z')).includes('parado_7_dias'));
  assert.ok(!IC.alertasCliente(reg, new Date('2026-12-08T11:00:00Z')).includes('parado_7_dias'));
});

test('instalação concluída nunca fica parada', () => {
  const passos = {};
  IC.PASSOS_CLIENTE.forEach(p => { passos[p.id] = '2026-12-02T12:00:00Z'; });
  const reg = { liberado_em: '2026-12-01T12:00:00Z', passos };
  assert.ok(!IC.alertasCliente(reg, new Date('2026-12-20T12:00:00Z')).includes('parado_7_dias'));
});

test('alerta de fim da carência nos últimos 5 dias', () => {
  const reg = { liberado_em: '2026-12-01T12:00:00Z', passos: {} }; // carência 16/12 a 15/01
  assert.ok(IC.alertasCliente(reg, new Date('2027-01-10T12:00:00Z')).includes('fim_carencia_5_dias'));
  assert.ok(!IC.alertasCliente(reg, new Date('2027-01-09T11:00:00Z')).includes('fim_carencia_5_dias'));
  assert.ok(!IC.alertasCliente(reg, new Date('2027-01-16T00:00:00Z')).includes('fim_carencia_5_dias'));
});

test('desmarcar o passo 8 volta o início para liberado + 15', () => {
  assert.equal(iso(IC.inicioCarencia('2026-12-01T12:00:00Z', { conferir_cardapio: '2026-12-02T12:00:00Z' })), '2026-12-16T12:00:00.000Z');
});

test('urlPortal usa o slug do restaurante', () => {
  assert.equal(IC.urlPortal('Bistrô Elegante'), 'https://painel.acasaedesigner.com/bistro-elegante/');
});

test('emailManual monta assunto, corpo e mailto codificado', () => {
  const e = IC.emailManual({ restaurante: 'Peso & Sabor', nomeContato: 'Ana', emailDono: 'ana@x.com' });
  assert.equal(e.assunto, 'Seu cardápio digital está liberado — Peso & Sabor');
  ['https://painel.acasaedesigner.com/peso-e-sabor/', 'ana@x.com', '15 dias', '30 dias', '(21) 99098-0965']
    .forEach(t => assert.ok(e.corpo.includes(t), 'corpo sem: ' + t));
  assert.ok(!/senha:/i.test(e.corpo), 'senha nunca vai no e-mail');
  assert.ok(e.mailto.startsWith('mailto:ana@x.com?subject='));
  assert.ok(e.mailto.includes('Peso%20%26%20Sabor'));
});

test('validarDadosDono pede portal e e-mail válidos', () => {
  const base = { leads: [{ id: 'a' }], leadId: 'a', instPorRest: {} };
  assert.equal(IC.validarDadosDono({ ...base, restaurante: '', email: 'a@b.com' }), 'Escolha o portal do restaurante.');
  assert.equal(IC.validarDadosDono({ ...base, restaurante: 'Peso & Sabor', email: 'joao@x' }), 'Informe um e-mail válido.');
  assert.equal(IC.validarDadosDono({ ...base, restaurante: 'Peso & Sabor', email: 'joao@x.com' }), null);
});

test('validarDadosDono recusa portal já ligado a outro cliente', () => {
  const leads = [{ id: 'a', restaurante: null }, { id: 'b', nome_restaurante: 'Casa B', restaurante: 'Peso & Sabor' }];
  assert.equal(
    IC.validarDadosDono({ leads, leadId: 'a', restaurante: 'Peso & Sabor', email: 'x@y.com', instPorRest: {} }),
    'Este portal já está ligado a outro cliente: Casa B.'
  );
  assert.equal(IC.validarDadosDono({ leads, leadId: 'b', restaurante: 'Peso & Sabor', email: 'x@y.com', instPorRest: {} }), null);
});

test('validarDadosDono não deixa trocar o portal depois de liberado', () => {
  const leads = [{ id: 'a', restaurante: 'Bistrô Elegante' }];
  const instPorRest = { 'Bistrô Elegante': { liberado_em: '2026-12-01T12:00:00Z' } };
  assert.match(
    IC.validarDadosDono({ leads, leadId: 'a', restaurante: 'Peso & Sabor', email: 'x@y.com', instPorRest }),
    /já foi liberada no portal Bistrô Elegante/
  );
  assert.equal(IC.validarDadosDono({ leads, leadId: 'a', restaurante: 'Bistrô Elegante', email: 'novo@y.com', instPorRest }), null);
});

test('emailManual codifica o destinatário no mailto', () => {
  assert.ok(IC.emailManual({ restaurante: 'Peso & Sabor', nomeContato: 'Ana', emailDono: 'a+b@x.com' }).mailto.startsWith('mailto:a%2Bb@x.com?subject='));
});
