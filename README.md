# NEBRA

A local sky almanac and event locator for naked-eye astronomy. NEBRA calculates upcoming Full Moons, solstices, equinoxes, locally visible solar and lunar eclipses, and visible International Space Station passes for your coordinates—paired with live cloud-cover forecasts, a 2D polar sky radar, and a mobile live compass.

**Live:** [nebra-neon.vercel.app](https://nebra-neon.vercel.app/)

Named after the ~3,600-year-old Nebra Sky Disk, the oldest known concrete depiction of cosmic phenomena used to track solstices and lunar cycles.

---

## What It Does

- **Localized Event Ledger:** Automatically filters solar and lunar eclipses for actual visibility at your coordinates, computes local moonrise times and seasonal daylight length, and displays countdowns in your local timezone.
- **Visible ISS Passes:** Propagates live ISS orbital elements forward 7 days and surfaces only passes that are realistically visible to the naked eye (peak elevation ≥ 15°, observer in darkness/twilight, and the station sunlit outside Earth's shadow).
- **Live Sky Conditions:** Pulls 7-day hourly cloud cover from Open-Meteo and matches each upcoming event inside the forecast window with a plain-English sky verdict.
- **2D Sky Radar & Time Scrubber:** Plots each event's real local azimuth and altitude arc on a polar horizon chart so desktop users can scrub through the timeline from rise to peak to set.
- **Mobile Live Compass:** Uses `DeviceOrientationEvent` over HTTPS (with iOS permission flow and circular low-pass smoothing) to rotate the sky radar with your phone and guide you onto the target bearing and tilt.
- **One-Click Calendar Export:** Generates standard `.ics` files client-side with local times and viewing directions—no accounts or push notifications required.

---

## Architecture & Data Flow

NEBRA splits computation between zero-latency browser math and two lightweight public feeds with graceful fallbacks:

| Layer | Source / Library | Notes |
| :--- | :--- | :--- |
| **Moon, Seasons, Eclipses** | [`astronomy-engine`](https://github.com/cosinekitty/astronomy) | Runs 100% client-side; zero API keys or network dependency. |
| **ISS Visible Passes** | `/api/iss` → CelesTrak GP TLE + [`satellite.js`](https://github.com/shashwatak/satellite-js) | Vercel serverless proxy caches TLEs for 6 hours (`s-maxage=21600`), with browser `localStorage` caching and mirror fallback. |
| **Cloud Cover & City Search** | [Open-Meteo](https://open-meteo.com/) Forecast & Geocoding APIs | Free, no API key; hides weather verdicts cleanly if unreachable. |
| **Mobile Aim** | `DeviceOrientationEvent` | Handles iOS `webkitCompassHeading` and Android `deviceorientationabsolute`, with automatic desktop fallback. |

---

## Project Structure

```text
nebra/
├── api/
│   └── iss.js              # Vercel serverless proxy caching CelesTrak ISS TLEs (6h)
├── public/
│   ├── favicon.svg         # Single-disc Nebra SVG mark
│   └── og-image.png        # 1200x630 social preview card
├── src/
│   ├── main.js             # App state, filters, and non-blocking feed hydration
│   ├── location.js         # Browser Geolocation, Open-Meteo city search, persistence
│   ├── astro-events.js     # astronomy-engine queries and local arc sampling
│   ├── iss-passes.js       # satellite.js 7-day sunlit pass calculator
│   ├── weather.js          # Open-Meteo hourly cloud-cover matcher
│   ├── radar-canvas.js     # HiDPI 2D Canvas polar sky chart and time scrubber
│   ├── compass.js          # DeviceOrientation permission, circular smoothing, aim guidance
│   ├── ics-export.js       # Client-side .ics calendar file generator
│   └── styles/main.css     # Patina obsidian & aged gold design tokens
├── index.html
└── vite.config.js          # ES worker output format for satellite.js compatibility
```

---

## Local Development

```bash
npm install
npm run dev
```

Build for production:

```bash
npm run build
```

*Note: During local `npm run dev`, `/api/iss` is bypassed automatically in favor of a direct CelesTrak fetch. Deploying to Vercel enables the cached `/api/iss` serverless proxy and HTTPS required for mobile `DeviceOrientationEvent`.*

---

## Author

Built by **Daniel Perez** — [danielperez.app](https://danielperez.app/)
