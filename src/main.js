import "./styles/main.css";
import {
  loadSavedLocation,
  saveLocation,
  formatCoords,
  requestBrowserLocation,
  searchCities,
} from "./location.js";
import { buildUpcomingEvents } from "./astro-events.js";
import { buildTonightTargets, buildMeteorShowers } from "./tonight.js";
import { downloadEventIcs } from "./ics-export.js";
import { fetchSkyConditions, matchWeatherForDate } from "./weather.js";
import { fetchIssTle, computeVisibleIssPasses } from "./iss-passes.js";
import { mountSkyRadar } from "./radar-canvas.js";
import { renderEventCue } from "./sky-icons.js";

const state = {
  location: loadSavedLocation(),
  filter: "tonight",
  tonightTargets: [],
  astroEvents: [],
  showerEvents: [],
  issEvents: [],
  weather: null,
  issStatus: "",
  selectedId: null,
  mobileSheetOpen: false,
};

const els = {
  locationLabel: document.getElementById("location-label"),
  locationCoords: document.getElementById("location-coords"),
  locationTrigger: document.getElementById("location-trigger"),
  locateMeBtn: document.getElementById("locate-me-btn"),
  nightModeBtn: document.getElementById("night-mode-btn"),
  skyNowReadout: document.getElementById("sky-now-readout"),
  searchPanel: document.getElementById("location-search-panel"),
  searchForm: document.getElementById("city-search-form"),
  searchInput: document.getElementById("city-search-input"),
  searchResults: document.getElementById("city-search-results"),
  closeSearchBtn: document.getElementById("close-search-btn"),
  feedStatus: document.getElementById("feed-status"),
  tzReadout: document.getElementById("tz-readout"),
  eventList: document.getElementById("event-list"),
  inspectorColumn: document.querySelector(".inspector-column"),
  inspector: document.getElementById("inspector-content"),
  tabs: document.querySelectorAll(".tab"),
};

let loadGeneration = 0;
let activeRadar = null;

const NIGHT_STORAGE_KEY = "nebra_night_vision";

function applyNightVision(enabled) {
  if (enabled) {
    document.documentElement.dataset.theme = "night";
  } else {
    delete document.documentElement.dataset.theme;
  }

  if (els.nightModeBtn) {
    els.nightModeBtn.setAttribute("aria-pressed", String(enabled));
    els.nightModeBtn.classList.toggle("active", enabled);
  }

  const themeMeta = document.querySelector('meta[name="theme-color"]');
  if (themeMeta) {
    themeMeta.setAttribute("content", enabled ? "#080202" : "#0b111e");
  }

  try {
    localStorage.setItem(NIGHT_STORAGE_KEY, enabled ? "1" : "0");
  } catch {}

  window.dispatchEvent(new CustomEvent("nebra-theme-change", { detail: { night: enabled } }));
}

function splitTitleBadge(title) {
  const m = title.match(/^(.+?)\s*\(([^)]+)\)$/);
  if (!m) return { main: title, badge: "" };
  return { main: m[1].trim(), badge: m[2].trim() };
}

function openMobileInspector() {
  state.mobileSheetOpen = true;
  els.inspectorColumn?.classList.add("mobile-open");
  document.body.classList.add("sheet-open");
  if (els.inspectorColumn) els.inspectorColumn.scrollTop = 0;
}

function closeMobileInspector() {
  state.mobileSheetOpen = false;
  els.inspectorColumn?.classList.remove("mobile-open");
  document.body.classList.remove("sheet-open");
  if (window.matchMedia("(max-width: 900px)").matches && activeRadar) {
    activeRadar.destroy();
    activeRadar = null;
  }
}

function formatCountdown(targetDate, now = new Date()) {
  const diffMs = targetDate - now;
  if (diffMs <= 0) return "Now";
  const totalHours = Math.floor(diffMs / 3600000);
  const days = Math.floor(totalHours / 24);
  if (days >= 1) return `In ${days}d ${totalHours % 24}h`;
  const mins = Math.floor((diffMs % 3600000) / 60000);
  return `In ${totalHours}h ${mins}m`;
}

function getAllCalendarEvents() {
  return [...state.astroEvents, ...state.showerEvents, ...state.issEvents].sort(
    (a, b) => a.date - b.date
  );
}

