// Junta src/ em dist/cafe.html (artifact) e dist/pages/index.html (GitHub Pages);
// copia também a página de teste de senha para o Pages.
const fs = require('node:fs'), path = require('node:path');
const root = path.join(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(root, 'src', f), 'utf8');

const js = ['core.js', 'storage.js', 'brew.js', 'device.js', 'app.js']
  .map((f) => read(f).replace(/^if \(typeof module !== 'undefined'\) module\.exports = \w+;\n?/m, ''))
  .join('\n');
const html = read('index.html')
  .replace('/*CSS*/', () => read('app.css'))
  .replace('/*JS*/', () => js);

fs.mkdirSync(path.join(root, 'dist', 'pages'), { recursive: true });
fs.writeFileSync(path.join(root, 'dist', 'cafe.html'), html);
// O artifact já embrulha a página; no Pages o doctype tem de vir no arquivo.
fs.writeFileSync(path.join(root, 'dist', 'pages', 'index.html'), '<!doctype html>\n<html lang="pt-BR">\n' + html);
// Página avulsa para testar o preenchimento de senha nos aparelhos.
fs.copyFileSync(path.join(root, 'spike', 'senha.html'), path.join(root, 'dist', 'pages', 'teste-senha.html'));
console.log('dist/cafe.html\ndist/pages/index.html\ndist/pages/teste-senha.html');
