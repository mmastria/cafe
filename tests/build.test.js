const test = require('node:test'), assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process'), fs = require('node:fs'), path = require('node:path');
const root = path.join(__dirname, '..');

test('build gera um único HTML sem recursos proibidos', () => {
  execFileSync(process.execPath, [path.join(root, 'tools/build.js')]);
  const html = fs.readFileSync(path.join(root, 'dist/cafe.html'), 'utf8');
  for (const s of ['<title>', 'Café Especial', 'Meus cafés', 'cafe.sinal.v1']) assert.ok(html.includes(s), s);
  assert.doesNotMatch(html, /\b(alert|confirm|prompt)\s*\(|innerHTML|<script src=|\/\*(CSS|JS)\*\//);
  assert.deepEqual([...new Set(html.match(/https?:\/\/[^'"`\s/]+/g))], ['https://api.github.com']);
  assert.doesNotMatch(html, /setItem\([^)]*token/i);
  new Function(html.split('<script>')[1].split('</script>')[0]);
});

test('build gera a página do GitHub Pages com doctype', () => {
  execFileSync(process.execPath, [path.join(root, 'tools/build.js')]);
  const read = (f) => fs.readFileSync(path.join(root, 'dist', f), 'utf8');
  assert.equal(read('pages/index.html'), '<!doctype html>\n<html lang="pt-BR">\n' + read('cafe.html'));
});

test('build publica a lista de cafés ao lado da página', () => {
  execFileSync(process.execPath, [path.join(root, 'tools/build.js')]);
  const read = (f) => fs.readFileSync(path.join(root, 'dist', f), 'utf8');
  assert.equal(read('pages/cafes.json'), fs.readFileSync(path.join(root, 'cafes.json'), 'utf8'));
});

test('build publica o service worker e a página o registra', () => {
  execFileSync(process.execPath, [path.join(root, 'tools/build.js')]);
  const read = (f) => fs.readFileSync(path.join(root, 'dist', f), 'utf8');
  assert.equal(read('pages/sw.js'), fs.readFileSync(path.join(root, 'src/sw.js'), 'utf8'));
  assert.match(read('pages/index.html'), /serviceWorker\.register\('sw\.js'\)/);
});
