const test = require('node:test'), assert = require('node:assert/strict');
const C = require('../src/core.js'), B = require('../src/brew.js');
function setup() {
  let t = 1000; const log = [];
  const audio = { schedule: (q, e) => log.push(['s', q.length, e]), stop: () => log.push(['x']) };
  const brew = B.create({ steps: C.defaultCoffee().steps, now: () => t, audio });
  return { brew, log, go: ms => { t += ms; } };
}
test('ciclo do botão', () => {
  const { brew, go } = setup();
  assert.equal(brew.snapshot().mode, 'waiting');
  brew.press(); go(50000);
  assert.deepEqual([brew.snapshot().mode, brew.snapshot().sec, brew.snapshot().step], ['running', 50, 1]);
  brew.press(); go(5000);
  assert.deepEqual([brew.snapshot().mode, brew.snapshot().sec], ['stopped', 50]);
  brew.press();
  assert.deepEqual([brew.snapshot().mode, brew.snapshot().sec], ['waiting', 0]);
});
test('aviso visual só rodando', () => {
  const { brew, go } = setup();
  brew.press(); go(42100);
  assert.equal(brew.snapshot().cue.kind, 'short');
  brew.press();
  assert.equal(brew.snapshot().cue, null);
});
test('passa da meta e para em 999:59', () => {
  const { brew, go } = setup();
  brew.press(); go(200000);
  assert.deepEqual([brew.snapshot().mode, brew.snapshot().done], ['running', true]);
  go(C.MAX_MS);
  assert.deepEqual([brew.snapshot().mode, brew.snapshot().ms], ['stopped', C.MAX_MS]);
});
test('voltar ao app reagenda só o que falta', () => {
  const { brew, log, go } = setup();
  brew.press(); go(100000); log.length = 0; brew.resume();
  assert.deepEqual(log, [['x'], ['s', 7, 100000]]);
});
test('parar e sair silenciam; dois toques não duplicam', () => {
  const { brew, log } = setup();
  brew.press(); brew.press();
  assert.equal(brew.snapshot().mode, 'stopped');
  assert.equal(log.filter(l => l[0] === 's').length, 1);
  assert.deepEqual(log.at(-1), ['x']);
  brew.dispose();
  assert.equal(brew.snapshot().mode, 'waiting');
});
