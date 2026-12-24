const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path');
const ler = p => fs.readFileSync(path.join(__dirname, '..', p), 'utf8').replace(/\r/g, '');
const vivo = ler('assets/js/vivo.js'), css = ler('assets/css/vivo.css');

test('a barra tem os seis botões, na mesma ordem do site', () => {
  const ordem = [...vivo.matchAll(/data-a11y="([\w-]+)" title/g)].map(m => m[1]);
  assert.deepEqual(ordem, ['font-menos', 'font-mais', 'contraste', 'narracao', 'topo', 'final']);
});
test('no celular e no tablet a barra fica no rodapé e a página ganha espaço para ela', () => {
  const m = css.split('@media (max-width: 1100px)')[1] || '';
  assert.match(m, /body\.com-barra \{ padding-bottom: calc\(60px/);
  assert.match(m, /\.a11y-bar \{[^}]*bottom: 0;[^}]*transform: none;[^}]*flex-direction: row;/);
  assert.match(vivo, /classList\.add\('com-barra'\)/);
});
test('o botão de Libras entra na barra em telas menores', () => {
  assert.match(vivo, /OperacaoTela \? 'all' : '\(max-width: 1100px\)';[\s\S]{0,80}#vlibras-access \{[^}]*bottom:/);
});
test('o portal não repete a regra da barra', () => {
  const menor = ler('assets/css/menu-lateral.css').split('@media (max-width: 1100px)')[1];
  assert.ok(!/\.a11y-bar \{\s*top: auto/.test(menor));
});
test('caixa e cozinha das três casas têm a barra, com o contraste próprio delas', () => {
  const nomes = { 'pizzaria-premium': 'Pizzaria Premium', 'burger-foundry': 'The Burger Foundry', 'bistro-elegante': 'Bistrô Elegante' };
  for (const tela of ['caixa', 'cozinha']) {
    const textos = Object.entries(nomes).map(([pasta, nome]) => {
      const t = ler(`${pasta}/${tela}.html`);
      const ordem = ['css/vivo.css', 'css/marca.css', 'css/operacao.css', 'js/operacao-telas.js', 'js/voz.js" defer', 'js/vivo.js" defer'].map(x => t.indexOf('/assets/' + x));
      assert.ok(ordem[0] > 0 && ordem.every((v, i) => !i || v > ordem[i - 1]), pasta + tela);
      return t.split(nome).join('CASA');
    });
    assert.equal(new Set(textos).size, 1, tela);
  }
  const telas = ler('assets/js/operacao-telas.js');
  assert.match(telas, /contraste: \{ ligado: contrasteLigado, alternar: alternarContraste \}/);
  assert.ok(!telas.includes('op-hc'));
  assert.match(vivo, /OperacaoTela\.contraste/);
});
test('na operação a barra fica no rodapé também no computador', () => {
  assert.match(ler('assets/css/operacao.css'), /@media \(min-width: 1101px\) \{[^@]*\.a11y-bar \{[^}]*bottom: 0;/);
});
