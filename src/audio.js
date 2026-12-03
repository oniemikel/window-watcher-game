export class SoundFX {
  constructor() {
    this.ctx = null;
    this.noiseBuffer = null;
    this.rainSource = null;
    this.rainGain = null;
  }

  init() {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      this.ctx = new AudioCtx();
      this._createNoiseBuffer();
    }
    if (this.ctx.state === "suspended") {
      this.ctx.resume();
    }
    this.startAmbientRain();
  }

  _createNoiseBuffer() {
    const sampleRate = this.ctx.sampleRate;
    const length = sampleRate * 2.5;
    const buffer = this.ctx.createBuffer(1, length, sampleRate);
    const data = buffer.getChannelData(0);
    let lastOut = 0;
    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1;
      data[i] = (lastOut + 0.08 * white) / 1.08;
      lastOut = data[i];
      data[i] *= 2.4;
    }
    this.noiseBuffer = buffer;
  }

  startAmbientRain() {
    if (!this.ctx || !this.noiseBuffer || this.rainSource) return;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    src.loop = true;

    const filter = this.ctx.createBiquadFilter();
    filter.type = "bandpass";
    filter.frequency.value = 950;
    filter.Q.value = 0.55;

    const gain = this.ctx.createGain();
    gain.gain.value = 0.032;

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.ctx.destination);
    src.start();

    this.rainSource = src;
    this.rainGain = gain;
  }

  playGunshot(isHeadshot = false) {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;

    const punch = this.ctx.createOscillator();
    const punchGain = this.ctx.createGain();
    punch.type = "triangle";
    punch.frequency.setValueAtTime(175, now);
    punch.frequency.exponentialRampToValueAtTime(26, now + 0.24);
    punchGain.gain.setValueAtTime(0.42, now);
    punchGain.gain.exponentialRampToValueAtTime(0.001, now + 0.26);
    punch.connect(punchGain);
    punchGain.connect(this.ctx.destination);
    punch.start(now);
    punch.stop(now + 0.27);

    if (this.noiseBuffer) {
      [0, 0.11, 0.24].forEach((delay, idx) => {
        const noise = this.ctx.createBufferSource();
        noise.buffer = this.noiseBuffer;

        const filter = this.ctx.createBiquadFilter();
        filter.type = "bandpass";
        filter.frequency.setValueAtTime(idx === 0 ? 1350 : 720, now + delay);
        filter.Q.value = idx === 0 ? 0.7 : 1.1;

        const nGain = this.ctx.createGain();
        const peak = idx === 0 ? 0.36 : idx === 1 ? 0.11 : 0.05;
        const dur = idx === 0 ? 0.22 : 0.32;
        nGain.gain.setValueAtTime(peak, now + delay);
        nGain.gain.exponentialRampToValueAtTime(0.001, now + delay + dur);

        noise.connect(filter);
        filter.connect(nGain);
        nGain.connect(this.ctx.destination);
        noise.start(now + delay);
        noise.stop(now + delay + dur + 0.02);
      });
    }

    [0.28, 0.37].forEach((t, i) => {
      const shell = this.ctx.createOscillator();
      const sGain = this.ctx.createGain();
      shell.type = "sine";
      shell.frequency.setValueAtTime(i === 0 ? 4100 : 4750, now + t);
      sGain.gain.setValueAtTime(0.032 / (i + 1), now + t);
      sGain.gain.exponentialRampToValueAtTime(0.0005, now + t + 0.045);
      shell.connect(sGain);
      sGain.connect(this.ctx.destination);
      shell.start(now + t);
      shell.stop(now + t + 0.05);
    });

    if (isHeadshot) {
      const crit = this.ctx.createOscillator();
      const cGain = this.ctx.createGain();
      crit.type = "sine";
      crit.frequency.setValueAtTime(880, now + 0.02);
      crit.frequency.exponentialRampToValueAtTime(1480, now + 0.18);
      cGain.gain.setValueAtTime(0.16, now + 0.02);
      cGain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
      crit.connect(cGain);
      cGain.connect(this.ctx.destination);
      crit.start(now + 0.02);
      crit.stop(now + 0.24);
    }
  }

  playEmptyClick() {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = "square";
    osc.frequency.setValueAtTime(1200, now);
    osc.frequency.exponentialRampToValueAtTime(420, now + 0.035);
    gain.gain.setValueAtTime(0.09, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.04);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.045);
  }

  playReload() {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const steps = [
      { t: 0.0, f1: 720, f2: 340, dur: 0.08 },
      { t: 0.55, f1: 420, f2: 880, dur: 0.1 },
      { t: 1.15, f1: 980, f2: 1420, dur: 0.11 },
    ];
    steps.forEach((st) => {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = "triangle";
      osc.frequency.setValueAtTime(st.f1, now + st.t);
      osc.frequency.exponentialRampToValueAtTime(st.f2, now + st.t + st.dur);
      gain.gain.setValueAtTime(0.11, now + st.t);
      gain.gain.exponentialRampToValueAtTime(0.001, now + st.t + st.dur + 0.02);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(now + st.t);
      osc.stop(now + st.t + st.dur + 0.03);
    });
  }

  playDropWhistle() {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(640, now);
    osc.frequency.exponentialRampToValueAtTime(140, now + 0.78);

    gain.gain.setValueAtTime(0.08, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.8);

    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.82);
  }

  playImpact(hitAnomaly, hitCivilian) {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;

    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = "triangle";
    osc.frequency.setValueAtTime(140, now);
    osc.frequency.exponentialRampToValueAtTime(28, now + 0.42);
    gain.gain.setValueAtTime(0.38, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.45);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.46);

    if (this.noiseBuffer) {
      const crash = this.ctx.createBufferSource();
      crash.buffer = this.noiseBuffer;
      const filter = this.ctx.createBiquadFilter();
      filter.type = "lowpass";
      filter.frequency.setValueAtTime(1100, now);
      filter.frequency.exponentialRampToValueAtTime(180, now + 0.45);
      const cGain = this.ctx.createGain();
      cGain.gain.setValueAtTime(0.32, now);
      cGain.gain.exponentialRampToValueAtTime(0.001, now + 0.48);
      crash.connect(filter);
      filter.connect(cGain);
      cGain.connect(this.ctx.destination);
      crash.start(now);
      crash.stop(now + 0.5);
    }

    if (hitAnomaly) {
      const chime = this.ctx.createOscillator();
      const cGain = this.ctx.createGain();
      chime.type = "sine";
      chime.frequency.setValueAtTime(520, now + 0.03);
      chime.frequency.exponentialRampToValueAtTime(980, now + 0.24);
      cGain.gain.setValueAtTime(0.14, now + 0.03);
      cGain.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
      chime.connect(cGain);
      cGain.connect(this.ctx.destination);
      chime.start(now + 0.03);
      chime.stop(now + 0.3);
    }

    if (hitCivilian) {
      const buzz = this.ctx.createOscillator();
      const bGain = this.ctx.createGain();
      buzz.type = "sawtooth";
      buzz.frequency.setValueAtTime(110, now);
      buzz.frequency.linearRampToValueAtTime(75, now + 0.45);
      bGain.gain.setValueAtTime(0.22, now);
      bGain.gain.exponentialRampToValueAtTime(0.001, now + 0.48);
      buzz.connect(bGain);
      bGain.connect(this.ctx.destination);
      buzz.start(now);
      buzz.stop(now + 0.5);
    }
  }

  // 小石を投げた瞬間の軽い風切り音
  playPebbleThrow() {
    if (!this.ctx || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = "bandpass";
    filter.frequency.setValueAtTime(420, now);
    filter.frequency.exponentialRampToValueAtTime(1150, now + 0.14);

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.09, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.ctx.destination);
    src.start(now);
    src.stop(now + 0.17);
  }

  // 小石がアスファルトに着弾してコンッ・コロコロと跳ねる音
  playPebbleImpact() {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const bounces = [
      { t: 0.0, f: 1650, v: 0.15 },
      { t: 0.12, f: 1920, v: 0.09 },
      { t: 0.21, f: 2150, v: 0.045 },
    ];
    bounces.forEach((b) => {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = "triangle";
      osc.frequency.setValueAtTime(b.f, now + b.t);
      osc.frequency.exponentialRampToValueAtTime(640, now + b.t + 0.055);

      gain.gain.setValueAtTime(b.v, now + b.t);
      gain.gain.exponentialRampToValueAtTime(0.001, now + b.t + 0.065);

      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(now + b.t);
      osc.stop(now + b.t + 0.07);
    });
  }

  playFlashbang() {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;

    const boom = this.ctx.createOscillator();
    const boomGain = this.ctx.createGain();
    boom.type = "sawtooth";
    boom.frequency.setValueAtTime(180, now);
    boom.frequency.exponentialRampToValueAtTime(28, now + 0.42);
    boomGain.gain.setValueAtTime(0.32, now);
    boomGain.gain.exponentialRampToValueAtTime(0.001, now + 0.45);
    boom.connect(boomGain);
    boomGain.connect(this.ctx.destination);
    boom.start(now);
    boom.stop(now + 0.46);

    const ring = this.ctx.createOscillator();
    const ringGain = this.ctx.createGain();
    ring.type = "sine";
    ring.frequency.setValueAtTime(2850, now);
    ring.frequency.linearRampToValueAtTime(2400, now + 0.75);
    ringGain.gain.setValueAtTime(0.11, now);
    ringGain.gain.exponentialRampToValueAtTime(0.0008, now + 0.85);
    ring.connect(ringGain);
    ringGain.connect(this.ctx.destination);
    ring.start(now);
    ring.stop(now + 0.88);
  }

  playThermo(active) {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(active ? 320 : 620, now);
    osc.frequency.exponentialRampToValueAtTime(active ? 760 : 240, now + 0.16);

    gain.gain.setValueAtTime(0.09, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);

    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.2);
  }

  playSquareAlert() {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;

    [0, 0.16].forEach((offset) => {
      const beep = this.ctx.createOscillator();
      const bGain = this.ctx.createGain();
      beep.type = "sawtooth";
      beep.frequency.setValueAtTime(780, now + offset);
      beep.frequency.setValueAtTime(580, now + offset + 0.06);
      bGain.gain.setValueAtTime(0.11, now + offset);
      bGain.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.13);
      beep.connect(bGain);
      bGain.connect(this.ctx.destination);
      beep.start(now + offset);
      beep.stop(now + offset + 0.14);
    });

    [0.05, 0.26].forEach((beat, idx) => {
      const heart = this.ctx.createOscillator();
      const hGain = this.ctx.createGain();
      heart.type = "sine";
      heart.frequency.setValueAtTime(idx === 0 ? 72 : 58, now + beat);
      heart.frequency.exponentialRampToValueAtTime(30, now + beat + 0.16);
      hGain.gain.setValueAtTime(0.28, now + beat);
      hGain.gain.exponentialRampToValueAtTime(0.001, now + beat + 0.18);
      heart.connect(hGain);
      hGain.connect(this.ctx.destination);
      heart.start(now + beat);
      heart.stop(now + beat + 0.2);
    });
  }

  playGazeStinger() {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    [220, 233, 622].forEach((freq) => {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = "sawtooth";
      osc.frequency.setValueAtTime(freq, now);
      osc.frequency.exponentialRampToValueAtTime(freq * 0.72, now + 0.75);

      gain.gain.setValueAtTime(0.08, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.8);

      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + 0.82);
    });
  }

  playGlassShatter() {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    for (let i = 0; i < 6; i++) {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = "square";
      const f = 900 + Math.random() * 2200;
      osc.frequency.setValueAtTime(f, now + i * 0.03);
      osc.frequency.exponentialRampToValueAtTime(140, now + i * 0.03 + 0.25);

      gain.gain.setValueAtTime(0.12, now + i * 0.03);
      gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.03 + 0.28);

      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(now + i * 0.03);
      osc.stop(now + i * 0.03 + 0.3);
    }
  }
}
