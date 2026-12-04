import { azimuthToCardinal, sampleEventTrack } from "./astro-events.js";
import { createCompassController, getAimGuidance } from "./compass.js";
import { unlockLockAudio, playLockClick } from "./sound.js";

const BASE_COLORS = {
  bg: "#0d1422",
  disc: "#121b2d",
  ringOuter: "#3c547d",
  ringInner: "rgba(255, 255, 255, 0.065)",
  crosshair: "rgba(255, 255, 255, 0.055)",
  tick: "#314569",
  labelMuted: "#7e8fa9",
  labelLight: "#a7b4c9",
  gold: "#dbb96a",
  goldDim: "#9a8148",
  verdigris: "#4f7a6e",
  bone: "#f1f4f9",
};

const NIGHT_COLORS = {
  bg: "#080202",
  ringOuter: "rgba(255, 77, 77, 0.24)",
  ringInner: "rgba(255, 77, 77, 0.11)",
  crosshair: "rgba(255, 77, 77, 0.09)",
  label: "#9e3b3b",
  muted: "#9e3b3b",
  track: "rgba(255, 77, 77, 0.34)",
  trackBelow: "rgba(255, 77, 77, 0.14)",
  gold: "#ff4d4d",
  accent: "#ff4d4d",
  bone: "#ff8585",
  text: "#e85d5d",
};

function isNightTheme() {
  return document.documentElement.dataset.theme === "night";
}

const COLORS = new Proxy(BASE_COLORS, {
  get(target, prop) {
    if (isNightTheme()) {
      return prop in NIGHT_COLORS ? NIGHT_COLORS[prop] : "#d94545";
    }
    return target[prop];
  },
});

const DEG2RAD = Math.PI / 180;

function polarToCanvas(azimuthDeg, altitudeDeg, cx, cy, radius, headingOffsetDeg = 0) {
  const clampedAlt = Math.max(0, Math.min(90, altitudeDeg));
  const r = radius * ((90 - clampedAlt) / 90);
  const angle = (azimuthDeg - headingOffsetDeg - 90) * DEG2RAD;
  return {
    x: cx + r * Math.cos(angle),
    y: cy + r * Math.sin(angle),
  };
}

function findPeakIndex(track, targetDate) {
  if (!track.length) return 0;
  if (targetDate) {
    let bestIdx = 0;
    let bestDiff = Infinity;
    track.forEach((pt, i) => {
      const diff = Math.abs(pt.date.getTime() - targetDate.getTime());
      if (diff < bestDiff) {
        bestDiff = diff;
        bestIdx = i;
      }
    });
    return bestIdx;
  }
  let peakIdx = 0;
  track.forEach((pt, i) => {
    if (pt.altitude > track[peakIdx].altitude) peakIdx = i;
  });
  return peakIdx;
}

