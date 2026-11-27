// audio.js — all sound is synthesised with WebAudio: a propeller engine hum that follows
// the throttle, a chime for each ring, a soft thud for rough arrivals and a warning warble
// in a stall. No audio files, no network. Starts on the first user gesture, M mutes.

export function createAudio() {
  let ctx = null;
  let engineOsc = null;
  let engineGain = null;
  let muted = false;

  function ensureStarted() {
    if (ctx) {
      if (ctx.state === 'suspended') ctx.resume();
      return;
    }
    const AudioCtor = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtor) return;
    ctx = new AudioCtor();
    engineOsc = ctx.createOscillator();
    engineOsc.type = 'sawtooth';
    engineOsc.frequency.value = 55;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 420;
    engineGain = ctx.createGain();
    engineGain.gain.value = 0;
    engineOsc.connect(filter);
    filter.connect(engineGain);
    engineGain.connect(ctx.destination);
    engineOsc.start();
  }

  function setEngine(throttle, speed) {
    if (!ctx || !engineOsc) return;
    const target = muted ? 0 : 0.015 + throttle * 0.05;
    engineGain.gain.setTargetAtTime(target, ctx.currentTime, 0.12);
    engineOsc.frequency.setTargetAtTime(50 + throttle * 85 + speed * 0.25, ctx.currentTime, 0.12);
  }

  function blip(freq, dur, type, gainPeak) {
    if (!ctx || muted) return;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(gainPeak, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + dur);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + dur);
  }

  return {
    ensureStarted,
    setEngine,
    ringChime() { blip(880, 0.28, 'sine', 0.16); setTimeout(() => blip(1318, 0.3, 'sine', 0.12), 70); },
    dropThunk() { blip(140, 0.22, 'triangle', 0.2); },
    roughThud() { blip(90, 0.3, 'triangle', 0.24); },
    crashNoise() { blip(60, 0.7, 'sawtooth', 0.3); },
    fanfare() { [523, 659, 784, 1046].forEach((f, i) => setTimeout(() => blip(f, 0.35, 'sine', 0.14), i * 110)); },
    toggleMute() { muted = !muted; if (muted && engineGain) engineGain.gain.value = 0; return muted; },
    isMuted() { return muted; },
  };
}
