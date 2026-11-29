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

const b = { ...Core.defaultCoffee(), id: 'b', name: 'B' };
test('editar: só aplica se o café ainda é o que foi aberto', () => {
  const novoA = { ...a, dose: 21 };
  assert.deepEqual(Shared.edit([esp, a], a, novoA), [esp, novoA]);
  assert.equal(Shared.edit([esp, { ...a, dose: 30 }], a, novoA), null);  // mudou em outro aparelho
  assert.equal(Shared.edit([esp], a, novoA), null);                        // excluído em outro aparelho
  assert.deepEqual(Shared.edit([esp], null, b), [esp, b]);                 // novo
  assert.deepEqual(Shared.edit([esp, a], { ...a, dose: '18,0' }, novoA), [esp, novoA]); // compara normalizado
});
test('excluir: só se o café ainda é o que foi aberto', () => {
  assert.deepEqual(Shared.drop([esp, a, b], a), [esp, b]);
  assert.equal(Shared.drop([esp, { ...a, name: 'Outro' }], a), null);
  assert.equal(Shared.drop([esp], a), null);
  assert.deepEqual(Shared.drop([esp, a], esp), [esp, a]);                  // o Especial não sai
});
test('publicar pendentes: recalcula e não sobrescreve o que chegou depois', () => {
  const mudado = { ...esp, dose: 20 };
  // b mostrado como pendente, mas publicado por outro aparelho antes do toque: fica o publicado
  const bRemoto = { ...b, name: 'B remoto' };
  assert.deepEqual(Shared.publish([esp, bRemoto], [esp, a, b], [a, b], [esp]), [esp, bRemoto, a]);
  // só o que foi mostrado é publicado
  assert.deepEqual(Shared.publish([esp], [esp, a, b], [a], [esp]), [esp, a]);
  // Especial: substitui só se o publicado é o mesmo que foi mostrado
  assert.deepEqual(Shared.publish([esp], [mudado], [mudado], [esp]), [mudado]);
  assert.equal(Shared.publish([{ ...esp, dose: 25 }], [mudado], [mudado], [esp]), null);
  // nada a publicar: lista igual
  assert.deepEqual(Shared.publish([esp, a], [esp, a], [a], [esp]), [esp, a]);
});