function getTonightFeed(now = new Date()) {
  const horizonMs = 16 * 3600000;
  const tonightIss = state.issEvents.filter(
    (e) => e.date.getTime() >= now.getTime() - 10 * 60000 && e.date.getTime() <= now.getTime() + horizonMs
  );
  const activeShowers = state.showerEvents.filter(
    (e) => Math.abs(e.date.getTime() - now.getTime()) <= 36 * 3600000
  );
  return [...tonightIss, ...activeShowers, ...state.tonightTargets];
}

function getFilteredEvents() {
  if (state.filter === "tonight") return getTonightFeed();
  const calendar = getAllCalendarEvents();
  if (state.filter === "upcoming") return calendar;
  return calendar.filter((e) => e.category === state.filter);
}

function findEventById(id) {
  return (
    state.tonightTargets.find((e) => e.id === id) ||
    getAllCalendarEvents().find((e) => e.id === id)
  );
}

function renderLocationHeader() {
  els.locationLabel.textContent = state.location.name;
  els.locationCoords.textContent = formatCoords(state.location.lat, state.location.lon);
  const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || "Local Time";
  els.tzReadout.textContent = tz;

  if (state.weather?.current) {
    els.skyNowReadout.textContent = `SKY ${state.weather.current.pct}% CLOUDS · ${state.weather.current.label.toUpperCase()}`;
  } else {
    els.skyNowReadout.textContent = "";
  }

  els.feedStatus.textContent = state.issStatus;
}

function renderInspector() {
  if (activeRadar) {
    activeRadar.destroy();
    activeRadar = null;
  }

  const visible = getFilteredEvents();
  const event = visible.find((e) => e.id === state.selectedId) || visible[0];

  if (!event) {
    const emptyMsg =
      state.filter === "iss"
        ? "No visible ISS passes over this location in the next 7 days. Orbital geometry shifts every few weeks."
        : "No upcoming events in this category.";
    els.inspector.innerHTML = `<p class="muted">${emptyMsg}</p>`;
    return;
  }

  state.selectedId = event.id;

  const { main: titleMain, badge: titleBadge } = splitTitleBadge(event.title);

  const fullDateStr = event.isTonightTarget
    ? `${event.statusBadge} · ${event.timeHint}`
    : event.date.toLocaleString([], {
        weekday: "long",
        month: "long",
        day: "numeric",
        year: "numeric",
        hour: "numeric",
        minute: "2-digit",
        timeZoneName: "short",
      });

  const skyMatch = matchWeatherForDate(state.weather, event.date);
  const metricsHtml = event.metrics
    .map(
      (m) => `
      <div class="telemetry-item">
        <span class="telemetry-label">${m.label}</span>
        <span class="telemetry-value">${m.value}</span>
      </div>`
    )
    .join("");

  const skyBarHtml = skyMatch
    ? `
      <div class="sky-condition-bar">
        <span class="telemetry-label">Forecast Sky</span>
        <span class="sky-pill ${skyMatch.quality}">
          <span class="sky-dot"></span>
          ${skyMatch.label} · ${skyMatch.pct}% clouds
        </span>
      </div>`
    : "";

  const icsButtonHtml = event.isTonightTarget
    ? ""
    : `<button id="inspector-ics-btn" class="action-btn primary" type="button">
         Add to Calendar (.ics)
       </button>`;

  els.inspector.innerHTML = `
    <div class="mobile-sheet-bar">
      <button id="mobile-back-btn" class="action-btn subtle" type="button">← Back to List</button>
      <span class="mono muted">${event.categoryLabel}</span>
    </div>
    <p class="inspector-kicker">${event.categoryLabel}</p>
    <div class="inspector-title-row">
      ${renderEventCue(event, 22)}
      <h2 class="inspector-title">${titleMain}</h2>
      ${titleBadge ? `<span class="title-badge mono">${titleBadge}</span>` : ""}
    </div>
    <p class="inspector-datetime">${fullDateStr}</p>

    <div class="telemetry-strip">${metricsHtml}</div>
    ${skyBarHtml}

    <div id="sky-radar-mount"></div>

    <p class="inspector-notes">${event.notes}</p>

    ${icsButtonHtml}
  `;

  const radarMount = document.getElementById("sky-radar-mount");
  if (radarMount) {
    activeRadar = mountSkyRadar(
      radarMount,
      event,
      state.location,
      skyMatch || state.weather?.current || null
    );
  }

  document.getElementById("mobile-back-btn")?.addEventListener("click", () => {
    closeMobileInspector();
  });

  document.getElementById("inspector-ics-btn")?.addEventListener("click", () => {
    downloadEventIcs(event, state.location);
  });
}

