const { test } = require('node:test');
const assert = require('node:assert/strict');
const OP = require('../assets/js/operacao.js');
const H = require('../assets/js/hoje.js');
const regras = { limite_presente: 50, consumo_ligado: true, limite_consumo: 100 };
const conta = x => ({ consumo: 300, pago: 300, cortesia: 0, tipo: '', festa: '', motivo: '', ...x });

test('conta paga inteira, ou com gorjeta, fecha sem perguntas', () => {
  assert.equal(OP.conferirFechamento(conta(), regras), '');
  assert.equal(OP.conferirFechamento(conta({ pago: 330 }), regras), '');
  assert.equal(OP.conferirFechamento(conta({ consumo: 0, pago: 0 }), regras), '');
});
test('casal consumiu 90 de 300: a mesa paga 210', () => {
  assert.equal(OP.conferirFechamento(conta({ pago: 210, cortesia: 90, tipo: 'consumo', festa: 'casamento' }), regras), '');
});
test('valor 0 ou abaixo do consumo pede o motivo', () => {
  assert.match(OP.conferirFechamento(conta({ pago: 0 }), regras), /Faltam R\$\s300,00/);
  assert.equal(OP.conferirFechamento(conta({ pago: 0, motivo: 'teste' }), regras), '');
  assert.match(OP.conferirFechamento(conta({ pago: 200, cortesia: 90, tipo: 'consumo', festa: 'noivado' }), regras), /Faltam R\$\s10,00/);
});
test('cortesia respeita limite, tipo ligado, festa e consumo', () => {
  const c = x => OP.conferirFechamento(conta({ pago: 300, cortesia: 40, tipo: 'presente', festa: 'aniversario', ...x }), regras);
  assert.equal(c({ pago: 260 }), '');
  assert.match(c({ cortesia: 50.01 }), /limite.*50,00/i);
  assert.match(c({ cortesia: 100.01, tipo: 'consumo' }), /limite.*100,00/i);
  assert.match(c({ festa: '' }), /comemora/i);
  assert.match(c({ tipo: '' }), /o que/i);
  assert.match(c({ consumo: 30 }), /maior que o consumo/i);
  assert.match(OP.conferirFechamento(conta({ pago: 260, cortesia: 40, tipo: 'consumo', festa: 'noivado' }), { ...regras, consumo_ligado: false }), /não ligou/i);
});
test('centavos não geram falta de mentira', () => {
  assert.equal(OP.conferirFechamento(conta({ consumo: 0.3, pago: 0.1, cortesia: 0.2, tipo: 'presente', festa: 'noivado' }), regras), '');
});
test('tela Hoje soma as cortesias e mostra as diferenças', () => {
  const r = H.contasDoDia(
    [{ id: 'a', mesa: 3, fechada_em: 'x', valor_pago: '210', cortesia: '90', cortesia_tipo: 'consumo', cortesia_festa: 'casamento' },
     { id: 'b', mesa: 5, fechada_em: 'x', valor_pago: 0, cortesia: 0, motivo_diferenca: 'saiu_sem_pagar' },
     { id: 'c', mesa: 6, fechada_em: 'x', valor_pago: 80, cortesia: 0 }, { id: 'd', mesa: 7, fechada_em: null, cortesia: 0 }],
    [{ comanda_id: 'a', total: '300' }, { comanda_id: 'b', total: 59.9 }, { comanda_id: 'c', total: 70 }, { comanda_id: 'd', total: 10 }]);
  assert.equal(r.cortesias, 90); assert.equal(r.faltou, 59.9);
  assert.deepEqual(r.lista.map(x => [x.mesa, x.valor]), [[3, 90], [5, 59.9]]);
  assert.match(r.lista[0].texto, /Aniversário de casamento/); assert.match(r.lista[1].texto, /sem pagar/);
});
test('motivos e tipos são os mesmos do banco', () => {
  const sql = require('node:fs').readFileSync(require('node:path').join(__dirname, '../migracoes/2026-12-13_cortesia_da_casa.sql'), 'utf8').replace(/\s/g, '');
  assert.ok(sql.includes(`motivo_diferencain(${Object.keys(H.MOTIVOS_DIFERENCA).map(k => `'${k}'`).join(',')})`));
});
