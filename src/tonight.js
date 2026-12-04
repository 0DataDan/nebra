import * as Astronomy from "astronomy-engine";
import { azimuthToCardinal } from "./astro-events.js";

const VISIBLE_PLANETS = [
  { key: "Venus", body: Astronomy.Body.Venus, tagline: "Brilliant evening or morning star" },
  { key: "Jupiter", body: Astronomy.Body.Jupiter, tagline: "Brightest giant planet; four moons visible in binoculars" },
  { key: "Mars", body: Astronomy.Body.Mars, tagline: "Distinct steady rusty-ochre glow" },
  { key: "Saturn", body: Astronomy.Body.Saturn, tagline: "Warm golden-white steady point; rings visible in small scopes" },
  { key: "Mercury", body: Astronomy.Body.Mercury, tagline: "Elusive inner planet low near the twilight horizon" },
];

// Curated visible sky landmarks (J2000 RA in hours, Dec in degrees)
const SKY_LANDMARKS = [
  {
    id: "pleiades",
    title: "The Pleiades",
    listBadge: "Star Cluster",
    inspectorBadge: "M45 · Open Cluster",
    ra: 3.79,
    dec: 24.12,
    mag: 1.6,
    region: "Taurus · Open Star Cluster (M45)",
    notes: "The unmistakable seven-star cluster embossed on the original 3,600-year-old Nebra Sky Disk. Easily visible without optics as a tight misty dipper of blue-white stars.",
  },
  {
    id: "sirius",
    title: "Sirius",
    ra: 6.75,
    dec: -16.72,
    mag: -1.46,
    region: "Canis Major · Brightest Night Star",
    notes: "The brightest star in Earth's night sky. Often twinkles with rapid white and blue flashes when low near the horizon.",
  },
  {
    id: "orion",
    title: "Orion (Betelgeuse)",
    ra: 5.92,
    dec: 7.41,
    mag: 0.5,
    region: "Orion · Red Supergiant Shoulder",
    notes: "Look for the iconic three-star belt with bright reddish Betelgeuse marking Orion's upper shoulder and blue-white Rigel opposite.",
  },
  {
    id: "aldebaran",
    title: "Aldebaran",
    ra: 4.6,
    dec: 16.51,
    mag: 0.86,
    region: "Taurus · Eye of the Bull",
    notes: "An orange-red giant anchoring the V-shaped Hyades cluster, sitting just below and left of the Pleiades.",
  },
  {
    id: "capella",
    title: "Capella",
    ra: 5.28,
    dec: 46.0,
    mag: 0.08,
    region: "Auriga · Winter Hexagon",
    notes: "One of the brightest stars in the northern sky—actually a quadruple star system shining with a crisp golden-white light.",
  },
  {
    id: "polaris",
    title: "Polaris (North Star)",
    ra: 2.53,
    dec: 89.26,
    mag: 1.98,
    region: "Ursa Minor · Celestial North",
    notes: "Holds nearly motionless due North at an altitude equal to your latitude, serving as a reliable anchor for orienting yourself.",
  },
  {
    id: "big-dipper",
    title: "Big Dipper (Dubhe)",
    ra: 11.06,
    dec: 61.75,
    mag: 1.79,
    region: "Ursa Major · Pointer Star",
    notes: "The outer lip of the Big Dipper's bowl. Drawing a line through Merak and Dubhe points straight to Polaris.",
  },
  {
    id: "cassiopeia",
    title: "Cassiopeia (Schedar)",
    ra: 0.68,
    dec: 56.54,
    mag: 2.24,
    region: "Cassiopeia · W-Shaped Asterism",
    notes: "A sharp five-star W (or M) sitting across the North Star from the Big Dipper, rich with Milky Way star fields.",
  },
  {
    id: "vega",
    title: "Vega",
    ra: 18.62,
    dec: 38.78,
    mag: 0.03,
    region: "Lyra · Summer Triangle",
    notes: "A brilliant blue-white star only 25 light-years away, anchoring the brightest corner of the Summer Triangle.",
  },
  {
    id: "arcturus",
    title: "Arcturus",
    ra: 14.26,
    dec: 19.18,
    mag: -0.05,
    region: "Boötes · Orange Giant",
    notes: "The brightest star in the northern celestial hemisphere. Follow the curve of the Big Dipper's handle to 'arc to Arcturus'.",
  },
  {
    id: "altair",
    title: "Altair",
    ra: 19.85,
    dec: 8.87,
    mag: 0.76,
    region: "Aquila · Summer Triangle",
    notes: "A rapidly spinning nearby star flanked closely by two fainter stars on either side, forming the Eagle's wing.",
  },
  {
    id: "antares",
    title: "Antares",
    ra: 16.49,
    dec: -26.43,
    mag: 0.96,
    region: "Scorpius · Heart of the Scorpion",
    notes: "A massive red supergiant whose name means 'rival of Mars' for its striking reddish color low in the southern sky.",
  },
];

