import * as Astronomy from "astronomy-engine";
import { azimuthToCardinal } from "./astro-events.js";
import { getNightScrubWindow, getSkyMapTargetsAt } from "./tonight.js";
import { createCompassController } from "./compass.js";

const DEG2RAD = Math.PI / 180;
const OBLIQUITY_RAD = 23.4393 * DEG2RAD;

const PLANET_TINTS = {
  Mercury: "#b8c2d1",
  Venus: "#f8f4e3",
  Mars: "#d97757",
  Jupiter: "#e5cb9a",
  Saturn: "#dfd09c",
};

// Real J2000 star catalog (RA hours, Dec degrees, visual mag)
const CHART_STARS = {
  // Orion
  betelgeuse: [5.92, 7.41, 0.5],
  bellatrix: [5.42, 6.35, 1.6],
  mintaka: [5.53, -0.3, 2.2],
  alnilam: [5.6, -1.2, 1.7],
  alnitak: [5.68, -1.94, 1.8],
  saiph: [5.8, -9.67, 2.1],
  rigel: [5.24, -8.2, 0.1],
  // Big Dipper (Ursa Major)
  dubhe: [11.06, 61.75, 1.8],
  merak: [11.03, 56.38, 2.4],
  phecda: [11.9, 53.69, 2.4],
  megrez: [12.26, 57.03, 3.3],
  alioth: [12.9, 55.96, 1.8],
  mizar: [13.4, 54.93, 2.2],
  alkaid: [13.79, 49.31, 1.9],
  // Cassiopeia
  caph: [0.15, 59.15, 2.3],
  schedar: [0.68, 56.54, 2.2],
  gammacas: [0.95, 60.72, 2.5],
  ruchbah: [1.43, 60.24, 2.7],
  segin: [1.91, 63.67, 3.4],
  // Taurus
  aldebaran: [4.6, 16.51, 0.9],
  ain: [4.48, 19.18, 3.5],
  hyadum1: [4.33, 15.63, 3.6],
  elnath: [5.44, 28.61, 1.7],
  tianguan: [5.63, 21.14, 3.0],
  // Auriga
  capella: [5.28, 46.0, 0.1],
  menkalinan: [5.99, 44.95, 1.9],
  mahasim: [5.99, 37.21, 2.6],
  hassaleh: [4.95, 33.17, 2.7],
  // Gemini
  castor: [7.58, 31.89, 1.6],
  pollux: [7.76, 28.03, 1.1],
  alhena: [6.63, 16.4, 1.9],
  wasat: [7.34, 21.98, 3.5],
  mebsuta: [6.73, 25.13, 3.0],
  // Canis Major
  sirius: [6.75, -16.72, -1.5],
  mirzam: [6.38, -17.96, 2.0],
  wezen: [7.14, -26.39, 1.8],
  adhara: [6.98, -28.97, 1.5],
  aludra: [7.4, -29.3, 2.5],
  // Cygnus & Summer Triangle
  vega: [18.62, 38.78, 0.0],
  deneb: [20.69, 45.28, 1.3],
  altair: [19.85, 8.87, 0.8],
  sadr: [20.37, 40.26, 2.2],
  albireo: [19.51, 27.96, 3.1],
  gienah: [20.77, 33.97, 2.5],
  deltacyg: [19.75, 45.13, 2.9],
  // Leo
  regulus: [10.14, 11.97, 1.4],
  algieba: [10.33, 19.84, 2.0],
  zosma: [11.24, 20.52, 2.6],
  denebola: [11.82, 14.57, 2.1],
  chertan: [11.24, 15.43, 3.3],
  // Extra bright field stars
  polaris: [2.53, 89.26, 2.0],
  procyon: [7.66, 5.22, 0.4],
  arcturus: [14.26, 19.18, -0.05],
  spica: [13.42, -11.16, 1.0],
  antares: [16.49, -26.43, 1.0],
  fomalhaut: [22.96, -29.62, 1.2],
  alpheratz: [0.14, 29.09, 2.1],
  mirfak: [3.41, 49.86, 1.8],
  algol: [3.14, 40.96, 2.1],
  hamal: [2.12, 23.46, 2.0],
};

