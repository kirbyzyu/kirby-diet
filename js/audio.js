// =========================================================
// Zero-Asset Web Audio API Synthesizer (iOS Safe & Muteable)
// =========================================================

import { MUTE_STORAGE_KEY } from './config.js';

const BGM_STORAGE_KEY = 'kirby_diet_bgm_v1';

let audioCtx = null;
let pourInterval = null;
let bgmInterval = null;
let bgmStep = 0;

function readMutedPref() {
  try {
    return localStorage.getItem(MUTE_STORAGE_KEY) === 'true';
  } catch {
    return false;
  }
}

function readBgmPref() {
  try {
    const val = localStorage.getItem(BGM_STORAGE_KEY);
    if (val === null) return true;
    return val !== 'false';
  } catch {
    return true;
  }
}

let isMuted = readMutedPref();
let isBgmEnabled = readBgmPref();

export function getMuted() {
  return isMuted;
}

export function setMuted(muted) {
  isMuted = Boolean(muted);
  try {
    localStorage.setItem(MUTE_STORAGE_KEY, String(isMuted));
  } catch {
    // ignore storage errors
  }
  if (isMuted) {
    stopPourSound();
    stopArcadeBgm();
  }
  return isMuted;
}

export function toggleMuted() {
  return setMuted(!isMuted);
}

export function getBgmEnabled() {
  return isBgmEnabled;
}

export function toggleBgmEnabled() {
  isBgmEnabled = !isBgmEnabled;
  try {
    localStorage.setItem(BGM_STORAGE_KEY, String(isBgmEnabled));
  } catch {
    // ignore storage errors
  }
  if (!isBgmEnabled) {
    stopArcadeBgm();
  }
  return isBgmEnabled;
}

function getContext() {
  if (isMuted) return null;
  try {
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    if (!AudioContextClass) return null;
    if (!audioCtx) {
      audioCtx = new AudioContextClass();
    }
    if (audioCtx.state === 'suspended' && typeof audioCtx.resume === 'function') {
      audioCtx.resume().catch(() => {});
    }
    return audioCtx;
  } catch {
    return null;
  }
}

function playTone({ freq = 520, endFreq = 680, duration = 0.08, type = 'sine', gainPeak = 0.08, delay = 0 }) {
  const ctx = getContext();
  if (!ctx) return;
  try {
    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (endFreq !== freq) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), now + duration);
    }
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(gainPeak, now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  } catch {
    // ignore Web Audio failures in restricted browsers
  }
}

export function playPop() {
  playTone({ freq: 440, endFreq: 720, duration: 0.075, type: 'sine', gainPeak: 0.07 });
}

export function playPet() {
  playTone({ freq: 560, endFreq: 840, duration: 0.09, type: 'triangle', gainPeak: 0.07 });
  playTone({ freq: 760, endFreq: 980, duration: 0.08, type: 'sine', gainPeak: 0.05, delay: 0.05 });
}

export function startPourSound() {
  if (isMuted || pourInterval) return;
  const triggerBubble = () => {
    const base = 320 + Math.random() * 260;
    playTone({ freq: base, endFreq: base * 1.45, duration: 0.075, type: 'sine', gainPeak: 0.05 });
  };
  triggerBubble();
  pourInterval = setInterval(triggerBubble, 110);
}

export function stopPourSound() {
  if (pourInterval) {
    clearInterval(pourInterval);
    pourInterval = null;
  }
}

export function playChime() {
  const notes = [659.25, 783.99, 1046.5];
  notes.forEach((f, idx) => {
    playTone({ freq: f, endFreq: f, duration: 0.14, type: 'triangle', gainPeak: 0.075, delay: idx * 0.075 });
  });
}

export function playInhale() {
  playTone({ freq: 240, endFreq: 760, duration: 0.34, type: 'sine', gainPeak: 0.07 });
  playTone({ freq: 380, endFreq: 920, duration: 0.28, type: 'triangle', gainPeak: 0.04, delay: 0.08 });
}

export function playFanfare() {
  const notes = [523.25, 659.25, 783.99, 1046.5, 1318.5];
  notes.forEach((f, idx) => {
    playTone({
      freq: f,
      endFreq: f * 1.01,
      duration: idx === notes.length - 1 ? 0.32 : 0.13,
      type: 'triangle',
      gainPeak: 0.085,
      delay: idx * 0.085
    });
  });
}

// =========================================================
// Phase 3: Kirby Arcade Synthesized SFX
// =========================================================