// Major annual meteor showers (J2000 radiant RA in hours, Dec in degrees)
const METEOR_SHOWERS = [
  {
    id: "quadrantids",
    title: "Quadrantids Meteor Shower",
    month: 1,
    day: 4,
    ra: 15.33,
    dec: 49.0,
    zhr: "80–120 / hr",
    parent: "Asteroid 2003 EH1",
    notes: "One of the strongest annual showers with a sharp, brief peak. Best viewed in the pre-dawn hours from a dark northern horizon.",
  },
  {
    id: "lyrids",
    title: "Lyrids Meteor Shower",
    month: 4,
    day: 22,
    ra: 18.07,
    dec: 34.0,
    zhr: "15–20 / hr",
    parent: "Comet C/1861 G1 Thatcher",
    notes: "A reliable spring shower known for fast, bright meteors and occasional luminous dust trails.",
  },
  {
    id: "eta-aquariids",
    title: "Eta Aquariids Meteor Shower",
    month: 5,
    day: 6,
    ra: 22.53,
    dec: -1.0,
    zhr: "30–50 / hr",
    parent: "Comet 1P/Halley",
    notes: "Debris from Halley's Comet producing swift Earth-grazing meteors before dawn. Strongest from southern and mid-northern latitudes.",
  },
  {
    id: "perseids",
    title: "Perseids Meteor Shower",
    month: 8,
    day: 13,
    ra: 3.2,
    dec: 58.0,
    zhr: "60–100 / hr",
    parent: "Comet 109P/Swift-Tuttle",
    notes: "The premier summer meteor shower—warm nights, high rates, and frequent bright fireballs radiating from Perseus in the northeast.",
  },
  {
    id: "orionids",
    title: "Orionids Meteor Shower",
    month: 10,
    day: 21,
    ra: 6.33,
    dec: 16.0,
    zhr: "15–20 / hr",
    parent: "Comet 1P/Halley",
    notes: "A second annual pass through Halley's Comet debris stream, producing very fast meteors after midnight.",
  },
  {
    id: "leonids",
    title: "Leonids Meteor Shower",
    month: 11,
    day: 17,
    ra: 10.13,
    dec: 22.0,
    zhr: "10–15 / hr",
    parent: "Comet 55P/Tempel-Tuttle",
    notes: "Among the fastest meteors of the year (71 km/s), best observed after midnight as Leo climbs in the east.",
  },
  {
    id: "geminids",
    title: "Geminids Meteor Shower",
    month: 12,
    day: 14,
    ra: 7.47,
    dec: 33.0,
    zhr: "100–120 / hr",
    parent: "Asteroid 3200 Phaethon",
    notes: "The richest and most dependable meteor shower of the year. Bright, moderately slow meteors appear as early as 9–10 PM and peak around 2 AM.",
  },
  {
    id: "ursids",
    title: "Ursids Meteor Shower",
    month: 12,
    day: 22,
    ra: 14.47,
    dec: 76.0,
    zhr: "5–10 / hr",
    parent: "Comet 8P/Tuttle",
    notes: "A quiet solstice-week shower radiating near the Little Dipper's bowl, staying above the horizon all night across northern latitudes.",
  },
];

