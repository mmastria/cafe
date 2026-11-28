const test = require('node:test'), assert = require('node:assert/strict');
const C = require('../src/core.js');

test('formatTime não usa horas', () => {
  assert.equal(C.formatTime(0), '0:00');
  assert.equal(C.formatTime(3600), '60:00');
  assert.equal(C.formatTime(59999), '999:59');
});
test('Café Especial', () => {
  const c = C.defaultCoffee(), d = C.derive(c.steps);
  assert.deepEqual([c.id, c.name, c.grinder, c.turns, c.index, c.dose],
    ['especial', 'Café Especial', 'Timemore C3', 1, 20, 18]);
  assert.deepEqual(d.rows.map(r => [r.start, r.total]), [[0,60],[45,120],[90,180],[135,240]]);
  assert.deepEqual([d.water, d.time], [240, 180]);
  assert.deepEqual(C.validate(c), []);
});
test('rascunho vazio aponta tudo', () => {
  assert.deepEqual(C.validate({ name:'  ', grinder:'', turns:'', index:'', dose:'', steps:[] }),
    ['name','grinder','turns','index','dose','steps']);
});
test('linha incompleta, zero e fração', () => {
  const base = { ...C.defaultCoffee(), turns: '0', index: '0' };
  assert.deepEqual(C.validate(base), []);
  assert.deepEqual(C.validate({ ...base, turns: '1,5' }), ['turns']);
  assert.deepEqual(C.validate({ ...base, dose: '0' }), ['dose']);
  assert.deepEqual(C.validate({ ...base, steps: [{water:'60',dur:'45'},{water:'0',dur:'4.5'}] }),
    ['steps.1.water','steps.1.dur']);
});
test('decimal com vírgula', () => {
  assert.equal(C.parseNumber('18,5'), 18.5);
  assert.equal(C.parseNumber(''), null);
  assert.equal(C.parseNumber('1e3'), null);
  assert.equal(C.normalize({ ...C.defaultCoffee(), dose: '18,5' }).dose, 18.5);
});
test('avisos', () => {
  const q = C.cues(C.defaultCoffee().steps);
  assert.deepEqual(q.slice(0,3).map(c => [c.at, c.sound, c.kind]),
    [[42000,120,'short'],[42250,120,'short'],[45000,1000,'long']]);
  assert.deepEqual(q.slice(-2).map(c => [c.at, c.kind]), [[180000,'long'],[181400,'long']]);
  assert.equal(q.length, 13);
  assert.deepEqual(C.cues([{water:10,dur:3}]).map(c => c.at), [3000, 4400]);
});
test('estado no tempo', () => {
  const s = C.defaultCoffee().steps;
  assert.deepEqual(C.stateAt(s, 45000), { sec:45, done:false, step:1, remaining:45, progress:0 });
  assert.deepEqual(C.stateAt(s, 200000), { sec:200, done:true, step:3, remaining:0, progress:1 });
});
test('os dois pulsos curtos têm intervalo visível', () => {
  const [a, b] = C.cues(C.defaultCoffee().steps);
  assert.ok(b.at - (a.at + a.pulse) >= 100);
});
