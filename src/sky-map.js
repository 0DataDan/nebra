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

// Real J2000 star catalog (RA hours, Dec degrees, visual mag) for constellation figures & background field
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
  const raHours = (((raRad / DEG2RAD) % 360) + 360) % 360 / 15;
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
  let headingOffsetDeg = 0;
  let displaySize = 360;
  let lastPlotted = [];
  let cachedIndex = -1;
  let cachedItems = [];
  let cachedChartStars = {};
  let cachedEcliptic = [];

  container.innerHTML = `
    <section class="skymap-view" aria-label="Interactive planisphere star chart">
      <div class="skymap-card">
        <div class="skymap-header">
          <div>
            <span class="mono muted skymap-kicker">PLANISPHERE · STAR CHART</span>
            <p class="skymap-time-readout mono" id="skymap-time-label"></p>
          </div>
          <span class="mono skymap-count" id="skymap-count"></span>
        </div>

        <div class="skymap-canvas-wrap">
          <canvas class="skymap-canvas" aria-label="Planisphere star chart with constellations and ecliptic. Tap any object to inspect it."></canvas>
        </div>

        <div class="skymap-legend mono muted">
          <span><i class="legend-line ecliptic"></i>Ecliptic path</span>
          <span><i class="legend-line constel"></i>Constellations</span>
        </div>

        <div class="radar-scrubber skymap-scrubber">
          <div class="scrubber-header">
            <span class="mono muted">TONIGHT'S SKY</span>
            <div class="scrubber-controls">
              <button type="button" class="scrubber-reset compass-btn mono" id="skymap-compass-btn" title="Rotate the star chart to match the direction you're facing">Live Compass</button>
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

        <p class="skymap-note" id="skymap-note">Tap any planet, Moon, or landmark on the chart—or pick below—to inspect it.</p>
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
    const width = Math.min(440, Math.max(260, Math.floor(wrap.clientWidth || 340)));
    displaySize = width;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(width * dpr);
    canvas.style.width = `${width}px`;
    canvas.style.height = `${width}px`;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    draw();
  }

  function draw() {
    ensureFrameCache();
    const currentDate = win.times[activeIndex];
    const items = cachedItems;
    const size = displaySize;
    const cx = size / 2;
    const cy = size / 2;
    const radius = size / 2 - 26;

    timeLabelEl.textContent = compassActive
      ? `${formatClock(currentDate)} · FACING ${Math.round(headingOffsetDeg)}° ${azimuthToCardinal(headingOffsetDeg)}`
      : formatClock(currentDate);
    countEl.textContent = `${items.length} TARGETS`;

    ctx.clearRect(0, 0, size, size);

    // Deep night-sky dome fill
    const domeGrad = ctx.createRadialGradient(cx, cy, radius * 0.05, cx, cy, radius);
    domeGrad.addColorStop(0, "#111c32");
    domeGrad.addColorStop(0.7, "#0b1323");
    domeGrad.addColorStop(1, "#070c17");
    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, Math.PI * 2);
    ctx.fillStyle = domeGrad;
    ctx.fill();

    // Clip starfield, constellations & ecliptic cleanly inside horizon circle
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, Math.PI * 2);
    ctx.clip();

    // Subtle 45° mid-sky ring only (keeps planisphere airy, unlike the targeting radar)
    ctx.beginPath();
    ctx.arc(cx, cy, radius * 0.5, 0, Math.PI * 2);
    ctx.strokeStyle = "rgba(255, 255, 255, 0.045)";
    ctx.lineWidth = 1;
    ctx.stroke();

    // 1. Ecliptic arc (dashed warm gold path of Sun, Moon & planets)
    ctx.save();
    ctx.setLineDash([4, 5]);
    ctx.beginPath();
    let drawingEcliptic = false;
    for (const pt of cachedEcliptic) {
      if (pt.altitude >= -2) {
        const pos = projectPoint(pt.azimuth, Math.max(0, pt.altitude), cx, cy, radius);
        if (!drawingEcliptic) {
          ctx.moveTo(pos.x, pos.y);
          drawingEcliptic = true;
        } else {
          ctx.lineTo(pos.x, pos.y);
        }
      } else {
        drawingEcliptic = false;
      }
    }
    ctx.strokeStyle = "rgba(219, 185, 106, 0.28)";
    ctx.lineWidth = 1.15;
    ctx.stroke();
    ctx.restore();

    // 2. Constellation stick-figure lines & quiet region labels
    ctx.strokeStyle = "rgba(134, 168, 219, 0.24)";
    ctx.lineWidth = 0.95;
    for (const c of CONSTELLATIONS) {
      for (const [aKey, bKey] of c.edges) {
        const a = cachedChartStars[aKey];
        const b = cachedChartStars[bKey];
        if (!a || !b || a.altitude < 0 || b.altitude < 0) continue;
        const pa = projectPoint(a.azimuth, a.altitude, cx, cy, radius);
        const pb = projectPoint(b.azimuth, b.altitude, cx, cy, radius);
        ctx.beginPath();
        ctx.moveTo(pa.x, pa.y);
        ctx.lineTo(pb.x, pb.y);
        ctx.stroke();
      }

      const anchor = cachedChartStars[c.anchor];
      if (anchor && anchor.altitude > 10) {
        const pa = projectPoint(anchor.azimuth, anchor.altitude, cx, cy, radius);
        ctx.font = '8.5px "JetBrains Mono", monospace';
        ctx.fillStyle = "rgba(134, 168, 219, 0.38)";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(c.name, pa.x, pa.y + 13);
      }
    }

    // 3. Background magnitude-scaled starfield
    for (const star of Object.values(cachedChartStars)) {
      if (star.altitude < 0) continue;
      const pos = projectPoint(star.azimuth, star.altitude, cx, cy, radius);
      const r = Math.max(0.85, Math.min(2.3, 2.0 - star.mag * 0.34));
      const alpha = Math.max(0.32, Math.min(0.88, 0.78 - star.mag * 0.12));
      ctx.beginPath();
      ctx.arc(pos.x, pos.y, r, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(226, 236, 250, ${alpha.toFixed(2)})`;
      ctx.fill();
    }

    ctx.restore();

    // Horizon ring (0°)
    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, Math.PI * 2);
    ctx.strokeStyle = compassActive ? "rgba(219, 185, 106, 0.5)" : "rgba(255, 255, 255, 0.18)";
    ctx.lineWidth = compassActive ? 1.5 : 1;
    ctx.stroke();

    // Cardinal labels outside horizon ring
    [
      { label: "N", az: 0 },
      { label: "E", az: 90 },
      { label: "S", az: 180 },
      { label: "W", az: 270 },
    ].forEach((c) => {
      const labelR = radius + 14;
      const relAngle = (c.az - (compassActive ? headingOffsetDeg : 0) - 90) * DEG2RAD;
      ctx.font = '10.5px "JetBrains Mono", monospace';
      ctx.fillStyle = c.label === "N" ? "#dbb96a" : "#7e8fa9";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(c.label, cx + labelR * Math.cos(relAngle), cy + labelR * Math.sin(relAngle));
    });

    // 4. Interactive Tonight targets (Moon, planets, ISS, key landmarks)
    lastPlotted = [];
    const placedLabels = [];

    items.forEach((item) => {
      const pos = projectPoint(item.azimuth, item.altitude, cx, cy, radius);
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

      // Label planets, Moon, ISS, and selected object (stars already have constellation context)
      const shouldLabel =
        isSelected || item.kind === "moon" || item.kind === "planet" || item.kind === "iss";
      if (shouldLabel) {
        const alignRight = pos.x > cx + radius * 0.45;
        const lx = alignRight ? pos.x - 9 : pos.x + 9;
        const ly = pos.y - 3;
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

  canvas.addEventListener("click", (e) => {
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

  canvas.addEventListener("mousemove", (e) => {
    const hit = findHit(e.clientX, e.clientY);
    const nextHover = hit ? hit.id : null;
    canvas.style.cursor = hit ? "pointer" : "default";
    if (nextHover !== hoveredId) {
      hoveredId = nextHover;
      draw();
    }
  });

  canvas.addEventListener("mouseleave", () => {
    if (hoveredId !== null) {
      hoveredId = null;
      canvas.style.cursor = "default";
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
      noteEl.textContent = "Tap any planet, Moon, or landmark on the chart—or pick below—to inspect it.";
      draw();
      return;
    }

    const started = await compass.start();
    if (started) {
      compassActive = true;
      compassBtn.classList.add("active");
      compassBtn.textContent = "Stop Compass";
      noteEl.textContent = "Chart rotates live with your heading. Tap any target to lock on.";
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
