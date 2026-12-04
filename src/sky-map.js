import { azimuthToCardinal } from "./astro-events.js";
import { getNightScrubWindow, getSkyMapTargetsAt } from "./tonight.js";
import { createCompassController } from "./compass.js";

const DEG2RAD = Math.PI / 180;

const PLANET_TINTS = {
  Mercury: "#b8c2d1",
  Venus: "#f8f4e3",
  Mars: "#d97757",
  Jupiter: "#e5cb9a",
  Saturn: "#dfd09c",
};

function formatClock(date) {
  return date.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
}

export function mountSkyMap(container, targets, location, { selectedId, onSelect }) {
  const win = getNightScrubWindow(location, new Date());
  let activeIndex = win.defaultIndex;
  let currentSelectedId = selectedId;
  let hoveredId = null;
  let compassActive = false;
  let headingOffsetDeg = 0;
  let displaySize = 320;
  let lastPlotted = [];
  let cachedIndex = -1;
  let cachedItems = [];

  container.innerHTML = `
    <section class="skymap-view" aria-label="Interactive all-sky dome">
      <div class="skymap-card">
        <div class="skymap-header">
          <div>
            <span class="mono muted skymap-kicker">ALL-SKY DOME</span>
            <p class="skymap-time-readout mono" id="skymap-time-label"></p>
          </div>
          <span class="mono skymap-count" id="skymap-count"></span>
        </div>

        <div class="skymap-canvas-wrap">
          <canvas class="skymap-canvas" aria-label="Polar all-sky map. Tap any object to inspect it."></canvas>
        </div>

        <div class="radar-scrubber skymap-scrubber">
          <div class="scrubber-header">
            <span class="mono muted">TONIGHT'S SKY</span>
            <div class="scrubber-controls">
              <button type="button" class="scrubber-reset compass-btn mono" id="skymap-compass-btn" title="Rotate the sky dome to match the direction you're facing">Live Compass</button>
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

        <p class="skymap-note" id="skymap-note">Tap any object on the dome—or pick one below—to open its target radar.</p>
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

  function getItemsForActiveTime() {
    if (cachedIndex !== activeIndex) {
      cachedIndex = activeIndex;
      cachedItems = getSkyMapTargetsAt(targets, location, win.times[activeIndex]);
    }
    return cachedItems;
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
        renderChips(getItemsForActiveTime());
      });
    });
  }

  function resizeCanvas() {
    const wrap = container.querySelector(".skymap-canvas-wrap");
    if (!wrap) return;
    const width = Math.min(390, Math.max(250, Math.floor(wrap.clientWidth || 320)));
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
    const currentDate = win.times[activeIndex];
    const items = getItemsForActiveTime();
    const size = displaySize;
    const cx = size / 2;
    const cy = size / 2;
    const radius = size / 2 - 26;

    timeLabelEl.textContent = compassActive
      ? `${formatClock(currentDate)} · FACING ${Math.round(headingOffsetDeg)}° ${azimuthToCardinal(headingOffsetDeg)}`
      : formatClock(currentDate);
    countEl.textContent = `${items.length} VISIBLE`;

    ctx.clearRect(0, 0, size, size);

    // Radial dome background
    const domeGrad = ctx.createRadialGradient(cx, cy, radius * 0.06, cx, cy, radius);
    domeGrad.addColorStop(0, "rgba(255, 255, 255, 0.042)");
    domeGrad.addColorStop(1, "rgba(6, 10, 18, 0.52)");
    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, Math.PI * 2);
    ctx.fillStyle = domeGrad;
    ctx.fill();

    // Horizon ring (0°)
    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, Math.PI * 2);
    ctx.strokeStyle = compassActive ? "rgba(219, 185, 106, 0.45)" : "rgba(255, 255, 255, 0.16)";
    ctx.lineWidth = compassActive ? 1.5 : 1;
    ctx.stroke();

    // 30° and 60° altitude rings
    [30, 60].forEach((alt) => {
      const r = ((90 - alt) / 90) * radius;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.strokeStyle = "rgba(255, 255, 255, 0.065)";
      ctx.lineWidth = 1;
      ctx.stroke();

      ctx.font = '10px "JetBrains Mono", monospace';
      ctx.fillStyle = "#6c7f9b";
      ctx.textAlign = "left";
      ctx.textBaseline = "middle";
      ctx.fillText(`${alt}°`, cx + 4, cy - r + 1);
    });

    // Subtle zenith cross at center
    ctx.strokeStyle = "rgba(255, 255, 255, 0.14)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(cx - 4, cy);
    ctx.lineTo(cx + 4, cy);
    ctx.moveTo(cx, cy - 4);
    ctx.lineTo(cx, cy + 4);
    ctx.stroke();

    // Cardinal lines & labels
    [
      { label: "N", az: 0 },
      { label: "E", az: 90 },
      { label: "S", az: 180 },
      { label: "W", az: 270 },
    ].forEach((c) => {
      const p1 = projectPoint(c.az, 0, cx, cy, radius);
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(p1.x, p1.y);
      ctx.strokeStyle = "rgba(255, 255, 255, 0.05)";
      ctx.lineWidth = 1;
      ctx.stroke();

      const labelR = radius + 14;
      const relAngle = (c.az - (compassActive ? headingOffsetDeg : 0) - 90) * DEG2RAD;
      ctx.font = '10.5px "JetBrains Mono", monospace';
      ctx.fillStyle = c.label === "N" ? "#dbb96a" : "#7e8fa9";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(c.label, cx + labelR * Math.cos(relAngle), cy + labelR * Math.sin(relAngle));
    });

    // Plot all visible objects
    lastPlotted = [];
    const placedLabels = [];

    items.forEach((item) => {
      const pos = projectPoint(item.azimuth, item.altitude, cx, cy, radius);
      const isSelected = item.id === currentSelectedId;
      const isHovered = item.id === hoveredId;

      lastPlotted.push({ ...item, x: pos.x, y: pos.y });

      // Selection / hover halo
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
          ctx.ellipse(0, 0, 7.5, 2.2, 0, 0, Math.PI * 2);
          ctx.strokeStyle = "rgba(223, 208, 156, 0.75)";
          ctx.lineWidth = 1.1;
          ctx.stroke();
          ctx.restore();
        } else {
          ctx.beginPath();
          ctx.arc(pos.x, pos.y, 6, 0, Math.PI * 2);
          ctx.fillStyle = "rgba(219, 185, 106, 0.16)";
          ctx.fill();
        }
        ctx.beginPath();
        ctx.arc(pos.x, pos.y, 3.4, 0, Math.PI * 2);
        ctx.fillStyle = tint;
        ctx.fill();
      } else if (item.kind === "iss") {
        ctx.beginPath();
        ctx.arc(pos.x, pos.y, 3.6, 0, Math.PI * 2);
        ctx.fillStyle = "#6ee7b7";
        ctx.fill();
      } else {
        ctx.beginPath();
        ctx.arc(pos.x, pos.y, 2.4, 0, Math.PI * 2);
        ctx.fillStyle = isSelected ? "#dbb96a" : "#cbd5e1";
        ctx.fill();
      }

      // Collision-checked label (always prioritize selected, Moon, and planets)
      const alignRight = pos.x > cx + radius * 0.5;
      const lx = alignRight ? pos.x - 8 : pos.x + 8;
      const ly = pos.y - 4;
      const collides =
        !isSelected &&
        placedLabels.some((p) => Math.abs(p.x - pos.x) < 42 && Math.abs(p.y - ly) < 14);

      if (!collides) {
        placedLabels.push({ x: pos.x, y: ly });
        ctx.font = `${isSelected ? "600 " : ""}10px "JetBrains Mono", monospace`;
        ctx.fillStyle = isSelected
          ? "#dbb96a"
          : item.kind === "moon" || item.kind === "planet"
            ? "#e2e8f0"
            : "#94a3b8";
        ctx.textAlign = alignRight ? "right" : "left";
        ctx.textBaseline = "middle";
        ctx.fillText(item.label, lx, ly);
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
    renderChips(getItemsForActiveTime());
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
    renderChips(getItemsForActiveTime());
  });

  resetBtn.addEventListener("click", () => {
    activeIndex = win.defaultIndex;
    sliderEl.value = String(win.defaultIndex);
    draw();
    renderChips(getItemsForActiveTime());
  });

  compassBtn.addEventListener("click", async () => {
    if (compassActive) {
      compass.stop();
      compassActive = false;
      compassBtn.classList.remove("active");
      compassBtn.textContent = "Live Compass";
      noteEl.textContent = "Tap any object on the dome—or pick one below—to open its target radar.";
      draw();
      return;
    }

    const started = await compass.start();
    if (started) {
      compassActive = true;
      compassBtn.classList.add("active");
      compassBtn.textContent = "Stop Compass";
      noteEl.textContent = "Dome rotates live with your heading. Tap any object to lock on.";
      draw();
    }
  });

  const onResize = () => resizeCanvas();
  window.addEventListener("resize", onResize);
  resizeCanvas();
  renderChips(getItemsForActiveTime());

  return {
    destroy() {
      compass.stop();
      window.removeEventListener("resize", onResize);
    },
  };
}
