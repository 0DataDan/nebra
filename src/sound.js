let audioCtx = null;
let lastClickMs = 0;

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

function scheduleRadarPip(ctx, startTime, freqHz, duration = 0.036, peakGain = 0.09) {
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();

  osc.type = "sine";
  osc.frequency.setValueAtTime(freqHz, startTime);

  gain.gain.setValueAtTime(0.0001, startTime);
  gain.gain.linearRampToValueAtTime(peakGain, startTime + 0.004);
  gain.gain.setValueAtTime(peakGain, startTime + duration - 0.01);
  gain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);

  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(startTime);
  osc.stop(startTime + duration + 0.005);
}

// Deep mechanical detent click followed by two short navigational radar pips
export function playLockClick() {
  const nowMs = performance.now();
  if (nowMs - lastClickMs < 700) return;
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

  // 2. Short 12ms mechanical click transient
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

  // 3. Dual navigational radar pips (A5 -> D6, crisp & restrained)
  scheduleRadarPip(ctx, t0 + 0.045, 880, 0.035, 0.085);
  scheduleRadarPip(ctx, t0 + 0.115, 1175, 0.042, 0.095);
}
