// Testa a base das telas (assets/js/operacao-telas.js) com um Supabase e um DOM falsos.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const CODIGO = fs.readFileSync(path.join(__dirname, '..', 'assets', 'js', 'operacao-telas.js'), 'utf8');

function montar(opcoes = {}) {
  const elementos = {};
  const el = id => (elementos[id] ||= {
    id, hidden: false, textContent: '', innerHTML: '', value: '', disabled: false,
    addEventListener() {}, setAttribute() {}, classList: { toggle: () => false },
  });
  const canais = [];
  const ordem = [];
  let falharCarga = opcoes.falharCarga || 0;
  const consulta = () => {
    const q = {
      select: () => q, eq: () => q, is: () => q, order: () => q, in: () => q,
      maybeSingle: () => Promise.resolve({ data: { num_mesas: 12 } }),
      then: (ok, er) => {
        if (falharCarga > 0) { falharCarga--; return Promise.resolve({ data: null, error: { message: 'rede' } }).then(ok, er); }
        return Promise.resolve({ data: [], error: null }).then(ok, er);
      },
    };
    return q;
  };
  const sb = {
    auth: { getSession: async () => ({ data: { session: { user: { id: 'u' }, access_token: 'TOKEN-DO-LOGIN' } } }), signOut: async () => {} },
    realtime: { setAuth: async (t) => { ordem.push('setAuth:' + t); } },
    rpc: async () => ({ data: true, error: null }),
    from: consulta,
    channel(nome) {
      const ch = { nome, cb: null, on() { return ch; }, subscribe(cb) { ordem.push('subscribe'); ch.cb = cb; return ch; } };
      canais.push(ch);
      return ch;
    },
    // Como o realtime-js: remover um canal dispara CLOSED no callback dele.
    removeChannel(ch) { if (ch.cb) ch.cb('CLOSED'); },
  };
  const window = {
    supabase: { createClient: () => sb },
    addEventListener() {},
  };
  const ctx = {
    window, console, setTimeout, clearTimeout, setInterval, clearInterval, Promise, Date, Object, String, JSON, Math,
    document: { getElementById: el, addEventListener() {}, body: { classList: { toggle: () => false } }, visibilityState: 'visible' },
    navigator: {},
    localStorage: { getItem: () => null, setItem() {} },
    location: { reload() {} },
  };
  ctx.window.document = ctx.document;
  vm.createContext(ctx);
  vm.runInContext(CODIGO, ctx);
  return { window, canais, el, ordem };
}

const espera = ms => new Promise(r => setTimeout(r, ms));

test('uma queda de conexão gera uma reconexão só, sem laço', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout', 'setInterval'] });
  const { window, canais } = montar();
  await window.iniciarTelaOperacao({ restaurante: 'Pizzaria Premium', tela: 'caixa', titulo: 'Caixa', render() {} });
  for (let i = 0; i < 100; i++) await Promise.resolve();
  assert.strictEqual(canais.length, 1);
  canais[0].cb('CHANNEL_ERROR');
  t.mock.timers.tick(5000);              // reconecta: canal 2
  canais[1].cb('SUBSCRIBED');
  t.mock.timers.tick(30000);             // não deve abrir mais nenhum canal
  assert.strictEqual(canais.length, 2);
});

test('a faixa "Sem conexão" some quando uma recarga dá certo', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout', 'setInterval'] });
  const { window, canais, el } = montar({ falharCarga: 0 });
  await window.iniciarTelaOperacao({ restaurante: 'Pizzaria Premium', tela: 'caixa', titulo: 'Caixa', render() {} });
  for (let i = 0; i < 100; i++) await Promise.resolve();
  canais[0].cb('SUBSCRIBED');
  el('op-faixa').hidden = false;          // uma recarga anterior falhou e mostrou a faixa
  await window.OperacaoTela.recarregar();
  assert.strictEqual(el('op-faixa').hidden, true);
});

test('o canal em tempo real recebe o login antes de assinar (senão o banco trata como visitante)', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout', 'setInterval'] });
  const { window, ordem } = montar();
  await window.iniciarTelaOperacao({ restaurante: 'Pizzaria Premium', tela: 'caixa', titulo: 'Caixa', render() {} });
  for (let i = 0; i < 100; i++) await Promise.resolve();
  assert.deepStrictEqual(ordem.slice(0, 2), ['setAuth:TOKEN-DO-LOGIN', 'subscribe']);
});
