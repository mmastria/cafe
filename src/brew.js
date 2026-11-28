const Brew = (() => {
  const core = typeof module !== 'undefined' ? require('./core.js') : Core;

  // Bipe curto do toque em Iniciar: só som, sem pulso na tela.
  const START = { at: 0, sound: 120, immediate: true };

  function create({ steps, now, audio }) {
    const cues = core.cues(steps);
    let mode = 'waiting', start = 0, frozen = 0;

    const elapsed = () => (mode === 'running' ? Math.min(now() - start, core.MAX_MS) : frozen);

    function halt(ms) {
      frozen = ms;
      mode = 'stopped';
      audio.stop();
    }

    function dispose() {
      mode = 'waiting';
      frozen = 0;
      audio.stop();
    }

    return {
      press() {
        if (mode === 'waiting') {
          mode = 'running';
          start = now();
          audio.schedule([START, ...cues], 0);
        } else if (mode === 'running') {
          halt(elapsed());
        } else {
          dispose();
        }
      },
      snapshot() {
        if (mode === 'running' && elapsed() >= core.MAX_MS) halt(core.MAX_MS);
        const ms = elapsed();
        const cue = mode === 'running' ? cues.find((c) => ms >= c.at && ms < c.at + c.pulse) || null : null;
        return { mode, ms, cue, ...core.stateAt(steps, ms) };
      },
      resume() {
        if (mode !== 'running') return;
        const ms = elapsed();
        audio.stop();
        audio.schedule(cues.filter((c) => c.at >= ms), ms);
      },
      dispose,
    };
  }

  return { create };
})();
if (typeof module !== 'undefined') module.exports = Brew;
