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
  assert.match(vivo, /max-width: 1100px\) \{ #vlibras-access \{[^}]*bottom:/);
});
test('o portal não repete a regra da barra', () => {
  const menor = ler('assets/css/menu-lateral.css').split('@media (max-width: 1100px)')[1];
  assert.ok(!/\.a11y-bar \{\s*top: auto/.test(menor));
});
