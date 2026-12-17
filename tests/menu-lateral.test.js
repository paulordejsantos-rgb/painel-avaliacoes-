const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path');
const raiz = path.join(__dirname, '..'), ler = p => fs.readFileSync(path.join(raiz, p), 'utf8');
const ABAS = ['central', 'crm', 'dashboard', 'documentos', 'financeiro', 'index', 'instalacao', 'leads', 'manual', 'notificacoes', 'suporte', 'whatsapp'];

test('todas as abas do administrador usam o menu lateral, depois do tema', () => {
  for (const a of ABAS) {
    const t = ler(a + '.html');
    assert.ok(t.indexOf('assets/css/menu-lateral.css') > t.indexOf('assets/css/tema-claro.css'), a);
    assert.equal(t.split('src="assets/js/menu-lateral.js"').length, 2, a);
  }
});
const CASAS = ['pizzaria-premium', 'burger-foundry', 'bistro-elegante', 'peso-e-sabor'];
test('portal do cliente usa o menu lateral e o tema claro, igual nas quatro casas', () => {
  const { ICONES } = require('../assets/js/menu-lateral.js');
  for (const c of CASAS) {
    const t = ler(c + '/index.html');
    assert.equal(t, ler('pizzaria-premium/index.html'), c);
    const ordem = ['marca', 'hoje', 'tema-claro', 'menu-lateral'].map(n => t.indexOf('/assets/css/' + n + '.css'));
    assert.ok(ordem[0] > 0 && ordem.every((v, i) => !i || v > ordem[i - 1]), c);
    assert.ok(t.includes('src="/assets/js/menu-lateral.js"'), c);
    const links = [...t.split('class="nav-links"')[1].split('</div>')[0].matchAll(/href="([^"]+)"/g)].map(m => m[1]);
    assert.deepEqual(links, ['#hoje', '#avaliacoes', '#crm', '#documentos', '#instalacao', '#suporte']);
    for (const l of links) assert.ok(ICONES[l], l);
  }
});
test('portal do cliente tem a acessibilidade completa do painel', () => {
  for (const c of CASAS) {
    const t = ler(c + '/index.html');
    assert.ok(t.indexOf('/assets/css/vivo.css') > 0 && t.indexOf('/assets/css/vivo.css') < t.indexOf('/assets/css/marca.css'), c);
    const voz = t.indexOf('src="/assets/js/voz.js" defer'), vivo = t.indexOf('src="/assets/js/vivo.js" defer');
    assert.ok(voz > 0 && vivo > voz, c);
  }
});
test('caixa e cozinha continuam com o visual escuro, sem o menu', () => {
  for (const c of CASAS.slice(0, 3)) for (const p of ['caixa', 'cozinha']) assert.ok(!/menu-lateral|tema-claro/.test(ler(c + '/' + p + '.html')), c + p);
});
test('cada item do menu tem o seu ícone', () => {
  const { ICONES } = require('../assets/js/menu-lateral.js');
  for (const a of ABAS) {
    const links = [...ler(a + '.html').split('class="nav-links"')[1].split('</div>')[0].matchAll(/href="([^"]+)"/g)].map(m => m[1]);
    assert.equal(links.length, 12, a);
    for (const l of links) assert.ok(ICONES[l], a + ': ' + l);
  }
});
test('cabeçalho do administrador não tem botão extra por cima da barra de acessibilidade', () => {
  for (const a of ABAS) assert.ok(!ler(a + '.html').split('<header class="top">')[1].split('</header>')[0].includes('btn-novo'), a);
  for (const a of ['crm', 'leads']) assert.ok(ler(a + '.html').includes('<button class="btn-novo"'), a);
});
