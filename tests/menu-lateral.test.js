const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path');
const raiz = path.join(__dirname, '..'), ler = p => fs.readFileSync(path.join(raiz, p), 'utf8');
const ABAS = ['central', 'crm', 'dashboard', 'documentos', 'financeiro', 'index', 'instalacao', 'leads', 'manual', 'notificacoes', 'whatsapp'];

test('todas as abas do administrador usam o menu lateral, depois do tema', () => {
  for (const a of ABAS) {
    const t = ler(a + '.html');
    assert.ok(t.indexOf('assets/css/menu-lateral.css') > t.indexOf('assets/css/tema-claro.css'), a);
    assert.equal(t.split('src="assets/js/menu-lateral.js"').length, 2, a);
  }
});
test('portal e telas dos restaurantes não mudam', () => {
  for (const p of ['pizzaria-premium', 'burger-foundry', 'bistro-elegante', 'peso-e-sabor']) assert.ok(!ler(p + '/index.html').includes('menu-lateral'), p);
});
test('cada item do menu tem o seu ícone', () => {
  const { ICONES } = require('../assets/js/menu-lateral.js');
  for (const a of ABAS) {
    const links = [...ler(a + '.html').split('class="nav-links"')[1].split('</div>')[0].matchAll(/href="([^"]+)"/g)].map(m => m[1]);
    assert.equal(links.length, 11, a);
    for (const l of links) assert.ok(ICONES[l], a + ': ' + l);
  }
});