export function altitudeLabel(altDeg) {
  if (altDeg < 0) return "Below horizon";
  if (altDeg < 20) return "Low";
  if (altDeg < 45) return "Mid-sky";
  if (altDeg < 70) return "High";
  return "Overhead";
}

export function magnitudeLabel(mag) {
  if (mag <= -3.0) return "Brilliant";
  if (mag <= -1.0) return "Very Bright";
  if (mag <= 1.0) return "Bright";
  if (mag <= 2.5) return "Moderate";
  return "Faint";
}

export function classifyNightBucket(date, isUpNow = false) {
  if (isUpNow) return "now";
  const h = date.getHours();
  if (h >= 16 && h < 23) return "evening";
  if (h >= 23 || h < 3) return "late";
  return "predawn";
}

function getBodyHorizon(body, date, observer) {
  const equ = Astronomy.Equator(body, date, observer, true, true);
  const hor = Astronomy.Horizon(date, observer, equ.ra, equ.dec, "normal");
  return {
    azimuth: hor.azimuth,
    altitude: hor.altitude,
    cardinal: azimuthToCardinal(hor.azimuth),
  };
}

function getFixedHorizon(ra, dec, date, observer) {
  const hor = Astronomy.Horizon(date, observer, ra, dec, "normal");
  return {
    azimuth: hor.azimuth,
    altitude: hor.altitude,
    cardinal: azimuthToCardinal(hor.azimuth),
  };
}

function moonPhaseName(angleDeg) {
  const a = ((angleDeg % 360) + 360) % 360;
  if (a < 15 || a >= 345) return "New Moon";
  if (a < 75) return "Waxing Crescent";
  if (a < 105) return "First Quarter";
  if (a < 165) return "Waxing Gibbous";
  if (a < 195) return "Full Moon";
  if (a < 255) return "Waning Gibbous";
  if (a < 285) return "Last Quarter";
  return "Waning Crescent";
}

function getDarkSkyWindow(now, observer) {
  const sunNow = getBodyHorizon(Astronomy.Body.Sun, now, observer);
  const isDarkNow = sunNow.altitude < -6;

  if (isDarkNow) {
    const nextSunrise = Astronomy.SearchRiseSet(Astronomy.Body.Sun, observer, +1, now, 1.5);
    const end = nextSunrise
      ? new Date(Math.min(nextSunrise.date.getTime(), now.getTime() + 14 * 3600000))
      : new Date(now.getTime() + 10 * 3600000);
    return { isDarkNow: true, start: now, end };
  }

  const nextSunset = Astronomy.SearchRiseSet(Astronomy.Body.Sun, observer, -1, now, 1.5);
  const start = nextSunset
    ? new Date(nextSunset.date.getTime() + 30 * 60000)
    : new Date(now.getTime() + 4 * 3600000);
  const nextSunrise = Astronomy.SearchRiseSet(Astronomy.Body.Sun, observer, +1, start, 1.5);
  const end = nextSunrise
    ? new Date(Math.min(nextSunrise.date.getTime(), start.getTime() + 14 * 3600000))
    : new Date(start.getTime() + 10 * 3600000);

  return { isDarkNow: false, start, end };
}

function formatTimeShort(date) {
  return date.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
}

function sampleWindowStats(evalFn, window, now) {
  const stepMs = 20 * 60000;
  const nowHor = evalFn(now);
  let peak = { date: window.start, ...evalFn(window.start) };
  let firstVisible = null;
  let lastVisible = null;

  for (let t = window.start.getTime(); t <= window.end.getTime(); t += stepMs) {
    const d = new Date(t);
    const h = evalFn(d);
    if (h.altitude > peak.altitude) {
      peak = { date: d, ...h };
    }
    if (h.altitude >= 10) {
      if (!firstVisible) firstVisible = { date: d, ...h };
      lastVisible = { date: d, ...h };
    }
  }

  return { nowHor, peak, firstVisible, lastVisible };
}

