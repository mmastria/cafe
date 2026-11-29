// Junta src/ em dist/cafe.html (artifact) e dist/pages/index.html (GitHub Pages);
// copia também a lista de cafés e a página de teste de senha para o Pages.
const fs = require('node:fs'), path = require('node:path');
const root = path.join(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(root, 'src', f), 'utf8');

const js = ['core.js', 'storage.js', 'shared.js', 'github.js', 'brew.js', 'device.js', 'app.js']
  .map((f) => read(f).replace(/^if \(typeof module !== 'undefined'\) module\.exports = \w+;\n?/m, ''))
  .join('\n');
const html = read('index.html')
  .replace('/*CSS*/', () => read('app.css'))
  .replace('/*JS*/', () => js);

fs.mkdirSync(path.join(root, 'dist', 'pages'), { recursive: true });
fs.writeFileSync(path.join(root, 'dist', 'cafe.html'), html);
// O artifact já embrulha a página; no Pages o doctype tem de vir no arquivo.
fs.writeFileSync(path.join(root, 'dist', 'pages', 'index.html'), '<!doctype html>\n<html lang="pt-BR">\n' + html);
// A lista publicada, lida pelo app no próprio site.
fs.copyFileSync(path.join(root, 'cafes.json'), path.join(root, 'dist', 'pages', 'cafes.json'));
// Página avulsa para testar o preenchimento de senha nos aparelhos.
fs.copyFileSync(path.join(root, 'spike', 'senha.html'), path.join(root, 'dist', 'pages', 'teste-senha.html'));
console.log('dist/cafe.html\ndist/pages/index.html\ndist/pages/cafes.json\ndist/pages/teste-senha.html');
