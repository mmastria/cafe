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
  assert.deepEqual(C.validate({ name:'  ', grinder:'', turns:'', index:'', clicks:'', dose:'', steps:[] }),
    ['name','grinder','index','clicks','dose','steps']);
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
  const normal = q.filter(c => !c.alarm);
  assert.deepEqual(normal.slice(-2).map(c => [c.at, c.kind]), [[180000,'long'],[181400,'long']]);
  assert.equal(normal.length, 11);
  assert.deepEqual(C.cues([{water:10,dur:3}]).filter(c => !c.alarm).map(c => c.at), [3000, 4400]);
});
test('última etapa não tem aviso curto duplo (nem bipe, nem pulso)', () => {
  const q = C.cues(C.defaultCoffee().steps);
  assert.equal(q.filter(c => c.kind === 'short' && c.at > 135000).length, 0);
  assert.equal(q.filter(c => c.kind === 'short').length, 6);
});
test('alarme depois do fim: +30 s, +60 s e a cada 5 s', () => {
  const q = C.cues(C.defaultCoffee().steps).filter(c => c.alarm);
  assert.deepEqual(q.slice(0,4).map(c => c.at), [210000, 240000, 245000, 250000]);
  assert.ok(q.every(c => c.sound === 1000 && c.kind === 'long'));
  assert.equal(q.at(-1).at, 180000 + 120000);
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
test('index aceita 1 casa decimal, com vírgula ou ponto', () => {
  const base = { ...C.defaultCoffee(), turns: '1', index: '20', clicks: '1' };
  for (const ok of ['20', '20,5', '20.5']) assert.deepEqual(C.validate({ ...base, index: ok }), []);
  for (const bad of ['20,55', '-1', 'a']) assert.deepEqual(C.validate({ ...base, index: bad }), ['index']);
});
test('voltas livre; index e cliques: ao menos um', () => {
  const base = { ...C.defaultCoffee(), turns: '', index: '', clicks: '' };
  assert.deepEqual(C.validate(base), ['index', 'clicks']);
  assert.deepEqual(C.validate({ ...base, index: '20,5' }), []);
  assert.deepEqual(C.validate({ ...base, clicks: '12' }), []);
  assert.deepEqual(C.validate({ ...base, clicks: '1,5' }), ['clicks']);
  const n = C.normalize({ ...base, name: 'x', grinder: 'Bravitto', dose: '18', clicks: '12', steps: [{ water: '60', dur: '45' }] });
  assert.deepEqual([n.turns, n.index, n.clicks], [null, null, 12]);
});
