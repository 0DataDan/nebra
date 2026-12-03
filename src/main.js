import "./styles/main.css";
import {
  loadSavedLocation,
  saveLocation,
  formatCoords,
  requestBrowserLocation,
  searchCities,
} from "./location.js";
import { buildUpcomingEvents } from "./astro-events.js";
import { downloadEventIcs } from "./ics-export.js";

const state = {
  location: loadSavedLocation(),
  filter: "all",
  events: [],
  selectedId: null,
};

const els = {
  locationLabel: document.getElementById("location-label"),
  locationCoords: document.getElementById("location-coords"),
  locationTrigger: document.getElementById("location-trigger"),
  locateMeBtn: document.getElementById("locate-me-btn"),
  searchPanel: document.getElementById("location-search-panel"),
  searchForm: document.getElementById("city-search-form"),
  searchInput: document.getElementById("city-search-input"),
  searchResults: document.getElementById("city-search-results"),
  closeSearchBtn: document.getElementById("close-search-btn"),
  tzReadout: document.getElementById("tz-readout"),
  eventList: document.getElementById("event-list"),
  inspector: document.getElementById("inspector-content"),
  tabs: document.querySelectorAll(".tab"),
};

function formatCountdown(targetDate, now = new Date()) {
  const diffMs = targetDate - now;
  if (diffMs <= 0) return "Now";
  const totalHours = Math.floor(diffMs / 3600000);
  const days = Math.floor(totalHours / 24);
  if (days >= 1) return `In ${days}d ${totalHours % 24}h`;
  const mins = Math.floor((diffMs % 3600000) / 60000);
  return `In ${totalHours}h ${mins}m`;
}

function getFilteredEvents() {
  if (state.filter === "all") return state.events;
  return state.events.filter((e) => e.category === state.filter);
}

function renderLocationHeader() {
  els.locationLabel.textContent = state.location.name;
  els.locationCoords.textContent = formatCoords(state.location.lat, state.location.lon);
  const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || "Local Time";
  els.tzReadout.textContent = tz;
}

function renderInspector() {
  const visible = getFilteredEvents();
  const event = visible.find((e) => e.id === state.selectedId) || visible[0];

  if (!event) {
    els.inspector.innerHTML = `<p class="muted">No upcoming events in this category.</p>`;
    return;
  }

  state.selectedId = event.id;

  const fullDateStr = event.date.toLocaleString([], {
    weekday: "long",
    month: "long",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
    timeZoneName: "short",
  });

  const metricsHtml = event.metrics
    .map(
      (m) => `
      <div class="telemetry-cell">
        <span class="telemetry-label">${m.label}</span>
        <span class="telemetry-value">${m.value}</span>
      </div>`
    )
    .join("");

  els.inspector.innerHTML = `
    <p class="inspector-kicker">${event.categoryLabel}</p>
    <h2 class="inspector-title">${event.title}</h2>
    <p class="inspector-datetime">${fullDateStr}</p>

    <div class="telemetry-grid">${metricsHtml}</div>

    <div class="radar-placeholder">
      <p class="mono" style="color: var(--gold);">BEARING ${Math.round(event.azimuth)}° ${event.cardinal} · ALT ${event.altitude.toFixed(1)}°</p>
      <p>2D Sky Radar & Mobile Live Compass mount here in Milestones 3–4.</p>
    </div>

    <p class="inspector-notes">${event.notes}</p>

    <button id="inspector-ics-btn" class="action-btn primary" type="button">
      Add to Calendar (.ics)
    </button>
  `;

  document.getElementById("inspector-ics-btn")?.addEventListener("click", () => {
    downloadEventIcs(event, state.location);
  });
}

function renderList() {
  const visible = getFilteredEvents();
  const now = new Date();

  if (!visible.some((e) => e.id === state.selectedId)) {
    state.selectedId = visible[0]?.id || null;
  }

  els.eventList.innerHTML = visible
    .map((event) => {
      const dayStr = event.date.toLocaleDateString([], {
        month: "short",
        day: "numeric",
        year: event.date.getFullYear() !== now.getFullYear() ? "numeric" : undefined,
      });
      const timeStr = event.date.toLocaleTimeString([], {
        hour: "numeric",
        minute: "2-digit",
      });
      const selectedClass = event.id === state.selectedId ? "selected" : "";

      return `
        <article class="event-row ${selectedClass}" data-id="${event.id}" role="listitem">
          <div class="event-date-col">
            <span class="event-day">${dayStr}</span>
            <span class="event-time">${timeStr}</span>
            <span class="event-countdown">${formatCountdown(event.date, now)}</span>
          </div>
          <div>
            <div class="event-category">${event.categoryLabel}</div>
            <h3 class="event-title">${event.title}</h3>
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
      renderList();
      renderInspector();
    });
  });

  els.eventList.querySelectorAll(".ics-btn").forEach((btn) => {
    btn.addEventListener("click", (e) => {
      e.stopPropagation();
      const target = state.events.find((ev) => ev.id === btn.dataset.id);
      if (target) downloadEventIcs(target, state.location);
    });
  });
}

function recomputeAndRender() {
  renderLocationHeader();
  state.events = buildUpcomingEvents(state.location);
  renderList();
  renderInspector();
}

// Filter tabs
els.tabs.forEach((tab) => {
  tab.addEventListener("click", () => {
    els.tabs.forEach((t) => t.classList.remove("active"));
    tab.classList.add("active");
    state.filter = tab.dataset.filter;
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

recomputeAndRender();