const CONSTELLATIONS = [
  {
    name: "ORION",
    anchor: "alnilam",
    edges: [
      ["betelgeuse", "bellatrix"],
      ["bellatrix", "mintaka"],
      ["mintaka", "alnilam"],
      ["alnilam", "alnitak"],
      ["alnitak", "betelgeuse"],
      ["mintaka", "rigel"],
      ["alnitak", "saiph"],
      ["rigel", "saiph"],
    ],
  },
  {
    name: "URSA MAJOR",
    anchor: "megrez",
    edges: [
      ["dubhe", "merak"],
      ["merak", "phecda"],
      ["phecda", "megrez"],
      ["megrez", "dubhe"],
      ["megrez", "alioth"],
      ["alioth", "mizar"],
      ["mizar", "alkaid"],
    ],
  },
  {
    name: "CASSIOPEIA",
    anchor: "gammacas",
    edges: [
      ["caph", "schedar"],
      ["schedar", "gammacas"],
      ["gammacas", "ruchbah"],
      ["ruchbah", "segin"],
    ],
  },
  {
    name: "TAURUS",
    anchor: "aldebaran",
    edges: [
      ["elnath", "ain"],
      ["ain", "hyadum1"],
      ["hyadum1", "aldebaran"],
      ["aldebaran", "tianguan"],
    ],
  },
  {
    name: "AURIGA",
    anchor: "capella",
    edges: [
      ["capella", "menkalinan"],
      ["menkalinan", "mahasim"],
      ["mahasim", "elnath"],
      ["elnath", "hassaleh"],
      ["hassaleh", "capella"],
    ],
  },
  {
    name: "GEMINI",
    anchor: "pollux",
    edges: [
      ["castor", "pollux"],
      ["castor", "mebsuta"],
      ["pollux", "wasat"],
      ["wasat", "alhena"],
    ],
  },
  {
    name: "CANIS MAJOR",
    anchor: "sirius",
    edges: [
      ["mirzam", "sirius"],
      ["sirius", "wezen"],
      ["wezen", "adhara"],
      ["wezen", "aludra"],
    ],
  },
  {
    name: "CYGNUS",
    anchor: "sadr",
    edges: [
      ["deneb", "sadr"],
      ["sadr", "albireo"],
      ["deltacyg", "sadr"],
      ["sadr", "gienah"],
    ],
  },
  {
    name: "LEO",
    anchor: "algieba",
    edges: [
      ["regulus", "algieba"],
      ["algieba", "zosma"],
      ["zosma", "denebola"],
      ["denebola", "chertan"],
      ["chertan", "regulus"],
    ],
  },
];

// Precompute 72 ecliptic RA/Dec sample points (every 5° of ecliptic longitude)
const ECLIPTIC_SAMPLES = Array.from({ length: 73 }, (_, i) => {
  const lon = i * 5 * DEG2RAD;
  const sinDec = Math.sin(OBLIQUITY_RAD) * Math.sin(lon);
  const dec = Math.asin(sinDec) / DEG2RAD;
  const raRad = Math.atan2(Math.cos(OBLIQUITY_RAD) * Math.sin(lon), Math.cos(lon));
  const raHours = ((((raRad / DEG2RAD) % 360) + 360) % 360) / 15;
  return { ra: raHours, dec };
});

function formatClock(date) {
  return date.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
}

