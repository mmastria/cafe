const Device = (() => {
  function createAudio(Context, clock) {
    let context = null, playing = [], generation = 0;

    function stop() {
      generation++;
      playing.forEach((o) => { o.stop(); o.disconnect(); });
      playing = [];
    }

    function schedule(cues, elapsedMs) {
      stop();
      if (!Context) return;
      const mine = generation, asked = clock();
      if (!context) context = new Context();
      context.resume().then(() => {
        if (mine !== generation) return;
        const elapsed = elapsedMs + (clock() - asked);
        cues.forEach((cue) => {
          const wait = cue.at - elapsed;
          if (wait < -100 && !cue.immediate) return;
          const oscillator = context.createOscillator();
          const volume = context.createGain();
          oscillator.frequency.value = 880;
          volume.gain.value = 0.3;
          oscillator.connect(volume);
          volume.connect(context.destination);
          const from = context.currentTime + Math.max(0, wait) / 1000;
          oscillator.start(from);
          oscillator.stop(from + cue.sound / 1000);
          playing.push(oscillator);
        });
      }).catch(() => {});
    }

    const silent = () => context !== null && context.state !== 'running';

    return { schedule, stop, silent };
  }

  function createWake(nav) {
    let lock = null, wanted = false;
    return async function keepAwake(on) {
      wanted = on;
      if (!on) {
        const old = lock;
        lock = null;
        if (old) await old.release().catch(() => {});
        return true;
      }
      try {
        const granted = await nav.wakeLock.request('screen');
        if (!wanted) await granted.release();
        else lock = granted;
        return true;
      } catch (e) {
        return false;
      }
    };
  }

  const browser = typeof window !== 'undefined';
  return {
    createAudio,
    createWake,
    audio: browser ? createAudio(window.AudioContext || window.webkitAudioContext, () => performance.now()) : null,
    keepAwake: browser ? createWake(navigator) : null,
  };
})();
if (typeof module !== 'undefined') module.exports = Device;
