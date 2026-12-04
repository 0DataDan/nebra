import * as Astronomy from "astronomy-engine";

const COMPASS_POINTS = ["N", "NE", "E", "SE", "S", "SW", "W", "NW"];

export function azimuthToCardinal(az) {
  const index = Math.round(((az % 360) / 45)) % 8;
  return COMPASS_POINTS[index];
}

function getHorizontalCoords(body, date, observer) {
  const equ = Astronomy.Equator(body, date, observer, true, true);
  const hor = Astronomy.Horizon(date, observer, equ.ra, equ.dec, "normal");
  return {
    azimuth: hor.azimuth,
    altitude: hor.altitude,
    cardinal: azimuthToCardinal(hor.azimuth),
  };
}

function estimateDaylightHours(date, observer) {
  const startOfDay = new Date(date);
  startOfDay.setHours(0, 0, 0, 0);
  const rise = Astronomy.SearchRiseSet(Astronomy.Body.Sun, observer, +1, startOfDay, 1);
  const set = Astronomy.SearchRiseSet(Astronomy.Body.Sun, observer, -1, startOfDay, 1);
  if (!rise || !set) return null;
  let diffMs = set.date - rise.date;
  if (diffMs < 0) {
    const nextSet = Astronomy.SearchRiseSet(Astronomy.Body.Sun, observer, -1, rise.date, 1);
    if (!nextSet) return null;
    diffMs = nextSet.date - rise.date;
  }
  const totalMinutes = Math.round(diffMs / 60000);
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  return `${hours}h ${minutes}m`;
}

function collectFullMoons(now, observer, count = 6) {
  const events = [];
  let cursor = new Date(now.getTime());

  for (let i = 0; i < count; i++) {
    const phaseTime = Astronomy.SearchMoonPhase(180, cursor, 40);
    if (!phaseTime) break;

    const exactDate = phaseTime.date;
    const hor = getHorizontalCoords(Astronomy.Body.Moon, exactDate, observer);
    const isUpAtPeak = hor.altitude > 0;

    // Find next moonrise near the full moon date for practical evening viewing
    const dayStart = new Date(exactDate);
    dayStart.setHours(0, 0, 0, 0);
    const moonrise = Astronomy.SearchRiseSet(Astronomy.Body.Moon, observer, +1, dayStart, 1);

    events.push({
      id: `full-moon-${exactDate.toISOString()}`,
      category: "moon",
      categoryLabel: "Lunar Phase",
      body: "Moon",
      title: "Full Moon",
      date: exactDate,
      azimuth: hor.azimuth,
      altitude: hor.altitude,
      cardinal: hor.cardinal,
      visibility: isUpAtPeak ? "Above horizon at exact peak" : "Best viewed after local moonrise",
      summary: moonrise
        ? `Rises locally at ${moonrise.date.toLocaleTimeString([], {
            hour: "numeric",
            minute: "2-digit",
          })} in the East.`
        : `Exact peak occurs at ${hor.altitude.toFixed(0)}° altitude.`,
      notes: isUpAtPeak
        ? `The Moon reaches 100% illumination while ${hor.altitude.toFixed(
            1
          )}° above your ${hor.cardinal} horizon. Step outside with a clear view toward ${
            hor.cardinal
          } (${Math.round(hor.azimuth)}°).`
        : `The exact moment of 100% illumination occurs while the Moon is below your horizon, but it will appear virtually full all evening once it rises in the East.`,
      metrics: [
        { label: "Illumination", value: "100%" },
        { label: "Peak Azimuth", value: `${Math.round(hor.azimuth)}° ${hor.cardinal}` },
        { label: "Peak Altitude", value: `${hor.altitude.toFixed(1)}°` },
        {
          label: "Local Moonrise",
          value: moonrise
            ? moonrise.date.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })
            : "—",
        },
      ],
    });

    cursor = new Date(exactDate.getTime() + 10 * 86400000);
  }

  return events;
}

