(() => {
// Tiny synthesized sound: no audio files, everything is WebAudio oscillators.

let ctx = null;
let muted = false;

function ensureCtx() {
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
  }
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
}

function tone(freq, dur, type = 'sine', gain = 0.12, when = 0, slideTo = null) {
  if (muted) return;
  const ac = ensureCtx();
  if (!ac) return;
  const t0 = ac.currentTime + when;
  const osc = ac.createOscillator();
  const amp = ac.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
  amp.gain.setValueAtTime(gain, t0);
  amp.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(amp).connect(ac.destination);
  osc.start(t0);
  osc.stop(t0 + dur + 0.02);
}

function toggleMute() {
  muted = !muted;
  return muted;
}

const sfx = {
  deal() { tone(520, 0.09, 'triangle', 0.06, 0, 760); },
  play(element) {
    const base = { ember: 220, tide: 330, bloom: 392, stone: 147 }[element] ?? 300;
    tone(base, 0.22, 'sawtooth', 0.07, 0, base * 1.8);
    tone(base * 2, 0.16, 'triangle', 0.08, 0.05);
  },
  clash(chain) {
    tone(90, 0.3, 'square', 0.14, 0, 48);
    tone(660 + chain * 160, 0.28, 'triangle', 0.12, 0.06, 990 + chain * 220);
    if (chain >= 3) [880, 1108, 1318, 1760].forEach((f, i) => tone(f, 0.32, 'sine', 0.11, 0.1 + i * 0.09));
  },
  hurt() { tone(196, 0.26, 'sawtooth', 0.1, 0, 98); },
  heal() { [523, 659, 784].forEach((f, i) => tone(f, 0.24, 'sine', 0.09, i * 0.08)); },
  shield() { tone(440, 0.2, 'triangle', 0.1, 0, 440); tone(880, 0.18, 'sine', 0.06, 0.04); },
  win() { [523, 659, 784, 1046, 1318].forEach((f, i) => tone(f, 0.5, 'triangle', 0.13, i * 0.13)); },
  lose() { [392, 330, 262, 196].forEach((f, i) => tone(f, 0.55, 'triangle', 0.12, i * 0.17)); },
};

window.TEAudio = { sfx, toggleMute };

})();
