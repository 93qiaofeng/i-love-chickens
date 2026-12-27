(function (globalScope) {
  'use strict';

  // Procedural WebAudio sound effects compatible with both WeChat Mini Game (wx.createWebAudioContext) and Browser
  class SoundManager {
    constructor() {
      this.ctx = null;
      this.muted = false;
    }

    ensureContext() {
      if (this.muted) return null;
      if (!this.ctx) {
        try {
          if (typeof wx !== 'undefined' && typeof wx.createWebAudioContext === 'function') {
            this.ctx = wx.createWebAudioContext();
          } else if (typeof AudioContext !== 'undefined') {
            this.ctx = new AudioContext();
          } else if (typeof webkitAudioContext !== 'undefined') {
            this.ctx = new webkitAudioContext();
          }
        } catch (e) {
          this.ctx = null;
        }
      }
      if (this.ctx && this.ctx.state === 'suspended' && typeof this.ctx.resume === 'function') {
        try { this.ctx.resume(); } catch (e) {}
      }
      return this.ctx;
    }

    playTone(freqStart, freqEnd, duration, type, volume, delay) {
      const ctx = this.ensureContext();
      if (!ctx) return;
      try {
        const now = ctx.currentTime + (delay || 0);
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = type || 'sine';
        osc.frequency.setValueAtTime(freqStart, now);
        if (freqEnd && freqEnd !== freqStart) {
          osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), now + duration);
        }
        gain.gain.setValueAtTime(0.001, now);
        gain.gain.linearRampToValueAtTime(volume || 0.12, now + Math.min(0.02, duration * 0.25));
        gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now);
        osc.stop(now + duration + 0.02);
      } catch (e) {}
    }

    playCluck(isRooster, isChick) {
      if (isChick) {
        this.playTone(1350, 1750, 0.08, 'sine', 0.1, 0);
        this.playTone(1420, 1820, 0.08, 'sine', 0.09, 0.11);
        return;
      }
      if (isRooster) {
        this.playTone(520, 740, 0.12, 'sawtooth', 0.08, 0);
        this.playTone(680, 920, 0.14, 'triangle', 0.09, 0.13);
        this.playTone(900, 620, 0.32, 'sawtooth', 0.08, 0.28);
        return;
      }
      this.playTone(460, 620, 0.07, 'triangle', 0.11, 0);
      this.playTone(580, 420, 0.09, 'triangle', 0.1, 0.09);
      this.playTone(520, 680, 0.1, 'triangle', 0.11, 0.2);
    }

    playFlap() {
      this.playTone(220, 110, 0.08, 'triangle', 0.09, 0);
      this.playTone(260, 120, 0.08, 'triangle', 0.08, 0.09);
      this.playTone(240, 100, 0.09, 'triangle', 0.07, 0.18);
    }

    playPoop() {
      this.playTone(280, 95, 0.14, 'sine', 0.12, 0);
      this.playTone(140, 70, 0.08, 'triangle', 0.08, 0.1);
    }

    playEgg() {
      this.playTone(523, 659, 0.1, 'sine', 0.11, 0);
      this.playTone(659, 880, 0.14, 'sine', 0.12, 0.1);
    }

    playCoin() {
      this.playTone(987, 1318, 0.08, 'sine', 0.1, 0);
      this.playTone(1318, 1760, 0.16, 'sine', 0.11, 0.08);
    }

    playBark() {
      this.playTone(360, 520, 0.07, 'sawtooth', 0.07, 0);
      this.playTone(500, 260, 0.08, 'triangle', 0.08, 0.06);
    }

    playMeow() {
      this.playTone(560, 790, 0.12, 'sine', 0.09, 0);
      this.playTone(790, 510, 0.22, 'triangle', 0.08, 0.11);
    }

    playClick() {
      this.playTone(620, 740, 0.04, 'sine', 0.06, 0);
    }

    playHatch() {
      this.playTone(523, 523, 0.09, 'triangle', 0.1, 0);
      this.playTone(659, 659, 0.09, 'triangle', 0.1, 0.1);
      this.playTone(784, 784, 0.09, 'triangle', 0.1, 0.2);
      this.playTone(1046, 1175, 0.22, 'sine', 0.12, 0.3);
    }
  }

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = SoundManager;
  } else {
    globalScope.__G = globalScope.__G || {};
    globalScope.__G.sound = SoundManager;
  }
})(typeof window !== 'undefined' ? window : globalThis);
