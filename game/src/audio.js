// Bentur Yard — synthesised sound effects. One job: turn game events into
// short WebAudio blips. No audio files are shipped; every sound is built from
// oscillators and filtered noise at run time, so the game loads no assets.

export class SoundBank {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.enabled = false;
  }

  // Created on the first user gesture: browsers block audio before one.
  unlock() {
    if (this.enabled) return;
    try {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return;
      this.ctx = new Ctx();
      this.enabled = true;
    } catch {
      this.enabled = false;
    }
  }

  tone(freq, dur, type = 'sine', gain = 0.12, slideTo = 0) {
    if (!this.enabled || this.muted || !this.ctx) return;
    const t0 = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const amp = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(1, slideTo), t0 + dur);
    amp.gain.setValueAtTime(gain, t0);
    amp.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(amp).connect(this.ctx.destination);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  }

  noise(dur, gain = 0.2, lowpass = 1200) {
    if (!this.enabled || this.muted || !this.ctx) return;
    const t0 = this.ctx.currentTime;
    const len = Math.floor(this.ctx.sampleRate * dur);
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = lowpass;
    const amp = this.ctx.createGain();
    amp.gain.setValueAtTime(gain, t0);
    amp.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(filter).connect(amp).connect(this.ctx.destination);
    src.start(t0);
  }

  play(event) {
    if (!this.enabled || this.muted) return;
    if (event.type === 'thud') {
      this.tone(90, 0.09, 'sine', 0.1 * event.power, 55);
      this.noise(0.06, 0.05 * event.power, 500);
    } else if (event.type === 'boom') {
      this.noise(0.5, 0.35, 900);
      this.tone(70, 0.45, 'sine', 0.25, 30);
    } else if (event.type === 'snap') {
      this.noise(0.08, 0.12, 2400);
    } else if (event.type === 'pop') {
      this.tone(520, 0.12, 'triangle', 0.1, 880);
    } else if (event.type === 'click') {
      this.tone(740, 0.05, 'square', 0.05);
    } else if (event.type === 'win') {
      this.tone(523, 0.14, 'triangle', 0.12);
      setTimeout(() => this.tone(659, 0.14, 'triangle', 0.12), 130);
      setTimeout(() => this.tone(784, 0.22, 'triangle', 0.12), 260);
    }
  }
}