export function playJump() {
  playTone({ freq: 340, endFreq: 760, duration: 0.11, type: 'square', gainPeak: 0.045 });
  playTone({ freq: 520, endFreq: 980, duration: 0.09, type: 'triangle', gainPeak: 0.055, delay: 0.03 });
}

export function playFloat() {
  playTone({ freq: 440, endFreq: 660, duration: 0.085, type: 'sine', gainPeak: 0.055 });
  playTone({ freq: 580, endFreq: 740, duration: 0.065, type: 'triangle', gainPeak: 0.035, delay: 0.025 });
}

export function playSpit() {
  playTone({ freq: 760, endFreq: 260, duration: 0.12, type: 'square', gainPeak: 0.05 });
  playTone({ freq: 880, endFreq: 1320, duration: 0.09, type: 'triangle', gainPeak: 0.055, delay: 0.03 });
}

export function playCollect() {
  playTone({ freq: 987.77, endFreq: 987.77, duration: 0.075, type: 'square', gainPeak: 0.045 });
  playTone({ freq: 1318.51, endFreq: 1318.51, duration: 0.14, type: 'triangle', gainPeak: 0.06, delay: 0.065 });
}

export function playHit() {
  playTone({ freq: 260, endFreq: 95, duration: 0.18, type: 'sawtooth', gainPeak: 0.065 });
  playTone({ freq: 180, endFreq: 75, duration: 0.16, type: 'square', gainPeak: 0.04, delay: 0.03 });
}

export function playGameOver() {
  const notes = [523.25, 493.88, 440, 349.23];
  notes.forEach((f, idx) => {
    playTone({
      freq: f,
      endFreq: idx === notes.length - 1 ? f * 0.92 : f,
      duration: idx === notes.length - 1 ? 0.34 : 0.14,
      type: 'triangle',
      gainPeak: 0.07,
      delay: idx * 0.13
    });
  });
}

export function playBossHit() {
  playTone({ freq: 230, endFreq: 85, duration: 0.15, type: 'sawtooth', gainPeak: 0.06 });
  playTone({ freq: 480, endFreq: 190, duration: 0.11, type: 'square', gainPeak: 0.04, delay: 0.02 });
}

export function playCombo(comboCount = 2) {
  const step = Math.max(0, Math.min(8, Math.round(Number(comboCount) || 2) - 2));
  const base = 523.25 * Math.pow(1.06, step);
  playTone({ freq: base, endFreq: base * 1.12, duration: 0.075, type: 'triangle', gainPeak: 0.055 });
  playTone({ freq: base * 1.25, endFreq: base * 1.5, duration: 0.1, type: 'sine', gainPeak: 0.06, delay: 0.045 });
}

export function playCopyTransform() {
  const notes = [523.25, 659.25, 783.99, 1046.5, 1318.51];
  notes.forEach((f, idx) => {
    playTone({
      freq: f,
      endFreq: f * 1.04,
      duration: idx === notes.length - 1 ? 0.18 : 0.085,
      type: idx % 2 === 0 ? 'triangle' : 'sine',
      gainPeak: 0.075,
      delay: idx * 0.045
    });
  });
}

export function playBubbleShot() {
  playTone({ freq: 380, endFreq: 860, duration: 0.1, type: 'sine', gainPeak: 0.065 });
  playTone({ freq: 620, endFreq: 1120, duration: 0.075, type: 'triangle', gainPeak: 0.045, delay: 0.03 });
}

export function playFireDash() {
  playTone({ freq: 210, endFreq: 540, duration: 0.14, type: 'sawtooth', gainPeak: 0.055 });
  playTone({ freq: 420, endFreq: 160, duration: 0.18, type: 'square', gainPeak: 0.04, delay: 0.04 });
}

export function playSwordSlash() {
  playTone({ freq: 920, endFreq: 320, duration: 0.09, type: 'sawtooth', gainPeak: 0.05 });
  playTone({ freq: 1240, endFreq: 680, duration: 0.1, type: 'triangle', gainPeak: 0.055, delay: 0.02 });
}

