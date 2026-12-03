import * as satellite from "satellite.js";
import * as Astronomy from "astronomy-engine";
import { azimuthToCardinal } from "./astro-events.js";

const DEG2RAD = Math.PI / 180;
const RAD2DEG = 180 / Math.PI;
const AU_KM = 149597870.7;
const EARTH_RADIUS_KM = 6371;
const TLE_CACHE_KEY = "nebra.iss.tle.v1";
const TLE_TTL_MS = 6 * 60 * 60 * 1000;

function parseTleText(text) {
  const lines = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  const line1 = lines.find((l) => l.startsWith("1 "));
  const line2 = lines.find((l) => l.startsWith("2 "));
  if (!line1 || !line2) throw new Error("Invalid TLE text");
  return { line1, line2, fetchedAt: new Date().toISOString() };
}

export async function fetchIssTle() {
  // 1. Check browser session/local cache first
  try {
    const cached = JSON.parse(localStorage.getItem(TLE_CACHE_KEY) || "null");
    if (cached && cached.line1 && cached.line2 && Date.now() - cached.savedAt < TLE_TTL_MS) {
      return { ...cached, stale: false };
    }
  } catch {
    // Ignore cache errors
  }

  // 2. Try Vercel serverless proxy (/api/iss) first
  try {
    const res = await fetch("/api/iss");
    const contentType = res.headers.get("content-type") || "";
    if (res.ok && contentType.includes("application/json")) {
      const data = await res.json();
      if (data.line1 && data.line2) {
        const record = { line1: data.line1, line2: data.line2, savedAt: Date.now() };
        try {
          localStorage.setItem(TLE_CACHE_KEY, JSON.stringify(record));
        } catch {}
        return { ...record, stale: false };
      }
    }
  } catch {
    // Fall through to direct fetch (normal during local `vite` dev)
  }

  // 3. Direct CelesTrak fetch fallback (for local Vite dev)
  try {
    const res = await fetch("https://celestrak.org/NORAD/elements/gp.php?CATNR=25544&FORMAT=TLE");
    if (res.ok) {
      const parsed = parseTleText(await res.text());
      const record = { line1: parsed.line1, line2: parsed.line2, savedAt: Date.now() };
      try {
        localStorage.setItem(TLE_CACHE_KEY, JSON.stringify(record));
      } catch {}
      return { ...record, stale: false };
    }
  } catch {
    // Fall through to secondary mirror
  }

  // 4. Secondary TLE API mirror
  try {
    const res = await fetch("https://tle.ivanstanojevic.me/api/tle/25544");
    if (res.ok) {
      const data = await res.json();
      if (data.line1 && data.line2) {
        const record = { line1: data.line1, line2: data.line2, savedAt: Date.now() };
        try {
          localStorage.setItem(TLE_CACHE_KEY, JSON.stringify(record));
        } catch {}
        return { ...record, stale: false };
      }
    }
  } catch {
    // Fall through to stale cache
  }

  // 5. Return last known cached TLE marked stale if completely offline
  try {
    const cached = JSON.parse(localStorage.getItem(TLE_CACHE_KEY) || "null");
    if (cached && cached.line1 && cached.line2) {
      return { ...cached, stale: true };
    }
  } catch {}

  throw new Error("ISS orbital elements unavailable");
}

function getSunAltitude(date, observer) {
  const equ = Astronomy.Equator(Astronomy.Body.Sun, date, observer, true, true);
  const hor = Astronomy.Horizon(date, observer, equ.ra, equ.dec, "normal");
  return hor.altitude;
}

function isSatelliteSunlit(posEci, date) {
  const sunVec = Astronomy.GeoVector(Astronomy.Body.Sun, date, true);
  const sx = sunVec.x * AU_KM;
  const sy = sunVec.y * AU_KM;
  const sz = sunVec.z * AU_KM;
  const sMag = Math.hypot(sx, sy, sz);
  const ux = sx / sMag;
  const uy = sy / sMag;
  const uz = sz / sMag;

  const dot = posEci.x * ux + posEci.y * uy + posEci.z * uz;
  if (dot > 0) return true;

  const rSq = posEci.x * posEci.x + posEci.y * posEci.y + posEci.z * posEci.z;
  const perpSq = rSq - dot * dot;
  return perpSq > EARTH_RADIUS_KM * EARTH_RADIUS_KM;
}

