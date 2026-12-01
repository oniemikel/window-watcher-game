export class SoundFX {
  constructor() {
    this.ctx = null;
    this.ambienceStarted = false;
  }

  init() {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === "suspended") {
      this.ctx.resume();
    }
    if (!this.ambienceStarted) {
      this._startNightAmbience();
      this.ambienceStarted = true;
    }
  }

  // 深夜の静けさと低い風音（常時再生）
  _startNightAmbience() {
    const bufferSize = this.ctx.sampleRate * 4;
    const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = Math.random() * 2 - 1;
    }

    const noise = this.ctx.createBufferSource();
    noise.buffer = buffer;
    noise.loop = true;

    const filter = this.ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = 180;

    const gain = this.ctx.createGain();
    gain.gain.value = 0.045;

    noise.connect(filter);
    filter.connect(gain);
    gain.connect(this.ctx.destination);
    noise.start();
  }

  playDropWhistle() {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    osc.type = "sine";
    osc.frequency.setValueAtTime(720, now);
    osc.frequency.exponentialRampToValueAtTime(140, now + 0.82);

    gain.gain.setValueAtTime(0.075, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.82);

    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.85);
  }

  playImpact(anomalyHit, civilianHit) {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;

    // 重低音インパクト
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = "triangle";
    osc.frequency.setValueAtTime(125, now);
    osc.frequency.exponentialRampToValueAtTime(24, now + 0.38);

    gain.gain.setValueAtTime(0.36, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.4);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.41);

    // 破砕ノイズ
    const bufferSize = this.ctx.sampleRate * 0.28;
    const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (bufferSize * 0.35));
    }
    const noise = this.ctx.createBufferSource();
    noise.buffer = buffer;

    const noiseGain = this.ctx.createGain();
    noiseGain.gain.setValueAtTime(anomalyHit ? 0.32 : 0.16, now);
    noise.connect(noiseGain);
    noiseGain.connect(this.ctx.destination);
    noise.start(now);

    if (anomalyHit) {
      // 偽物撃破時：低いノイズ混じりの不気味な断末魔シンセ
      const groan = this.ctx.createOscillator();
      const groanGain = this.ctx.createGain();
      groan.type = "sawtooth";
      groan.frequency.setValueAtTime(92, now + 0.03);
      groan.frequency.linearRampToValueAtTime(42, now + 0.45);
      groanGain.gain.setValueAtTime(0.14, now + 0.03);
      groanGain.gain.exponentialRampToValueAtTime(0.001, now + 0.46);
      groan.connect(groanGain);
      groanGain.connect(this.ctx.destination);
      groan.start(now + 0.03);
      groan.stop(now + 0.47);
    } else if (civilianHit) {
      this._tone(105, "sawtooth", 0.38, 0.2, now + 0.03);
    }
  }

  // 凝視者に視線を合わせられた瞬間の不協和音
  playGazeStinger() {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    this._tone(587.33, "sawtooth", 0.9, 0.07, now); // D5
    this._tone(622.25, "sawtooth", 0.9, 0.07, now); // Eb5（半音ぶつけ）
    this._tone(110.0, "sine", 1.1, 0.16, now);
  }

  // 窓ガラスを突き破られた時の衝撃音
  playGlassShatter() {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const bufferSize = this.ctx.sampleRate * 0.65;
    const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (bufferSize * 0.28));
    }
    const noise = this.ctx.createBufferSource();
    noise.buffer = buffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = "highpass";
    filter.frequency.value = 1800;

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.45, now);
    noise.connect(filter);
    filter.connect(gain);
    gain.connect(this.ctx.destination);
    noise.start(now);

    this._tone(75, "sawtooth", 0.6, 0.3, now);
  }

  playPebble() {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    this._tone(1500, "sine", 0.05, 0.08, now);
    this._tone(1180, "sine", 0.05, 0.05, now + 0.06);
  }

  playThermo(enabled) {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    if (enabled) {
      this._tone(300, "sine", 0.12, 0.07, now);
      this._tone(600, "sine", 0.14, 0.07, now + 0.05);
    } else {
      this._tone(380, "sine", 0.1, 0.05, now);
    }
  }

  _tone(freq, type, duration, volume, startTime) {
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, startTime);
    gain.gain.setValueAtTime(volume, startTime);
    gain.gain.exponentialRampToValueAtTime(0.001, startTime + duration);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(startTime);
    osc.stop(startTime + duration + 0.01);
  }
}