// =========================================================
// Zero-Asset 8-Bit Kirby-Style Looping BGM Controller
// =========================================================
const BGM_THEMES = {
  cwb_neon: {
    stepMs: 175,
    leadType: 'triangle',
    leadGain: 0.028,
    bassGain: 0.015,
    melody: [
      523.25, 659.25, 783.99, 659.25, 880.0, 783.99, 659.25, 587.33,
      523.25, 587.33, 659.25, 783.99, 659.25, 587.33, 523.25, 0,
      659.25, 783.99, 880.0, 1046.5, 880.0, 783.99, 659.25, 783.99,
      698.46, 659.25, 587.33, 659.25, 523.25, 392.0, 523.25, 0
    ],
    bass: [
      261.63, 0, 392.0, 0, 220.0, 0, 329.63, 0,
      174.61, 0, 261.63, 0, 196.0, 0, 246.94, 0,
      261.63, 0, 329.63, 0, 220.0, 0, 329.63, 0,
      174.61, 0, 196.0, 0, 261.63, 0, 196.0, 0
    ]
  },
  wfh_kitchen: {
    stepMs: 180,
    leadType: 'triangle',
    leadGain: 0.026,
    bassGain: 0.015,
    melody: [
      587.33, 659.25, 739.99, 880.0, 739.99, 659.25, 587.33, 493.88,
      440.0, 587.33, 659.25, 739.99, 659.25, 587.33, 493.88, 0,
      587.33, 739.99, 880.0, 987.77, 880.0, 739.99, 659.25, 739.99,
      659.25, 587.33, 554.37, 587.33, 739.99, 587.33, 440.0, 0
    ],
    bass: [
      293.66, 0, 440.0, 0, 246.94, 0, 369.99, 0,
      220.0, 0, 329.63, 0, 246.94, 0, 293.66, 0,
      293.66, 0, 369.99, 0, 246.94, 0, 369.99, 0,
      220.0, 0, 277.18, 0, 293.66, 0, 220.0, 0
    ]
  },
  midnight_neon: {
    stepMs: 165,
    leadType: 'triangle',
    leadGain: 0.027,
    bassGain: 0.016,
    melody: [
      440.0, 523.25, 659.25, 587.33, 523.25, 493.88, 440.0, 392.0,
      440.0, 523.25, 659.25, 783.99, 659.25, 587.33, 523.25, 0,
      659.25, 783.99, 880.0, 783.99, 659.25, 587.33, 523.25, 587.33,
      659.25, 523.25, 493.88, 392.0, 440.0, 523.25, 440.0, 0
    ],
    bass: [
      220.0, 0, 329.63, 0, 196.0, 0, 293.66, 0,
      174.61, 0, 261.63, 0, 196.0, 0, 246.94, 0,
      220.0, 0, 329.63, 0, 196.0, 0, 293.66, 0,
      174.61, 0, 196.0, 0, 220.0, 0, 164.81, 0
    ]
  },
  harbour_sunset: {
    stepMs: 170,
    leadType: 'triangle',
    leadGain: 0.027,
    bassGain: 0.015,
    melody: [
      392.0, 493.88, 587.33, 783.99, 659.25, 587.33, 493.88, 587.33,
      392.0, 493.88, 659.25, 783.99, 739.99, 659.25, 587.33, 0,
      783.99, 880.0, 987.77, 880.0, 783.99, 659.25, 587.33, 659.25,
      587.33, 493.88, 440.0, 493.88, 587.33, 493.88, 392.0, 0
    ],
    bass: [
      196.0, 0, 293.66, 0, 164.81, 0, 246.94, 0,
      130.81, 0, 196.0, 0, 146.83, 0, 220.0, 0,
      196.0, 0, 293.66, 0, 164.81, 0, 246.94, 0,
      130.81, 0, 146.83, 0, 196.0, 0, 146.83, 0
    ]
  }
};

export function stopArcadeBgm() {
  if (bgmInterval) {
    clearInterval(bgmInterval);
    bgmInterval = null;
  }
  bgmStep = 0;
}

export function startArcadeBgm(theme = 'cwb_neon') {
  stopArcadeBgm();
  if (isMuted || !isBgmEnabled) return false;

  const pattern = BGM_THEMES[theme] || BGM_THEMES.cwb_neon;
  const playCurrentStep = () => {
    if (isMuted || !isBgmEnabled) {
      stopArcadeBgm();
      return;
    }
    const idx = bgmStep % pattern.melody.length;
    const leadFreq = pattern.melody[idx];
    const bassFreq = pattern.bass[idx];
    if (leadFreq > 0) {
      playTone({
        freq: leadFreq,
        endFreq: leadFreq,
        duration: (pattern.stepMs / 1000) * 0.84,
        type: pattern.leadType,
        gainPeak: pattern.leadGain
      });
    }
    if (bassFreq > 0) {
      playTone({
        freq: bassFreq,
        endFreq: bassFreq,
        duration: (pattern.stepMs / 1000) * 1.35,
        type: 'sine',
        gainPeak: pattern.bassGain
      });
    }
    bgmStep = (bgmStep + 1) % pattern.melody.length;
  };

  playCurrentStep();
  bgmInterval = setInterval(playCurrentStep, pattern.stepMs);
  return true;
}