export function mountSkyMap(container, targets, location, { selectedId, onSelect }) {
  const win = getNightScrubWindow(location, new Date());
  const observer = new Astronomy.Observer(location.lat, location.lon, location.elevation || 0);
  let activeIndex = win.defaultIndex;
  let currentSelectedId = selectedId;
  let hoveredId = null;
  let compassActive = false;
  let headingOffsetDeg = 180;
  let panAzimuthDeg = 180;
  let isPointerDown = false;
  let didDrag = false;
  let dragStartX = 0;
  let dragStartY = 0;
  let dragStartAz = 180;
  let displayW = 540;
  let displayH = 260;
  let lastPlotted = [];
  let cachedIndex = -1;
  let cachedItems = [];
  let cachedChartStars = {};
  let cachedEcliptic = [];

  container.innerHTML = `
    <section class="skymap-view" aria-label="360-degree horizon sky panorama">
      <div class="skymap-card">
        <div class="skymap-header">
          <div>
            <span class="mono muted skymap-kicker">360° HORIZON PANORAMA</span>
            <p class="skymap-time-readout mono" id="skymap-time-label"></p>
          </div>
          <span class="mono skymap-count" id="skymap-count"></span>
        </div>

        <div class="skymap-canvas-wrap panorama-wrap">
          <canvas class="skymap-canvas panorama-canvas" aria-label="360-degree horizon sky panorama. Tap any object to inspect it."></canvas>
        </div>

        <div class="skymap-legend mono muted">
          <span><i class="legend-line ecliptic"></i>Ecliptic path</span>
          <span><i class="legend-line constel"></i>Constellations</span>
        </div>

        <div class="radar-scrubber skymap-scrubber">
          <div class="scrubber-header">
            <span class="mono muted">TONIGHT'S SKY</span>
            <div class="scrubber-controls">
              <button type="button" class="scrubber-reset compass-btn mono" id="skymap-compass-btn" title="Pan the horizon panorama to match the direction you're facing">Live Compass</button>
              <button type="button" class="scrubber-reset mono" id="skymap-reset-btn">${win.isDarkNow ? "Now" : "Evening"}</button>
            </div>
          </div>
          <input
            type="range"
            id="skymap-slider"
            min="0"
            max="${Math.max(0, win.times.length - 1)}"
            value="${activeIndex}"
            aria-label="Scrub time across tonight's sky"
          />
          <div class="scrubber-bounds mono muted">
            <span>${formatClock(win.times[0])}</span>
            <span>${formatClock(win.times[win.times.length - 1])}</span>
          </div>
        </div>

        <p class="skymap-note" id="skymap-note">Drag left or right to pan 360°. Tap any object—or pick below—to inspect it.</p>
      </div>

      <div class="skymap-chips-section">
        <h3 class="time-group-heading mono" id="skymap-chips-heading">ABOVE HORIZON</h3>
        <div class="skymap-chips" id="skymap-chips"></div>
      </div>
    </section>
  `;

  const canvas = container.querySelector(".skymap-canvas");
  const ctx = canvas.getContext("2d");
  const timeLabelEl = container.querySelector("#skymap-time-label");
  const countEl = container.querySelector("#skymap-count");
  const sliderEl = container.querySelector("#skymap-slider");
  const resetBtn = container.querySelector("#skymap-reset-btn");
  const compassBtn = container.querySelector("#skymap-compass-btn");
  const noteEl = container.querySelector("#skymap-note");
  const chipsEl = container.querySelector("#skymap-chips");

  const PAD = { left: 26, right: 12, top: 16, bottom: 26 };

  function projectHorizon(azimuth, altitude) {
    const plotW = displayW - PAD.left - PAD.right;
    const plotH = displayH - PAD.top - PAD.bottom;
    const centerAz = compassActive ? headingOffsetDeg : panAzimuthDeg;
    const delta = ((azimuth - centerAz + 540) % 360) - 180; // [-180, +180)
    const x = PAD.left + ((delta + 180) / 360) * plotW;
    const clampedAlt = Math.max(0, Math.min(90, altitude));
    const y = PAD.top + ((90 - clampedAlt) / 90) * plotH;
    return { x, y };
  }

  function ensureFrameCache() {
    if (cachedIndex === activeIndex) return;
    cachedIndex = activeIndex;
    const date = win.times[activeIndex];
    cachedItems = getSkyMapTargetsAt(targets, location, date);

    const starHorizons = {};
    for (const [key, [ra, dec, mag]] of Object.entries(CHART_STARS)) {
      const h = Astronomy.Horizon(date, observer, ra, dec, "normal");
      starHorizons[key] = { azimuth: h.azimuth, altitude: h.altitude, mag };
    }
    cachedChartStars = starHorizons;

    cachedEcliptic = ECLIPTIC_SAMPLES.map((pt) => {
      const h = Astronomy.Horizon(date, observer, pt.ra, pt.dec, "normal");
      return { azimuth: h.azimuth, altitude: h.altitude };
    });
  }

  function renderChips(items) {
    if (!items.length) {
      chipsEl.innerHTML = `<p class="muted" style="font-size:0.84rem;margin:0.25rem 0;">No tracked targets above the horizon at this hour.</p>`;
      return;
    }

    chipsEl.innerHTML = items
      .map((item) => {
        const dotColor =
          item.kind === "moon"
            ? "#ece8d9"
            : item.kind === "planet"
              ? PLANET_TINTS[item.body] || "#dbb96a"
              : item.kind === "iss"
                ? "#6ee7b7"
                : "#9fb0c9";
        const selClass = item.id === currentSelectedId ? "selected" : "";
        return `
          <button type="button" class="skymap-chip ${selClass}" data-id="${item.id}">
            <span class="skymap-chip-dot" style="background:${dotColor}" aria-hidden="true"></span>
            <span class="skymap-chip-name">${item.label}</span>
            <span class="skymap-chip-meta mono">${item.cardinal} ${Math.round(item.altitude)}°</span>
          </button>
        `;
      })
      .join("");

    chipsEl.querySelectorAll(".skymap-chip").forEach((btn) => {
      btn.addEventListener("click", () => {
        currentSelectedId = btn.dataset.id;
        compass.stop();
        compassActive = false;
        compassBtn.classList.remove("active");
        compassBtn.textContent = "Live Compass";
        onSelect(btn.dataset.id);
        draw();
        renderChips(cachedItems);
      });
    });
  }

  function resizeCanvas() {
    const wrap = container.querySelector(".skymap-canvas-wrap");
    if (!wrap) return;
    const width = Math.max(280, Math.floor(wrap.clientWidth || 540));
    const height = Math.round(Math.min(290, Math.max(215, width * 0.52)));
    displayW = width;
    displayH = height;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    canvas.style.width = `${width}px`;
    canvas.style.height = `${height}px`;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    draw();
  }

  function draw() {
    ensureFrameCache();
    const currentDate = win.times[activeIndex];
    const items = cachedItems;
    const plotW = displayW - PAD.left - PAD.right;
    const plotH = displayH - PAD.top - PAD.bottom;
    const horizonY = PAD.top + plotH;

    const activeCenterAz = compassActive ? headingOffsetDeg : panAzimuthDeg;
    const isPanned = !compassActive && Math.abs(((panAzimuthDeg - 180 + 540) % 360) - 180) > 2;
    timeLabelEl.textContent = compassActive
      ? `${formatClock(currentDate)} · FACING ${Math.round(activeCenterAz)}° ${azimuthToCardinal(activeCenterAz)}`
      : isPanned
        ? `${formatClock(currentDate)} · VIEWING ${Math.round(activeCenterAz)}° ${azimuthToCardinal(activeCenterAz)}`
        : `${formatClock(currentDate)} · SOUTH`;
    countEl.textContent = `${items.length} TARGETS`;

    ctx.clearRect(0, 0, displayW, displayH);

    // 1. Sky gradient (deep zenith -> subtle atmospheric twilight glow near horizon)
    const skyGrad = ctx.createLinearGradient(0, PAD.top, 0, horizonY);
    skyGrad.addColorStop(0, "#070c17");
    skyGrad.addColorStop(0.68, "#0c1527");
    skyGrad.addColorStop(1, "#16243d");
    ctx.fillStyle = skyGrad;
    ctx.fillRect(PAD.left, PAD.top, plotW, plotH);

    // Clip sky drawing to plot rectangle
    ctx.save();
    ctx.beginPath();
    ctx.rect(PAD.left, PAD.top, plotW, plotH);
    ctx.clip();

    // 2. Horizontal altitude lines (30°, 60°)
    [30, 60].forEach((alt) => {
      const y = PAD.top + ((90 - alt) / 90) * plotH;
      ctx.beginPath();
      ctx.moveTo(PAD.left, y);
      ctx.lineTo(PAD.left + plotW, y);
      ctx.strokeStyle = "rgba(255, 255, 255, 0.055)";
      ctx.lineWidth = 1;
      ctx.stroke();
    });

    // Vertical cardinal guide lines
    [0, 90, 180, 270].forEach((az) => {
      const { x } = projectHorizon(az, 0);
      ctx.beginPath();
      ctx.moveTo(x, PAD.top);
      ctx.lineTo(x, horizonY);
      ctx.strokeStyle = "rgba(255, 255, 255, 0.045)";
      ctx.lineWidth = 1;
      ctx.stroke();
    });

    // Live Compass center heading line
    if (compassActive) {
      const centerX = PAD.left + plotW / 2;
      ctx.save();
      ctx.setLineDash([3, 4]);
      ctx.beginPath();
      ctx.moveTo(centerX, PAD.top);
      ctx.lineTo(centerX, horizonY);
      ctx.strokeStyle = "rgba(219, 185, 106, 0.45)";
      ctx.lineWidth = 1.1;
      ctx.stroke();
      ctx.restore();
    }

    // 3. Ecliptic arch (seam-safe across the 360° wrap)
    ctx.save();
    ctx.setLineDash([4, 5]);
    ctx.strokeStyle = "rgba(219, 185, 106, 0.32)";
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    let prevPt = null;
    for (const pt of cachedEcliptic) {
      if (pt.altitude >= -1) {
        const pos = projectHorizon(pt.azimuth, Math.max(0, pt.altitude));
        if (!prevPt || Math.abs(pos.x - prevPt.x) > plotW * 0.4) {
          ctx.moveTo(pos.x, pos.y);
        } else {
          ctx.lineTo(pos.x, pos.y);
        }
        prevPt = pos;
      } else {
        prevPt = null;
      }
    }
    ctx.stroke();
    ctx.restore();

    // 4. Constellation stick figures (seam-safe)
    ctx.strokeStyle = "rgba(134, 168, 219, 0.25)";
    ctx.lineWidth = 0.95;
    for (const c of CONSTELLATIONS) {
      for (const [aKey, bKey] of c.edges) {
        const a = cachedChartStars[aKey];
        const b = cachedChartStars[bKey];
        if (!a || !b || a.altitude < 0 || b.altitude < 0) continue;
        const pa = projectHorizon(a.azimuth, a.altitude);
        const pb = projectHorizon(b.azimuth, b.altitude);
        if (Math.abs(pa.x - pb.x) > plotW * 0.42) continue;
        ctx.beginPath();
        ctx.moveTo(pa.x, pa.y);
        ctx.lineTo(pb.x, pb.y);
        ctx.stroke();
      }

      const anchor = cachedChartStars[c.anchor];
      if (anchor && anchor.altitude > 8) {
        const pa = projectHorizon(anchor.azimuth, anchor.altitude);
        ctx.font = '8.5px "JetBrains Mono", monospace';
        ctx.fillStyle = "rgba(134, 168, 219, 0.4)";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(c.name, pa.x, Math.min(horizonY - 10, pa.y + 13));
      }
    }

    // 5. Background magnitude-scaled starfield
    for (const star of Object.values(cachedChartStars)) {
      if (star.altitude < 0) continue;
      const pos = projectHorizon(star.azimuth, star.altitude);
      const r = Math.max(0.85, Math.min(2.2, 1.95 - star.mag * 0.34));
      const alpha = Math.max(0.32, Math.min(0.88, 0.78 - star.mag * 0.12));
      ctx.beginPath();
      ctx.arc(pos.x, pos.y, r, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(226, 236, 250, ${alpha.toFixed(2)})`;
      ctx.fill();
    }

    // 6. Interactive Tonight targets
    lastPlotted = [];
    const placedLabels = [];

    items.forEach((item) => {
      const pos = projectHorizon(item.azimuth, item.altitude);
      const isSelected = item.id === currentSelectedId;
      const isHovered = item.id === hoveredId;

      lastPlotted.push({ ...item, x: pos.x, y: pos.y });

      if (isSelected || isHovered) {
        ctx.beginPath();
        ctx.arc(pos.x, pos.y, isSelected ? 11 : 9, 0, Math.PI * 2);
        ctx.strokeStyle = isSelected ? "#dbb96a" : "rgba(219, 185, 106, 0.55)";
        ctx.lineWidth = isSelected ? 1.5 : 1.1;
        ctx.stroke();
      }

      if (item.kind === "moon") {
        ctx.beginPath();
        ctx.arc(pos.x, pos.y, 7.5, 0, Math.PI * 2);
        ctx.fillStyle = "rgba(236, 232, 217, 0.18)";
        ctx.fill();

        ctx.beginPath();
        ctx.arc(pos.x, pos.y, 4.4, 0, Math.PI * 2);
        ctx.fillStyle = "#ece8d9";
        ctx.fill();
      } else if (item.kind === "planet") {
        const tint = PLANET_TINTS[item.body] || "#dbb96a";
        if (item.body === "Saturn") {
          ctx.save();
          ctx.translate(pos.x, pos.y);
          ctx.rotate(-0.32);
          ctx.beginPath();
          ctx.ellipse(0, 0, 7.8, 2.2, 0, 0, Math.PI * 2);
          ctx.strokeStyle = "rgba(223, 208, 156, 0.8)";
          ctx.lineWidth = 1.1;
          ctx.stroke();
          ctx.restore();
        } else {
          ctx.beginPath();
          ctx.arc(pos.x, pos.y, 6.2, 0, Math.PI * 2);
          ctx.fillStyle = "rgba(219, 185, 106, 0.16)";
          ctx.fill();
        }
        ctx.beginPath();
        ctx.arc(pos.x, pos.y, 3.6, 0, Math.PI * 2);
        ctx.fillStyle = tint;
        ctx.fill();
      } else if (item.kind === "iss") {
        ctx.beginPath();
        ctx.arc(pos.x, pos.y, 3.6, 0, Math.PI * 2);
        ctx.fillStyle = "#6ee7b7";
        ctx.fill();
      } else if (isSelected) {
        ctx.beginPath();
        ctx.arc(pos.x, pos.y, 2.8, 0, Math.PI * 2);
        ctx.fillStyle = "#dbb96a";
        ctx.fill();
      }

      const shouldLabel =
        isSelected || item.kind === "moon" || item.kind === "planet" || item.kind === "iss";
      if (shouldLabel) {
        const alignRight = pos.x > PAD.left + plotW - 64;
        const lx = alignRight ? pos.x - 9 : pos.x + 9;
        const ly = Math.max(PAD.top + 10, pos.y - 4);
        const collides =
          !isSelected &&
          placedLabels.some((p) => Math.abs(p.x - pos.x) < 48 && Math.abs(p.y - ly) < 14);

        if (!collides) {
          placedLabels.push({ x: pos.x, y: ly });
          ctx.font = `${isSelected ? "600 " : "500 "}10px "JetBrains Mono", monospace`;
          ctx.fillStyle = isSelected ? "#dbb96a" : "#f1f5f9";
          ctx.textAlign = alignRight ? "right" : "left";
          ctx.textBaseline = "middle";
          ctx.fillText(item.label, lx, ly);
        }
      }
    });

    ctx.restore();

    // 7. Horizon baseline & frame border
    ctx.strokeStyle = "rgba(255, 255, 255, 0.1)";
    ctx.lineWidth = 1;
    ctx.strokeRect(PAD.left, PAD.top, plotW, plotH);

    ctx.beginPath();
    ctx.moveTo(PAD.left, horizonY);
    ctx.lineTo(PAD.left + plotW, horizonY);
    ctx.strokeStyle = compassActive ? "rgba(219, 185, 106, 0.5)" : "rgba(255, 255, 255, 0.24)";
    ctx.lineWidth = 1.25;
    ctx.stroke();

    // 8. Left-axis altitude labels (0°, 30°, 60°, 90°)
    ctx.font = '9px "JetBrains Mono", monospace';
    ctx.fillStyle = "#6c7f9b";
    ctx.textAlign = "right";
    ctx.textBaseline = "middle";
    [0, 30, 60, 90].forEach((alt) => {
      const y = PAD.top + ((90 - alt) / 90) * plotH;
      ctx.fillText(`${alt}°`, PAD.left - 5, y);
    });

    // 9. Bottom compass horizon tape
    const compassTicks = [
      { az: 0, label: "N", major: true },
      { az: 45, label: "NE", major: false },
      { az: 90, label: "E", major: true },
      { az: 135, label: "SE", major: false },
      { az: 180, label: "S", major: true },
      { az: 225, label: "SW", major: false },
      { az: 270, label: "W", major: true },
      { az: 315, label: "NW", major: false },
    ];

    compassTicks.forEach((t) => {
      const { x } = projectHorizon(t.az, 0);
      if (x < PAD.left + 8 || x > PAD.left + plotW - 8) return;

      ctx.beginPath();
      ctx.moveTo(x, horizonY);
      ctx.lineTo(x, horizonY + (t.major ? 5 : 3));
      ctx.strokeStyle = t.major ? "rgba(255, 255, 255, 0.35)" : "rgba(255, 255, 255, 0.16)";
      ctx.lineWidth = 1;
      ctx.stroke();

      ctx.font = `${t.major ? "600 10px" : "9px"} "JetBrains Mono", monospace`;
      const distFromCenter = Math.abs(((t.az - activeCenterAz + 540) % 360) - 180);
      ctx.fillStyle = t.major && distFromCenter < 22 ? "#dbb96a" : t.major ? "#cbd5e1" : "#6c7f9b";
      ctx.textAlign = "center";
      ctx.textBaseline = "top";
      ctx.fillText(t.label, x, horizonY + 8);
    });
  }

  function findHit(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    const x = clientX - rect.left;
    const y = clientY - rect.top;
    let best = null;
    let bestDist = 28;
    for (const pt of lastPlotted) {
      const dist = Math.hypot(pt.x - x, pt.y - y);
      if (dist < bestDist) {
        bestDist = dist;
        best = pt;
      }
    }
    return best;
  }

  canvas.addEventListener("pointerdown", (e) => {
    if (e.button && e.button !== 0) return;
    isPointerDown = true;
    didDrag = false;
    dragStartX = e.clientX;
    dragStartY = e.clientY;
    dragStartAz = compassActive ? headingOffsetDeg : panAzimuthDeg;
  });

  canvas.addEventListener("pointermove", (e) => {
    if (isPointerDown) {
      const dx = e.clientX - dragStartX;
      const dy = e.clientY - dragStartY;
      if (!didDrag && Math.abs(dx) > 6 && Math.abs(dx) > Math.abs(dy)) {
        didDrag = true;
        canvas.setPointerCapture?.(e.pointerId);
        if (compassActive) {
          compass.stop();
          compassActive = false;
          compassBtn.classList.remove("active");
          compassBtn.textContent = "Live Compass";
          noteEl.textContent = "Drag left or right to pan 360°. Tap any object—or pick below—to inspect it.";
        }
      }
      if (didDrag) {
        const plotW = Math.max(1, displayW - PAD.left - PAD.right);
        const degPerPx = 360 / plotW;
        panAzimuthDeg = (((dragStartAz - dx * degPerPx) % 360) + 360) % 360;
        canvas.style.cursor = "grabbing";
        draw();
      }
      return;
    }

    const hit = findHit(e.clientX, e.clientY);
    const nextHover = hit ? hit.id : null;
    canvas.style.cursor = hit ? "pointer" : "grab";
    if (nextHover !== hoveredId) {
      hoveredId = nextHover;
      draw();
    }
  });

  function endDrag(e) {
    if (!isPointerDown) return;
    isPointerDown = false;
    if (didDrag) {
      canvas.releasePointerCapture?.(e.pointerId);
      setTimeout(() => {
        didDrag = false;
      }, 0);
    }
    canvas.style.cursor = "grab";
  }

  canvas.addEventListener("pointerup", endDrag);
  canvas.addEventListener("pointercancel", endDrag);

  canvas.addEventListener("click", (e) => {
    if (didDrag) {
      didDrag = false;
      return;
    }
    const hit = findHit(e.clientX, e.clientY);
    if (!hit) return;
    currentSelectedId = hit.id;
    compass.stop();
    compassActive = false;
    compassBtn.classList.remove("active");
    compassBtn.textContent = "Live Compass";
    onSelect(hit.id);
    draw();
    renderChips(cachedItems);
  });

  canvas.addEventListener("mouseleave", () => {
    if (!isPointerDown && hoveredId !== null) {
      hoveredId = null;
      canvas.style.cursor = "grab";
      draw();
    }
  });

  const compass = createCompassController({
    onUpdate({ heading }) {
      headingOffsetDeg = heading;
      draw();
    },
    onUnavailable(msg) {
      compassActive = false;
      compassBtn.classList.remove("active");
      compassBtn.textContent = "Live Compass";
      noteEl.textContent = msg;
      draw();
    },
  });

  sliderEl.addEventListener("input", () => {
    activeIndex = Number(sliderEl.value);
    draw();
    renderChips(cachedItems);
  });

  resetBtn.addEventListener("click", () => {
    activeIndex = win.defaultIndex;
    panAzimuthDeg = 180;
    sliderEl.value = String(win.defaultIndex);
    draw();
    renderChips(cachedItems);
  });

  compassBtn.addEventListener("click", async () => {
    if (compassActive) {
      compass.stop();
      compassActive = false;
      compassBtn.classList.remove("active");
      compassBtn.textContent = "Live Compass";
      noteEl.textContent = "Drag left or right to pan 360°. Tap any object—or pick below—to inspect it.";
      draw();
      return;
    }

    const started = await compass.start();
    if (started) {
      compassActive = true;
      compassBtn.classList.add("active");
      compassBtn.textContent = "Stop Compass";
      noteEl.textContent = "Horizon pans live with your heading. Tap any target to lock on.";
      draw();
    }
  });

  const onResize = () => resizeCanvas();
  window.addEventListener("resize", onResize);
  resizeCanvas();
  renderChips(cachedItems);

  return {
    destroy() {
      compass.stop();
      window.removeEventListener("resize", onResize);
    },
  };
}
