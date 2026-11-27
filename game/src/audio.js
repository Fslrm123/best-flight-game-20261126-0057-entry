// All sound is synthesised with WebAudio — no audio files. A low engine hum tracks
// the throttle, a bright chime marks each ring or gate, a thud marks a hard arrival,
// and a short fanfare closes a contract. Starts on first user gesture; M mutes.

export function createAudio() {
  let ctx = null;
  let engineOsc = null;
  let engineGain = null;
  let muted = false;

  function ensure() {
    if (ctx) return true;
    try {
      ctx = new (window.AudioContext || window.webkitAudioContext)();
      engineOsc = ctx.createOscillator();
      engineOsc.type = 'sawtooth';
      engineOsc.frequency.value = 55;
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 420;
      engineGain = ctx.createGain();
      engineGain.gain.value = 0;
      engineOsc.connect(filter).connect(engineGain).connect(ctx.destination);
      engineOsc.start();
      return true;
    } catch {
      return false;
    }
  }

  function tone(freq, dur, type, gain, when) {
    if (!ensure() || muted) return;
    const t = ctx.currentTime + (when || 0);
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type || 'sine';
    osc.frequency.setValueAtTime(freq, t);
    g.gain.setValueAtTime(gain || 0.12, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    osc.connect(g).connect(ctx.destination);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }

  return {
    unlock() { ensure(); if (ctx && ctx.state === 'suspended') ctx.resume(); },
    setEngine(throttle, airborne, boosting) {
      if (!ctx || !engineGain) return;
      const target = muted || !airborne ? 0 : 0.03 + throttle * 0.05 + (boosting ? 0.03 : 0);
      engineGain.gain.setTargetAtTime(target, ctx.currentTime, 0.15);
      engineOsc.frequency.setTargetAtTime(48 + throttle * 70 + (boosting ? 42 : 0), ctx.currentTime, 0.2);
    },
    chime() { tone(880, 0.25, 'sine', 0.14); tone(1318, 0.3, 'sine', 0.1, 0.07); },
    drop() { tone(320, 0.4, 'triangle', 0.14); tone(180, 0.5, 'triangle', 0.1, 0.1); },
    thud() { tone(70, 0.35, 'sine', 0.25); },
    fanfare() { [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.4, 'triangle', 0.13, i * 0.12)); },
    toggleMute() { muted = !muted; return muted; },
  };
}
