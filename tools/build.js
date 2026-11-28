// Junta src/ em um único dist/cafe.html.
const fs = require('node:fs'), path = require('node:path');
const root = path.join(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(root, 'src', f), 'utf8');

const js = ['core.js', 'storage.js', 'brew.js', 'device.js', 'app.js']
  .map((f) => read(f).replace(/^if \(typeof module !== 'undefined'\) module\.exports = \w+;\n?/m, ''))
  .join('\n');
const html = read('index.html')
  .replace('/*CSS*/', () => read('app.css'))
  .replace('/*JS*/', () => js);

fs.mkdirSync(path.join(root, 'dist'), { recursive: true });
fs.writeFileSync(path.join(root, 'dist', 'cafe.html'), html);
console.log('dist/cafe.html');