function getIssLookAngles(satrec, date, observerGd) {
  const prop = satellite.propagate(satrec, date);
  if (!prop || !prop.position || typeof prop.position === "boolean") return null;

  const gmst = satellite.gstime(date);
  const posEcf = satellite.eciToEcf(prop.position, gmst);
  const look = satellite.ecfToLookAngles(observerGd, posEcf);

  return {
    azimuth: look.azimuth * RAD2DEG,
    altitude: look.elevation * RAD2DEG,
    rangeKm: look.rangeSat,
    positionEci: prop.position,
  };
}

export function computeVisibleIssPasses(tle, location, now = new Date(), days = 7) {
  const satrec = satellite.twoline2satrec(tle.line1, tle.line2);
  const observerGd = {
    longitude: location.lon * DEG2RAD,
    latitude: location.lat * DEG2RAD,
    height: (location.elevation || 0) / 1000,
  };
  const astroObserver = new Astronomy.Observer(
    location.lat,
    location.lon,
    location.elevation || 0
  );

  const passes = [];
  const endMs = now.getTime() + days * 24 * 60 * 60 * 1000;
  const coarseStepMs = 60 * 1000; // 1 minute
  const fineStepMs = 10 * 1000; // 10 seconds

  let t = now.getTime();

  while (t < endMs && passes.length < 8) {
    const date = new Date(t);
    const look = getIssLookAngles(satrec, date, observerGd);

    if (look && look.altitude >= 10) {
      // Refine around this overhead pass at 10-second intervals
      let scanStart = t - 4 * 60 * 1000;
      const scanEnd = t + 12 * 60 * 1000;
      const track = [];

      for (let s = Math.max(now.getTime(), scanStart); s <= scanEnd; s += fineStepMs) {
        const sd = new Date(s);
        const sl = getIssLookAngles(satrec, sd, observerGd);
        if (!sl || sl.altitude < 10) continue;

        const sunAlt = getSunAltitude(sd, astroObserver);
        if (sunAlt > -6) continue; // Sky too bright

        if (!isSatelliteSunlit(sl.positionEci, sd)) continue; // ISS in Earth's shadow

        track.push({
          date: sd,
          azimuth: sl.azimuth,
          altitude: sl.altitude,
          rangeKm: sl.rangeKm,
        });
      }

      if (track.length >= 3) {
        let peak = track[0];
        for (const pt of track) {
          if (pt.altitude > peak.altitude) peak = pt;
        }

        // Only surface passes high enough above trees/buildings to spot easily
        if (peak.altitude >= 15) {
          const start = track[0];
          const end = track[track.length - 1];
          const durationSec = Math.max(10, Math.round((end.date - start.date) / 1000));
          const mins = Math.floor(durationSec / 60);
          const secs = durationSec % 60;
          const durationLabel = mins > 0 ? `${mins}m ${secs}s` : `${secs}s`;

          const startDir = azimuthToCardinal(start.azimuth);
          const peakDir = azimuthToCardinal(peak.azimuth);
          const endDir = azimuthToCardinal(end.azimuth);

          passes.push({
            id: `iss-pass-${start.date.toISOString()}`,
            category: "iss",
            categoryLabel: "ISS Visible Pass",
            title: `ISS Overhead (${Math.round(peak.altitude)}° Peak)`,
            date: start.date,
            endDate: end.date,
            azimuth: peak.azimuth,
            altitude: peak.altitude,
            cardinal: peakDir,
            track,
            summary: `Appears ${startDir} → peaks ${Math.round(peak.altitude)}° ${peakDir} → disappears ${endDir} (${durationLabel}).`,
            notes: `The International Space Station will cross your sky illuminated by sunlight while your local sky is dark. Look toward ${startDir} (${Math.round(
              start.azimuth
            )}°) at ${start.date.toLocaleTimeString([], {
              hour: "numeric",
              minute: "2-digit",
            })} for a steady, bright white point of light moving smoothly toward ${endDir}.`,
            metrics: [
              { label: "Duration", value: durationLabel },
              { label: "Max Elevation", value: `${peak.altitude.toFixed(1)}° ${peakDir}` },
              { label: "Path", value: `${startDir} → ${endDir}` },
              { label: "Closest Range", value: `${Math.round(peak.rangeKm)} km` },
            ],
          });
        }
      }

      // Skip past this orbital pass (~20 mins) before resuming coarse scan
      t += 20 * 60 * 1000;
    } else {
      t += coarseStepMs;
    }
  }

  return passes;
}
