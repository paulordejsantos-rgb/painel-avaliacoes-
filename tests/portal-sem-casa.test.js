const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const html = fs.readFileSync(path.join(__dirname, '../pizzaria-premium/index.html'), 'utf8');
const codigo = html.split('<script>')[1].split('</script>')[0];

// Abre o portal com um banco de mentira. respostas[tabela] = { data, error }
async function abrir(respostas) {
  const els = {}, lidas = [];
  const el = id => els[id] || (els[id] = { innerHTML: 'Carregando...', style: {}, value: '', classList: { add() {}, remove() {}, toggle() {} }, addEventListener() {} });
  const from = tabela => {
    lidas.push(tabela);
    const r = respostas[tabela] || { data: [], error: null };
    const q = { then: (ok, e) => Promise.resolve(r).then(ok, e) };
    for (const m of ['select', 'eq', 'order', 'maybeSingle']) q[m] = () => q;
    return q;
  };
  const ctx = vm.createContext({ window: {}, document: { getElementById: el }, location: { pathname: '/pizzaria-premium/' },
    supabase: { createClient: () => ({ auth: { getSession: async () => ({ data: { session: {} } }), getUser: async () => ({ data: { user: { id: 'u' } } }) }, from }) },
    Hoje: require('../assets/js/hoje.js'), HojePortal: { temHoje: () => true, abrir() {}, fechar() {} }, carregarInstalacaoPortal() { el('instalacao-container').innerHTML = 'PASSOS'; } });
  vm.runInContext(codigo, ctx);
  const espera = () => new Promise(r => setTimeout(r, 20));
  await espera();
  for (const s of ['instalacao', 'documentos']) { vm.runInContext(`mostrarSecao('${s}')`, ctx); await espera(); }
  return { els, lidas };
}
const AREAS = ['tabela-container', 'documentos-container', 'instalacao-container'];

test('sem conseguir ler quem entrou, cada aba explica e oferece tentar de novo', async () => {
  const falha = { data: null, error: { message: 'rede' } };
  for (const r of [{ perfis_restaurante: falha, admins: falha }, { perfis_restaurante: { data: null }, admins: falha }]) {
    const { els, lidas } = await abrir(r);
    for (const a of AREAS) assert.match(els[a].innerHTML, /Tentar de novo/, a);
    assert.ok(!lidas.includes('avaliacoes') && !lidas.includes('documentos'), 'não lê dados sem saber a casa');
  }
});
test('login que não é de dono nem de administrador recebe a explicação', async () => {
  const { els } = await abrir({ perfis_restaurante: { data: null }, admins: { data: null } });
  for (const a of AREAS) assert.match(els[a].innerHTML, /Tentar de novo/, a);
});
test('dono e administrador continuam entrando', async () => {
  const dono = await abrir({ perfis_restaurante: { data: { restaurante: 'Pizzaria Premium' } } });
  assert.equal(dono.els['instalacao-container'].innerHTML, 'PASSOS');
  const adm = await abrir({ perfis_restaurante: { data: null }, admins: { data: { user_id: 'u' } } });
  assert.match(adm.els['titulo-header'].textContent, /administrador/);
  for (const x of [dono, adm]) { assert.ok(x.lidas.includes('avaliacoes')); for (const a of AREAS) assert.doesNotMatch(x.els[a].innerHTML, /Tentar de novo|Carregando/); }
});
