// Sinal da balança: acha o tom no espectro, junta quadros em bipes, aprende e compara.
const Signal = (() => {
  const KEY = 'cafe.sinal.v1';
  const LOW = 500, HIGH = 8000; // Hz
  // O piso só descarta silêncio digital; quem separa o bipe do ruído é o destaque sobre a faixa.
  const FLOOR = -95, STANDOUT = 20; // dB
  const STEP = 10, GAP = 30, SHORTEST = 30, LONGEST = 1500; // ms
  const ENOUGH = 3;

  const median = (values) => {
    const s = [...values].sort((a, b) => a - b), mid = s.length >> 1;
    return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
  };
  const sameTone = (a, b) => Math.abs(a - b) <= a * 0.03;
  const matches = (signal, beep) => sameTone(signal.freq, beep.freq)
    && Math.abs(beep.duracao - signal.duracao) <= Math.max(40, signal.duracao * 0.5);

  // Frequência que se destaca na faixa; barulho largo ou fraco devolve null.
  function peak(db, binHz) {
    const from = Math.ceil(LOW / binHz), to = Math.min(db.length - 2, Math.floor(HIGH / binHz));
    let top = from;
    for (let i = from + 1; i <= to; i++) if (db[i] > db[top]) top = i;
    if (!(db[top] >= FLOOR) || db[top] - median(db.slice(from, to + 1)) < STANDOUT) return null;
    const left = db[top - 1], right = db[top + 1], curve = left - 2 * db[top] + right;
    const shift = curve < 0 && Number.isFinite(curve) ? (left - right) / (2 * curve) : 0;
    return (top + shift) * binHz;
  }

  function tracker() {
    let tones = [], first = 0, last = 0;
    function finish() {
      const duracao = last - first + STEP;
      const beep = tones.length && duracao >= SHORTEST && duracao <= LONGEST ? { freq: median(tones), duracao } : null;
      tones = [];
      return beep;
    }
    return {
      push(freq, ms) {
        let done = null;
        if (tones.length && (freq === null ? ms - last > GAP : !sameTone(tones[0], freq))) done = finish();
        if (freq !== null) {
          if (!tones.length) first = ms;
          tones.push(freq);
          last = ms;
        }
        return done;
      },
    };
  }

  // Maior grupo de bipes parecidos entre si.
  function learn(beeps) {
    const best = beeps.map((one) => beeps.filter((other) => matches(one, other)))
      .reduce((a, b) => (b.length > a.length ? b : a), []);
    if (best.length < ENOUGH) return null;
    return { freq: median(best.map((b) => b.freq)), duracao: median(best.map((b) => b.duracao)) };
  }

  function parse(text) {
    const data = JSON.parse(text);
    const positive = (v) => Number.isFinite(v) && v > 0;
    if (data?.version !== 1 || !positive(data.freq) || !positive(data.duracao)
      || typeof data.gravadoEm !== 'string' || Number.isNaN(Date.parse(data.gravadoEm))) {
      throw new Error('formato desconhecido');
    }
    return { freq: data.freq, duracao: data.duracao, gravadoEm: data.gravadoEm };
  }

  const serialize = ({ freq, duracao, gravadoEm }) => JSON.stringify({ version: 1, freq, duracao, gravadoEm }, null, 2) + '\n';

  function newest(a, b) {
    if (!a || !b) return a || b || null;
    return Date.parse(b.gravadoEm) > Date.parse(a.gravadoEm) ? b : a;
  }

  // Cópia no aparelho, para abrir sem internet.
  function read(backend) {
    try { return parse(backend.getItem(KEY)); } catch (e) { return null; }
  }
  function write(backend, signal) {
    try { backend.setItem(KEY, serialize(signal)); return true; } catch (e) { return false; }
  }

  // Abre o microfone (na hora, ainda dentro do toque) e entrega cada bipe.
  function listen(mic, onBeep) {
    let handle = null, closed = false;
    const track = tracker();
    const frame = (db, binHz, ms) => {
      if (closed) return;
      const beep = track.push(peak(db, binHz), ms);
      if (beep) onBeep(beep);
    };
    const ready = (async () => mic.open(frame))().then((opened) => {
      if (closed) opened.close(); // fecharam enquanto o microfone abria
      else handle = opened;
      return true;
    }, () => false);
    return {
      ready,
      close() {
        closed = true;
        if (handle) handle.close();
        handle = null;
      },
    };
  }

  return { KEY, peak, tracker, learn, matches, parse, serialize, newest, read, write, listen };
})();
if (typeof module !== 'undefined') module.exports = Signal;
