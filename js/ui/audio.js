// Sound effects synthesised with the Web Audio API, plus an optional
// home-made arrangement of "Jingle Bells" (the composition is public domain).
// Quiet by default and fully mutable.

const NOTE = (n) => 440 * Math.pow(2, (n - 69) / 12);
// Jingle Bells chorus: [midi note, beats]
const MELODY = [
  [64, 1], [64, 1], [64, 2], [64, 1], [64, 1], [64, 2], [64, 1], [67, 1], [60, 1.5], [62, 0.5], [64, 4],
  [65, 1], [65, 1], [65, 1.5], [65, 0.5], [65, 1], [64, 1], [64, 1], [64, 0.5], [64, 0.5], [64, 1], [62, 1], [62, 1], [64, 1], [62, 2], [67, 2],
  [64, 1], [64, 1], [64, 2], [64, 1], [64, 1], [64, 2], [64, 1], [67, 1], [60, 1.5], [62, 0.5], [64, 4],
  [65, 1], [65, 1], [65, 1.5], [65, 0.5], [65, 1], [64, 1], [64, 1], [64, 0.5], [64, 0.5], [67, 1], [67, 1], [65, 1], [62, 1], [60, 4],
];

export class Sound {
  constructor(settings) {
    this.settings = settings;
    this.ctx = null;
    this.musicTimer = null;
    this.lastPlayed = {};
  }

  configure(settings) {
    this.settings = settings;
    if (this.master) this.master.gain.value = settings.muted ? 0 : settings.volume;
    if (settings.music && !settings.muted) this.startMusic();
    else this.stopMusic();
  }

  /** Browsers only allow audio after a user gesture. */
  unlock() {
    if (this.ctx || typeof AudioContext === 'undefined') return;
    this.ctx = new AudioContext();
    this.master = this.ctx.createGain();
    this.master.gain.value = this.settings.muted ? 0 : this.settings.volume;
    this.master.connect(this.ctx.destination);
    if (this.settings.music && !this.settings.muted) this.startMusic();
  }

  tone(freq, start, dur, { type = 'sine', gain = 0.3, slide = 0, dest = null } = {}) {
    const c = this.ctx;
    const o = c.createOscillator();
    const g = c.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, start);
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(20, freq * slide), start + dur);
    g.gain.setValueAtTime(0.0001, start);
    g.gain.exponentialRampToValueAtTime(gain, start + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, start + dur);
    o.connect(g).connect(dest ?? this.master);
    o.start(start);
    o.stop(start + dur + 0.05);
  }

  noise(start, dur, gain = 0.2) {
    const c = this.ctx;
    const buf = c.createBuffer(1, Math.floor(c.sampleRate * dur), c.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length);
    const s = c.createBufferSource();
    const g = c.createGain();
    const f = c.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.value = 1200;
    g.gain.value = gain;
    s.buffer = buf;
    s.connect(f).connect(g).connect(this.master);
    s.start(start);
  }

  bell(freq, start, gain = 0.15) {
    this.tone(freq, start, 0.6, { type: 'sine', gain });
    this.tone(freq * 2.76, start, 0.3, { type: 'sine', gain: gain * 0.3 });
  }

  play(name) {
    if (!this.ctx || this.settings.muted) return;
    const now = this.ctx.currentTime;
    if (this.lastPlayed[name] && now - this.lastPlayed[name] < 0.08) return;
    this.lastPlayed[name] = now;
    switch (name) {
      case 'click': this.tone(660, now, 0.06, { type: 'triangle', gain: 0.12 }); break;
      case 'tap': this.tone(520 + Math.random() * 80, now, 0.05, { type: 'square', gain: 0.05 }); break;
      case 'error': this.tone(220, now, 0.15, { type: 'square', gain: 0.08, slide: 0.7 }); break;
      case 'coin': this.tone(988, now, 0.08, { type: 'square', gain: 0.08 }); this.tone(1319, now + 0.08, 0.2, { type: 'square', gain: 0.08 }); break;
      case 'letter': this.bell(1047, now, 0.1); break;
      case 'sleigh':
        for (let i = 0; i < 4; i++) this.bell(1568 + (i % 2) * 200, now + i * 0.07, 0.06);
        this.noise(now, 0.4, 0.05);
        break;
      case 'jam': this.tone(330, now, 0.12, { type: 'sawtooth', gain: 0.06 }); this.tone(262, now + 0.14, 0.18, { type: 'sawtooth', gain: 0.06 }); break;
      case 'event': [784, 988, 1175].forEach((f, i) => this.bell(f, now + i * 0.1, 0.08)); break;
      case 'fanfare': [523, 659, 784, 1047].forEach((f, i) => this.tone(f, now + i * 0.09, 0.25, { type: 'triangle', gain: 0.1 })); break;
      case 'splat': this.noise(now, 0.25, 0.25); break;
      case 'shovel': this.noise(now, 0.08, 0.12); break;
      default: break;
    }
  }

  startMusic() {
    if (!this.ctx || this.musicTimer) return;
    this.musicGain = this.ctx.createGain();
    this.musicGain.connect(this.master);
    const beat = 0.32;
    let t = this.ctx.currentTime + 0.1;
    const schedule = () => {
      if (!this.ctx || !this.musicGain) return;
      // schedule one full chorus ahead
      for (const [n, b] of MELODY) {
        this.tone(NOTE(n), t, b * beat * 0.9, { type: 'triangle', gain: 0.05, dest: this.musicGain });
        t += b * beat;
      }
      const total = MELODY.reduce((s, [, b]) => s + b, 0) * beat;
      this.musicTimer = setTimeout(schedule, (total - 1) * 1000);
    };
    schedule();
  }

  stopMusic() {
    clearTimeout(this.musicTimer);
    this.musicTimer = null;
    if (this.musicGain) { this.musicGain.disconnect(); this.musicGain = null; }
  }
}