function collectSeasons(now, observer) {
  const year = now.getFullYear();
  const candidates = [];

  for (const y of [year, year + 1]) {
    const s = Astronomy.Seasons(y);
    candidates.push(
      { key: "mar", title: "March Equinox", time: s.mar_equinox },
      { key: "jun", title: "June Solstice", time: s.jun_solstice },
      { key: "sep", title: "September Equinox", time: s.sep_equinox },
      { key: "dec", title: "December Solstice", time: s.dec_solstice }
    );
  }

  return candidates
    .filter((item) => item.time.date > now)
    .slice(0, 4)
    .map((item) => {
      const date = item.time.date;
      const hor = getHorizontalCoords(Astronomy.Body.Sun, date, observer);
      const daylight = estimateDaylightHours(date, observer);

      return {
        id: `season-${item.key}-${date.getFullYear()}`,
        category: "season",
        categoryLabel: "Solar Season",
      body: "Sun",
        title: item.title,
        date,
        azimuth: hor.azimuth,
        altitude: hor.altitude,
        cardinal: hor.cardinal,
        visibility: daylight ? `${daylight} of local daylight` : "Global astronomical moment",
        summary: daylight
          ? `Exact seasonal turn · ${daylight} of daylight at your latitude.`
          : "Exact moment of Earth's axial alignment.",
        notes: `Marks the astronomical shift of the seasons. At your coordinates, this day delivers ${
          daylight || "its seasonal extreme"
        } of daylight.`,
        metrics: [
          { label: "Local Daylight", value: daylight || "—" },
          { label: "Sun Azimuth", value: `${Math.round(hor.azimuth)}° ${hor.cardinal}` },
          { label: "Sun Altitude", value: `${hor.altitude.toFixed(1)}°` },
          { label: "UTC Time", value: date.toISOString().slice(11, 16) + " UTC" },
        ],
      };
    });
}

function collectLunarEclipses(now, observer, count = 3) {
  const events = [];
  let eclipse = Astronomy.SearchLunarEclipse(now);
  let checked = 0;

  while (eclipse && events.length < count && checked < 10) {
    checked++;
    const peakDate = eclipse.peak.date;
    const hor = getHorizontalCoords(Astronomy.Body.Moon, peakDate, observer);
    const kind = eclipse.kind.charAt(0).toUpperCase() + eclipse.kind.slice(1);
    const isVisible = hor.altitude > 0;

    if (isVisible) {
      const obscurationPct = Math.round((eclipse.obscuration || 0) * 100);
      events.push({
        id: `lunar-eclipse-${peakDate.toISOString()}`,
        category: "eclipse",
        categoryLabel: "Lunar Eclipse",
      body: "Moon",
        title: `${kind} Lunar Eclipse`,
        date: peakDate,
        azimuth: hor.azimuth,
        altitude: hor.altitude,
        cardinal: hor.cardinal,
        visibility: `Visible locally · ${hor.altitude.toFixed(0)}° above ${hor.cardinal}`,
        summary: `Look ${hor.cardinal} at ${Math.round(hor.altitude)}° altitude · ${
          obscurationPct > 0 ? `${obscurationPct}% umbral coverage` : "subtle outer shadow"
        }.`,
        notes: `Earth's shadow sweeps across the Moon while it is ${hor.altitude.toFixed(
          1
        )}° above your ${hor.cardinal} horizon. Safe to view directly without binoculars or a telescope.`,
        metrics: [
          { label: "Eclipse Type", value: kind },
          { label: "Umbral Coverage", value: `${obscurationPct}%` },
          { label: "Peak Azimuth", value: `${Math.round(hor.azimuth)}° ${hor.cardinal}` },
          { label: "Peak Altitude", value: `${hor.altitude.toFixed(1)}°` },
        ],
      });
    }

    eclipse = Astronomy.NextLunarEclipse(eclipse.peak);
  }

  return events;
}

