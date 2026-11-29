const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path');
const Core = require('../src/core.js'), Shared = require('../src/shared.js');
const memory = (initial = {}) => { const m = new Map(Object.entries(initial));
  return { getItem: k => m.has(k) ? m.get(k) : null, setItem: (k, x) => m.set(k, x) }; };
const doc = (updatedAt, ...coffees) => ({ updatedAt, coffees });
const esp = Core.defaultCoffee();
const a = { ...Core.defaultCoffee(), id: 'a', name: 'A' };
const old = '2026-01-01T00:00:00.000Z', neu = '2026-02-01T00:00:00.000Z';

test('ida e volta do formato', () => assert.deepEqual(Shared.parse(Shared.serialize(doc(old, esp))), doc(old, esp)));
test('recusa HTML, versão errada, sem data e sem o Especial', () => {
  for (const t of ['<!doctype html>', '{"version":2}', JSON.stringify({ version: 1, coffees: [esp] }), Shared.serialize(doc(old, a))])
    assert.throws(() => Shared.parse(t));
});
test('vale o mais recente, e null não apaga', () => {
  assert.equal(Shared.newest(doc(old, esp), doc(neu, esp)).updatedAt, neu);
  assert.equal(Shared.newest(null, doc(old, esp)).updatedAt, old);
  assert.equal(Shared.newest(null, null), null);
});
test('cópia ilegível não é sobrescrita', () => {
  const b = memory({ 'cafe.pub.v1': 'lixo' });
  assert.equal(Shared.cache(b).read(), null);
  assert.equal(Shared.cache(b).write(doc(old, esp)), false);
  assert.equal(b.getItem('cafe.pub.v1'), 'lixo');
});
test('cópia nunca toca em cafe.v1', () => {
  const b = memory({ 'cafe.v1': 'antigo' });
  assert.equal(Shared.cache(b).write(doc(old, esp)), true);
  assert.equal(b.getItem('cafe.v1'), 'antigo');
});
test('cópia sem armazenamento', () => {
  assert.equal(Shared.cache(null).read(), null);
  assert.equal(Shared.cache(null).write(doc(old, esp)), false);
});
test('pendentes: novos e Especial alterado', () => {
  const mudado = { ...esp, dose: 20 };
  assert.deepEqual(Shared.pending([esp, a], [esp]), [a]);
  assert.deepEqual(Shared.pending([mudado], [esp]), [mudado]);
  assert.deepEqual(Shared.pending([esp], [mudado]), []);       // padrão intocado não é oferta
  assert.deepEqual(Shared.pending([mudado, a], [mudado, a]), []);
});
test('cafes.json do repositório é válido', () => Shared.parse(fs.readFileSync(path.join(__dirname, '../cafes.json'), 'utf8')));
