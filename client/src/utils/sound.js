let audioCtx = null;

function getAudioContext() {
  if (typeof window === 'undefined') return null;
  const Ctx = window.AudioContext || window.webkitAudioContext;
  if (!Ctx) return null;
  if (!audioCtx) {
    audioCtx = new Ctx();
  }
  if (audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

export function isSoundMuted() {
  return localStorage.getItem('soldout_muted') === 'true';
}

export function setSoundMuted(muted) {
  localStorage.setItem('soldout_muted', muted ? 'true' : 'false');
}

function playTone(freq, duration = 0.12, type = 'sine', gainVal = 0.08, delay = 0) {
  if (isSoundMuted()) return;
  const ctx = getAudioContext();
  if (!ctx) return;

  try {
    const start = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, start);
    gain.gain.setValueAtTime(0.001, start);
    gain.gain.exponentialRampToValueAtTime(gainVal, start + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.001, start + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(start);
    osc.stop(start + duration + 0.02);
  } catch {
    // ignore audio autoplay blocks
  }
}

export function playBidSound() {
  playTone(540, 0.09, 'triangle', 0.07, 0);
  playTone(760, 0.11, 'triangle', 0.06, 0.06);
}

export function playSoldSound() {
  // Gavel knock + bright chord
  playTone(150, 0.14, 'square', 0.09, 0);
  playTone(130, 0.14, 'square', 0.08, 0.12);
  playTone(523.25, 0.25, 'triangle', 0.07, 0.24);
  playTone(659.25, 0.28, 'triangle', 0.07, 0.30);
  playTone(783.99, 0.35, 'triangle', 0.08, 0.36);
}

export function playJoinRequestSound() {
  playTone(660, 0.1, 'sine', 0.07, 0);
  playTone(880, 0.16, 'sine', 0.08, 0.1);
}

export function triggerHaptic(pattern = [90, 40, 110]) {
  if (isSoundMuted()) return;
  if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
    try {
      navigator.vibrate(pattern);
    } catch {
      // ignore
    }
  }
}