export function buildMeteorShowers(location, now = new Date()) {
  const observer = new Astronomy.Observer(location.lat, location.lon, location.elevation || 0);
  const year = now.getFullYear();

  return METEOR_SHOWERS.map((shower) => {
    let peakDate = new Date(year, shower.month - 1, shower.day, 2, 0, 0, 0);
    if (peakDate.getTime() < now.getTime() - 36 * 3600000) {
      peakDate = new Date(year + 1, shower.month - 1, shower.day, 2, 0, 0, 0);
    }

    const hor = getFixedHorizon(shower.ra, shower.dec, peakDate, observer);
    const moonIllum = Astronomy.Illumination(Astronomy.Body.Moon, peakDate);
    const moonPct = Math.round((moonIllum.phase_fraction || 0) * 100);
    const moonImpact =
      moonPct <= 30 ? "Favorable dark skies" : moonPct <= 65 ? "Moderate moonlight" : "Bright moonlight glare";
    const heightWord = altitudeLabel(hor.altitude);

    return {
      id: `shower-${shower.id}-${peakDate.getFullYear()}`,
      category: "shower",
      categoryLabel: "Meteor Shower",
      title: shower.title,
      date: peakDate,
      ra: shower.ra,
      dec: shower.dec,
      azimuth: hor.azimuth,
      altitude: hor.altitude,
      cardinal: hor.cardinal,
      summary: `Up to ${shower.zhr} · Origin ${heightWord.toLowerCase()} in the ${hor.cardinal} (${Math.round(hor.altitude)}°) at 2 AM · ${moonPct}% Moon.`,
      notes: `${shower.notes} On peak night the Moon is ${moonPct}% illuminated (${moonImpact.toLowerCase()}). Use the Sky Radar to locate the radiant (origin point), then scan a wide patch of dark sky away from it.`,
      metrics: [
        { label: "Est. Peak Rate", value: shower.zhr },
        { label: "Origin (2 AM)", value: `${Math.round(hor.azimuth)}° ${hor.cardinal}` },
        { label: "Origin Height", value: `${hor.altitude.toFixed(1)}° · ${heightWord}` },
        { label: "Moon Glare", value: `${moonPct}% (${moonImpact.split(" ")[0]})` },
      ],
    };
  }).sort((a, b) => a.date - b.date);
}

