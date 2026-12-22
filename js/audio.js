// 音效都用 WebAudio 現場合成，不用下載檔案。
let ctx, out, noise;
export let muted = localStorage.getItem('eater.muted') === '1';

export function unlock() {   // iPad 要在點擊時才能開聲音
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    ctx = new AC();
    out = ctx.createGain();
    out.gain.value = muted ? 0 : 0.7;
    out.connect(ctx.destination);
    noise = ctx.createBuffer(1, ctx.sampleRate * 0.5, ctx.sampleRate);
    const d = noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  if (ctx.state !== 'running') ctx.resume();
}
export function setMuted(m) {
  muted = m;
  localStorage.setItem('eater.muted', m ? '1' : '0');
  if (out) out.gain.value = m ? 0 : 0.7;
}
function env(peak, at, len) {
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, at);
  g.gain.exponentialRampToValueAtTime(peak, at + 0.006);
  g.gain.exponentialRampToValueAtTime(0.0001, at + len);
  g.connect(out);
  return g;
}
function tone(freq, len, { type = 'sine', peak = 0.3, delay = 0, to } = {}) {
  if (!ctx) return;
  const at = ctx.currentTime + delay, o = ctx.createOscillator();
  o.type = type;
  o.frequency.setValueAtTime(freq, at);
  if (to) o.frequency.exponentialRampToValueAtTime(to, at + len);
  o.connect(env(peak, at, len));
  o.start(at); o.stop(at + len + 0.02);
}
function crunch(freq, len, peak, delay = 0) {
  if (!ctx) return;
  const at = ctx.currentTime + delay, s = ctx.createBufferSource(), f = ctx.createBiquadFilter();
  s.buffer = noise;
  f.type = 'bandpass'; f.frequency.value = freq; f.Q.value = 1.4;
  s.connect(f).connect(env(peak, at, len));
  s.start(at, Math.random() * 0.3, len + 0.02);
}
export const sfx = {
  chomp(gear) {
    const f = 900 + gear * 350 + Math.random() * 250;
    crunch(f, 0.07, 0.8);
    crunch(f * 0.6, 0.06, 0.6, 0.045);
    tone(190, 0.07, { to: 90, peak: 0.35 });
  },
  plate() { tone(1850, 0.22, { peak: 0.14 }); tone(2790, 0.16, { peak: 0.08, delay: 0.01 }); },
  count() { tone(520, 0.14, { type: 'triangle', peak: 0.4 }); },
  go() { tone(1040, 0.4, { type: 'triangle', peak: 0.45 }); },
  tick() { tone(880, 0.06, { type: 'square', peak: 0.08 }); },
  gong() { [98, 147, 233, 311].forEach((f, i) => tone(f, 1.8 - i * 0.3, { peak: 0.35 / (i + 1) })); },
};
