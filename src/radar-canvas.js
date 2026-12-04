import { azimuthToCardinal, sampleEventTrack } from "./astro-events.js";
import { altitudeLabel, getSkyContextBodies } from "./tonight.js";
import { createCompassController, getAimGuidance } from "./compass.js";
import { unlockLockAudio, playLockClick, isLockAudioMuted, toggleLockAudioMuted } from "./sound.js";

const SOUND_ON_ICON = `<svg width="14" height="14" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 8v4h3.5L11 16V4L6.5 8H3z"/><path d="M14.2 7.2a4 4 0 0 1 0 5.6"/><path d="M16.6 4.8a7.4 7.4 0 0 1 0 10.4"/></svg>`;
const SOUND_OFF_ICON = `<svg width="14" height="14" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 8v4h3.5L11 16V4L6.5 8H3z"/><path d="M14 8l4 4M18 8l-4 4"/></svg>`;

const DEG2RAD = Math.PI / 180;

const COLORS = {
  ringOuter: "rgba(255, 255, 255, 0.14)",
  ringInner: "rgba(255, 255, 255, 0.065)",
  crosshair: "rgba(255, 255, 255, 0.055)",
  label: "#7e8fa9",
  track: "rgba(219, 185, 106, 0.42)",
  trackBelow: "rgba(126, 143, 169, 0.22)",
  gold: "#dbb96a",
  bone: "#f1f4f9",
};

function formatClock(date) {
  return date.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
}

function findPeakIndex(track, targetDate) {
  if (!track.length) return 0;
  if (targetDate) {
    const targetMs = targetDate.getTime();
    let bestIdx = 0;
    let bestDiff = Infinity;
    track.forEach((pt, idx) => {
      const diff = Math.abs(pt.date.getTime() - targetMs);
      if (diff < bestDiff) {
        bestDiff = diff;
        bestIdx = idx;
      }
    });
    return bestIdx;
  }

  let peakIdx = 0;
  track.forEach((pt, idx) => {
    if (pt.altitude > track[peakIdx].altitude) peakIdx = idx;
  });
  return peakIdx;
}

function getLockedVisibilityLine(event, skyCondition) {
  if (event.categoryLabel === "Solar Eclipse") {
    return "LOCKED · SOLAR GLASSES REQUIRED";
  }

  if (!skyCondition) {
    return "LOCKED · ON TARGET";
  }

  if (skyCondition.quality === "poor") {
    return `LOCKED · OBSCURED (${skyCondition.pct}% CLOUDS)`;
  }

  if (skyCondition.quality === "fair") {
    return `LOCKED · PARTLY CLOUDY (${skyCondition.pct}%)`;
  }

  let cue = "VISIBLE";
  if (event.category === "iss") cue = "VISIBLE · MOVING WHITE DOT";
  else if (event.subCategory === "planet") cue = "VISIBLE · STEADY PLANET";
  else if (event.id === "tonight-star-pleiades") cue = "VISIBLE · 7-STAR CLUSTER";
  else if (event.subCategory === "star") cue = "VISIBLE · BRIGHT STAR";
  else if (event.category === "shower") cue = "VISIBLE · SCAN WIDE SKY";
  else if (event.body === "Moon") cue = "VISIBLE · LUNAR TARGET";

  return `LOCKED · ${cue}`;
}