export function buildTonightTargets(location, now = new Date()) {
  const observer = new Astronomy.Observer(location.lat, location.lon, location.elevation || 0);
  const window = getDarkSkyWindow(now, observer);
  const targets = [];

  // 1. Tonight's Moon
  const moonStats = sampleWindowStats(
    (d) => getBodyHorizon(Astronomy.Body.Moon, d, observer),
    window,
    now
  );
  const moonPhaseDeg = Astronomy.MoonPhase(now);
  const moonName = moonPhaseName(moonPhaseDeg);
  const moonIllumPct = Math.round(
    (Astronomy.Illumination(Astronomy.Body.Moon, now).phase_fraction || 0) * 100
  );
  const moonUpNow = window.isDarkNow && moonStats.nowHor.altitude >= 4;
  const moonFocus = moonUpNow ? { date: now, ...moonStats.nowHor } : moonStats.peak;
  const moonStart = moonUpNow ? now : moonStats.firstVisible?.date || moonStats.peak.date;
  const moonHeight = altitudeLabel(moonFocus.altitude);

  if (moonUpNow || moonStats.peak.altitude >= 4) {
    targets.push({
      id: "tonight-moon",
      category: "tonight",
      subCategory: "moon",
      categoryLabel: "Tonight · Moon",
      title: `${moonName} (${moonIllumPct}%)`,
      body: "Moon",
      moonPhaseDeg,
      isTonightTarget: true,
      isUpNow: moonUpNow,
      timeBucket: classifyNightBucket(moonStart, moonUpNow),
      sortTime: moonStart.getTime(),
      date: moonFocus.date,
      azimuth: moonFocus.azimuth,
      altitude: moonFocus.altitude,
      cardinal: moonFocus.cardinal,
      statusBadge: moonUpNow
        ? "UP NOW"
        : moonStats.firstVisible
          ? formatTimeShort(moonStats.firstVisible.date)
          : formatTimeShort(moonStats.peak.date),
      timeHint: moonUpNow
        ? `Peaks ${Math.round(moonStats.peak.altitude)}° at ${formatTimeShort(moonStats.peak.date)}`
        : moonStats.firstVisible
          ? `Until ${formatTimeShort(moonStats.lastVisible.date)}`
          : "Low near horizon",
      summary: moonUpNow
        ? `${moonHeight} in the ${moonStats.nowHor.cardinal} (${Math.round(moonStats.nowHor.altitude)}°) right now.`
        : `Visible ${formatTimeShort(moonStart)} – ${formatTimeShort(moonStats.lastVisible?.date || moonStats.peak.date)} tonight.`,
      notes: `Live lunar tracker for your coordinates. Scrub the Sky Radar to trace the Moon's path across tonight's sky, or engage Live Compass on mobile to aim directly at it.`,
      metrics: [
        { label: "Phase", value: moonName },
        { label: "Illumination", value: `${moonIllumPct}%` },
        { label: moonUpNow ? "Direction" : "Peak Direction", value: `${Math.round(moonFocus.azimuth)}° ${moonFocus.cardinal}` },
        { label: moonUpNow ? "Height" : "Peak Height", value: `${moonFocus.altitude.toFixed(1)}° · ${moonHeight}` },
      ],
      sortPriority: 5,
    });
  }

  // 2. Visible Planets Tonight
  for (const planet of VISIBLE_PLANETS) {
    const stats = sampleWindowStats(
      (d) => getBodyHorizon(planet.body, d, observer),
      window,
      now
    );

    if (stats.peak.altitude < 10) continue;

    const illum = Astronomy.Illumination(planet.body, stats.peak.date);
    const magStr = `${illum.mag >= 0 ? "+" : ""}${illum.mag.toFixed(1)}`;
    const brightWord = magnitudeLabel(illum.mag);
    const isUpNow = window.isDarkNow && stats.nowHor.altitude >= 8;
    const focus = isUpNow ? { date: now, ...stats.nowHor } : stats.peak;
    const startTime = isUpNow ? now : stats.firstVisible?.date || stats.peak.date;
    const focusHeight = altitudeLabel(focus.altitude);

    targets.push({
      id: `tonight-planet-${planet.key.toLowerCase()}`,
      category: "tonight",
      subCategory: "planet",
      categoryLabel: "Tonight · Planet",
      title: planet.key,
      listBadge: brightWord,
      inspectorBadge: `${brightWord} · Mag ${magStr}`,
      body: planet.key,
      isTonightTarget: true,
      isUpNow,
      timeBucket: classifyNightBucket(startTime, isUpNow),
      sortTime: startTime.getTime(),
      date: focus.date,
      azimuth: focus.azimuth,
      altitude: focus.altitude,
      cardinal: focus.cardinal,
      statusBadge: isUpNow ? "UP NOW" : formatTimeShort(startTime),
      timeHint: isUpNow
        ? `Peak ${formatTimeShort(stats.peak.date)}`
        : stats.lastVisible
          ? `Best ${formatTimeShort(stats.peak.date)}`
          : `Peak ${Math.round(stats.peak.altitude)}°`,
      summary: `${planet.tagline}.`,
      notes: `${planet.key} shines as a ${brightWord.toLowerCase()} planet tonight (magnitude ${magStr}—lower and negative numbers mean brighter). Unlike stars, planets shine with a steady, non-twinkling light.`,
      metrics: [
        { label: "Brightness", value: `${brightWord} (${magStr})` },
        { label: isUpNow ? "Direction" : "Peak Direction", value: `${Math.round(focus.azimuth)}° ${focus.cardinal}` },
        { label: isUpNow ? "Height" : "Peak Height", value: `${focus.altitude.toFixed(1)}° · ${focusHeight}` },
        { label: "Peak Tonight", value: `${Math.round(stats.peak.altitude)}° at ${formatTimeShort(stats.peak.date)}` },
      ],
      sortPriority: 15 + illum.mag,
    });
  }

  // 3. Curated Iconic Stars & Constellations Above Your Horizon Tonight
  for (const star of SKY_LANDMARKS) {
    const stats = sampleWindowStats(
      (d) => getFixedHorizon(star.ra, star.dec, d, observer),
      window,
      now
    );

    if (stats.peak.altitude < 18) continue;

    const isUpNow = window.isDarkNow && stats.nowHor.altitude >= 12;
    const focus = isUpNow ? { date: now, ...stats.nowHor } : stats.peak;
    const startTime = isUpNow ? now : stats.firstVisible?.date || stats.peak.date;
    const magStr = `${star.mag >= 0 ? "+" : ""}${star.mag.toFixed(1)}`;
    const brightWord = magnitudeLabel(star.mag);
    const focusHeight = altitudeLabel(focus.altitude);

    targets.push({
      id: `tonight-star-${star.id}`,
      category: "tonight",
      subCategory: "star",
      categoryLabel: "Tonight · Sky Landmark",
      title: star.title,
      listBadge: star.listBadge || brightWord,
      inspectorBadge: star.inspectorBadge || `${brightWord} · Mag ${magStr}`,
      ra: star.ra,
      dec: star.dec,
      isTonightTarget: true,
      isUpNow,
      timeBucket: classifyNightBucket(startTime, isUpNow),
      sortTime: startTime.getTime(),
      date: focus.date,
      azimuth: focus.azimuth,
      altitude: focus.altitude,
      cardinal: focus.cardinal,
      statusBadge: isUpNow ? "UP NOW" : formatTimeShort(startTime),
      timeHint: `Best ${formatTimeShort(stats.peak.date)}`,
      summary: `${star.region}.`,
      notes: star.notes,
      metrics: [
        { label: "Constellation", value: star.region.split(" · ")[0] },
        { label: "Brightness", value: `${brightWord} (${magStr})` },
        { label: isUpNow ? "Direction" : "Peak Direction", value: `${Math.round(focus.azimuth)}° ${focus.cardinal}` },
        { label: isUpNow ? "Height" : "Peak Height", value: `${focus.altitude.toFixed(1)}° · ${focusHeight}` },
      ],
      sortPriority: 50 + (star.id === "pleiades" ? -12 : star.mag),
    });
  }

  return targets.sort((a, b) => a.sortTime - b.sortTime || a.sortPriority - b.sortPriority);
}

