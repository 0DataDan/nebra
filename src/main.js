import "./styles/main.css";
import {
  loadSavedLocation,
  saveLocation,
  formatCoords,
  requestBrowserLocation,
  searchCities,
} from "./location.js";
import { buildUpcomingEvents } from "./astro-events.js";
import { buildTonightTargets, buildMeteorShowers, classifyNightBucket, getTwilightTimeline } from "./tonight.js";
import { downloadEventIcs } from "./ics-export.js";
import { fetchSkyConditions, matchWeatherForDate } from "./weather.js";
import { fetchIssTle, computeVisibleIssPasses } from "./iss-passes.js";
import { mountSkyRadar } from "./radar-canvas.js";
import { mountSkyMap } from "./sky-map.js";
import { renderEventCue } from "./sky-icons.js";

const CALENDAR_ICON = `<svg class="btn-icon" width="13" height="13" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><rect x="2" y="3.2" width="12" height="10.8" rx="2"/><path d="M5 1.8v2.6M11 1.8v2.6M2 6.8h12"/></svg>`;
const LOCATE_ICON = `<svg class="btn-icon" width="15" height="15" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><circle cx="10" cy="10" r="5.5"/><circle cx="10" cy="10" r="1.6" fill="currentColor" stroke="none"/><path d="M10 1.8v2.4M10 15.8v2.4M1.8 10h2.4M15.8 10h2.4"/></svg>`;

const state = {
  location: loadSavedLocation(),
  primaryTab: "tonight",
  upcomingSubfilter: "all",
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
  filterTabsWrap: document.querySelector(".filter-tabs"),
  ledgerHeader: document.querySelector(".ledger-header"),
};

// Capture existing category filters from DOM before collapsing top tabs into Tonight + Upcoming
const discoveredSubfilters = [...document.querySelectorAll(".tab")]
  .map((t) => ({ id: t.dataset.filter, label: t.textContent.trim() }))
  .filter((t) => t.id && t.id !== "tonight" && t.id !== "upcoming");

const UPCOMING_SUBFILTERS = [
  { id: "all", label: "All" },
  ...(discoveredSubfilters.length
    ? discoveredSubfilters
    : [
        { id: "iss", label: "ISS" },
        { id: "shower", label: "Showers" },
        { id: "moon", label: "Moon" },
        { id: "season", label: "Seasons" },
        { id: "eclipse", label: "Eclipses" },
      ]),
];

let loadGeneration = 0;
let activeRadar = null;
let activeSkyMap = null;
let drawerCoordsEl = null;
let subfilterBarEl = null;

function initChrome() {
  // Replace text "Locate" with clean crosshair icon button
  if (els.locateMeBtn) {
    els.locateMeBtn.innerHTML = LOCATE_ICON;
    els.locateMeBtn.setAttribute("aria-label", "Use my current location");
    els.locateMeBtn.setAttribute("title", "Use my current location");
    els.locateMeBtn.classList.add("locate-icon-btn");
  }

  // Show coordinates cleanly inside the location drawer when opened
  if (els.searchPanel && !document.getElementById("drawer-coords-note")) {
    drawerCoordsEl = document.createElement("p");
    drawerCoordsEl.id = "drawer-coords-note";
    drawerCoordsEl.className = "drawer-coords mono muted";
    els.searchPanel.insertBefore(drawerCoordsEl, els.searchPanel.firstChild);
  }

  // Collapse top nav to 2 clear primary tabs: Tonight & Upcoming
  if (els.filterTabsWrap) {
    els.filterTabsWrap.innerHTML = `
      <button class="tab active" data-primary="tonight" type="button">Tonight</button>
      <button class="tab" data-primary="skymap" type="button">Sky Map</button>
      <button class="tab" data-primary="upcoming" type="button">Upcoming</button>
    `;
    els.filterTabsWrap.querySelectorAll(".tab").forEach((tab) => {
      tab.addEventListener("click", () => {
        els.filterTabsWrap.querySelectorAll(".tab").forEach((t) => t.classList.remove("active"));
        tab.classList.add("active");
        state.primaryTab = tab.dataset.primary;
        closeMobileInspector();
        renderSubfilterBar();
        renderList();
        renderInspector();
      });
    });
  }

  // Create sub-filter pill bar for Upcoming
  if (els.ledgerHeader && !document.getElementById("upcoming-subfilters")) {
    subfilterBarEl = document.createElement("div");
    subfilterBarEl.id = "upcoming-subfilters";
    subfilterBarEl.className = "subfilter-bar";
    subfilterBarEl.hidden = true;
    els.ledgerHeader.insertAdjacentElement("afterend", subfilterBarEl);
  }
}

