/* Dragon Run — Procedural Web Audio Sound Engine (no external assets, 100% offline) */
(function () {
  'use strict';

  class SoundEngine {
    constructor() {
      this.ctx = null;
      this.master = null;
      this.sfxGain = null;
      this.musicGain = null;
      this.noiseBuffer = null;
      this.soundEnabled = true;
      this.musicEnabled = true;
      try {
        this.soundEnabled = localStorage.getItem('dragonrun_sound') !== '0';
        this.musicEnabled = localStorage.getItem('dragonrun_music') !== '0';
      } catch (e) { /* storage unavailable */ }

      this.fireNode = null;
      this.fireGain = null;
      this.fireFilter = null;
      this.isFiring = false;

      this.musicPlaying = false;
      this.musicTimer = null;
      this.nextNoteTime = 0;
      this.step = 0;
      this.tempo = 116;
      this.delayNode = null;

      this._lastClang = 0;
      this._lastThunder = 0;
      this._lastZapWarn = 0;
    }

    init() {
      if (this.ctx) {
        if (this.ctx.state === 'suspended') this.ctx.resume();
        return;
      }
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      try {
        this.ctx = new AC();
      } catch (e) { return; }

      this.master = this.ctx.createGain();
      this.master.gain.value = 0.55;
      this.master.connect(this.ctx.destination);

      this.sfxGain = this.ctx.createGain();
      this.sfxGain.gain.value = this.soundEnabled ? 1 : 0;
      this.sfxGain.connect(this.master);

      this.musicGain = this.ctx.createGain();
      this.musicGain.gain.value = this.musicEnabled ? 0.22 : 0;
      this.musicGain.connect(this.master);

      // Echo for music
      this.delayNode = this.ctx.createDelay(1.0);
      this.delayNode.delayTime.value = 0.27;
      const fb = this.ctx.createGain();
      fb.gain.value = 0.28;
      const wet = this.ctx.createGain();
      wet.gain.value = 0.3;
      this.delayNode.connect(fb);
      fb.connect(this.delayNode);
      this.delayNode.connect(wet);
      wet.connect(this.musicGain);

      // Pre-build 2 seconds of white noise
      const len = this.ctx.sampleRate * 2;
      this.noiseBuffer = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const data = this.noiseBuffer.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;

      this._setupFireLoop();
      if (this.musicEnabled) this.startMusic();
    }

    setSoundEnabled(on) {
      this.soundEnabled = on;
      try { localStorage.setItem('dragonrun_sound', on ? '1' : '0'); } catch (e) {}
      if (this.ctx && this.sfxGain) {
        this.sfxGain.gain.setTargetAtTime(on ? 1 : 0, this.ctx.currentTime, 0.02);
      }
      if (!on) this.setFire(false);
    }

    setMusicEnabled(on) {
      this.musicEnabled = on;
      try { localStorage.setItem('dragonrun_music', on ? '1' : '0'); } catch (e) {}
      if (on) {
        this.init();
        if (this.ctx && this.musicGain) {
          this.musicGain.gain.setTargetAtTime(0.22, this.ctx.currentTime, 0.1);
        }
        this.startMusic();
      } else {
        if (this.ctx && this.musicGain) {
          this.musicGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.08);
        }
        this.stopMusic();
      }
    }

    _setupFireLoop() {
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      src.loop = true;

      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 650;
      filter.Q.value = 1.4;

      const gain = this.ctx.createGain();
      gain.gain.value = 0;

      src.connect(filter);
      filter.connect(gain);
      gain.connect(this.sfxGain);
      src.start();

      this.fireNode = src;
      this.fireFilter = filter;
      this.fireGain = gain;
    }

    setFire(on) {
      if (!this.ctx || !this.fireGain) return;
      if (on && !this.soundEnabled) on = false;
      if (this.isFiring === on) return;
      this.isFiring = on;
      const t = this.ctx.currentTime;
      this.fireGain.gain.cancelScheduledValues(t);
      if (on) {
        this.fireFilter.frequency.setValueAtTime(380, t);
        this.fireFilter.frequency.linearRampToValueAtTime(900, t + 0.18);
        this.fireGain.gain.setValueAtTime(0.02, t);
        this.fireGain.gain.linearRampToValueAtTime(0.36, t + 0.08);
      } else {
        this.fireGain.gain.linearRampToValueAtTime(0, t + 0.14);
      }
    }

    _tone(type, freqStart, freqEnd, duration, vol = 0.2, delay = 0, dest = null) {
      if (!this.ctx || (!this.soundEnabled && !dest)) return;
      const t = this.ctx.currentTime + delay;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freqStart, t);
      if (freqEnd && freqEnd !== freqStart) {
        osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), t + duration);
      }
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(vol, t + Math.min(0.012, duration * 0.2));
      g.gain.exponentialRampToValueAtTime(0.0001, t + duration);
      osc.connect(g);
      g.connect(dest || this.sfxGain);
      osc.start(t);
      osc.stop(t + duration + 0.02);
    }

    _noise(duration, filterFreq, vol = 0.2, type = 'lowpass', delay = 0, q = 1) {
      if (!this.ctx || !this.soundEnabled || !this.noiseBuffer) return;
      const t = this.ctx.currentTime + delay;
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      src.loop = true;
      const f = this.ctx.createBiquadFilter();
      f.type = type;
      f.frequency.setValueAtTime(filterFreq, t);
      f.frequency.exponentialRampToValueAtTime(Math.max(60, filterFreq * 0.3), t + duration);
      f.Q.value = q;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(vol, t + 0.015);
      g.gain.exponentialRampToValueAtTime(0.0001, t + duration);
      src.connect(f);
      f.connect(g);
      g.connect(this.sfxGain);
      src.start(t, Math.random() * 1.2);
      src.stop(t + duration + 0.03);
    }

    jump(isDouble) {
      if (!this.ctx) return;
      if (!isDouble) {
        this._tone('triangle', 240, 540, 0.16, 0.22);
        this._noise(0.12, 1100, 0.1, 'bandpass');
      } else {
        this._tone('triangle', 360, 820, 0.19, 0.22);
        this._tone('sine', 540, 980, 0.15, 0.12, 0.03);
        this._noise(0.2, 1600, 0.16, 'bandpass', 0, 2);
      }
    }

    diveLand() {
      this._tone('sine', 150, 48, 0.18, 0.32);
      this._noise(0.16, 600, 0.22);
    }

    burn() {
      this._noise(0.38, 1400, 0.26, 'bandpass', 0, 0.8);
      this._tone('sawtooth', 180, 65, 0.24, 0.1);
      this._tone('triangle', 420, 900, 0.12, 0.12, 0.03);
    }

    shatter() {
      const notes = [1320, 1760, 2349, 3135];
      notes.forEach((n, i) => this._tone('sine', n, n * 0.96, 0.2, 0.12, i * 0.025));
      this._noise(0.18, 3800, 0.16, 'highpass');
    }

    clang() {
      if (!this.ctx) return;
      const now = performance.now();
      if (now - this._lastClang < 150) return;
      this._lastClang = now;
      this._tone('square', 780, 740, 0.14, 0.09);
      this._tone('square', 1175, 1100, 0.11, 0.07);
      this._tone('triangle', 420, 390, 0.2, 0.12);
      this._noise(0.07, 4000, 0.14, 'highpass');
    }

    pickup(combo) {
      const mult = Math.pow(1.05946, Math.min(combo || 0, 24));
      const base = 660 * mult;
      this._tone('sine', base, base, 0.11, 0.16);
      this._tone('triangle', base * 1.5, base * 1.5, 0.14, 0.11, 0.045);
    }

    powerup() {
      const notes = [523.25, 659.25, 783.99, 1046.5, 1318.5, 1567.98];
      notes.forEach((n, i) => this._tone('triangle', n, n, 0.22, 0.18, i * 0.055));
      this._noise(0.5, 2500, 0.1, 'bandpass');
    }

    heal() {
      [523.25, 659.25, 783.99, 1046.5].forEach((n, i) => {
        this._tone('sine', n, n, 0.4, 0.14, i * 0.04);
      });
    }

    bounce() {
      this._tone('sine', 170, 920, 0.28, 0.26);
      this._tone('triangle', 120, 620, 0.24, 0.16, 0.02);
    }

    meteorWhistle() {
      if (!this.ctx) return;
      this._tone('sine', 1500, 260, 1.05, 0.08);
      this._noise(1.0, 1800, 0.08, 'bandpass', 0, 2);
    }

    explosion() {
      this._noise(0.85, 480, 0.5, 'lowpass');
      this._tone('sine', 120, 32, 0.65, 0.42);
      this._tone('sawtooth', 95, 30, 0.4, 0.15);
    }

    thunder() {
      if (!this.ctx) return;
      const now = performance.now();
      if (now - this._lastThunder < 350) return;
      this._lastThunder = now;
      this._noise(1.1, 700, 0.34, 'lowpass');
      this._tone('sawtooth', 140, 40, 0.35, 0.12);
    }

    zapWarn() {
      if (!this.ctx) return;
      const now = performance.now();
      if (now - this._lastZapWarn < 450) return;
      this._lastZapWarn = now;
      this._tone('sawtooth', 110, 160, 0.18, 0.06);
      this._noise(0.14, 3000, 0.06, 'highpass');
    }

    geyser() {
      this._noise(0.7, 900, 0.22, 'bandpass', 0, 1.2);
      this._tone('sine', 90, 55, 0.5, 0.18);
    }

    hit() {
      this._noise(0.3, 900, 0.34, 'lowpass');
      this._tone('sawtooth', 220, 55, 0.32, 0.28);
      this._tone('square', 160, 50, 0.24, 0.15, 0.02);
    }

    milestone() {
      // Classic Chrome dino homage double-ding!
      this._tone('sine', 987.77, 987.77, 0.11, 0.2, 0);
      this._tone('sine', 987.77, 987.77, 0.24, 0.2, 0.14);
    }

    biomeChange() {
      [392, 523.25, 659.25].forEach((n, i) => this._tone('triangle', n, n, 0.3, 0.13, i * 0.09));
    }

    gameOver() {
      this.setFire(false);
      [392, 349.23, 311.13, 261.63].forEach((n, i) => {
        this._tone('triangle', n, n * 0.98, 0.3, 0.22, i * 0.16);
      });
      this._tone('sine', 130, 40, 0.8, 0.25, 0.1);
    }

    newRecord() {
      [523.25, 659.25, 783.99, 1046.5, 783.99, 1046.5, 1318.5].forEach((n, i) => {
        this._tone('triangle', n, n, 0.25, 0.2, i * 0.09);
      });
    }

    /* ---------- Procedural Adventure Music Loop ---------- */
    startMusic() {
      if (!this.ctx || this.musicTimer) return;
      this.musicPlaying = true;
      this.nextNoteTime = this.ctx.currentTime + 0.06;
      this.step = 0;
      this.musicTimer = setInterval(() => this._scheduleMusic(), 25);
    }

    stopMusic() {
      this.musicPlaying = false;
      if (this.musicTimer) {
        clearInterval(this.musicTimer);
        this.musicTimer = null;
      }
    }

    _musicNote(type, freq, time, dur, vol, useDelay) {
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, time);
      g.gain.setValueAtTime(0.0001, time);
      g.gain.linearRampToValueAtTime(vol, time + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, time + dur);
      osc.connect(g);
      g.connect(this.musicGain);
      if (useDelay && this.delayNode) g.connect(this.delayNode);
      osc.start(time);
      osc.stop(time + dur + 0.03);
    }

    _hat(time, vol) {
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const f = this.ctx.createBiquadFilter();
      f.type = 'highpass';
      f.frequency.value = 6500;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(vol, time);
      g.gain.exponentialRampToValueAtTime(0.0001, time + 0.04);
      src.connect(f);
      f.connect(g);
      g.connect(this.musicGain);
      src.start(time, Math.random());
      src.stop(time + 0.05);
    }

    _scheduleMusic() {
      if (!this.ctx || !this.musicPlaying || !this.musicEnabled) return;
      if (this.ctx.state !== 'running') return;

      // Dorian / minor adventurous medieval-ish melody (A minor pentatonic + Dorian 6th)
      const N = (n) => 440 * Math.pow(2, (n - 69) / 12);
      // 4 bars of 16 steps
      const bassRoots = [45, 41, 48, 43]; // A2, F2, C3, G2
      const melody = [
        // A section
        69, 0, 72, 74, 76, 0, 74, 72, 69, 0, 67, 69, 0, 0, 0, 0,
        65, 0, 69, 72, 74, 0, 72, 69, 65, 0, 64, 65, 0, 0, 0, 0,
        // B section (higher energy)
        72, 0, 76, 79, 76, 0, 74, 72, 74, 0, 76, 74, 72, 0, 69, 0,
        71, 0, 74, 79, 77, 76, 74, 71, 69, 0, 0, 64, 67, 0, 69, 0
      ];

      while (this.nextNoteTime < this.ctx.currentTime + 0.12) {
        const s = this.step % 64;
        const bar = Math.floor(s / 16);
        const stepDur = 60 / this.tempo / 4;

        // Bass on 8th notes
        if (s % 2 === 0) {
          const root = bassRoots[bar];
          const note = (s % 4 === 2) ? root + 7 : root;
          this._musicNote('triangle', N(note), this.nextNoteTime, stepDur * 1.7, 0.22, false);
        }
        // Melody
        const m = melody[s];
        if (m) {
          this._musicNote('square', N(m), this.nextNoteTime, stepDur * 1.45, 0.055, true);
          this._musicNote('triangle', N(m), this.nextNoteTime, stepDur * 1.6, 0.09, true);
        }
        // Percussion
        if (s % 4 === 0) {
          // soft kick
          this._musicNote('sine', 120, this.nextNoteTime, 0.1, 0.24, false);
        }
        this._hat(this.nextNoteTime, s % 2 === 0 ? 0.06 : 0.035);

        this.nextNoteTime += stepDur;
        this.step++;
      }
    }

    setTempo(bpm) {
      this.tempo = Math.max(95, Math.min(150, bpm));
    }
  }

  window.SoundEngine = SoundEngine;
})();