const CONTEXT_STAR_LABELS = {
  pleiades: "Pleiades",
  sirius: "Sirius",
  orion: "Orion",
  capella: "Capella",
  polaris: "Polaris",
  "big-dipper": "Dipper",
  vega: "Vega",
  arcturus: "Arcturus",
};

// Returns nearby visible sky anchors (Moon, planets, bright landmarks) for radar star-hopping
export function getSkyContextBodies(location, date, excludeEvent = null) {
  const observer = new Astronomy.Observer(location.lat, location.lon, location.elevation || 0);
  const results = [];
  const excludeId = excludeEvent?.id || "";
  const excludeBody = excludeEvent?.body || "";

  // 1. Moon
  if (excludeId !== "tonight-moon" && excludeBody !== "Moon") {
    const h = getBodyHorizon(Astronomy.Body.Moon, date, observer);
    if (h.altitude >= 3) {
      results.push({ id: "ctx-moon", label: "Moon", kind: "moon", azimuth: h.azimuth, altitude: h.altitude });
    }
  }

  // 2. Naked-eye planets
  for (const planet of VISIBLE_PLANETS) {
    if (excludeId === `tonight-planet-${planet.key.toLowerCase()}` || excludeBody === planet.key) {
      continue;
    }
    const h = getBodyHorizon(planet.body, date, observer);
    if (h.altitude >= 4) {
      results.push({
        id: `ctx-${planet.key.toLowerCase()}`,
        label: planet.key,
        kind: "planet",
        azimuth: h.azimuth,
        altitude: h.altitude,
      });
    }
  }

  // 3. Bright anchor stars / clusters
  for (const star of SKY_LANDMARKS) {
    const shortLabel = CONTEXT_STAR_LABELS[star.id];
    if (!shortLabel) continue;
    if (excludeId === `tonight-star-${star.id}`) continue;
    if (
      typeof excludeEvent?.ra === "number" &&
      Math.abs(excludeEvent.ra - star.ra) < 0.05 &&
      Math.abs(excludeEvent.dec - star.dec) < 0.2
    ) {
      continue;
    }

    const h = getFixedHorizon(star.ra, star.dec, date, observer);
    if (h.altitude >= 6) {
      results.push({
        id: `ctx-${star.id}`,
        label: shortLabel,
        kind: "star",
        azimuth: h.azimuth,
        altitude: h.altitude,
      });
    }
  }

  return results;
}