function renderSubfilterBar() {
  if (!subfilterBarEl) return;
  const show = state.primaryTab === "upcoming";
  subfilterBarEl.hidden = !show;
  if (!show) return;

  subfilterBarEl.innerHTML = `
    <div class="subfilter-track">
      ${UPCOMING_SUBFILTERS.map(
        (f) => `
        <button
          type="button"
          class="subfilter-pill mono ${state.upcomingSubfilter === f.id ? "active" : ""}"
          data-subfilter="${f.id}"
        >${f.label}</button>`
      ).join("")}
    </div>
  `;

  subfilterBarEl.querySelectorAll(".subfilter-pill").forEach((btn) => {
    btn.addEventListener("click", () => {
      state.upcomingSubfilter = btn.dataset.subfilter;
      renderSubfilterBar();
      renderList();
      renderInspector();
    });
  });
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

function formatHourShort(date) {
  return date.toLocaleTimeString([], { hour: "numeric" });
}

function findNextClearWindow(weather, now = new Date()) {
  if (!weather) return null;
  const start = new Date(now);
  start.setMinutes(0, 0, 0);

  let runStart = null;
  let runEnd = null;
  let bestSingle = null;

  for (let h = 1; h <= 72; h++) {
    const d = new Date(start.getTime() + h * 3600000);
    const hr = d.getHours();
    const isNightHour = hr >= 18 || hr <= 6;
    if (!isNightHour) {
      if (runStart) break;
      continue;
    }

    const sky = matchWeatherForDate(weather, d);
    if (!sky) continue;

    if (!bestSingle || sky.pct < bestSingle.pct) {
      bestSingle = { date: d, pct: sky.pct };
    }

    if (sky.pct <= 25) {
      if (!runStart) runStart = d;
      runEnd = new Date(d.getTime() + 3600000);
    } else if (runStart) {
      break;
    }
  }

  if (runStart && runEnd) {
    const dayLabel =
      runStart.toDateString() === now.toDateString()
        ? "Tonight"
        : runStart.toLocaleDateString([], { weekday: "short" });
    return `Clearest window: ${dayLabel} ${formatHourShort(runStart)} – ${formatHourShort(runEnd)}`;
  }

  if (bestSingle && bestSingle.pct <= 55) {
    const dayLabel =
      bestSingle.date.toDateString() === now.toDateString()
        ? "Tonight"
        : bestSingle.date.toLocaleDateString([], { weekday: "short" });
    return `Best break: ${dayLabel} around ${formatHourShort(bestSingle.date)} (${bestSingle.pct}% clouds)`;
  }

  return "Heavy cloud cover expected over the next 48 hours.";
}

function buildVerdictBannerHtml(now = new Date()) {
  const cur = state.weather?.current;
  if (!cur) return "";

  const clearWindow = cur.quality === "good" ? null : findNextClearWindow(state.weather, now);

  let headline = "";
  let detail = "";
  if (cur.quality === "good") {
    headline = `Clear Skies · ${cur.pct}% Clouds`;
    detail = "Great viewing conditions tonight. Tap any target below to aim with the Sky Radar.";
  } else if (cur.quality === "fair") {
    headline = `Partly Cloudy · ${cur.pct}% Clouds`;
    detail = clearWindow || "Patchy clouds—bright planets and the Moon will be easiest to spot.";
  } else {
    headline = `Overcast · ${cur.pct}% Clouds`;
    detail = `Poor viewing right now. ${clearWindow || ""}`.trim();
  }

  return `
    <section class="sky-verdict-banner ${cur.quality}" aria-label="Tonight's sky conditions">
      <div class="verdict-top">
        <span class="sky-dot" aria-hidden="true"></span>
        <strong class="verdict-headline mono">${headline}</strong>
      </div>
      <p class="verdict-detail">${detail}</p>
    </section>
  `;
}

function buildTwilightBarHtml(now = new Date()) {
  const tw = getTwilightTimeline(state.location, now);
  return `
    <div class="twilight-bar" aria-label="Tonight's dark-sky window">
      <div class="twilight-step ${tw.phase === "twilight" ? "is-active" : ""}">
        <span class="twilight-label mono">Sunset</span>
        <span class="twilight-time mono">${tw.sunsetText}</span>
      </div>
      <span class="twilight-arrow" aria-hidden="true">→</span>
      <div class="twilight-step ${tw.phase === "dark" ? "is-active" : ""}">
        <span class="twilight-label mono">True Dark</span>
        <span class="twilight-time mono">${tw.trueDarkText}</span>
      </div>
      <span class="twilight-arrow" aria-hidden="true">→</span>
      <div class="twilight-step">
        <span class="twilight-label mono">Sunrise</span>
        <span class="twilight-time mono">${tw.sunriseText}</span>
      </div>
    </div>
  `;
}

function renderDirectionPill(azimuth, altitude, cardinal) {
  const rot = Math.round(azimuth);
  const altStr = altitude >= 0 ? `${Math.round(altitude)}°` : "Low";
  return `
    <span class="direction-pill mono" title="Look ${cardinal} at ${altStr} elevation">
      <svg class="dir-arrow" width="11" height="11" viewBox="0 0 12 12" style="transform: rotate(${rot}deg)" aria-hidden="true">
        <path d="M6 1.2L9.4 9.8L6 7.8L2.6 9.8L6 1.2Z" fill="currentColor"/>
      </svg>
      <span>${cardinal} · ${altStr}</span>
    </span>
  `;
}

function getAllCalendarEvents() {
  return [...state.astroEvents, ...state.showerEvents, ...state.issEvents].sort(
    (a, b) => a.date - b.date
  );
}

function getTonightFeed(now = new Date()) {
  const horizonMs = 16 * 3600000;
  const tonightIss = state.issEvents
    .filter(
      (e) => e.date.getTime() >= now.getTime() - 10 * 60000 && e.date.getTime() <= now.getTime() + horizonMs
    )
    .map((e) => ({
      ...e,
      isTonightTarget: true,
      isUpNow: Math.abs(e.date.getTime() - now.getTime()) <= 6 * 60000,
      timeBucket: classifyNightBucket(e.date, Math.abs(e.date.getTime() - now.getTime()) <= 6 * 60000),
      sortTime: e.date.getTime(),
      statusBadge: e.date.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" }),
      timeHint: "ISS Flyover",
      sortPriority: 1,
    }));

  const activeShowers = state.showerEvents
    .filter((e) => Math.abs(e.date.getTime() - now.getTime()) <= 36 * 3600000)
    .map((e) => ({
      ...e,
      isTonightTarget: true,
      isUpNow: false,
      timeBucket: "late",
      sortTime: e.date.getTime(),
      statusBadge: "2:00 AM",
      timeHint: "Shower Peak",
      sortPriority: 2,
    }));

  return [...tonightIss, ...activeShowers, ...state.tonightTargets];
}

function getFilteredEvents() {
  if (state.primaryTab === "tonight" || state.primaryTab === "skymap") return getTonightFeed();
  const calendar = getAllCalendarEvents();
  if (state.upcomingSubfilter === "all") return calendar;
  return calendar.filter((e) => e.category === state.upcomingSubfilter);
}

function findEventById(id) {
  return (
    state.tonightTargets.find((e) => e.id === id) ||
    getAllCalendarEvents().find((e) => e.id === id)
  );
}

function renderLocationHeader() {
  els.locationLabel.textContent = state.location.name;
  const coordsText = formatCoords(state.location.lat, state.location.lon);
  if (els.locationCoords) els.locationCoords.textContent = coordsText;
  if (drawerCoordsEl) {
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || "Local Time";
    drawerCoordsEl.textContent = `Current: ${state.location.name} · ${coordsText} · ${tz}`;
  }
  if (els.tzReadout) {
    els.tzReadout.textContent = Intl.DateTimeFormat().resolvedOptions().timeZone || "Local Time";
  }
  if (els.skyNowReadout) {
    els.skyNowReadout.textContent = state.weather?.current
      ? `SKY ${state.weather.current.pct}% CLOUDS · ${state.weather.current.label.toUpperCase()}`
      : "";
  }
  if (els.feedStatus) els.feedStatus.textContent = state.issStatus;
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
      state.upcomingSubfilter === "iss"
        ? "No visible ISS passes over this location in the next 7 days. Orbital geometry shifts every few weeks."
        : "No upcoming events in this category.";
    els.inspector.innerHTML = `<p class="muted">${emptyMsg}</p>`;
    return;
  }

  state.selectedId = event.id;

  const { main: titleMain, badge: parsedBadge } = splitTitleBadge(event.title);
  const titleBadge = event.inspectorBadge || parsedBadge;

  const fullDateStr = event.isTonightTarget
    ? `${event.statusBadge}${event.timeHint ? ` · ${event.timeHint}` : ""}`
    : event.date.toLocaleString([], {
        weekday: "long",
        month: "long",
        day: "numeric",
        year: "numeric",
        hour: "numeric",
        minute: "2-digit",
        timeZoneName: "short",
      });

  const skyMatch = matchWeatherForDate(state.weather, event.date) || state.weather?.current || null;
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
    : `<button id="inspector-ics-btn" class="action-btn primary remind-primary-btn" type="button">
         ${CALENDAR_ICON}
         <span>Add Reminder</span>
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
    activeRadar = mountSkyRadar(radarMount, event, state.location, skyMatch);
  }

  document.getElementById("mobile-back-btn")?.addEventListener("click", () => {
    closeMobileInspector();
  });

  document.getElementById("inspector-ics-btn")?.addEventListener("click", () => {
    downloadEventIcs(event, state.location);
  });
}

function renderTonightRow(event, isObscured) {
  const selectedClass = event.id === state.selectedId ? "selected" : "";
  const obscuredClass = isObscured ? "is-obscured" : "";
  const { main: titleMain, badge: parsedBadge } = splitTitleBadge(event.title);
  const titleBadge = event.listBadge || parsedBadge;
  const cleanCategory = event.categoryLabel.replace(/^Tonight\s*·\s*/i, "");

  return `
    <article class="event-row tonight-row ${selectedClass} ${obscuredClass}" data-id="${event.id}" role="listitem">
      <div class="event-date-col">
        <span class="tonight-status ${event.isUpNow ? "is-live" : "later"}">
          ${event.isUpNow ? '<span class="live-dot" aria-hidden="true"></span>' : ""}${event.statusBadge}
        </span>
        <span class="tonight-hint">${event.timeHint || ""}</span>
      </div>
      <div class="event-body-col">
        <div class="event-top-line">
          <div class="event-title-row">
            ${renderEventCue(event, 16)}
            <h3 class="event-title">${titleMain}</h3>
            ${titleBadge ? `<span class="row-badge mono">${titleBadge}</span>` : ""}
          </div>
          ${renderDirectionPill(event.azimuth, event.altitude, event.cardinal)}
        </div>
        <p class="event-summary clamped">${cleanCategory} · ${event.summary}</p>
      </div>
    </article>
  `;
}

function renderList() {
  if (activeSkyMap) {
    activeSkyMap.destroy();
    activeSkyMap = null;
  }

  const visible = getFilteredEvents();
  const now = new Date();

  if (!visible.length) {
    const emptyMsg =
      state.upcomingSubfilter === "iss"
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

  document.body.classList.toggle("skymap-active", state.primaryTab === "skymap");

  if (state.primaryTab === "skymap") {
    activeSkyMap = mountSkyMap(els.eventList, visible, state.location, {
      selectedId: state.selectedId,
      onSelect(id) {
        state.selectedId = id;
        openMobileInspector();
        renderInspector();
      },
    });
    return;
  }

  if (state.primaryTab === "tonight") {
    const isOvercast = state.weather?.current?.quality === "poor";
    const buckets = [
      { key: "now", label: "Up Now", items: [] },
      { key: "evening", label: "Evening", items: [] },
      { key: "late", label: "Late Night", items: [] },
      { key: "predawn", label: "Pre-Dawn", items: [] },
    ];

    visible.forEach((ev) => {
      const targetBucket = buckets.find((b) => b.key === (ev.timeBucket || "evening")) || buckets[1];
      targetBucket.items.push(ev);
    });

    buckets[0].items.sort((a, b) => (a.sortPriority || 99) - (b.sortPriority || 99));
    for (let i = 1; i < buckets.length; i++) {
      buckets[i].items.sort(
        (a, b) => (a.sortTime || 0) - (b.sortTime || 0) || (a.sortPriority || 99) - (b.sortPriority || 99)
      );
    }

    const groupsHtml = buckets
      .filter((b) => b.items.length > 0)
      .map(
        (b) => `
        <div class="time-group">
          <h3 class="time-group-heading mono">${b.label}</h3>
          <div class="time-group-items">
            ${b.items.map((ev) => renderTonightRow(ev, isOvercast)).join("")}
          </div>
        </div>`
      )
      .join("");

    els.eventList.innerHTML = `${buildVerdictBannerHtml(now)}${buildTwilightBarHtml(now)}${groupsHtml}`;
  } else {
    els.eventList.innerHTML = visible
      .map((event) => {
        const selectedClass = event.id === state.selectedId ? "selected" : "";
        const { main: titleMain, badge: parsedBadge } = splitTitleBadge(event.title);
        const titleBadge = event.listBadge || parsedBadge;
        const sky = matchWeatherForDate(state.weather, event.date);
        const skyHtml = sky
          ? `<span class="sky-verdict ${sky.quality}">${sky.label} · ${sky.pct}%</span>`
          : "";

        const dayStr = event.date.toLocaleDateString([], {
          month: "short",
          day: "numeric",
          year: event.date.getFullYear() !== now.getFullYear() ? "2-digit" : undefined,
        });
        const timeStr = event.date.toLocaleTimeString([], {
          hour: "numeric",
          minute: "2-digit",
        });

        return `
          <article class="event-row upcoming-row ${selectedClass}" data-id="${event.id}" role="listitem">
            <div class="event-date-col">
              <span class="event-day">${dayStr}</span>
              <span class="event-time">${timeStr}</span>
              <span class="event-countdown">${formatCountdown(event.date, now)}</span>
            </div>
            <div class="event-body-col">
              <div class="event-top-line">
                <div class="event-meta-line">
                  <span class="event-category">${event.categoryLabel}</span>
                  ${skyHtml}
                </div>
                <button class="remind-btn ics-btn mono" data-id="${event.id}" type="button" title="Add calendar reminder">
                  ${CALENDAR_ICON}<span>Remind</span>
                </button>
              </div>
              <div class="event-title-row">
                ${renderEventCue(event, 16)}
                <h3 class="event-title">${titleMain}</h3>
                ${titleBadge ? `<span class="row-badge mono">${titleBadge}</span>` : ""}
              </div>
              <p class="event-summary clamped">${event.summary}</p>
            </div>
          </article>
        `;
      })
      .join("");
  }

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
  renderSubfilterBar();
  renderList();
  renderInspector();
  loadLiveFeeds(gen);
}

// Location drawer controls
els.locationTrigger.addEventListener("click", () => {
  els.searchPanel.hidden = !els.searchPanel.hidden;
  if (!els.searchPanel.hidden) els.searchInput.focus();
});

els.closeSearchBtn.addEventListener("click", () => {
  els.searchPanel.hidden = true;
});

els.locateMeBtn.addEventListener("click", async () => {
  els.locateMeBtn.classList.add("is-locating");
  try {
    const loc = await requestBrowserLocation();
    state.location = loc;
    saveLocation(loc);
    els.searchPanel.hidden = true;
    recomputeAndRender();
  } catch {
    els.searchPanel.hidden = false;
    els.searchInput.focus();
  } finally {
    els.locateMeBtn.classList.remove("is-locating");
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

delete document.documentElement.dataset.theme;
initChrome();
recomputeAndRender();