function renderList() {
  const visible = getFilteredEvents();
  const now = new Date();

  if (!visible.length) {
    const emptyMsg =
      state.filter === "iss"
        ? state.issStatus === "SYNCING ISS..."
          ? "Calculating visible ISS passes for your coordinates..."
          : "No visible ISS passes (≥15° elevation in dark skies) over this location in the next 7 days."
        : "No upcoming events in this category.";
    els.eventList.innerHTML = `<div class="empty-state">${emptyMsg}</div>`;
    return;
  }

  if (!visible.some((e) => e.id === state.selectedId)) {
    state.selectedId = visible[0]?.id || null;
  }

  els.eventList.innerHTML = visible
    .map((event) => {
      const selectedClass = event.id === state.selectedId ? "selected" : "";
      const { main: titleMain, badge: titleBadge } = splitTitleBadge(event.title);

      if (event.isTonightTarget) {
        const cleanCategory = event.categoryLabel.replace(/^Tonight\s*·\s*/i, "");
        return `
          <article class="event-row ${selectedClass}" data-id="${event.id}" role="listitem">
            <div class="event-date-col">
              <span class="tonight-status ${event.isUpNow ? "is-live" : "later"}">
                ${event.isUpNow ? '<span class="live-dot" aria-hidden="true"></span>' : ""}${event.statusBadge}
              </span>
              <span class="tonight-hint">${event.timeHint}</span>
            </div>
            <div class="event-body-col">
              <div class="event-meta-line">
                <span class="event-category">${cleanCategory}</span>
              </div>
              <div class="event-title-row">
                ${renderEventCue(event, 16)}
                <h3 class="event-title">${titleMain}</h3>
                ${titleBadge ? `<span class="row-badge mono">${titleBadge}</span>` : ""}
              </div>
              <p class="event-summary">${event.summary}</p>
            </div>
            <div class="event-actions">
              <span class="bearing-pill mono">${Math.round(event.azimuth)}° ${event.cardinal}</span>
            </div>
          </article>
        `;
      }

      const sky = matchWeatherForDate(state.weather, event.date);
      const skyHtml = sky
        ? `<span class="sky-verdict ${sky.quality}">${sky.label} · ${sky.pct}% clouds</span>`
        : "";

      const dayStr = event.date.toLocaleDateString([], {
        month: "short",
        day: "numeric",
        year: event.date.getFullYear() !== now.getFullYear() ? "numeric" : undefined,
      });
      const timeStr = event.date.toLocaleTimeString([], {
        hour: "numeric",
        minute: "2-digit",
      });

      return `
        <article class="event-row ${selectedClass}" data-id="${event.id}" role="listitem">
          <div class="event-date-col">
            <span class="event-day">${dayStr}</span>
            <span class="event-time">${timeStr}</span>
            <span class="event-countdown">${formatCountdown(event.date, now)}</span>
          </div>
          <div class="event-body-col">
            <div class="event-meta-line">
              <span class="event-category">${event.categoryLabel}</span>
              ${skyHtml}
            </div>
            <div class="event-title-row">
              ${renderEventCue(event, 16)}
              <h3 class="event-title">${titleMain}</h3>
              ${titleBadge ? `<span class="row-badge mono">${titleBadge}</span>` : ""}
            </div>
            <p class="event-summary">${event.summary}</p>
          </div>
          <div class="event-actions">
            <button class="action-btn subtle ics-btn" data-id="${event.id}" type="button">
              + .ics
            </button>
          </div>
        </article>
      `;
    })
    .join("");

  els.eventList.querySelectorAll(".event-row").forEach((row) => {
    row.addEventListener("click", (e) => {
      if (e.target.closest(".ics-btn")) return;
      state.selectedId = row.dataset.id;
      openMobileInspector();
      renderList();
      renderInspector();
    });
  });

  els.eventList.querySelectorAll(".ics-btn").forEach((btn) => {
    btn.addEventListener("click", (e) => {
      e.stopPropagation();
      const target = findEventById(btn.dataset.id);
      if (target) downloadEventIcs(target, state.location);
    });
  });
}