// Local Sunset -> True Dark (Astronomical Dusk, -18°) -> Sunrise timeline
export function getTwilightTimeline(location, now = new Date()) {
  const observer = new Astronomy.Observer(location.lat, location.lon, location.elevation || 0);
  const sunNow = getBodyHorizon(Astronomy.Body.Sun, now, observer);
  const isPastSunset = sunNow.altitude < -0.83;

  const sunsetAnchor = isPastSunset ? new Date(now.getTime() - 15 * 3600000) : now;
  const sunsetTime = Astronomy.SearchRiseSet(Astronomy.Body.Sun, observer, -1, sunsetAnchor, 1.5);
  const sunset = sunsetTime ? sunsetTime.date : null;

  const duskSearchStart = sunset || now;
  const astroDusk = Astronomy.SearchAltitude(Astronomy.Body.Sun, observer, -1, duskSearchStart, 0.75, -18);
  const nauticalDusk = !astroDusk
    ? Astronomy.SearchAltitude(Astronomy.Body.Sun, observer, -1, duskSearchStart, 0.75, -12)
    : null;
  const trueDark = astroDusk ? astroDusk.date : nauticalDusk ? nauticalDusk.date : null;

  const sunriseAnchor = isPastSunset ? now : sunset || now;
  const sunriseTime = Astronomy.SearchRiseSet(Astronomy.Body.Sun, observer, +1, sunriseAnchor, 1.5);
  const sunrise = sunriseTime ? sunriseTime.date : null;

  let phase = "daylight";
  if (sunNow.altitude <= -18) phase = "dark";
  else if (sunNow.altitude < -0.83) phase = "twilight";

  return {
    phase,
    sunsetText: sunset ? formatTimeShort(sunset) : "--",
    trueDarkText: trueDark ? formatTimeShort(trueDark) : "No true dark",
    sunriseText: sunrise ? formatTimeShort(sunrise) : "--",
  };
}

