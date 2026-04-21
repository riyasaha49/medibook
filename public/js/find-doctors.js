import { db } from "./firebase-init.js";
import { qs, toLowerSafe } from "./utils.js";

import {
  collection,
  onSnapshot,
  query,
  where,
} from "https://www.gstatic.com/firebasejs/10.12.5/firebase-firestore.js";

const DAILY_CAPACITY = 20;

// ---- Elements ----
const searchInput = qs("#searchInput");
const categorySelect = qs("#categorySelect");
const dateInput = qs("#dateInput");
const clearBtn = qs("#clearBtn");
const resultsMeta = qs("#resultsMeta");
const listHint = qs("#listHint");
const doctorsGrid = qs("#doctorsGrid");
const emptyMsg = qs("#emptyMsg");

// ---- State ----
let allDoctors = [];
let bookedCountByDoctor = new Map();
let unsubscribeDailyStats = null;

function escapeHtml(str) {
  return String(str || "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

function todayStr() {
  const d = new Date();
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd}`;
}

function parseParams() {
  const p = new URLSearchParams(window.location.search);
  return {
    q: p.get("q") || "",
    category: p.get("category") || p.get("specialty") || "",
    date: p.get("date") || "",
  };
}

function setParams(next) {
  const p = new URLSearchParams(window.location.search);

  if (next.q !== undefined) {
    if (next.q) p.set("q", next.q);
    else p.delete("q");
  }

  if (next.category !== undefined) {
    if (next.category) p.set("category", next.category);
    else {
      p.delete("category");
      p.delete("specialty");
    }
  }

  if (next.date !== undefined) {
    if (next.date) p.set("date", next.date);
    else p.delete("date");
  }

  const newUrl = `${window.location.pathname}${p.toString() ? `?${p}` : ""}`;
  window.history.replaceState({}, "", newUrl);
}

function getBookedCount(doctorId) {
  return bookedCountByDoctor.get(doctorId) || 0;
}

function getRemaining(doctorId) {
  return DAILY_CAPACITY - getBookedCount(doctorId);
}

function isAvailable(doctorId) {
  return getRemaining(doctorId) > 0;
}

function populateCategories() {
  const categories = Array.from(
    new Set(allDoctors.map((d) => (d.category || "").trim()).filter(Boolean))
  ).sort((a, b) => a.localeCompare(b));

  const current = categorySelect.value;
  categorySelect.innerHTML = `
    <option value="">All Categories (Available Only)</option>
    ${categories
      .map((c) => `<option value="${escapeHtml(c)}">${escapeHtml(c)}</option>`)
      .join("")}
  `;

  const { category } = parseParams();
  const preferred = category || current;
  if (preferred && categories.includes(preferred)) {
    categorySelect.value = preferred;
  } else {
    categorySelect.value = "";
  }
}

function subscribeDailyStats() {
  if (unsubscribeDailyStats) unsubscribeDailyStats();
  bookedCountByDoctor = new Map();

  const selectedDate = dateInput.value || "";
  if (!selectedDate) {
    render();
    return;
  }

  const q = query(collection(db, "doctorDailyStats"), where("date", "==", selectedDate));
  unsubscribeDailyStats = onSnapshot(q, (snap) => {
    const map = new Map();
    snap.docs.forEach((ds) => {
      const v = ds.data();
      if (!v || !v.doctorId) return;
      map.set(v.doctorId, Number(v.bookedCount || 0));
    });
    bookedCountByDoctor = map;
    render();
  });
}

function render() {
  const qText = toLowerSafe(searchInput.value.trim());
  const category = categorySelect.value || "";
  const categoryLower = toLowerSafe(category);
  const selectedDate = dateInput.value || "";

  let list = allDoctors
    .filter((d) => d.isActive !== false)
    .map((d) => ({
      ...d,
      bookedCount: selectedDate ? getBookedCount(d.id) : 0,
      remaining: selectedDate ? getRemaining(d.id) : DAILY_CAPACITY,
    }));

  if (categoryLower) {
    list = list.filter((d) => toLowerSafe(d.category) === categoryLower);
  } else {
    // No category selected => show only available doctors for the selected date.
    list = list.filter((d) => d.remaining > 0);
  }

  if (qText) {
    list = list.filter((d) => {
      const name = toLowerSafe(d.name);
      const cat = toLowerSafe(d.category);
      const loc = toLowerSafe(d.location);

      const qualification = toLowerSafe(d.qualification);
      const university = toLowerSafe(d.university);
      const degrees = toLowerSafe(d.degrees);
      const license = toLowerSafe(d.licenseNumber);
      const fee = toLowerSafe(d.consultationFee);
      const chamber = toLowerSafe(d.chamberAddress);
      const languages = toLowerSafe(Array.isArray(d.languages) ? d.languages.join(" ") : d.languages);
      const services = toLowerSafe(Array.isArray(d.services) ? d.services.join(" ") : d.services);
      const bio = toLowerSafe(d.bio);

      return (
        name.includes(qText) ||
        cat.includes(qText) ||
        loc.includes(qText) ||
        qualification.includes(qText) ||
        university.includes(qText) ||
        degrees.includes(qText) ||
        license.includes(qText) ||
        fee.includes(qText) ||
        chamber.includes(qText) ||
        languages.includes(qText) ||
        services.includes(qText) ||
        bio.includes(qText)
      );
    });
  }

  // Sort: available first in category view, then name.
  list.sort((a, b) => {
    const av = (b.remaining > 0) - (a.remaining > 0);
    if (av !== 0) return av;
    return String(a.name || "").localeCompare(String(b.name || ""));
  });

  // Meta text
  const availableCount = list.filter((d) => d.remaining > 0).length;
  const dateLabel = selectedDate ? selectedDate : "(no date)";

  if (categoryLower) {
    resultsMeta.textContent = `Date: ${dateLabel}. Showing ${list.length} doctor(s) in “${category}”. Available: ${availableCount}.`;
  } else {
    resultsMeta.textContent = `Date: ${dateLabel}. Showing ${list.length} available doctor(s).`;
  }

  if (!list.length) {
    doctorsGrid.innerHTML = "";
    emptyMsg.style.display = "block";
    emptyMsg.textContent = categoryLower
      ? "No doctors found for this category/search."
      : "No available doctors found for the selected date.";
    listHint.textContent = "";
  } else {
    emptyMsg.style.display = "none";
    listHint.textContent = "Choose a date and click “Book Appointment” to continue.";

    doctorsGrid.innerHTML = list
      .map((d) => {
        const available = selectedDate ? d.remaining > 0 : true;

        const pill = selectedDate
          ? `<span class="availability-pill ${available ? "available" : "unavailable"}">
               <i class="fa-solid ${available ? "fa-circle-check" : "fa-circle-xmark"}"></i>
               ${available ? "Available" : "Unavailable"}
             </span>`
          : `<span class="availability-pill"><i class="fa-solid fa-circle-info"></i> Select date</span>`;

        const bookBtn = available
          ? `<a class="btn btn-primary btn-sm" href="/user/dashboard.html?doctorId=${encodeURIComponent(
              d.id
            )}&date=${encodeURIComponent(selectedDate || todayStr())}"><i class="fa-solid fa-calendar-plus"></i> Book Appointment</a>`
          : `<button class="btn btn-outline btn-sm" type="button" disabled style="opacity:0.6;"><i class="fa-solid fa-ban"></i> Unavailable</button>`;

        const viewBtn = `<a class="btn btn-outline btn-sm" href="/doctor-profile.html?doctorId=${encodeURIComponent(
          d.id
        )}&date=${encodeURIComponent(selectedDate || todayStr())}"><i class="fa-solid fa-id-badge"></i> View Profile</a>`;

        const hint = selectedDate
          ? `<div class="muted small" style="margin-top:6px;">Booked: ${d.bookedCount}/${DAILY_CAPACITY} • Remaining: ${Math.max(
              0,
              d.remaining
            )}</div>`
          : `<div class="muted small" style="margin-top:6px;">Pick a date to see availability.</div>`;

        return `
          <div class="card doctor-card">
            <div class="doctor-header">
              <div class="doctor-avatar">
                <img src="${escapeHtml(d.photoURL || "/assets/default-doctor.svg")}" alt="Doctor" />
              </div>
              <div class="doctor-meta">
                <h4>${escapeHtml(d.name)}</h4>
                <div class="spec">${escapeHtml(d.category || "")}</div>
                ${d.location ? `<div class="muted small">${escapeHtml(d.location)}</div>` : ""}
              </div>
            </div>

            <div class="doctor-actions">
              ${pill}
              <div style="display:flex; gap:10px; flex-wrap:wrap; justify-content:flex-end;">
                ${viewBtn}
                ${bookBtn}
              </div>
            </div>

            ${hint}
          </div>
        `;
      })
      .join("");
  }

  // Persist params to URL
  setParams({
    q: searchInput.value.trim(),
    category: categorySelect.value || "",
    date: selectedDate || "",
  });
}

// ---- Init from URL ----
(function initFromUrl() {
  const { q, date } = parseParams();
  if (q) searchInput.value = q;
  dateInput.value = date || todayStr();
})();

// ---- Live: Doctors ----
onSnapshot(collection(db, "doctors"), (snap) => {
  allDoctors = snap.docs
    .map((d) => ({ id: d.id, ...d.data() }))
    .filter((d) => d.isActive !== false)
    .sort((a, b) => String(a.name || "").localeCompare(String(b.name || "")));

  populateCategories();
  render();
});

// ---- Live: Daily stats for selected date ----
subscribeDailyStats();

// ---- Events ----
searchInput.addEventListener("input", render);
categorySelect.addEventListener("change", render);
dateInput.addEventListener("change", subscribeDailyStats);

clearBtn.addEventListener("click", () => {
  searchInput.value = "";
  categorySelect.value = "";
  dateInput.value = todayStr();
  subscribeDailyStats();
});
