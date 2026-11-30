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

test('build publica o sinal quando existe, e só então', () => {
  const source = path.join(root, 'sinal.json'), copy = path.join(root, 'dist', 'pages', 'sinal.json');
  const build = () => execFileSync(process.execPath, [path.join(root, 'tools/build.js')]);
  const original = fs.existsSync(source) ? fs.readFileSync(source) : null;
  try {
    fs.writeFileSync(source, '{"teste":true}\n');
    build();
    assert.equal(fs.readFileSync(copy, 'utf8'), '{"teste":true}\n');
    fs.rmSync(source);
    build();
    assert.equal(fs.existsSync(copy), false);
  } finally {
    if (original) fs.writeFileSync(source, original); else fs.rmSync(source, { force: true });
  }
});

test('build grava na página a versão (nº de commits) e a hora de São Paulo', () => {
  const commits = execFileSync('git', ['rev-list', '--count', 'HEAD'], { cwd: root, encoding: 'utf8' }).trim();
  execFileSync(process.execPath, [path.join(root, 'tools/build.js')], { env: { ...process.env, BUILD_DATE: '2026-11-30T14:32:00Z' } });
  const html = fs.readFileSync(path.join(root, 'dist/cafe.html'), 'utf8');
  assert.ok(html.includes(`v${commits} · 30/11/2026 11:32`));
  assert.doesNotMatch(html, /__VERSAO__/);
});

test('a publicação baixa o histórico inteiro, para contar os commits', () => {
  assert.match(fs.readFileSync(path.join(root, '.github/workflows/pages.yml'), 'utf8'), /fetch-depth: 0/);
});