// Builds a Sunset -> Sunrise timeline (10-min steps) for the full Sky Map scrubber
export function getNightScrubWindow(location, now = new Date()) {
  const observer = new Astronomy.Observer(location.lat, location.lon, location.elevation || 0);
  const sunNow = getBodyHorizon(Astronomy.Body.Sun, now, observer);
  const isDarkNow = sunNow.altitude < -6;

  let start;
  let end;

  if (isDarkNow) {
    const prevSunset = Astronomy.SearchRiseSet(Astronomy.Body.Sun, observer, -1, new Date(now.getTime() - 15 * 3600000), 1.5);
    const nextSunrise = Astronomy.SearchRiseSet(Astronomy.Body.Sun, observer, +1, now, 1.5);
    start = prevSunset ? prevSunset.date : new Date(now.getTime() - 3 * 3600000);
    end = nextSunrise ? nextSunrise.date : new Date(now.getTime() + 8 * 3600000);
  } else {
    const nextSunset = Astronomy.SearchRiseSet(Astronomy.Body.Sun, observer, -1, now, 1.5);
    start = nextSunset ? nextSunset.date : new Date(now.getTime() + 2 * 3600000);
    const nextSunrise = Astronomy.SearchRiseSet(Astronomy.Body.Sun, observer, +1, start, 1.5);
    end = nextSunrise ? nextSunrise.date : new Date(start.getTime() + 12 * 3600000);
  }

  const stepMs = 10 * 60000;
  const times = [];
  for (let t = start.getTime(); t <= end.getTime(); t += stepMs) {
    times.push(new Date(t));
  }
  if (!times.length) times.push(now);

  // Default to Now if dark; otherwise ~75 min after sunset so the evening sky is populated
  const defaultTargetMs = isDarkNow ? now.getTime() : start.getTime() + 75 * 60000;
  let defaultIndex = 0;
  let bestDiff = Infinity;
  times.forEach((d, idx) => {
    const diff = Math.abs(d.getTime() - defaultTargetMs);
    if (diff < bestDiff) {
      bestDiff = diff;
      defaultIndex = idx;
    }
  });

  return { times, defaultIndex, isDarkNow };
}

// Evaluates every Tonight target's live azimuth & altitude at a specific scrubbed timestamp
export function getSkyMapTargetsAt(targets, location, date) {
  const observer = new Astronomy.Observer(location.lat, location.lon, location.elevation || 0);
  const plotted = [];

  for (const ev of targets) {
    let hor = null;

    if (ev.body && Astronomy.Body[ev.body]) {
      hor = getBodyHorizon(Astronomy.Body[ev.body], date, observer);
    } else if (typeof ev.ra === "number" && typeof ev.dec === "number") {
      hor = getFixedHorizon(ev.ra, ev.dec, date, observer);
    } else if (ev.category === "iss" && Array.isArray(ev.track) && ev.track.length) {
      const tMs = date.getTime();
      const firstMs = ev.track[0].date.getTime();
      const lastMs = ev.track[ev.track.length - 1].date.getTime();
      if (tMs >= firstMs - 300000 && tMs <= lastMs + 300000) {
        let closest = ev.track[0];
        let minDiff = Infinity;
        for (const pt of ev.track) {
          const d = Math.abs(pt.date.getTime() - tMs);
          if (d < minDiff) {
            minDiff = d;
            closest = pt;
          }
        }
        hor = {
          azimuth: closest.azimuth,
          altitude: closest.altitude,
          cardinal: azimuthToCardinal(closest.azimuth),
        };
      }
    }

    if (!hor || hor.altitude < 0) continue;

    const kind =
      ev.subCategory === "moon" || ev.body === "Moon"
        ? "moon"
        : ev.subCategory === "planet"
          ? "planet"
          : ev.category === "iss"
            ? "iss"
            : "star";

    const shortLabel = ev.title
      .replace(/\s*\([^)]*\)$/, "")
      .replace(/^The\s+/i, "")
      .replace(/\s+Meteor Shower$/i, "");

    plotted.push({
      id: ev.id,
      label: shortLabel,
      kind,
      body: ev.body || null,
      azimuth: hor.azimuth,
      altitude: hor.altitude,
      cardinal: hor.cardinal,
    });
  }

  const order = { iss: 0, moon: 1, planet: 2, star: 3 };
  return plotted.sort((a, b) => (order[a.kind] ?? 9) - (order[b.kind] ?? 9) || b.altitude - a.altitude);
}
