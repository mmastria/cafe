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
test('alarme usa tom de urgência, bipe normal não', async () => {
  const log = [], audio = D.createAudio(fakeContext(log), () => 0);
  audio.schedule([{ at: 0, sound: 120 }, { at: 1000, sound: 1000, alarm: true }], 0); await tick();
  assert.deepEqual(log.map((o) => [o.type, o.frequency.value]), [['sine', 880], ['square', 1400]]);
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

// Microfone falso: registra o que foi pedido, parado e fechado.
function fakeMic({ deny = false } = {}) {
  const seen = { stopped: 0, closed: 0, cleared: 0, contexts: 0, asked: null, tick: null };
  const track = { stop: () => { seen.stopped++; } };
  const nav = { mediaDevices: { getUserMedia: async (options) => {
    seen.asked = options;
    if (deny) throw new Error('negado');
    return { getTracks: () => [track] };
  } } };
  const Ctx = class {
    constructor() { seen.contexts++; this.sampleRate = 48000; }
    resume() { return Promise.resolve(); }
    createAnalyser() {
      return seen.analyser = { frequencyBinCount: 1024, getFloatFrequencyData(a) { a.fill(-50); } };
    }
    createMediaStreamSource() { return { connect() {} }; }
    close() { seen.closed++; return Promise.resolve(); }
  };
  const timers = { set: (fn, ms) => { seen.tick = fn; seen.every = ms; return 7; }, clear: (id) => { if (id === 7) seen.cleared++; }, now: () => 5 };
  return { seen, nav, Ctx, timers };
}

test('microfone: pede sem filtros, entrega quadros e fecha tudo', async () => {
  const { seen, nav, Ctx, timers } = fakeMic();
  const frames = [];
  const opening = D.createMic(nav, Ctx, timers).open((db, binHz, ms) => frames.push([db.length, db[0], binHz, ms]));
  assert.equal(seen.contexts, 1, 'contexto criado ainda dentro do toque');
  const handle = await opening;
  assert.deepEqual(seen.asked, { audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } });
  assert.deepEqual([seen.analyser.fftSize, seen.analyser.smoothingTimeConstant, seen.every], [2048, 0, 10]);
  seen.tick();
  assert.deepEqual(frames, [[1024, -50, 48000 / 2048, 5]]);
  handle.close(); handle.close();
  assert.deepEqual([seen.stopped, seen.cleared, seen.closed], [1, 1, 1]);
});
test('microfone negado ou sem suporte rejeita e não deixa contexto aberto', async () => {
  const { seen, nav, Ctx, timers } = fakeMic({ deny: true });
  await assert.rejects(D.createMic(nav, Ctx, timers).open(() => {}));
  assert.deepEqual([seen.contexts, seen.closed], [1, 1]);
  await assert.rejects(D.createMic({}, Ctx, timers).open(() => {}));
  await assert.rejects(D.createMic(nav, undefined, timers).open(() => {}));
  assert.equal(seen.contexts, seen.closed);
});
test('liberar o áudio no toque cria o contexto que os bipes reusam', async () => {
  const log = [], audio = D.createAudio(fakeContext(log), () => 0);
  audio.unlock();
  assert.equal(log.contexts, 1);
  audio.schedule(cues, 0); await tick();
  assert.equal(log.contexts, 1);
  D.createAudio(undefined, () => 0).unlock();
});

test('microfone no iPhone: usa o modo de gravação só enquanto está aberto', async () => {
  const { nav, Ctx, timers } = fakeMic();
  nav.audioSession = { type: 'auto' };
  const during = [], ask = nav.mediaDevices.getUserMedia;
  nav.mediaDevices.getUserMedia = (o) => { during.push(nav.audioSession.type); return ask(o); };
  const handle = await D.createMic(nav, Ctx, timers).open(() => {});
  assert.deepEqual([during[0], nav.audioSession.type], ['play-and-record', 'play-and-record']);
  handle.close();
  assert.equal(nav.audioSession.type, 'auto');
  const denied = fakeMic({ deny: true });
  denied.nav.audioSession = { type: 'auto' };
  await assert.rejects(D.createMic(denied.nav, denied.Ctx, denied.timers).open(() => {}));
  assert.equal(denied.nav.audioSession.type, 'auto');
});
