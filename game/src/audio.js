// audio.js — procedural WebAudio: radial engine, wind, ring chime, warnings.
// No audio files; everything is synthesised so the game plays offline.

export function createAudio() {
  let ctx = null, engine = null, engineGain = null, windGain = null, muted = false;
  function ensure() {
    if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    ctx = new AC();
    engine = ctx.createOscillator(); engine.type = 'sawtooth';
    const sub = ctx.createOscillator(); sub.type = 'triangle';
    const filter = ctx.createBiquadFilter(); filter.type = 'lowpass'; filter.frequency.value = 420;
    engineGain = ctx.createGain(); engineGain.gain.value = 0;
    engine.connect(filter); sub.connect(filter); filter.connect(engineGain);
    engineGain.connect(ctx.destination);
    engine.start(); sub.start(); engine._sub = sub;
    const len = ctx.sampleRate * 2;
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    const noise = ctx.createBufferSource(); noise.buffer = buffer; noise.loop = true;
    const band = ctx.createBiquadFilter(); band.type = 'bandpass'; band.frequency.value = 900;
    windGain = ctx.createGain(); windGain.gain.value = 0;
    noise.connect(band); band.connect(windGain); windGain.connect(ctx.destination);
    noise.start();
  }
  function tone(freq, dur, gain, type = 'sine', when = 0) {
    if (!ctx || muted) return;
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type; o.frequency.value = freq;
    const t = ctx.currentTime + when;
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(ctx.destination); o.start(t); o.stop(t + dur);
  }
  return {
    unlock: ensure,
    toggleMute() { muted = !muted; if (engineGain) engineGain.gain.value = 0; return muted; },
    update(sortie) {
      if (!ctx || muted) return;
      const rpm = 38 + sortie.throttle * 74 + sortie.speed * 0.12;
      engine.frequency.setTargetAtTime(rpm, ctx.currentTime, 0.08);
      engine._sub.frequency.setTargetAtTime(rpm / 2, ctx.currentTime, 0.08);
      engineGain.gain.setTargetAtTime(sortie.phase === 'flying' ? 0.028 + sortie.throttle * 0.05 : 0, ctx.currentTime, 0.1);
      windGain.gain.setTargetAtTime(Math.min(0.05, sortie.speed * 0.00045), ctx.currentTime, 0.15);
    },
    ring() { tone(880, 0.35, 0.12); tone(1318, 0.5, 0.1, 'sine', 0.09); },
    thud() { tone(64, 0.4, 0.22, 'triangle'); },
    fanfare() { [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.55, 0.11, 'triangle', i * 0.13)); },
  };
}