export function mountSkyRadar(container, event, location, skyCondition = null) {
  const isIss = event.category === "iss" && Array.isArray(event.track) && event.track.length > 0;
  const isTonight = Boolean(event.isTonightTarget);
  const track = sampleEventTrack(event, location, 6, 15);
  const peakIndex = isIss ? findPeakIndex(track, null) : findPeakIndex(track, event.date);

  let activeIndex = peakIndex;
  let compassActive = false;
  let headingOffsetDeg = 0;
  let phoneAltitudeDeg = null;
  let isAlignedNow = false;
  let wasAligned = false;
  let lockProximity = 0;
  let displaySize = 260;

  // Cache star-hopping context bodies per timestamp so 60fps compass redraws stay instant
  let cachedContextTime = null;
  let cachedContextBodies = [];

  container.innerHTML = `
    <div class="radar-module">
      <div class="radar-header">
        <span class="mono muted">SKY RADAR</span>
        <span class="mono radar-status" id="radar-status"></span>
      </div>

      <div class="radar-canvas-wrap">
        <canvas class="radar-canvas" aria-label="Polar sky chart showing target direction and altitude"></canvas>
      </div>

      <div class="radar-readout">
        <div class="radar-readout-cell">
          <span class="telemetry-label">Direction</span>
          <span class="telemetry-value" id="radar-az">--</span>
        </div>
        <div class="radar-readout-cell">
          <span class="telemetry-label">Height</span>
          <span class="telemetry-value" id="radar-alt">--</span>
        </div>
        <div class="radar-readout-cell">
          <span class="telemetry-label">Time</span>
          <span class="telemetry-value" id="radar-time">--</span>
        </div>
      </div>

      <div class="radar-scrubber">
        <div class="scrubber-header">
          <span class="mono muted">${isIss ? "PASS TRAJECTORY" : "LOCAL SKY ARC (±6H)"}</span>
          <div class="scrubber-controls">
            <button type="button" class="scrubber-reset mute-btn" id="radar-mute-btn" aria-label="Toggle lock-on sonar sound" aria-pressed="false" title="Toggle lock-on sonar sound"></button>
            <button type="button" class="scrubber-reset compass-btn mono" id="radar-compass-btn" title="Use your phone compass to aim at this target">Live Compass</button>
            <button type="button" class="scrubber-reset mono" id="radar-peak-btn">${isTonight && event.isUpNow ? "Now" : "Peak"}</button>
          </div>
        </div>
        <input
          type="range"
          id="radar-slider"
          min="0"
          max="${Math.max(0, track.length - 1)}"
          value="${peakIndex}"
          aria-label="Scrub event time across the local sky"
        />
        <div class="scrubber-bounds mono muted">
          <span>${track.length ? formatClock(track[0].date) : ""}</span>
          <span>${track.length ? formatClock(track[track.length - 1].date) : ""}</span>
        </div>
      </div>

      <p class="compass-hint" id="radar-hint">Tap <strong>Live Compass</strong> on mobile to aim your phone directly at this target.</p>
      <div class="compass-guidance mono" id="radar-guidance" hidden></div>
    </div>
  `;

  const radarModule = container.querySelector(".radar-module");
  const canvas = container.querySelector(".radar-canvas");
  const ctx = canvas.getContext("2d");
  const statusEl = container.querySelector("#radar-status");
  const azEl = container.querySelector("#radar-az");
  const altEl = container.querySelector("#radar-alt");
  const timeEl = container.querySelector("#radar-time");
  const sliderEl = container.querySelector("#radar-slider");
  const muteBtn = container.querySelector("#radar-mute-btn");
  const peakBtn = container.querySelector("#radar-peak-btn");
  const compassBtn = container.querySelector("#radar-compass-btn");

  function syncMuteButton() {
    if (!muteBtn) return;
    const isMuted = isLockAudioMuted();
    muteBtn.innerHTML = isMuted ? SOUND_OFF_ICON : SOUND_ON_ICON;
    muteBtn.classList.toggle("is-muted", isMuted);
    muteBtn.setAttribute("aria-pressed", String(isMuted));
    muteBtn.setAttribute("title", isMuted ? "Sonar sound muted (tap to unmute)" : "Sonar sound on (tap to mute)");
    muteBtn.setAttribute("aria-label", isMuted ? "Unmute sonar sound" : "Mute sonar sound");
  }
  syncMuteButton();
  const guidanceEl = container.querySelector("#radar-guidance");
  const hintEl = container.querySelector("#radar-hint");

  function projectPoint(azimuth, altitude, cx, cy, radius) {
    const clampedAlt = Math.max(0, Math.min(90, altitude));
    const r = ((90 - clampedAlt) / 90) * radius;
    const relAz = azimuth - (compassActive ? headingOffsetDeg : 0);
    const angle = (relAz - 90) * DEG2RAD;
    return {
      x: cx + r * Math.cos(angle),
      y: cy + r * Math.sin(angle),
    };
  }

  function resizeCanvas() {
    const wrap = container.querySelector(".radar-canvas-wrap");
    if (!wrap) return;
    const width = Math.min(280, Math.max(210, Math.floor(wrap.clientWidth || 260)));
    displaySize = width;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(width * dpr);
    canvas.style.width = `${width}px`;
    canvas.style.height = `${width}px`;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    draw();
  }

  function syncAlignmentState(current) {
    if (!compassActive || phoneAltitudeDeg === null) {
      isAlignedNow = false;
      wasAligned = false;
      lockProximity = 0;
      radarModule.classList.remove("locked", "closing");
      return;
    }

    const g = getAimGuidance(headingOffsetDeg, phoneAltitudeDeg, current.azimuth, current.altitude);
    isAlignedNow = g.aligned;
    lockProximity = g.proximity || 0;
    const isClosing = !isAlignedNow && lockProximity >= 0.45;

    if (isAlignedNow && !wasAligned) {
      playLockClick();
      if (typeof navigator.vibrate === "function") {
        navigator.vibrate([25, 50, 25]);
      }
    }
    wasAligned = isAlignedNow;

    radarModule.classList.toggle("locked", isAlignedNow);
    radarModule.classList.toggle("closing", isClosing);
    guidanceEl.hidden = false;
    guidanceEl.textContent = isAlignedNow
      ? getLockedVisibilityLine(event, skyCondition)
      : g.text;
    guidanceEl.className = isAlignedNow
      ? "compass-guidance mono aligned"
      : isClosing
        ? "compass-guidance mono closing"
        : "compass-guidance mono";
  }

  function getContextForDate(date) {
    const t = date.getTime();
    if (cachedContextTime !== t) {
      cachedContextTime = t;
      cachedContextBodies = getSkyContextBodies(location, date, event);
    }
    return cachedContextBodies;
  }

  function draw() {
    if (!track.length) return;
    const current = track[activeIndex];
    syncAlignmentState(current);

    const size = displaySize;
    const cx = size / 2;
    const cy = size / 2;
    const radius = size / 2 - 24;

    ctx.clearRect(0, 0, size, size);

    // Subtle radial dome depth
    const domeGrad = ctx.createRadialGradient(cx, cy, radius * 0.08, cx, cy, radius);
    domeGrad.addColorStop(0, "rgba(255, 255, 255, 0.035)");
    domeGrad.addColorStop(1, "rgba(7, 11, 20, 0.42)");
    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, Math.PI * 2);
    ctx.fillStyle = domeGrad;
    ctx.fill();

    // Outer horizon ring (0°) — warms smoothly toward gold as you close in
    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, Math.PI * 2);
    if (isAlignedNow) {
      ctx.strokeStyle = COLORS.gold;
      ctx.lineWidth = 2;
    } else if (compassActive && lockProximity > 0) {
      const ringAlpha = (0.18 + lockProximity * 0.52).toFixed(2);
      ctx.strokeStyle = `rgba(219, 185, 106, ${ringAlpha})`;
      ctx.lineWidth = 1 + lockProximity * 0.65;
    } else {
      ctx.strokeStyle = COLORS.ringOuter;
      ctx.lineWidth = 1;
    }
    ctx.stroke();

    // Vertical 12-o'clock sightline — fades in during approach, locks solid on target
    if (isAlignedNow) {
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(cx, cy - radius);
      ctx.strokeStyle = "rgba(219, 185, 106, 0.6)";
      ctx.lineWidth = 1.35;
      ctx.stroke();
    } else if (compassActive && lockProximity > 0.15) {
      ctx.save();
      ctx.setLineDash([3, 4]);
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(cx, cy - radius);
      ctx.strokeStyle = `rgba(219, 185, 106, ${(lockProximity * 0.4).toFixed(2)})`;
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.restore();
    }

    // 30° and 60° altitude rings
    [30, 60].forEach((alt) => {
      const r = ((90 - alt) / 90) * radius;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.strokeStyle = COLORS.ringInner;
      ctx.lineWidth = 1;
      ctx.stroke();

      ctx.font = '10px "JetBrains Mono", monospace';
      ctx.fillStyle = COLORS.label;
      ctx.textAlign = "left";
      ctx.textBaseline = "middle";
      ctx.fillText(`${alt}°`, cx + 4, cy - r + 1);
    });

    // Crosshairs & rotated cardinal markers
    const cardinals = [
      { label: "N", az: 0 },
      { label: "E", az: 90 },
      { label: "S", az: 180 },
      { label: "W", az: 270 },
    ];

    cardinals.forEach((c) => {
      const p1 = projectPoint(c.az, 0, cx, cy, radius);
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(p1.x, p1.y);
      ctx.strokeStyle = COLORS.crosshair;
      ctx.lineWidth = 1;
      ctx.stroke();

      const labelR = radius + 13;
      const relAngle = (c.az - (compassActive ? headingOffsetDeg : 0) - 90) * DEG2RAD;
      const lx = cx + labelR * Math.cos(relAngle);
      const ly = cy + labelR * Math.sin(relAngle);
      ctx.font = '10px "JetBrains Mono", monospace';
      ctx.fillStyle = c.label === "N" ? COLORS.gold : COLORS.label;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(c.label, lx, ly);
    });

    // Star-hopping context anchors (other visible Moon, planets & bright stars at this exact time)
    const targetPos = projectPoint(current.azimuth, Math.max(0, current.altitude), cx, cy, radius);
    const contextBodies = getContextForDate(current.date);
    const placedLabels = [{ x: targetPos.x, y: targetPos.y }];

    contextBodies.forEach((body) => {
      const pos = projectPoint(body.azimuth, body.altitude, cx, cy, radius);
      const isMoon = body.kind === "moon";
      const isPlanet = body.kind === "planet";

      // Draw faint reference dot
      if (isMoon) {
        ctx.beginPath();
        ctx.arc(pos.x, pos.y, 4.5, 0, Math.PI * 2);
        ctx.fillStyle = "rgba(236, 232, 217, 0.16)";
        ctx.fill();
      }

      ctx.beginPath();
      ctx.arc(pos.x, pos.y, isMoon ? 2.6 : isPlanet ? 2.2 : 1.5, 0, Math.PI * 2);
      ctx.fillStyle = isMoon
        ? "rgba(236, 232, 217, 0.72)"
        : isPlanet
          ? "rgba(203, 213, 225, 0.58)"
          : "rgba(148, 163, 184, 0.42)";
      ctx.fill();

      // Label with collision avoidance against active target and higher-priority anchors
      const lx = pos.x + 5;
      const ly = pos.y - 4;
      const collides = placedLabels.some(
        (p) => Math.abs(p.x - lx) < 34 && Math.abs(p.y - ly) < 13
      );
      if (!collides) {
        placedLabels.push({ x: lx, y: ly });
        ctx.font = '9px "JetBrains Mono", monospace';
        ctx.fillStyle = isMoon || isPlanet ? "rgba(203, 213, 225, 0.65)" : "rgba(148, 163, 184, 0.48)";
        ctx.textAlign = pos.x > cx + radius * 0.55 ? "right" : "left";
        ctx.textBaseline = "middle";
        const drawX = pos.x > cx + radius * 0.55 ? pos.x - 5 : lx;
        ctx.fillText(body.label, drawX, ly);
      }
    });

    // Trajectory arc (above-horizon segments)
    ctx.beginPath();
    let drawingSegment = false;
    track.forEach((pt) => {
      if (pt.altitude >= 0) {
        const pos = projectPoint(pt.azimuth, pt.altitude, cx, cy, radius);
        if (!drawingSegment) {
          ctx.moveTo(pos.x, pos.y);
          drawingSegment = true;
        } else {
          ctx.lineTo(pos.x, pos.y);
        }
      } else {
        drawingSegment = false;
      }
    });
    ctx.strokeStyle = COLORS.track;
    ctx.lineWidth = 1.75;
    ctx.stroke();

    // Active target marker
    const isAbove = current.altitude >= 0;

    if (isAbove) {
      if (isAlignedNow) {
        ctx.beginPath();
        ctx.arc(targetPos.x, targetPos.y, 14, 0, Math.PI * 2);
        ctx.strokeStyle = COLORS.gold;
        ctx.lineWidth = 1.75;
        ctx.stroke();

        const tickInner = 11;
        const tickOuter = 19;
        [0, 90, 180, 270].forEach((deg) => {
          const a = deg * DEG2RAD;
          ctx.beginPath();
          ctx.moveTo(targetPos.x + tickInner * Math.cos(a), targetPos.y + tickInner * Math.sin(a));
          ctx.lineTo(targetPos.x + tickOuter * Math.cos(a), targetPos.y + tickOuter * Math.sin(a));
          ctx.strokeStyle = COLORS.gold;
          ctx.lineWidth = 1.5;
          ctx.stroke();
        });

        ctx.beginPath();
        ctx.arc(targetPos.x, targetPos.y, 4.2, 0, Math.PI * 2);
        ctx.fillStyle = COLORS.bone;
        ctx.fill();
      } else {
        if (compassActive && lockProximity > 0) {
          const approachR = 26 - lockProximity * 12;
          const alpha = (0.22 + lockProximity * 0.63).toFixed(2);

          ctx.beginPath();
          ctx.arc(targetPos.x, targetPos.y, approachR, 0, Math.PI * 2);
          ctx.strokeStyle = `rgba(219, 185, 106, ${alpha})`;
          ctx.lineWidth = 1.1 + lockProximity * 0.45;
          ctx.stroke();

          const tickIn = approachR - 2;
          const tickOut = approachR + 5;
          [0, 90, 180, 270].forEach((deg) => {
            const a = deg * DEG2RAD;
            ctx.beginPath();
            ctx.moveTo(targetPos.x + tickIn * Math.cos(a), targetPos.y + tickIn * Math.sin(a));
            ctx.lineTo(targetPos.x + tickOut * Math.cos(a), targetPos.y + tickOut * Math.sin(a));
            ctx.strokeStyle = `rgba(219, 185, 106, ${alpha})`;
            ctx.lineWidth = 1.2;
            ctx.stroke();
          });
        }

        ctx.beginPath();
        ctx.arc(targetPos.x, targetPos.y, 9, 0, Math.PI * 2);
        ctx.strokeStyle = COLORS.gold;
        ctx.lineWidth = 1.25;
        ctx.stroke();

        ctx.beginPath();
        ctx.arc(targetPos.x, targetPos.y, 3.2, 0, Math.PI * 2);
        ctx.fillStyle = COLORS.gold;
        ctx.fill();
      }
    } else {
      ctx.beginPath();
      ctx.arc(targetPos.x, targetPos.y, 4, 0, Math.PI * 2);
      ctx.strokeStyle = COLORS.label;
      ctx.lineWidth = 1.25;
      ctx.stroke();
    }

    // Telemetry readouts
    azEl.textContent = `${Math.round(current.azimuth)}° ${current.cardinal}`;
    altEl.textContent =
      current.altitude >= 0
        ? `${current.altitude.toFixed(1)}° · ${altitudeLabel(current.altitude)}`
        : `${current.altitude.toFixed(1)}°`;
    timeEl.textContent = formatClock(current.date);

    if (compassActive) {
      statusEl.textContent = isAlignedNow
        ? "TARGET LOCKED"
        : `HEADING ${Math.round(headingOffsetDeg)}° ${azimuthToCardinal(headingOffsetDeg)}`;
      statusEl.className = "mono radar-status above";
    } else if (isAbove) {
      statusEl.textContent =
        activeIndex === peakIndex
          ? isTonight && event.isUpNow
            ? "LIVE · ABOVE HORIZON"
            : "PEAK · ABOVE HORIZON"
          : "ABOVE HORIZON";
      statusEl.className = "mono radar-status above";
    } else {
      statusEl.textContent = "BELOW HORIZON";
      statusEl.className = "mono radar-status below";
    }
  }

  const compass = createCompassController({
    onUpdate({ heading, altitude }) {
      headingOffsetDeg = heading;
      phoneAltitudeDeg = altitude;
      draw();
    },
    onUnavailable(msg) {
      compassActive = false;
      compassBtn.classList.remove("active");
      compassBtn.textContent = "Live Compass";
      if (hintEl) hintEl.hidden = true;
      guidanceEl.hidden = false;
      guidanceEl.className = "compass-guidance mono";
      guidanceEl.textContent = msg;
      draw();
    },
  });

  sliderEl.addEventListener("input", () => {
    activeIndex = Number(sliderEl.value);
    draw();
  });

  muteBtn?.addEventListener("click", () => {
    const nowMuted = toggleLockAudioMuted();
    if (!nowMuted) unlockLockAudio();
    syncMuteButton();
  });

  peakBtn.addEventListener("click", () => {
    activeIndex = peakIndex;
    sliderEl.value = String(peakIndex);
    draw();
  });

  compassBtn.addEventListener("click", async () => {
    if (compassActive) {
      compass.stop();
      compassActive = false;
      phoneAltitudeDeg = null;
      compassBtn.classList.remove("active");
      compassBtn.textContent = "Live Compass";
      guidanceEl.hidden = true;
      if (hintEl) hintEl.hidden = false;
      radarModule.classList.remove("locked", "closing");
      draw();
      return;
    }

    unlockLockAudio();
    const started = await compass.start();
    if (started) {
      compassActive = true;
      compassBtn.classList.add("active");
      compassBtn.textContent = "Stop Compass";
      if (hintEl) hintEl.hidden = true;
      guidanceEl.hidden = false;
      guidanceEl.className = "compass-guidance mono";
      guidanceEl.textContent = "CALIBRATING SENSORS...";
      draw();
    }
  });

  const onResize = () => resizeCanvas();
  window.addEventListener("resize", onResize);
  resizeCanvas();

  return {
    destroy() {
      compass.stop();
      window.removeEventListener("resize", onResize);
    },
  };
}
