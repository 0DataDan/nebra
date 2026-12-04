const PLANET_CUES = {
  Mercury: { color: "#b8c2d1", rim: "rgba(184, 194, 209, 0.35)", label: "Mercury" },
  Venus: { color: "#f8f4e3", rim: "rgba(248, 244, 227, 0.45)", label: "Venus" },
  Mars: { color: "#d97757", rim: "rgba(217, 119, 87, 0.42)", label: "Mars" },
  Jupiter: { color: "#e5cb9a", rim: "rgba(229, 203, 154, 0.38)", label: "Jupiter" },
  Saturn: { color: "#dfd09c", rim: "rgba(223, 208, 156, 0.38)", ringed: true, label: "Saturn" },
};

// Geometrically accurate lunar phase SVG (0° New -> 90° First Qtr -> 180° Full -> 270° Last Qtr)
export function renderMoonPhaseSvg(phaseDeg, size = 18) {
  const p = ((phaseDeg % 360) + 360) % 360;
  const r = 9;
  const cx = 12;
  const cy = 12;
  let litPath = "";

  if (p >= 3 && p <= 357) {
    if (Math.abs(p - 180) < 3) {
      litPath = `<circle cx="${cx}" cy="${cy}" r="${r}" fill="var(--moon-lit)" />`;
    } else {
      const waxing = p < 180;
      const rx = Math.abs(Math.cos((p * Math.PI) / 180)) * r;
      const outerSweep = waxing ? 1 : 0;
      // Inner terminator arc returns from bottom (cy+r) back to top (cy-r)
      const innerSweep = waxing ? (p < 90 ? 0 : 1) : p < 270 ? 0 : 1;

      const d = [
        `M ${cx} ${cy - r}`,
        `A ${r} ${r} 0 0 ${outerSweep} ${cx} ${cy + r}`,
        `A ${rx.toFixed(2)} ${r} 0 0 ${innerSweep} ${cx} ${cy - r}`,
        "Z",
      ].join(" ");

      litPath = `<path d="${d}" fill="var(--moon-lit)" />`;
    }
  }

  return `
    <svg class="sky-cue moon-phase-svg" width="${size}" height="${size}" viewBox="0 0 24 24" aria-hidden="true">
      <circle cx="${cx}" cy="${cy}" r="${r}" fill="var(--moon-dark)" stroke="var(--moon-stroke)" stroke-width="1.25" />
      ${litPath}
    </svg>
  `.trim();
}

export function renderPlanetCue(bodyName, size = 16) {
  const cue = PLANET_CUES[bodyName];
  if (!cue) return "";

  if (cue.ringed) {
    return `
      <svg class="sky-cue planet-cue" width="${Math.round(size * 1.45)}" height="${size}" viewBox="0 0 28 20" aria-hidden="true">
        <ellipse cx="14" cy="10" rx="11.5" ry="3.2" transform="rotate(-18 14 10)" fill="none" stroke="${cue.color}" stroke-opacity="0.7" stroke-width="1.25" />
        <circle cx="14" cy="10" r="4.8" fill="${cue.color}" />
      </svg>
    `.trim();
  }

  const r = Math.max(4, Math.round(size * 0.34));
  return `
    <svg class="sky-cue planet-cue" width="${size}" height="${size}" viewBox="0 0 20 20" aria-hidden="true">
      <circle cx="10" cy="10" r="${r + 2.2}" fill="${cue.rim}" />
      <circle cx="10" cy="10" r="${r}" fill="${cue.color}" />
    </svg>
  `.trim();
}

export function renderEventCue(event, size = 16) {
  if (typeof event.moonPhaseDeg === "number") {
    return renderMoonPhaseSvg(event.moonPhaseDeg, size + 2);
  }

  if (event.category === "moon") {
    const t = event.title.toLowerCase();
    if (t.includes("new moon")) return renderMoonPhaseSvg(0, size + 2);
    if (t.includes("first quarter")) return renderMoonPhaseSvg(90, size + 2);
    if (t.includes("full moon")) return renderMoonPhaseSvg(180, size + 2);
    if (t.includes("last quarter") || t.includes("third quarter")) {
      return renderMoonPhaseSvg(270, size + 2);
    }
  }

  if (event.subCategory === "planet" && event.body) {
    return renderPlanetCue(event.body, size);
  }

  return "";
}