function formatShortTime(date) {
  return date.toLocaleTimeString([], {
    hour: "numeric",
    minute: "2-digit",
  });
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
  let headingOffsetDeg = 0;
  let phoneAltitudeDeg = null;
  let compassActive = false;
  let isAlignedNow = false;
  let wasAligned = false;

  container.innerHTML = `
    <div class="radar-module">
      <div class="radar-header">
        <span class="mono radar-title">SKY RADAR</span>
        <span class="mono radar-status" id="radar-status-label"></span>
      </div>

      <div class="radar-canvas-wrap">
        <canvas class="radar-canvas" width="320" height="320" aria-label="Polar sky chart showing azimuth and altitude"></canvas>
      </div>

      <div id="compass-guidance" class="compass-guidance mono" hidden></div>

      <div class="radar-readout mono">
        <div>
          <span class="radar-key">AZIMUTH</span>
          <span class="radar-val" id="radar-az-val">—</span>
        </div>
        <div>
          <span class="radar-key">ALTITUDE</span>
          <span class="radar-val" id="radar-alt-val">—</span>
        </div>
        <div>
          <span class="radar-key">TIME</span>
          <span class="radar-val" id="radar-time-val">—</span>
        </div>
      </div>

      <div class="scrubber-wrap">
        <div class="scrubber-top">
          <span class="mono muted">${isIss ? "PASS TIMELINE" : "LOCAL SKY ARC (±6H)"}</span>
          <div class="radar-controls">
            <button type="button" class="scrubber-reset compass-btn mono" id="radar-compass-btn">Live Compass</button>
            <button type="button" class="scrubber-reset mono" id="radar-peak-btn">${isTonight && event.isUpNow ? "Now" : "Peak"}</button>
          </div>
        </div>
        <input
          type="range"
          class="scrubber-input"
          id="radar-scrubber"
          min="0"
          max="${Math.max(0, track.length - 1)}"
          value="${activeIndex}"
          aria-label="Scrub event time across the sky"
        />
        <div class="scrubber-bounds mono muted">
          <span>${formatShortTime(track[0].date)}</span>
          <span>${formatShortTime(track[track.length - 1].date)}</span>
        </div>
      </div>
    </div>
  `;

  const radarModule = container.querySelector(".radar-module");
  const canvas = container.querySelector(".radar-canvas");
  const ctx = canvas.getContext("2d");
  const scrubber = container.querySelector("#radar-scrubber");
  const peakBtn = container.querySelector("#radar-peak-btn");
  const compassBtn = container.querySelector("#radar-compass-btn");
  const guidanceEl = container.querySelector("#compass-guidance");
  const statusEl = container.querySelector("#radar-status-label");
  const azEl = container.querySelector("#radar-az-val");
  const altEl = container.querySelector("#radar-alt-val");
  const timeEl = container.querySelector("#radar-time-val");

  function syncAlignmentState(current) {
    if (!compassActive || phoneAltitudeDeg === null) {
      isAlignedNow = false;
      wasAligned = false;
      radarModule.classList.remove("locked");
      return;
    }

    const g = getAimGuidance(headingOffsetDeg, phoneAltitudeDeg, current.azimuth, current.altitude);
    isAlignedNow = g.aligned;

    if (isAlignedNow && !wasAligned) {
      playLockClick();
      if (typeof navigator.vibrate === "function") {
        navigator.vibrate([25, 50, 25]);
      }
    }
    wasAligned = isAlignedNow;

    radarModule.classList.toggle("locked", isAlignedNow);
    guidanceEl.hidden = false;
    guidanceEl.textContent = isAlignedNow
      ? getLockedVisibilityLine(event, skyCondition)
      : g.text;
    guidanceEl.className = isAlignedNow ? "compass-guidance mono aligned" : "compass-guidance mono";
  }

  function draw() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const displaySize = Math.min(container.clientWidth || 300, 320);
    if (canvas.width !== Math.round(displaySize * dpr)) {
      canvas.width = Math.round(displaySize * dpr);
      canvas.height = Math.round(displaySize * dpr);
      canvas.style.width = `${displaySize}px`;
      canvas.style.height = `${displaySize}px`;
    }

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const current = track[activeIndex];
    syncAlignmentState(current);

    const size = displaySize;
    const cx = size / 2;
    const cy = size / 2;
    const radius = size * 0.39;

    ctx.clearRect(0, 0, size, size);

    // Disc base
    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, Math.PI * 2);
    ctx.fillStyle = COLORS.disc;
    ctx.fill();

    // Inner altitude rings (30° and 60°)
    [30, 60].forEach((alt) => {
      const r = radius * ((90 - alt) / 90);
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.strokeStyle = COLORS.ringInner;
      ctx.lineWidth = 1;
      ctx.stroke();
    });

    // Crosshairs
    [0, 90].forEach((deg) => {
      const a1 = (deg - headingOffsetDeg - 90) * DEG2RAD;
      const a2 = a1 + Math.PI;
      ctx.beginPath();
      ctx.moveTo(cx + radius * Math.cos(a1), cy + radius * Math.sin(a1));
      ctx.lineTo(cx + radius * Math.cos(a2), cy + radius * Math.sin(a2));
      ctx.strokeStyle = COLORS.crosshair;
      ctx.lineWidth = 1;
      ctx.stroke();
    });

    // Horizon degree ticks
    for (let deg = 0; deg < 360; deg += 15) {
      const a = (deg - headingOffsetDeg - 90) * DEG2RAD;
      const isMajor = deg % 45 === 0;
      const inner = radius - (isMajor ? 6 : 3);
      ctx.beginPath();
      ctx.moveTo(cx + inner * Math.cos(a), cy + inner * Math.sin(a));
      ctx.lineTo(cx + radius * Math.cos(a), cy + radius * Math.sin(a));
      ctx.strokeStyle = isMajor ? COLORS.ringOuter : COLORS.tick;
      ctx.lineWidth = 1;
      ctx.stroke();
    }

    // Subtle radial dome depth
    const domeGrad = ctx.createRadialGradient(cx, cy, radius * 0.08, cx, cy, radius);
    domeGrad.addColorStop(0, isNightTheme() ? "rgba(255, 65, 65, 0.06)" : "rgba(255, 255, 255, 0.035)");
    domeGrad.addColorStop(1, isNightTheme() ? "rgba(8, 2, 2, 0.65)" : "rgba(7, 11, 20, 0.42)");
    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, Math.PI * 2);
    ctx.fillStyle = domeGrad;
    ctx.fill();

    // Outer horizon ring (0°) — snaps to solid gold on Compass Lock
    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, Math.PI * 2);
    ctx.strokeStyle = isAlignedNow ? COLORS.gold : COLORS.ringOuter;
    ctx.lineWidth = isAlignedNow ? 2 : 1;
    ctx.stroke();

    // Vertical 12-o'clock sightline on Compass Lock
    if (isAlignedNow) {
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(cx, cy - radius);
      ctx.strokeStyle = isNightTheme() ? "rgba(255, 77, 77, 0.55)" : "rgba(219, 185, 106, 0.55)";
      ctx.lineWidth = 1.25;
      ctx.stroke();
    }

    // Fixed 12-o'clock heading lubber mark when Live Compass is active
    if (compassActive) {
      ctx.beginPath();
      ctx.moveTo(cx, cy - radius - 2);
      ctx.lineTo(cx - 4.5, cy - radius - 9);
      ctx.lineTo(cx + 4.5, cy - radius - 9);
      ctx.closePath();
      ctx.fillStyle = COLORS.gold;
      ctx.fill();
    }

    // Altitude ring degree labels
    ctx.font = '500 9px "JetBrains Mono", monospace';
    ctx.fillStyle = COLORS.labelMuted;
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    [30, 60].forEach((alt) => {
      const r = radius * ((90 - alt) / 90);
      ctx.fillText(`${alt}°`, cx + 4, cy - r + 7);
    });

    // Cardinal labels (N, E, S, W)
    const cardinals = [
      { label: "N", deg: 0, color: COLORS.gold },
      { label: "E", deg: 90, color: COLORS.labelLight },
      { label: "S", deg: 180, color: COLORS.labelLight },
      { label: "W", deg: 270, color: COLORS.labelLight },
    ];
    ctx.font = '500 11px "JetBrains Mono", monospace';
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    cardinals.forEach((c) => {
      const a = (c.deg - headingOffsetDeg - 90) * DEG2RAD;
      const lx = cx + (radius + 17) * Math.cos(a);
      const ly = cy + (radius + 17) * Math.sin(a);
      ctx.fillStyle = c.color;
      ctx.fillText(c.label, lx, ly);
    });

    // Trajectory arc (above-horizon segments)
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, Math.PI * 2);
    ctx.clip();

    ctx.beginPath();
    let drawing = false;
    track.forEach((pt) => {
      if (pt.altitude >= 0) {
        const pos = polarToCanvas(pt.azimuth, pt.altitude, cx, cy, radius, headingOffsetDeg);
        if (!drawing) {
          ctx.moveTo(pos.x, pos.y);
          drawing = true;
        } else {
          ctx.lineTo(pos.x, pos.y);
        }
      } else {
        drawing = false;
      }
    });
    ctx.strokeStyle = isIss ? COLORS.gold : COLORS.goldDim;
    ctx.lineWidth = isIss ? 1.75 : 1.35;
    ctx.stroke();

    if (isIss && track.length >= 2) {
      const startPt = polarToCanvas(
        track[0].azimuth,
        track[0].altitude,
        cx,
        cy,
        radius,
        headingOffsetDeg
      );
      const endPt = polarToCanvas(
        track[track.length - 1].azimuth,
        track[track.length - 1].altitude,
        cx,
        cy,
        radius,
        headingOffsetDeg
      );

      [
        { pt: startPt, text: "IN" },
        { pt: endPt, text: "OUT" },
      ].forEach(({ pt, text }) => {
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, 2.5, 0, Math.PI * 2);
        ctx.fillStyle = COLORS.bone;
        ctx.fill();
        ctx.font = '500 9px "JetBrains Mono", monospace';
        ctx.fillStyle = COLORS.labelLight;
        ctx.fillText(text, pt.x, pt.y - 9);
      });
    }
    ctx.restore();

    // Active scrubbed point
    const isAbove = current.altitude >= 0;
    const targetPos = polarToCanvas(
      current.azimuth,
      current.altitude,
      cx,
      cy,
      radius,
      headingOffsetDeg
    );

    const rimPos = polarToCanvas(current.azimuth, 0, cx, cy, radius, headingOffsetDeg);
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(rimPos.x, rimPos.y);
    ctx.strokeStyle = isAbove ? "rgba(219, 185, 106, 0.32)" : "rgba(108, 125, 119, 0.25)";
    ctx.lineWidth = 1;
    ctx.stroke();

    if (isAbove) {
      if (isAlignedNow) {
        // Mechanical lock-on outer ring + 4 crosshair ticks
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
      ctx.save();
      ctx.setLineDash([2, 2]);
      ctx.beginPath();
      ctx.arc(targetPos.x, targetPos.y, 7, 0, Math.PI * 2);
      ctx.strokeStyle = COLORS.labelMuted;
      ctx.lineWidth = 1.25;
      ctx.stroke();
      ctx.restore();
    }

    // Zenith center dot
    ctx.beginPath();
    ctx.arc(cx, cy, 1.8, 0, Math.PI * 2);
    ctx.fillStyle = COLORS.ringOuter;
    ctx.fill();

    // Update readouts
    const cardinal = current.cardinal || azimuthToCardinal(current.azimuth);
    azEl.textContent = `${Math.round(current.azimuth)}° ${cardinal}`;
    altEl.textContent = `${current.altitude.toFixed(1)}°`;
    timeEl.textContent = formatShortTime(current.date);

    if (compassActive) {
      statusEl.textContent = isAlignedNow
        ? "TARGET LOCKED"
        : `HEADING ${Math.round(headingOffsetDeg)}° ${azimuthToCardinal(headingOffsetDeg)}`;
      statusEl.className = "mono radar-status above";
    } else if (isAbove) {
      statusEl.textContent = activeIndex === peakIndex ? (isTonight && event.isUpNow ? "LIVE · ABOVE HORIZON" : "PEAK · ABOVE HORIZON") : "ABOVE HORIZON";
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
      const onThemeChange = () => draw();
  window.addEventListener("nebra-theme-change", onThemeChange);
  draw();
    },
    onUnavailable(reason) {
      compassActive = false;
      headingOffsetDeg = 0;
      phoneAltitudeDeg = null;
      compassBtn.textContent = "Live Compass";
      compassBtn.classList.remove("active");
      guidanceEl.hidden = false;
      guidanceEl.className = "compass-guidance mono muted";
      guidanceEl.textContent = reason;
      draw();
    },
  });

  compassBtn.addEventListener("click", async () => {
    if (compassActive) {
      compass.stop();
      compassActive = false;
      headingOffsetDeg = 0;
      phoneAltitudeDeg = null;
      compassBtn.textContent = "Live Compass";
      compassBtn.classList.remove("active");
      guidanceEl.hidden = true;
      draw();
      return;
    }

    guidanceEl.hidden = false;
    guidanceEl.className = "compass-guidance mono muted";
    guidanceEl.textContent = "CALIBRATING ORIENTATION SENSOR...";

    unlockLockAudio();
    const started = await compass.start();
    if (started) {
      compassActive = true;
      compassBtn.textContent = "Stop Compass";
      compassBtn.classList.add("active");
      draw();
    }
  });

  scrubber.addEventListener("input", (e) => {
    activeIndex = Number(e.target.value);
    draw();
  });

  peakBtn.addEventListener("click", () => {
    activeIndex = peakIndex;
    scrubber.value = String(peakIndex);
    draw();
  });

  draw();

  return {
    setHeading(deg) {
      headingOffsetDeg = deg;
      draw();
    },
    redraw: draw,
    destroy() {
      window.removeEventListener("nebra-theme-change", onThemeChange);
      compass.stop();
    },
  };
}
