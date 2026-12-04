const MUTE_STORAGE_KEY = "nebra_sonar_muted";

let audioCtx = null;
let lastClickMs = 0;
let muted = false;

try {
  muted = localStorage.getItem(MUTE_STORAGE_KEY) === "1";
} catch {}

export function isLockAudioMuted() {
  return muted;
}

export function setLockAudioMuted(nextMuted) {
  muted = Boolean(nextMuted);
  try {
    localStorage.setItem(MUTE_STORAGE_KEY, muted ? "1" : "0");
  } catch {}
  return muted;
}

export function toggleLockAudioMuted() {
  return setLockAudioMuted(!muted);
}

function getAudioContext() {
  const Ctx = window.AudioContext || window.webkitAudioContext;
  if (!Ctx) return null;
  if (!audioCtx) {
    audioCtx = new Ctx();
  }
  return audioCtx;
}

// Must be called inside a direct user tap (e.g. Live Compass button) for iOS Safari
export function unlockLockAudio() {
  const ctx = getAudioContext();
  if (!ctx) return;
  if (ctx.state === "suspended") {
    ctx.resume().catch(() => {});
  }
}

function scheduleSonarPing(ctx, startTime, freqHz, peakGain, decaySec) {
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = "sine";
  osc.frequency.setValueAtTime(freqHz, startTime);
  osc.frequency.exponentialRampToValueAtTime(freqHz * 0.99, startTime + decaySec);

  gain.gain.setValueAtTime(0.0001, startTime);
  gain.gain.linearRampToValueAtTime(peakGain, startTime + 0.008);
  gain.gain.exponentialRampToValueAtTime(0.0001, startTime + decaySec);

  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(startTime);
  osc.stop(startTime + decaySec + 0.02);

  const overtone = ctx.createOscillator();
  const overtoneGain = ctx.createGain();
  overtone.type = "sine";
  overtone.frequency.setValueAtTime(freqHz * 2, startTime);

  overtoneGain.gain.setValueAtTime(0.0001, startTime);
  overtoneGain.gain.linearRampToValueAtTime(peakGain * 0.16, startTime + 0.005);
  overtoneGain.gain.exponentialRampToValueAtTime(0.0001, startTime + decaySec * 0.32);

  overtone.connect(overtoneGain);
  overtoneGain.connect(ctx.destination);
  overtone.start(startTime);
  overtone.stop(startTime + decaySec * 0.36);
}

// Deep mechanical detent click paired with a resonant submarine-style sonar ping
export function playLockClick() {
  if (muted) return;

  const nowMs = performance.now();
  if (nowMs - lastClickMs < 950) return;
  lastClickMs = nowMs;

  const ctx = getAudioContext();
  if (!ctx || ctx.state !== "running") return;

  const t0 = ctx.currentTime;

  // 1. Weighted low-end detent click ("thock")
  const osc = ctx.createOscillator();
  const bodyGain = ctx.createGain();
  osc.type = "triangle";
  osc.frequency.setValueAtTime(185, t0);
  osc.frequency.exponentialRampToValueAtTime(55, t0 + 0.048);

  bodyGain.gain.setValueAtTime(0.001, t0);
  bodyGain.gain.linearRampToValueAtTime(0.24, t0 + 0.004);
  bodyGain.gain.exponentialRampToValueAtTime(0.001, t0 + 0.065);

  osc.connect(bodyGain);
  bodyGain.connect(ctx.destination);
  osc.start(t0);
  osc.stop(t0 + 0.07);

  // 2. Short mechanical click transient
  const bufferSize = Math.floor(ctx.sampleRate * 0.014);
  const noiseBuffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
  const data = noiseBuffer.getChannelData(0);
  for (let i = 0; i < bufferSize; i++) {
    data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (bufferSize * 0.25));
  }

  const noise = ctx.createBufferSource();
  noise.buffer = noiseBuffer;

  const filter = ctx.createBiquadFilter();
  filter.type = "bandpass";
  filter.frequency.setValueAtTime(1150, t0);
  filter.Q.setValueAtTime(2.2, t0);

  const clickGain = ctx.createGain();
  clickGain.gain.setValueAtTime(0.14, t0);
  clickGain.gain.exponentialRampToValueAtTime(0.001, t0 + 0.014);

  noise.connect(filter);
  filter.connect(clickGain);
  clickGain.connect(ctx.destination);
  noise.start(t0);
  noise.stop(t0 + 0.015);

  // 3. Resonant sonar ping (784 Hz / G5) with extended tail & echo
  scheduleSonarPing(ctx, t0 + 0.032, 784, 0.11, 0.68);
  scheduleSonarPing(ctx, t0 + 0.26, 784, 0.026, 0.55);
}
