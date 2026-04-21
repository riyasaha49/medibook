import { db } from "./firebase-init.js";

import { doc, onSnapshot } from "https://www.gstatic.com/firebasejs/10.12.5/firebase-firestore.js";

const DAILY_CAPACITY = 20;

function qs(sel) {
  return document.querySelector(sel);
}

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

function getParams() {
  const p = new URLSearchParams(window.location.search);
  return {
    doctorId: p.get("doctorId") || "",
    date: p.get("date") || "",
  };
}

function setUrlDate(dateStr) {
  const p = new URLSearchParams(window.location.search);
  if (dateStr) p.set("date", dateStr);
  else p.delete("date");
  const newUrl = `${window.location.pathname}?${p.toString()}`;
  window.history.replaceState({}, "", newUrl);
}

const profileSub = qs("#profileSub");
const profileBody = qs("#profileBody");
const profileError = qs("#profileError");

const doctorPhoto = qs("#doctorPhoto");
const doctorName = qs("#doctorName");
const doctorCategory = qs("#doctorCategory");
const doctorLocation = qs("#doctorLocation");

const availabilityPill = qs("#availabilityPill");
const dateInput = qs("#dateInput");
const bookBtn = qs("#bookBtn");
const capacitySummary = qs("#capacitySummary");

const detailsGrid = qs("#detailsGrid");
const tagsSection = qs("#tagsSection");
const servicesTags = qs("#servicesTags");
const languagesTags = qs("#languagesTags");
const bioSection = qs("#bioSection");
const doctorBio = qs("#doctorBio");

const { doctorId, date } = getParams();
if (!doctorId) {
  profileSub.textContent = "Missing doctorId in URL.";
  profileError.style.display = "block";
  profileError.textContent = "Please open this page from a doctor list (View Profile).";
} else {
  let doctor = null;
  let bookedCount = 0;
  let selectedDate = date || todayStr();
  let unsubscribeStats = null;

  dateInput.value = selectedDate;

  function getRemaining() {
    return DAILY_CAPACITY - bookedCount;
  }

  function isAvailable() {
    return getRemaining() > 0;
  }

  function renderProfileDetails() {
    // Details grid (only show values that exist)
    const items = [];
    const push = (label, value) => {
      if (value === undefined || value === null) return;
      const v = String(value).trim();
      if (!v) return;
      items.push({ label, value: v });
    };

    push("Qualification", doctor.qualification);
    push("University / Medical College", doctor.university);
    push("Special Degrees", doctor.degrees);
    push(
      "Years of Experience",
      doctor.experienceYears !== null && doctor.experienceYears !== undefined
        ? `${doctor.experienceYears}`
        : null
    );
    push("BMDC / License No.", doctor.licenseNumber);
    push("Consultation Fee", doctor.consultationFee);
    push("Chamber / Clinic Address", doctor.chamberAddress);

    detailsGrid.innerHTML = items.length
      ? items
          .map(
            (it) => `
              <div class="kv-item">
                <div class="k">${escapeHtml(it.label)}</div>
                <div class="v">${escapeHtml(it.value)}</div>
              </div>
            `
          )
          .join("")
      : `<div class="muted">No extra profile details added yet.</div>`;

    // Tags (services/languages)
    const services = Array.isArray(doctor.services) ? doctor.services : [];
    const languages = Array.isArray(doctor.languages) ? doctor.languages : [];

    const hasTags = (services && services.length) || (languages && languages.length);
    tagsSection.style.display = hasTags ? "block" : "none";
    if (hasTags) {
      servicesTags.innerHTML = (services || [])
        .slice(0, 40)
        .map((t) => `<span class="tag"><i class="fa-solid fa-tag"></i> ${escapeHtml(t)}</span>`)
        .join("") || `<span class="muted">—</span>`;
      languagesTags.innerHTML = (languages || [])
        .slice(0, 40)
        .map((t) => `<span class="tag"><i class="fa-solid fa-language"></i> ${escapeHtml(t)}</span>`)
        .join("") || `<span class="muted">—</span>`;
    }

    // Bio
    if (doctor.bio) {
      bioSection.style.display = "block";
      doctorBio.textContent = doctor.bio;
    } else {
      bioSection.style.display = "none";
    }
  }

  function renderAvailability() {
    if (!doctor) return;

    const available = isAvailable();

    availabilityPill.className = `pill ${available ? "available" : "unavailable"}`;
    availabilityPill.innerHTML = available
      ? `<i class="fa-solid fa-circle-check"></i> Available`
      : `<i class="fa-solid fa-circle-xmark"></i> Unavailable`;

    capacitySummary.innerHTML = `Date: <strong>${escapeHtml(selectedDate)}</strong> — Booked: <strong>${bookedCount}/${DAILY_CAPACITY}</strong>, Remaining: <strong>${Math.max(
      0,
      getRemaining()
    )}</strong>.`;

    bookBtn.href = `/user/dashboard.html?doctorId=${encodeURIComponent(doctorId)}&date=${encodeURIComponent(
      selectedDate
    )}`;

    if (!available) {
      bookBtn.classList.remove("btn-primary");
      bookBtn.classList.add("btn-outline");
      bookBtn.setAttribute("aria-disabled", "true");
      bookBtn.style.pointerEvents = "none";
      bookBtn.style.opacity = "0.6";
    } else {
      bookBtn.classList.remove("btn-outline");
      bookBtn.classList.add("btn-primary");
      bookBtn.removeAttribute("aria-disabled");
      bookBtn.style.pointerEvents = "auto";
      bookBtn.style.opacity = "1";
    }
  }

  function renderAll() {
    if (!doctor) return;

    profileSub.textContent = "";
    profileBody.style.display = "block";
    profileError.style.display = "none";

    doctorPhoto.src = doctor.photoURL || "/assets/default-doctor.svg";
    doctorName.textContent = doctor.name || "Doctor";
    doctorCategory.textContent = doctor.category || "";

    if (doctor.location) {
      doctorLocation.style.display = "block";
      doctorLocation.innerHTML = `<i class="fa-solid fa-location-dot"></i> ${escapeHtml(doctor.location)}`;
    } else {
      doctorLocation.style.display = "none";
    }

    renderAvailability();
    renderProfileDetails();
  }

  function subscribeStats() {
    if (unsubscribeStats) unsubscribeStats();

    const statsRef = doc(db, "doctorDailyStats", `${doctorId}__${selectedDate}`);
    unsubscribeStats = onSnapshot(statsRef, (snap) => {
      bookedCount = snap.exists() ? Number(snap.data().bookedCount || 0) : 0;
      renderAvailability();
    });
  }

  // Live doctor doc
  onSnapshot(doc(db, "doctors", doctorId), (snap) => {
    if (!snap.exists()) {
      profileSub.textContent = "Doctor not found.";
      profileBody.style.display = "none";
      profileError.style.display = "block";
      profileError.textContent = "This doctor was deleted or the link is invalid.";
      return;
    }
    doctor = { id: snap.id, ...snap.data() };
    renderAll();
  });

  // Daily stats for selected date
  subscribeStats();

  // Date change
  dateInput.addEventListener("change", () => {
    selectedDate = dateInput.value || todayStr();
    dateInput.value = selectedDate;
    setUrlDate(selectedDate);
    subscribeStats();
    renderAvailability();
  });
}
