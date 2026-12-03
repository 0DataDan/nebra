import { azimuthToCardinal, sampleBodyTrack } from "./astro-events.js";

const COLORS = {
  bg: "#0b1110",
  disc: "#0f1715",
  ringOuter: "#354c46",
  ringInner: "#1e2c28",
  crosshair: "#1a2623",
  tick: "#2c3f3a",
  labelMuted: "#6c7d77",
  labelLight: "#98a8a2",
  gold: "#c7ad69",
  goldDim: "#8c7846",
  verdigris: "#4f7a6e",
  bone: "#e8e4d9",
};

const DEG2RAD = Math.PI / 180;

function polarToCanvas(azimuthDeg, altitudeDeg, cx, cy, radius, headingOffsetDeg = 0) {
  const clampedAlt = Math.max(0, Math.min(90, altitudeDeg));
  const r = radius * ((90 - clampedAlt) / 90);
  // 0° North = top (-90° in canvas radians), clockwise toward East (90°)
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

export function mountSkyRadar(container, event, location) {
  const isIss = event.category === "iss" && Array.isArray(event.track) && event.track.length > 0;
  const track = isIss
    ? event.track
    : sampleBodyTrack(event.body || "Moon", event.date, location, 6, 15);

  const peakIndex = isIss ? findPeakIndex(track, null) : findPeakIndex(track, event.date);
  let activeIndex = peakIndex;
  let headingOffsetDeg = 0;

  container.innerHTML = `
    <div class="radar-module">
      <div class="radar-header">
        <span class="mono radar-title">SKY RADAR</span>
        <span class="mono radar-status" id="radar-status-label"></span>
      </div>

      <div class="radar-canvas-wrap">
        <canvas class="radar-canvas" width="320" height="320" aria-label="Polar sky chart showing azimuth and altitude"></canvas>
      </div>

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
          <button type="button" class="scrubber-reset mono" id="radar-peak-btn">Peak</button>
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

  const canvas = container.querySelector(".radar-canvas");
  const ctx = canvas.getContext("2d");
  const scrubber = container.querySelector("#radar-scrubber");
  const peakBtn = container.querySelector("#radar-peak-btn");
  const statusEl = container.querySelector("#radar-status-label");
  const azEl = container.querySelector("#radar-az-val");
  const altEl = container.querySelector("#radar-alt-val");
  const timeEl = container.querySelector("#radar-time-val");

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

    // Crosshairs (rotated by headingOffsetDeg)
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

    // Outer horizon ring (0°)
    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, Math.PI * 2);
    ctx.strokeStyle = COLORS.ringOuter;
    ctx.lineWidth = 1;
    ctx.stroke();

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
      const lx = cx + (radius + 16) * Math.cos(a);
      const ly = cy + (radius + 16) * Math.sin(a);
      ctx.fillStyle = c.color;
      ctx.fillText(c.label, lx, ly);
    });

    // Trajectory arc (above-horizon segments only)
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

    // Start & end markers for ISS passes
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
    const current = track[activeIndex];
    const isAbove = current.altitude >= 0;
    const targetPos = polarToCanvas(
      current.azimuth,
      current.altitude,
      cx,
      cy,
      radius,
      headingOffsetDeg
    );

    // Bearing hairline from zenith to horizon rim along target azimuth
    const rimPos = polarToCanvas(current.azimuth, 0, cx, cy, radius, headingOffsetDeg);
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(rimPos.x, rimPos.y);
    ctx.strokeStyle = isAbove ? "rgba(199, 173, 105, 0.32)" : "rgba(108, 125, 119, 0.25)";
    ctx.lineWidth = 1;
    ctx.stroke();

    if (isAbove) {
      // Crisp geometric reticle (no blur/glow)
      ctx.beginPath();
      ctx.arc(targetPos.x, targetPos.y, 9, 0, Math.PI * 2);
      ctx.strokeStyle = COLORS.gold;
      ctx.lineWidth = 1.25;
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(targetPos.x, targetPos.y, 3.2, 0, Math.PI * 2);
      ctx.fillStyle = COLORS.gold;
      ctx.fill();
    } else {
      // Pinned to horizon rim with dashed ring when below horizon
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

    // Update text readouts
    const cardinal = current.cardinal || azimuthToCardinal(current.azimuth);
    azEl.textContent = `${Math.round(current.azimuth)}° ${cardinal}`;
    altEl.textContent = `${current.altitude.toFixed(1)}°`;
    timeEl.textContent = formatShortTime(current.date);

    if (isAbove) {
      statusEl.textContent = activeIndex === peakIndex ? "PEAK · ABOVE HORIZON" : "ABOVE HORIZON";
      statusEl.className = "mono radar-status above";
    } else {
      statusEl.textContent = "BELOW HORIZON";
      statusEl.className = "mono radar-status below";
    }
  }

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
  };
}
