/**
 * Procedural Web Audio Synthesizer (Zero external audio files!)
 * Generates tactile engine hum, collision thuds, EMP pulse sweeps, and UI chimes.
 */
class SoundEngine {
  constructor() {
    this.ctx = null;
    this.enabled = true;
    try { this.enabled = localStorage.getItem('portfolio-sound') !== 'off'; } catch {}
    this.engineOsc = null;
    this.engineGain = null;
    this.timbre = { wave: 'triangle', tone: 'sine', filter: 160 };
    this.vehiclePitch = 1;
  }

  init() {
    if (this.ctx) return;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    this.ctx = new AudioCtx();
    this.output = this.ctx.createGain();
    this.output.gain.value = this.enabled ? .78 : 0;
    this.output.connect(this.ctx.destination);

    // Subtle continuous low engine hum modulated by speed
    this.engineOsc = this.ctx.createOscillator();
    this.engineGain = this.ctx.createGain();
    const filter = this.engineFilter = this.ctx.createBiquadFilter();

    this.engineOsc.type = this.timbre.wave;
    this.engineOsc.frequency.value = 48;
    filter.type = 'lowpass';
    filter.frequency.value = this.timbre.filter;
    this.engineGain.gain.value = 0;

    this.engineOsc.connect(filter);
    filter.connect(this.engineGain);
    this.engineGain.connect(this.output);
    this.engineOsc.start();
  }

  setTheme(id) {
    this.timbre = {
      sunset: { wave: 'triangle', tone: 'sine', filter: 155 },
      rain: { wave: 'sine', tone: 'triangle', filter: 108 },
      snow: { wave: 'square', tone: 'triangle', filter: 185 },
      sun: { wave: 'sawtooth', tone: 'sine', filter: 220 },
      dusk: { wave: 'sine', tone: 'sine', filter: 135 },
      fog: { wave: 'triangle', tone: 'sine', filter: 100 },
    }[id];
    if (this.engineOsc) this.engineOsc.type = this.timbre.wave;
  }

  setVehicle(spec) {
    this.vehiclePitch = Math.max(0.67, 1.14 / Math.sqrt(spec.mass));
  }

  silenceEngine() {
    if (this.engineGain) this.engineGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.035);
  }

  unlock() {
    if (!this.enabled) return;
    this.init();
    if (!this.ctx) return;
    this.ctx.resume().then(() => {
      if (this.enabled && !this.musicTimer) {
        this.musicStep = 0;
        this.nextBeat = this.ctx.currentTime + .05;
        this.scheduleMusic();
        this.musicTimer = setInterval(() => this.scheduleMusic(), 180);
      }
    }).catch(() => {});
  }

  scheduleMusic() {
    if (!this.enabled || this.ctx.state !== 'running' || document.hidden) return;
    const now = this.ctx.currentTime;
    this.nextBeat = Math.max(this.nextBeat, now);
    const progression = [[45,52,55,59,64],[41,48,52,55,60],[48,55,59,62,67],[43,50,53,57,62]];
    const notes = [2, 4, 1, 3, 2, 4, 3, 1];
    while (this.nextBeat < now + .38) {
      const beat = this.musicStep % 8;
      const chord = progression[Math.floor(this.musicStep / 8) % progression.length];
      if (!beat) chord.slice(0, 3).forEach(note => this.musicNote(note, this.nextBeat, 4.2, .022, 'sine'));
      if (beat !== 3 && beat !== 7) this.musicNote(chord[notes[beat]] + 12, this.nextBeat, 1.3, .018, 'triangle');
      this.nextBeat += .45;
      this.musicStep++;
    }
  }

  musicNote(midi, at, duration, volume, wave) {
    const oscillator = this.ctx.createOscillator();
    const envelope = this.ctx.createGain();
    oscillator.type = wave;
    oscillator.frequency.value = 440 * 2 ** ((midi - 69) / 12);
    envelope.gain.setValueAtTime(.0001, at);
    envelope.gain.exponentialRampToValueAtTime(volume, at + (wave === 'sine' ? .38 : .055));
    envelope.gain.exponentialRampToValueAtTime(.0001, at + duration);
    oscillator.connect(envelope);
    envelope.connect(this.output);
    oscillator.start(at);
    oscillator.stop(at + duration + .02);
  }

  toggle() {
    this.enabled = !this.enabled;
    try { localStorage.setItem('portfolio-sound', this.enabled ? 'on' : 'off'); } catch {}
    if (this.output) this.output.gain.setTargetAtTime(this.enabled ? .78 : 0, this.ctx.currentTime, .045);
    if (this.enabled) this.unlock();
    else {
      clearInterval(this.musicTimer);
      this.musicTimer = null;
      this.silenceEngine();
    }
    return this.enabled;
  }

  updateEngine(speedRatio) {
    if (!this.enabled || !this.ctx || !this.engineOsc || !this.engineGain) return;
    const now = this.ctx.currentTime;
    const freq = (39 + speedRatio * 61) * this.vehiclePitch;
    const vol = 0.005 + speedRatio * 0.021;
    this.engineFilter.frequency.setTargetAtTime(this.timbre.filter + speedRatio * 135, now, 0.1);
    this.engineOsc.frequency.setTargetAtTime(freq, now, 0.06);
    this.engineGain.gain.setTargetAtTime(vol, now, 0.08);
  }

  playBump(intensity = 0.5) {
    if (!this.enabled || this.ctx?.state !== 'running') return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(125 + intensity * 40, now);
    osc.frequency.exponentialRampToValueAtTime(36, now + 0.14);

    gain.gain.setValueAtTime(Math.min(0.14, 0.04 + intensity * 0.08), now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);

    osc.connect(gain);
    gain.connect(this.output);
    osc.start(now);
    osc.stop(now + 0.15);
  }

  playPulse() {
    if (!this.enabled || !this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(240, now);
    osc.frequency.exponentialRampToValueAtTime(52, now + 0.35);

    gain.gain.setValueAtTime(0.16, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.36);

    osc.connect(gain);
    gain.connect(this.output);
    osc.start(now);
    osc.stop(now + 0.38);
  }

  playChime(freq = 640, dur = 0.11, explicit = false) {
    if (explicit) this.init();
    if ((!explicit && !this.enabled) || !this.ctx) return;
    if (explicit && this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = this.timbre.tone;
    osc.frequency.setValueAtTime(freq, now);
    osc.frequency.exponentialRampToValueAtTime(freq * (explicit ? 1 : 1.13), now + dur);

    gain.gain.setValueAtTime(0.055, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + dur);

    osc.connect(gain);
    gain.connect(this.output);
    osc.start(now);
    osc.stop(now + dur + 0.02);
  }
}

export const sound = new SoundEngine();
