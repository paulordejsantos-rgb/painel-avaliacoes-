const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path');
const raiz = path.join(__dirname, '..'), ler = p => fs.readFileSync(path.join(raiz, p), 'utf8');
const CASAS = ['pizzaria-premium', 'burger-foundry', 'bistro-elegante', 'peso-e-sabor'];

test('portal das quatro casas tem a aba Suporte com a tela e o estilo', () => {
  for (const c of CASAS) {
    const t = ler(c + '/index.html');
    assert.ok(t.indexOf('src="/assets/js/suporte.js"') > 0 && t.indexOf('src="/assets/js/suporte.js"') < t.indexOf('src="/assets/js/portal-suporte.js"'), c);
    assert.ok(t.includes('href="/assets/css/suporte.css"'), c);
    assert.ok(t.includes('id="secao-suporte"') && t.includes('id="suporte-container"'), c);
    assert.ok(/SuportePainel\.abrir\(sb, \{ modo: 'cliente', restaurante: restauranteDoDono \}\)/.test(t), c);
    assert.ok(t.includes('SuportePainel.fechar()'), c);
  }
});

test('suporte.html do administrador abre a tela no modo admin', () => {
  const t = ler('suporte.html');
  assert.ok(t.includes('src="assets/js/suporte.js"') && t.includes('src="assets/js/portal-suporte.js"'));
  assert.ok(t.includes("SuportePainel.abrir(sb, { modo: 'admin' })"));
  assert.ok(t.includes('id="suporte-container"'));
});

test('administrador: todas as abas têm o link Suporte; colaborador não vê', () => {
  for (const a of ['central', 'crm', 'dashboard', 'documentos', 'financeiro', 'index', 'instalacao', 'leads', 'manual', 'notificacoes', 'suporte', 'whatsapp']) {
    const t = ler(a + '.html');
    assert.ok(t.split('class="nav-links"')[1].split('</div>')[0].includes('href="suporte.html"'), a);
    if (t.includes('function aplicarRestricaoColaborador')) assert.ok(t.includes('a[href="suporte.html"]'), a);
  }
  const { ICONES } = require('../assets/js/menu-lateral.js');
  assert.ok(ICONES['suporte.html'] && ICONES['#suporte'] === ICONES['suporte.html']);
});

test('sino mostra os avisos de chamado com link para o Suporte', () => {
  const t = ler('notificacoes.html');
  assert.ok(t.includes('suporte_chamado:') && t.includes('suporte_resposta:'));
  assert.ok(t.includes('href="suporte.html"'));
});

test('suporte.html entra no cache das telas do administrador', () => {
  const t = ler('sw.js');
  assert.ok(t.includes("'./suporte.html'") && t.includes("'/suporte.html'"));
});
