export function classifyCloudCover(pct) {
  if (pct == null || Number.isNaN(pct)) return null;
  const rounded = Math.round(pct);
  if (rounded <= 20) return { label: "Clear", pct: rounded, quality: "good" };
  if (rounded <= 50) return { label: "Partly Cloudy", pct: rounded, quality: "fair" };
  if (rounded <= 80) return { label: "Mostly Cloudy", pct: rounded, quality: "poor" };
  return { label: "Overcast", pct: rounded, quality: "poor" };
}

export async function fetchSkyConditions(location) {
  const url = `https://api.open-meteo.com/v1/forecast?latitude=${encodeURIComponent(
    location.lat
  )}&longitude=${encodeURIComponent(
    location.lon
  )}&current=cloud_cover&hourly=cloud_cover&timezone=UTC&forecast_days=7`;

  const res = await fetch(url);
  if (!res.ok) throw new Error(`Open-Meteo HTTP ${res.status}`);
  const data = await res.json();

  const currentPct = data?.current?.cloud_cover ?? null;
  const times = data?.hourly?.time || [];
  const covers = data?.hourly?.cloud_cover || [];

  const hourly = times.map((iso, i) => ({
    ms: Date.parse(iso.endsWith("Z") ? iso : `${iso}Z`),
    pct: covers[i],
  }));

  return {
    current: classifyCloudCover(currentPct),
    hourly,
  };
}

export function matchWeatherForDate(weatherData, targetDate) {
  if (!weatherData || !weatherData.hourly?.length) return null;
  const targetMs = targetDate.getTime();
  const maxDiffMs = 90 * 60 * 1000; // 90 minutes tolerance

  let best = null;
  let bestDiff = Infinity;

  for (const entry of weatherData.hourly) {
    const diff = Math.abs(entry.ms - targetMs);
    if (diff < bestDiff) {
      bestDiff = diff;
      best = entry;
    }
  }

  if (!best || bestDiff > maxDiffMs) return null;
  return classifyCloudCover(best.pct);
}
