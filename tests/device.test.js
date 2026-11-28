const test = require('node:test'), assert = require('node:assert/strict');
const D = require('../src/device.js');
const tick = () => new Promise((r) => setImmediate(r));

function fakeContext(log) {
  return class {
    constructor() { this.currentTime = 10; this.destination = {}; log.contexts = (log.contexts || 0) + 1; }
    resume() { return Promise.resolve(); }
    createGain() { return { gain: {}, connect() {} }; }
    createOscillator() {
      const o = { frequency: {}, connect() {}, disconnect() { o.dead = true; },
        start(t) { o.from = t; }, stop(t) { if (t === undefined) o.cut = true; else o.to = t; } };
      log.push(o); return o;
    }
  };
}
const cues = [{ at: 3000, sound: 120 }, { at: 5000, sound: 1000 }];

test('agenda os bipes a partir do tempo decorrido e reusa o contexto', async () => {
  const log = [], audio = D.createAudio(fakeContext(log), () => 0);
  audio.schedule(cues, 1000); await tick();
  assert.deepEqual(log.map((o) => [o.from, +o.to.toFixed(2)]), [[12, 12.12], [14, 15]]);
  audio.stop();
  assert.ok(log.every((o) => o.cut && o.dead));
  audio.schedule(cues, 0); await tick();
  assert.equal(log.contexts, 1);
});
test('parar antes de o áudio liberar não deixa som', async () => {
  const log = [], audio = D.createAudio(fakeContext(log), () => 0);
  audio.schedule(cues, 0); audio.stop(); await tick();
  assert.equal(log.length, 0);
});
test('sem áudio no aparelho não quebra', () => {
  const audio = D.createAudio(undefined, () => 0);
  audio.schedule(cues, 0); audio.stop();
});
test('tela acesa: pede, libera, e libera também o pedido atrasado', async () => {
  let released = 0, asked = 0;
  const nav = { wakeLock: { request: async () => { asked++; return { release: async () => { released++; } }; } } };
  const keep = D.createWake(nav);
  assert.equal(await keep(true), true);
  await keep(false);
  const pending = keep(true); keep(false); await pending;
  assert.deepEqual([asked, released], [2, 2]);
  assert.equal(await D.createWake({})(true), false);
  assert.equal(await D.createWake({ wakeLock: { request: async () => { throw new Error('x'); } } })(true), false);
});
test('percebe o áudio interrompido pelo sistema', async () => {
  let context;
  const Ctx = class extends fakeContext([]) { constructor() { super(); this.state = 'running'; context = this; } };
  const audio = D.createAudio(Ctx, () => 0);
  assert.equal(audio.silent(), false);
  audio.schedule(cues, 0); await tick();
  assert.equal(audio.silent(), false);
  context.state = 'interrupted';
  assert.equal(audio.silent(), true);
});
test('o bipe de início toca mesmo que o áudio demore a liberar', async () => {
  const log = []; let t = 0;
  const audio = D.createAudio(fakeContext(log), () => t);
  audio.schedule([{ at: 0, sound: 120, immediate: true }, { at: 100, sound: 120 }], 0);
  t = 400; await tick();
  assert.deepEqual(log.map((o) => o.from), [10]);
});
