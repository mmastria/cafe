const test = require('node:test'), assert = require('node:assert/strict');
const C = require('../src/core.js'), S = require('../src/storage.js');
const mem = (v) => { const m = new Map(v === undefined ? [] : [[S.KEY, v]]);
  return { m, getItem: k => m.has(k) ? m.get(k) : null, setItem: (k, x) => m.set(k, x) }; };
const outro = { ...C.defaultCoffee(), id: 'a', name: 'Outro' };

test('primeira vez e persistência', () => {
  const b = mem(), s = S.create(b);
  assert.deepEqual(s.load().coffees, [C.defaultCoffee()]);
  assert.equal(s.save([C.defaultCoffee(), outro]), true);
  assert.equal(S.create(b).load().coffees[1].name, 'Outro');
});
test('ilegível não é sobrescrito', () => {
  for (const bad of ['{x', '{"version":2,"coffees":[]}', '{"version":1,"coffees":[{}]}', '{"version":1,"coffees":[]}', 'null']) {
    const b = mem(bad), s = S.create(b);
    assert.deepEqual(s.load(), { ok:false, error:'unreadable' }, bad);
    assert.equal(s.save([C.defaultCoffee()]), false);
    assert.equal(b.m.get(S.KEY), bad);
  }
});
test('indisponível ou cheio', () => {
  assert.deepEqual(S.create(null).load(), { ok:false, error:'unavailable' });
  const s = S.create({ getItem: () => null, setItem: () => { throw new Error('quota'); } });
  s.load();
  assert.equal(s.save([C.defaultCoffee()]), false);
});
test('especial não pode ser excluído, mas pode ser alterado', () => {
  const l = [C.defaultCoffee(), outro];
  assert.equal(S.remove(l, 'especial').length, 2);
  assert.equal(S.remove(l, 'a').length, 1);
  assert.equal(S.upsert(l, { ...l[0], name: 'Meu' })[0].name, 'Meu');
  assert.equal(S.upsert(l, { ...outro, id: 'b' }).at(-1).id, 'b');
});
test('salvar não apaga o que outra aba gravou depois', () => {
  const b = mem(), antiga = S.create(b), nova = S.create(b);
  antiga.load(); nova.load();
  nova.update(l => S.upsert(l, outro));
  const r = antiga.update(l => S.upsert(l, { ...outro, id: 'b', name: 'B' }));
  assert.deepEqual([r.ok, r.coffees.map(c => c.id)], [true, ['especial', 'a', 'b']]);
});
test('update não sobrescreve dado ilegível', () => {
  const b = mem('{x'), r = S.create(b).update(l => l);
  assert.deepEqual([r.ok, b.m.get(S.KEY)], [false, '{x']);
});
