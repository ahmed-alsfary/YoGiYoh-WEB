/** مؤثرات قصيرة مولّدة عبر Web Audio API، بلا ملفات صوت إضافية. */
class Sfx {
  constructor() {
    this.context = null;
  }

  getContext() {
    if (!this.context) {
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      if (!AudioContext) return null;
      this.context = new AudioContext();
    }
    if (this.context.state === 'suspended') this.context.resume().catch(() => {});
    return this.context;
  }

  tone(from, to, duration, { type = 'sine', volume = 0.08, delay = 0 } = {}) {
    const ctx = this.getContext();
    if (!ctx) return;
    const start = ctx.currentTime + delay;
    const oscillator = ctx.createOscillator();
    const gain = ctx.createGain();
    oscillator.type = type;
    oscillator.frequency.setValueAtTime(from, start);
    oscillator.frequency.exponentialRampToValueAtTime(Math.max(1, to), start + duration);
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(volume, start + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
    oscillator.connect(gain).connect(ctx.destination);
    oscillator.start(start);
    oscillator.stop(start + duration + 0.02);
  }

  noise(duration, { volume = 0.08, delay = 0, frequency = 900 } = {}) {
    const ctx = this.getContext();
    if (!ctx) return;
    const start = ctx.currentTime + delay;
    const buffer = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * duration), ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i += 1) data[i] = Math.random() * 2 - 1;

    const source = ctx.createBufferSource();
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();
    source.buffer = buffer;
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(frequency, start);
    filter.Q.value = 0.8;
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(volume, start + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
    source.connect(filter).connect(gain).connect(ctx.destination);
    source.start(start);
  }

  draw() {
    this.tone(360, 780, 0.16, { type: 'triangle', volume: 0.055 });
  }

  summon() {
    [392, 494, 587, 784].forEach((note, i) =>
      this.tone(note, note * 1.015, 0.24, { type: 'sine', volume: 0.055, delay: i * 0.08 }),
    );
  }

  attack() {
    // طبقات منخفضة وحادة لتبدو الضربة ثقيلة ومرعبة.
    this.tone(105, 32, 0.52, { type: 'sawtooth', volume: 0.15 });
    this.tone(880, 72, 0.36, { type: 'square', volume: 0.075, delay: 0.04 });
    this.noise(0.22, { volume: 0.12, delay: 0.1, frequency: 680 });
    this.tone(52, 30, 0.68, { type: 'sine', volume: 0.11, delay: 0.12 });
  }

  grave() {
    this.tone(150, 42, 0.28, { type: 'sine', volume: 0.085 });
  }

  flip() {
    this.tone(430, 690, 0.11, { type: 'triangle', volume: 0.045 });
  }

  position() {
    this.tone(560, 420, 0.09, { type: 'square', volume: 0.035 });
  }

  phase() {
    this.tone(740, 930, 0.16, { type: 'sine', volume: 0.04 });
  }
}

export const sfx = new Sfx();