function collectLocalSolarEclipses(now, observer, count = 2) {
  const events = [];
  let eclipse = Astronomy.SearchLocalSolarEclipse(now, observer);

  while (eclipse && events.length < count) {
    const peakDate = eclipse.peak.time.date;
    const hor = getHorizontalCoords(Astronomy.Body.Sun, peakDate, observer);
    const kind = eclipse.kind.charAt(0).toUpperCase() + eclipse.kind.slice(1);
    const obscurationPct = Math.round((eclipse.obscuration || 0) * 100);

    events.push({
      id: `solar-eclipse-${peakDate.toISOString()}`,
      category: "eclipse",
      categoryLabel: "Solar Eclipse",
      body: "Sun",
      title: `${kind} Solar Eclipse`,
      date: peakDate,
      azimuth: hor.azimuth,
      altitude: eclipse.peak.altitude,
      cardinal: hor.cardinal,
      visibility: `Visible locally · ${obscurationPct}% solar coverage`,
      summary: `Peak at ${Math.round(eclipse.peak.altitude)}° in the ${hor.cardinal} · certified solar glasses required.`,
      notes: `Locally visible from your coordinates. Partial eclipse begins at ${eclipse.partial_begin.time.date.toLocaleTimeString(
        [],
        { hour: "numeric", minute: "2-digit" }
      )} and ends at ${eclipse.partial_end.time.date.toLocaleTimeString([], {
        hour: "numeric",
        minute: "2-digit",
      })}. Always use ISO 12312-2 solar viewing glasses.`,
      metrics: [
        { label: "Local Type", value: kind },
        { label: "Sun Obscured", value: `${obscurationPct}%` },
        { label: "Peak Azimuth", value: `${Math.round(hor.azimuth)}° ${hor.cardinal}` },
        { label: "Peak Altitude", value: `${eclipse.peak.altitude.toFixed(1)}°` },
      ],
    });

    eclipse = Astronomy.NextLocalSolarEclipse(eclipse.peak.time, observer);
  }

  return events;
}

export function buildUpcomingEvents(location, now = new Date()) {
  const observer = new Astronomy.Observer(location.lat, location.lon, location.elevation || 0);

  const all = [
    ...collectFullMoons(now, observer, 6),
    ...collectSeasons(now, observer),
    ...collectLunarEclipses(now, observer, 2),
    ...collectLocalSolarEclipses(now, observer, 2),
  ];

  return all.sort((a, b) => a.date - b.date);
}

export function sampleBodyTrack(bodyName, centerDate, location, halfWindowHours = 6, stepMinutes = 15) {
  const observer = new Astronomy.Observer(location.lat, location.lon, location.elevation || 0);
  const body = bodyName === "Sun" ? Astronomy.Body.Sun : Astronomy.Body.Moon;
  const startMs = centerDate.getTime() - halfWindowHours * 3600000;
  const endMs = centerDate.getTime() + halfWindowHours * 3600000;
  const stepMs = stepMinutes * 60000;

  const track = [];
  for (let t = startMs; t <= endMs; t += stepMs) {
    const date = new Date(t);
    const hor = getHorizontalCoords(body, date, observer);
    track.push({
      date,
      azimuth: hor.azimuth,
      altitude: hor.altitude,
      cardinal: hor.cardinal,
    });
  }
  return track;
}

const BODY_MAP = {
  Sun: Astronomy.Body.Sun,
  Moon: Astronomy.Body.Moon,
  Mercury: Astronomy.Body.Mercury,
  Venus: Astronomy.Body.Venus,
  Mars: Astronomy.Body.Mars,
  Jupiter: Astronomy.Body.Jupiter,
  Saturn: Astronomy.Body.Saturn,
};

export function sampleEventTrack(event, location, halfWindowHours = 6, stepMinutes = 15) {
  if (event.category === "iss" && Array.isArray(event.track) && event.track.length > 0) {
    return event.track;
  }

  const observer = new Astronomy.Observer(location.lat, location.lon, location.elevation || 0);
  const centerMs = event.date.getTime();
  const startMs = centerMs - halfWindowHours * 3600000;
  const endMs = centerMs + halfWindowHours * 3600000;
  const stepMs = stepMinutes * 60000;
  const track = [];

  if (typeof event.ra === "number" && typeof event.dec === "number") {
    for (let t = startMs; t <= endMs; t += stepMs) {
      const date = new Date(t);
      const hor = Astronomy.Horizon(date, observer, event.ra, event.dec, "normal");
      track.push({
        date,
        azimuth: hor.azimuth,
        altitude: hor.altitude,
        cardinal: azimuthToCardinal(hor.azimuth),
      });
    }
    return track;
  }

  const body = BODY_MAP[event.body] || Astronomy.Body.Moon;
  for (let t = startMs; t <= endMs; t += stepMs) {
    const date = new Date(t);
    const hor = getHorizontalCoords(body, date, observer);
    track.push({
      date,
      azimuth: hor.azimuth,
      altitude: hor.altitude,
      cardinal: hor.cardinal,
    });
  }
  return track;
}
