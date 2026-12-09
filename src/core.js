const Core = (() => {
  const GRINDERS = ['Timemore C3', 'Bravitto'];
  const MAX_MS = 59999000;

  const formatTime = (sec) => Math.floor(sec / 60) + ':' + String(sec % 60).padStart(2, '0');

  function parseNumber(text) {
    const s = String(text ?? '').trim().replace(',', '.');
    return /^\d+(\.\d+)?$/.test(s) ? Number(s) : null;
  }

  function derive(steps) {
    let time = 0, water = 0;
    const rows = steps.map((step) => {
      const w = parseNumber(step.water) || 0, dur = parseNumber(step.dur) || 0;
      const start = time;
      time += dur;
      water = Math.round((water + w) * 100) / 100;
      return { water: w, dur, start, end: time, total: water };
    });
    return { rows, water, time };
  }

  const positive = (v) => parseNumber(v) > 0;
  const whole = (v) => Number.isInteger(parseNumber(v));
  const blank = (v) => String(v ?? '').trim() === '';
  const tenth = (v) => /^\d+([.,]\d)?$/.test(String(v ?? '').trim());

  function validate(draft) {
    const bad = [];
    if (!String(draft.name ?? '').trim()) bad.push('name');
    if (!GRINDERS.includes(draft.grinder)) bad.push('grinder');
    if (!blank(draft.turns) && !whole(draft.turns)) bad.push('turns');
    // Index e cliques: cada um pode ficar vazio se o outro estiver preenchido.
    if (blank(draft.index) && blank(draft.clicks)) bad.push('index', 'clicks');
    else {
      if (!blank(draft.index) && !tenth(draft.index)) bad.push('index');
      if (!blank(draft.clicks) && !whole(draft.clicks)) bad.push('clicks');
    }
    if (!positive(draft.dose)) bad.push('dose');
    if (!Array.isArray(draft.steps) || draft.steps.length === 0) return [...bad, 'steps'];
    draft.steps.forEach((step, i) => {
      if (!positive(step?.water)) bad.push(`steps.${i}.water`);
      if (!whole(step?.dur) || !positive(step.dur)) bad.push(`steps.${i}.dur`);
    });
    return bad;
  }

  const normalize = (draft) => ({
    id: draft.id,
    name: String(draft.name).trim(),
    grinder: draft.grinder,
    turns: blank(draft.turns) ? null : parseNumber(draft.turns),
    index: blank(draft.index) ? null : parseNumber(draft.index),
    clicks: blank(draft.clicks) ? null : parseNumber(draft.clicks),
    dose: parseNumber(draft.dose),
    steps: draft.steps.map((s) => ({ water: parseNumber(s.water), dur: parseNumber(s.dur) })),
  });

  const defaultCoffee = () => ({
    id: 'especial', name: 'Café Especial', grinder: 'Timemore C3', turns: 1, index: 20, clicks: null, dose: 18,
    steps: [1, 2, 3, 4].map(() => ({ water: 60, dur: 45 })),
  });

  const ALARM_SPAN = 2 * 60 * 1000;
  function alarmTimes() {
    const times = [30000, 60000];
    for (let t = 65000; t <= ALARM_SPAN; t += 5000) times.push(t);
    return times;
  }

  function cues(steps) {
    const list = [];
    const add = (at, sound, pulse, kind, alarm) => list.push(alarm ? { at, sound, pulse, kind, alarm } : { at, sound, pulse, kind });
    derive(steps).rows.forEach((row, i) => {
      const end = row.end * 1000;
      const last = i === steps.length - 1;
      // Na última etapa não há o aviso curto duplo (nem bipe, nem pulso).
      if (row.dur > 3 && !last) {
        add(end - 3000, 120, 130, 'short');
        add(end - 2750, 120, 130, 'short');
      }
      add(end, 1000, 1000, 'long');
      if (last) {
        add(end + 1400, 1000, 1000, 'long');
        // Alarme de urgência: +30 s, +60 s e depois a cada 5 s (por ALARM_SPAN), até Encerrar.
        alarmTimes().forEach((t) => add(end + t, 1000, 1000, 'long', true));
      }
    });
    return list.sort((a, b) => a.at - b.at);
  }

  function stateAt(steps, ms) {
    const { rows, time } = derive(steps);
    const sec = Math.floor(ms / 1000);
    const done = sec >= time;
    const step = done ? rows.length - 1 : rows.findIndex((r) => sec < r.end);
    const row = rows[step];
    return {
      sec, done, step,
      remaining: done ? 0 : row.end - sec,
      progress: done ? 1 : (sec - row.start) / row.dur,
    };
  }

  return { GRINDERS, MAX_MS, formatTime, parseNumber, derive, validate, normalize, defaultCoffee, cues, stateAt };
})();
if (typeof module !== 'undefined') module.exports = Core;