async function loadLiveFeeds(gen) {
  const loc = state.location;
  state.issStatus = "SYNCING ISS...";
  renderLocationHeader();

  fetchSkyConditions(loc)
    .then((weatherData) => {
      if (gen !== loadGeneration) return;
      state.weather = weatherData;
      renderLocationHeader();
      renderList();
      renderInspector();
    })
    .catch(() => {
      if (gen !== loadGeneration) return;
      state.weather = null;
      renderLocationHeader();
    });

  fetchIssTle()
    .then((tle) => {
      if (gen !== loadGeneration) return;
      state.issEvents = computeVisibleIssPasses(tle, loc, new Date(), 7);
      state.issStatus = tle.stale ? "ISS ORBIT STALE" : "";
      renderLocationHeader();
      renderList();
      renderInspector();
    })
    .catch(() => {
      if (gen !== loadGeneration) return;
      state.issEvents = [];
      state.issStatus = "ISS FEED OFFLINE";
      renderLocationHeader();
      renderList();
      renderInspector();
    });
}

function recomputeAndRender() {
  const gen = ++loadGeneration;
  const now = new Date();
  state.weather = null;
  state.issEvents = [];
  state.tonightTargets = buildTonightTargets(state.location, now);
  state.astroEvents = buildUpcomingEvents(state.location, now);
  state.showerEvents = buildMeteorShowers(state.location, now);

  renderLocationHeader();
  renderList();
  renderInspector();
  loadLiveFeeds(gen);
}

// Filter tabs
els.tabs.forEach((tab) => {
  tab.addEventListener("click", () => {
    els.tabs.forEach((t) => t.classList.remove("active"));
    tab.classList.add("active");
    state.filter = tab.dataset.filter;
    closeMobileInspector();
    renderList();
    renderInspector();
  });
});

// Location drawer controls
els.locationTrigger.addEventListener("click", () => {
  els.searchPanel.hidden = !els.searchPanel.hidden;
  if (!els.searchPanel.hidden) els.searchInput.focus();
});

els.closeSearchBtn.addEventListener("click", () => {
  els.searchPanel.hidden = true;
});

els.locateMeBtn.addEventListener("click", async () => {
  els.locateMeBtn.textContent = "Locating...";
  try {
    const loc = await requestBrowserLocation();
    state.location = loc;
    saveLocation(loc);
    els.searchPanel.hidden = true;
    els.nightModeBtn?.addEventListener("click", () => {
  const isNight = document.documentElement.dataset.theme === "night";
  applyNightVision(!isNight);
});

try {
  if (localStorage.getItem(NIGHT_STORAGE_KEY) === "1") {
    applyNightVision(true);
  }
} catch {}

recomputeAndRender();
  } catch {
    els.searchPanel.hidden = false;
    els.searchInput.focus();
  } finally {
    els.locateMeBtn.textContent = "Locate";
  }
});

els.searchForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  els.searchResults.innerHTML = `<li class="muted" style="padding:0.5rem 0;">Searching...</li>`;
  try {
    const matches = await searchCities(els.searchInput.value);
    if (!matches.length) {
      els.searchResults.innerHTML = `<li class="muted" style="padding:0.5rem 0;">No matching cities found.</li>`;
      return;
    }
    els.searchResults.innerHTML = matches
      .map(
        (m, idx) => `
        <li>
          <button type="button" data-idx="${idx}">
            <span>${m.name}</span>
            <span class="mono muted">${formatCoords(m.lat, m.lon)}</span>
          </button>
        </li>`
      )
      .join("");

    els.searchResults.querySelectorAll("button").forEach((btn) => {
      btn.addEventListener("click", () => {
        const chosen = matches[Number(btn.dataset.idx)];
        state.location = chosen;
        saveLocation(chosen);
        els.searchPanel.hidden = true;
        els.searchResults.innerHTML = "";
        els.searchInput.value = "";
        recomputeAndRender();
      });
    });
  } catch {
    els.searchResults.innerHTML = `<li class="muted" style="padding:0.5rem 0;">City search unavailable right now.</li>`;
  }
});

window.addEventListener("keydown", (e) => {
  if (e.key === "Escape" && state.mobileSheetOpen) closeMobileInspector();
});

recomputeAndRender();
