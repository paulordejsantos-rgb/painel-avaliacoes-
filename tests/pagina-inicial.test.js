const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const ler = a => fs.readFileSync(path.join(__dirname, '..', a), 'utf8');

function abrir(pathname, search = '', hash = '') {
  const script = ler('index.html').match(/<script id="pagina-inicial">([\s\S]*?)<\/script>/);
  assert.ok(script, 'index.html sem o desvio da página inicial');
  let destino = null;
  vm.runInNewContext(script[1], { location: { pathname, search, hash, replace: d => { destino = d; } } });
  return destino;
}

test('abrir o painel pelo endereço principal leva ao Dashboard', () => {
  assert.equal(abrir('/'), '/dashboard.html');
  assert.equal(abrir('/', '?a=1', '#b'), '/dashboard.html?a=1#b');
});
test('a aba Avaliações continua abrindo em /index.html', () => {
  assert.equal(abrir('/index.html'), null);
});
test('quem não é administrador sai do Dashboard para /index.html, sem ficar em círculo', () => {
  assert.match(ler('dashboard.html'), /location\.href = 'index\.html'/);
});
test('o aplicativo instalado abre no Dashboard e continua sendo o mesmo aplicativo', () => {
  const m = JSON.parse(ler('manifest.json'));
  assert.equal(m.start_url, '/dashboard.html');
  assert.equal(m.id, '/index.html');
});
