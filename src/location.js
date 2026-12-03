const STORAGE_KEY = "nebra.location.v1";

export const DEFAULT_LOCATION = {
  name: "Kearny, NJ",
  lat: 40.7684,
  lon: -74.1454,
  elevation: 30,
};

export function loadSavedLocation() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_LOCATION;
    const parsed = JSON.parse(raw);
    if (typeof parsed.lat === "number" && typeof parsed.lon === "number") {
      return parsed;
    }
  } catch {
    // Ignore storage errors
  }
  return DEFAULT_LOCATION;
}

export function saveLocation(loc) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(loc));
  } catch {
    // Ignore storage errors
  }
}

export function formatCoords(lat, lon) {
  const latDir = lat >= 0 ? "N" : "S";
  const lonDir = lon >= 0 ? "E" : "W";
  return `${Math.abs(lat).toFixed(4)}° ${latDir}, ${Math.abs(lon).toFixed(4)}° ${lonDir}`;
}

export function requestBrowserLocation() {
  return new Promise((resolve, reject) => {
    if (!("geolocation" in navigator)) {
      reject(new Error("Geolocation is not supported by this browser."));
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        resolve({
          name: "Current Location",
          lat: pos.coords.latitude,
          lon: pos.coords.longitude,
          elevation: typeof pos.coords.altitude === "number" ? pos.coords.altitude : 0,
        });
      },
      (err) => reject(err),
      { enableHighAccuracy: false, timeout: 10000, maximumAge: 300000 }
    );
  });
}

export async function searchCities(query) {
  const trimmed = query.trim();
  if (trimmed.length < 2) return [];
  const url = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(
    trimmed
  )}&count=6&language=en&format=json`;
  const res = await fetch(url);
  if (!res.ok) throw new Error("City lookup failed.");
  const data = await res.json();
  if (!Array.isArray(data.results)) return [];

  return data.results.map((item) => {
    const parts = [item.name, item.admin1, item.country_code].filter(Boolean);
    return {
      name: parts.join(", "),
      lat: item.latitude,
      lon: item.longitude,
      elevation: typeof item.elevation === "number" ? item.elevation : 0,
    };
  });
}
