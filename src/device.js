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
          // Alarme: onda quadrada, mais aguda e mais forte, para chamar atenção.
          oscillator.type = cue.alarm ? 'square' : 'sine';
          oscillator.frequency.value = cue.alarm ? 1400 : 880;
          volume.gain.value = cue.alarm ? 0.4 : 0.3;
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

    // O iOS só libera o som a partir de um toque: um som mudo prepara os bipes que virão sem toque.
    function unlock() {
      if (!Context) return;
      if (!context) context = new Context();
      context.resume().catch(() => {});
      const oscillator = context.createOscillator();
      const volume = context.createGain();
      volume.gain.value = 0;
      oscillator.connect(volume);
      volume.connect(context.destination);
      oscillator.start(context.currentTime);
      oscillator.stop(context.currentTime + 0.01);
    }

    return { schedule, stop, silent, unlock };
  }

  const defaultTimers = { set: (fn, ms) => setInterval(fn, ms), clear: (id) => clearInterval(id), now: () => performance.now() };

  // Microfone aberto só enquanto alguém escuta: entrega o espectro a cada 10 ms. Nada é gravado.
  function createMic(nav, Context, timers = defaultTimers) {
    async function open(onFrame) {
      if (!Context || !nav.mediaDevices) throw new Error('sem microfone');
      const context = new Context(); // antes do primeiro await: ainda dentro do toque
      context.resume().catch(() => {});
      // Safari do iPhone: sair do modo de gravação ao fechar, para os bipes voltarem ao alto-falante.
      const session = (type) => { if (nav.audioSession) nav.audioSession.type = type; };
      session('play-and-record');
      let stream;
      try {
        // Os filtros de voz do aparelho podem apagar um bipe.
        stream = await nav.mediaDevices.getUserMedia({
          audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false },
        });
      } catch (e) {
        context.close().catch(() => {});
        session('auto');
        throw e;
      }
      const analyser = context.createAnalyser();
      analyser.fftSize = 2048;
      analyser.smoothingTimeConstant = 0;
      context.createMediaStreamSource(stream).connect(analyser);
      const data = new Float32Array(analyser.frequencyBinCount);
      const binHz = context.sampleRate / analyser.fftSize;
      const timer = timers.set(() => {
        analyser.getFloatFrequencyData(data);
        onFrame(data, binHz, timers.now());
      }, 10);
      let closed = false;
      return {
        close() {
          if (closed) return;
          closed = true;
          timers.clear(timer);
          stream.getTracks().forEach((track) => track.stop());
          context.close().catch(() => {});
          session('auto');
        },
      };
    }
    return { open };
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
  const AudioContext = browser ? window.AudioContext || window.webkitAudioContext : null;
  return {
    createAudio,
    createWake,
    createMic,
    mic: browser ? createMic(navigator, AudioContext) : null,
    audio: browser ? createAudio(AudioContext, () => performance.now()) : null,
    keepAwake: browser ? createWake(navigator) : null,
  };
})();
if (typeof module !== 'undefined') module.exports = Device;
