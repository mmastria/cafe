const test = require('node:test'), assert = require('node:assert/strict');
const S = require('../src/signal.js');
const BIN = 23.4375;

// Espectro em dB: fundo -100 e um pico no tom pedido.
function spectrum(hz, db) {
  const data = new Float32Array(1024).fill(-100);
  const bin = Math.round(hz / BIN);
  data[bin] = db;
  data[bin - 1] = data[bin + 1] = Math.max(-100, db - 6);
  return data;
}
// Alimenta o rastreador a cada 10 ms com trechos [frequência, duração].
function run(tracker, parts) {
  const beeps = [];
  let ms = 0;
  for (const [freq, duration] of parts) {
    for (let t = 0; t < duration; t += 10, ms += 10) {
      const beep = tracker.push(freq, ms);
      if (beep) beeps.push(beep);
    }
  }
  return beeps;
}

test('pico: acha o tom e ignora o fraco, o fora da faixa e o barulho largo', () => {
  assert.ok(Math.abs(S.peak(spectrum(2700, -30), BIN) - 2700) < 24);
  // Sem ganho automático, um bipe real de balança chega bem baixo ao microfone.
  assert.ok(Math.abs(S.peak(spectrum(2700, -75), BIN) - 2700) < 24);
  assert.equal(S.peak(spectrum(2700, -97), BIN), null);
  assert.equal(S.peak(spectrum(200, -20), BIN), null);
  assert.equal(S.peak(new Float32Array(1024).fill(-40), BIN), null);
});
test('rastreador: um bipe curto vira um bipe; tom contínuo e estalo não', () => {
  const [beep, ...rest] = run(S.tracker(), [[2700, 100], [null, 100]]);
  assert.equal(rest.length, 0);
  assert.ok(Math.abs(beep.duracao - 100) <= 10 && beep.freq === 2700);
  assert.equal(run(S.tracker(), [[2700, 3000], [null, 100]]).length, 0);
  assert.equal(run(S.tracker(), [[2700, 10], [null, 100]]).length, 0);
});
test('aprende com 3 bipes parecidos e não com 2 nem com sons diferentes', () => {
  const b = (freq, duracao) => ({ freq, duracao });
  assert.deepEqual(S.learn([b(2700, 100), b(2710, 110), b(900, 400), b(2690, 90)]), b(2700, 100));
  assert.equal(S.learn([b(2700, 100), b(2700, 100)]), null);
  assert.equal(S.learn([b(900, 100), b(1800, 100), b(2700, 100)]), null);
});
test('compara tom e duração', () => {
  const s = { freq: 2700, duracao: 100 };
  assert.equal(S.matches(s, { freq: 2750, duracao: 130 }), true);
  assert.equal(S.matches(s, { freq: 2900, duracao: 100 }), false);
  assert.equal(S.matches(s, { freq: 2700, duracao: 400 }), false);
});
test('guarda e lê; ilegível conta como sem sinal; recusa de gravação devolve false', () => {
  const data = new Map(), backend = { getItem: (k) => data.get(k) ?? null, setItem: (k, v) => data.set(k, v) };
  const sinal = { freq: 2700, duracao: 100, gravadoEm: '2026-11-30T12:00:00.000Z' };
  assert.equal(S.read(backend), null);
  assert.equal(S.write(backend, sinal), true);
  assert.deepEqual(S.read(backend), sinal);
  assert.deepEqual(S.parse(S.serialize(sinal)), sinal);
  const novo = { ...sinal, gravadoEm: '2026-12-01T00:00:00.000Z' };
  assert.deepEqual([S.newest(sinal, novo), S.newest(novo, sinal), S.newest(null, sinal), S.newest(null, null)], [novo, novo, sinal, null]);
  for (const bad of ['x', '{}', '{"version":1,"freq":"2700","duracao":100,"gravadoEm":"2026-11-30"}', 'null']) {
    data.set(S.KEY, bad);
    assert.equal(S.read(backend), null);
  }
  assert.equal(S.read(null), null);
  assert.equal(S.write({ setItem() { throw new Error('cheio'); } }, sinal), false);
});
test('escuta: entrega o bipe; fechar antes de abrir fecha o fluxo; microfone negado', async () => {
  let frame, closed = 0;
  const mic = { open: async (fn) => { frame = fn; return { close() { closed++; } }; } };
  const got = [];
  const on = S.listen(mic, (b) => got.push(b));
  assert.equal(await on.ready, true);
  for (let ms = 0; ms < 200; ms += 10) frame(ms < 100 ? spectrum(2700, -30) : spectrum(2700, -100), BIN, ms);
  assert.equal(got.length, 1);
  on.close();
  const early = S.listen(mic, (b) => got.push(b));
  early.close();
  await early.ready;
  assert.equal(closed, 2);
  assert.equal(await S.listen({ open: async () => { throw new Error('negado'); } }, () => {}).ready, false);
});
