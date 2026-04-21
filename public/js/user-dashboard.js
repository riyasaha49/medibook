import { auth, db } from "./firebase-init.js";
import {
  qs,
  showToast,
  setButtonLoading,
  toLowerSafe,
  formatDateLabel,
} from "./utils.js";

import { onAuthStateChanged, signOut } from "https://www.gstatic.com/firebasejs/10.12.5/firebase-auth.js";

import {
  collection,
  doc,
  query,
  where,
  onSnapshot,
  runTransaction,
  serverTimestamp,
} from "https://www.gstatic.com/firebasejs/10.12.5/firebase-firestore.js";

// ---- Elements ----
const userBadge = qs("#userBadge");
const logoutBtn = qs("#logoutBtn");

const categorySelect = qs("#categorySelect");
const doctorsGrid = qs("#doctorsGrid");
const noDoctorsMsg = qs("#noDoctorsMsg");

const selectedDoctorLabel = qs("#selectedDoctorLabel");
const selectedDoctorCategory = qs("#selectedDoctorCategory");
const dateInput = qs("#dateInput");
const capacityHint = qs("#capacityHint");

const preferredTime = qs("#preferredTime");
const problemDesc = qs("#problemDesc");
const charCount = qs("#charCount");
const bookBtn = qs("#bookBtn");

const historyTbody = qs("#historyTbody");

// ---- State ----
let currentUser = null;
let allDoctors = [];
let selectedCategory = "";
let selectedDoctor = null;
let selectedDate = "";

// Availability map for the currently selected date:
// doctorId -> bookedCount (0..20)
let bookedCountByDoctor = new Map();
let unsubscribeDailyStats = null;
let unsubscribeHistory = null;

// Prefill support (from other pages)
let prefillDoctorId = "";
let didPrefillDoctor = false;

const DAILY_CAPACITY = 20;

// ---- Helpers ----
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

// Parse URL query parameters
function parseQueryParams() {
  const p = new URLSearchParams(window.location.search);
  const specialty = p.get("specialty") || p.get("category") || "";
  const date = p.get("date") || "";
  const doctorId = p.get("doctorId") || "";
  return { specialty, date, doctorId };
}

//Calculates remaining slots and availability per doctor
function dailyStatsDocId(doctorId, dateStr) {
  return `${doctorId}__${dateStr}`;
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

function setSelectedDate(date) {
  selectedDate = date || "";
  subscribeDailyStats();
  renderDoctors(getFilteredDoctors());
  updateCapacityHint();
  updateBookButton();
}

//Updates selected date and doctor
function setBookingDoctor(doctor) {
  selectedDoctor = doctor;
  if (doctor) {
    selectedDoctorLabel.innerHTML = `
      <span style="font-weight:800; color:var(--secondary-color);">${escapeHtml(doctor.name)}</span>
      <a class="btn btn-outline btn-xs" style="margin-left:8px;" href="/doctor-profile.html?doctorId=${encodeURIComponent(
        doctor.id
      )}"><i class="fa-solid fa-id-badge"></i> View Profile</a>
    `;
  } else {
    selectedDoctorLabel.textContent = "-";
  }
  selectedDoctorCategory.textContent = doctor ? doctor.category || "-" : "-";
  updateCapacityHint();
  updateBookButton();
}

// Updates capacity hint below date input
function updateCapacityHint() {
  if (!selectedDoctor || !selectedDate) {
    capacityHint.textContent = "Select a doctor and date to check availability.";
    return;
  }
  const booked = getBookedCount(selectedDoctor.id);
  const remaining = getRemaining(selectedDoctor.id);
  const label = remaining > 0 ? "Available" : "Unavailable";
  capacityHint.innerHTML = `For <strong>${escapeHtml(selectedDoctor.name)}</strong> on <strong>${escapeHtml(
    selectedDate
  )}</strong>: <strong>${escapeHtml(label)}</strong> — Booked: ${booked}/${DAILY_CAPACITY}, Remaining: ${Math.max(
    0,
    remaining
  )}.`;
}

// Enables/disables book button based on current selection
function updateBookButton() {
  const ok =
    currentUser &&
    selectedDoctor &&
    selectedDate &&
    isAvailable(selectedDoctor.id);
  bookBtn.disabled = !ok;
}

// Filters doctors based on selected category
function getFilteredDoctors() {
  const cat = categorySelect.value || "";
  const catLower = toLowerSafe(cat);
  if (!catLower) return [];
  return allDoctors
    .filter((d) => d.isActive !== false)
    .filter((d) => toLowerSafe(d.category) === catLower)
    .sort((a, b) => String(a.name || "").localeCompare(String(b.name || "")));
}

// Renders the list of doctors in the grid
function renderDoctors(list) {
  doctorsGrid.innerHTML = "";
  if (!list.length) {
    noDoctorsMsg.style.display = "block";
    return;
  }
  noDoctorsMsg.style.display = "none";

  doctorsGrid.innerHTML = list
    .map((d) => {
      const booked = selectedDate ? getBookedCount(d.id) : 0;
      const remaining = selectedDate ? getRemaining(d.id) : DAILY_CAPACITY;
      const available = selectedDate ? remaining > 0 : true;

      const statusPill = selectedDate
        ? `<span class="availability-pill ${available ? "available" : "unavailable"}" style="margin-right:auto;">
             <i class="fa-solid ${available ? "fa-circle-check" : "fa-circle-xmark"}"></i>
             ${available ? "Available" : "Unavailable"}
           </span>`
        : `<span class="availability-pill" style="margin-right:auto;"><i class="fa-solid fa-circle-info"></i> Select date</span>`;

      const hint = selectedDate
        ? `<div class="muted small" style="margin-top:6px;">Booked: ${booked}/${DAILY_CAPACITY} • Remaining: ${Math.max(
            0,
            remaining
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

          <div class="doctor-actions" style="display:flex; gap:10px; flex-wrap:wrap; justify-content:flex-end;">
            ${statusPill}
            <a class="btn btn-outline btn-sm" href="/doctor-profile.html?doctorId=${encodeURIComponent(
              d.id
            )}">
              <i class="fa-solid fa-id-badge"></i> View Profile
            </a>
            <button class="btn btn-primary btn-sm book-now" data-id="${d.id}" ${
              selectedDate && !available ? "disabled style=\"opacity:0.6;\"" : ""
            }>
              <i class="fa-solid fa-calendar-plus"></i> Book Now
            </button>
          </div>
          ${hint}
        </div>
      `;
    })
    .join("");
}

//Updates doctor availability dynamically in real-time
function subscribeDailyStats() {
  if (unsubscribeDailyStats) unsubscribeDailyStats();
  bookedCountByDoctor = new Map();

  if (!selectedDate) return;

  const q = query(collection(db, "doctorDailyStats"), where("date", "==", selectedDate));
  unsubscribeDailyStats = onSnapshot(q, (snap) => {
    const map = new Map();
    snap.docs.forEach((ds) => {
      const v = ds.data();
      if (!v || !v.doctorId) return;
      map.set(v.doctorId, Number(v.bookedCount || 0));
    });
    bookedCountByDoctor = map;

    // Re-render doctor list (availability changes)
    renderDoctors(getFilteredDoctors());
    updateCapacityHint();
    updateBookButton();
  });
}

// Subscribes to user's appointment history in real-time
function subscribeHistory() {
  if (unsubscribeHistory) unsubscribeHistory();
  if (!currentUser) return;

  const q = query(collection(db, "appointments"), where("userId", "==", currentUser.uid));
  unsubscribeHistory = onSnapshot(q, (snap) => {
    const appts = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
    appts.sort((a, b) => {
      const ak = `${a.date || ""} ${a.createdAt?.seconds || 0}`;
      const bk = `${b.date || ""} ${b.createdAt?.seconds || 0}`;
      return bk.localeCompare(ak);
    });
    renderHistory(appts);
  });
}

// Renders appointment history table
function renderHistory(appts) {
  if (!appts.length) {
    historyTbody.innerHTML = `<tr><td colspan="6" class="muted">No appointments yet.</td></tr>`;
    return;
  }

  historyTbody.innerHTML = appts
    .slice(0, 200)
    .map(
      (a) => `
      <tr>
        <td>
          <div style="display:flex; gap:8px; align-items:center; flex-wrap:wrap;">
            <span>${escapeHtml(a.doctorName || "-")}</span>
            ${
              a.doctorId
                ? `<a class="btn btn-outline btn-xs" href="/doctor-profile.html?doctorId=${encodeURIComponent(
                    a.doctorId
                  )}" target="_blank" rel="noopener">View Profile</a>`
                : ""
            }
          </div>
        </td>
        <td>${escapeHtml(a.category || "-")}</td>
        <td>${escapeHtml(a.date || "-")}</td>
        <td>${escapeHtml(a.preferredTime || "-")}</td>
        <td style="max-width:380px;">${escapeHtml(a.problemDescription || "")}</td>
        <td>${escapeHtml(a.status || "booked")}</td>
      </tr>
    `
    )
    .join("");
}

// ---- Auth Guard ----
// Redirect to login if not authenticated
onAuthStateChanged(auth, (user) => {
  if (!user) {
    const next = encodeURIComponent("/user/dashboard.html" + window.location.search);
    window.location.replace(`/user/login.html?next=${next}`);
    return;
  }

  currentUser = user;
  userBadge.innerHTML = `<i class="fa-solid fa-user"></i> ${escapeHtml(user.email || "Patient")}`;
  updateBookButton();
  subscribeHistory();
});

// ---- Logout ----
logoutBtn.addEventListener("click", async () => {
  await signOut(auth);
  showToast("Logged out.", "success");
  window.location.href = "/user/login.html";
});

// ---- Doctors (live) ----
//Fetches active doctors in real-time
onSnapshot(collection(db, "doctors"), (snap) => {
  allDoctors = snap.docs
    .map((d) => ({ id: d.id, ...d.data() }))
    .filter((d) => d.isActive !== false)
    .sort((a, b) => String(a.name || "").localeCompare(String(b.name || "")));

  // Categories dropdown
  const categories = Array.from(
    new Set(allDoctors.map((d) => (d.category || "").trim()).filter(Boolean))
  ).sort((a, b) => a.localeCompare(b));

  const currentVal = categorySelect.value;
  categorySelect.innerHTML = `
    <option value="">-- Select Category --</option>
    ${categories.map((c) => `<option value="${escapeHtml(c)}">${escapeHtml(c)}</option>`).join("")}
  `;

  // Keep selection if still available
  if (currentVal && categories.includes(currentVal)) {
    categorySelect.value = currentVal;
  } else if (selectedCategory && categories.includes(selectedCategory)) {
    categorySelect.value = selectedCategory;
  }

  selectedCategory = categorySelect.value || "";

  renderDoctors(getFilteredDoctors());

  // Apply prefill doctor once doctors are loaded
  if (prefillDoctorId && !didPrefillDoctor) {
    const pre = allDoctors.find((d) => d.id === prefillDoctorId);
    if (pre) {
      if (pre.category && categories.includes(pre.category)) {
        categorySelect.value = pre.category;
        selectedCategory = pre.category;
      }
      renderDoctors(getFilteredDoctors());
      setBookingDoctor(pre);
      didPrefillDoctor = true;
    }
  }

  // If selected doctor was deleted
  if (selectedDoctor && !allDoctors.some((d) => d.id === selectedDoctor.id)) {
    setBookingDoctor(null);
  }
});

// ---- Category selection ----
categorySelect.addEventListener("change", () => {
  selectedCategory = categorySelect.value || "";
  renderDoctors(getFilteredDoctors());

  // Clear doctor selection when category changes
  setBookingDoctor(null);
});

// ---- Click doctor "Book Now" ----
doctorsGrid.addEventListener("click", (e) => {
  const btn = e.target.closest(".book-now");
  if (!btn) return;
  const id = btn.dataset.id;
  const doctor = allDoctors.find((d) => d.id === id);
  if (!doctor) return;

  // If date is missing, default to today
  if (!dateInput.value) {
    dateInput.value = todayStr();
    setSelectedDate(dateInput.value);
  }

  // Prevent selecting unavailable doctors for this date
  if (selectedDate && !isAvailable(doctor.id)) {
    showToast("This doctor is fully booked for the selected date.", "error");
    return;
  }

  setBookingDoctor(doctor);
  window.scrollTo({ top: 0, behavior: "smooth" });
});

// ---- Date input ----
dateInput.addEventListener("change", () => {
  setSelectedDate(dateInput.value);
});

// ---- Problem description char count ----
problemDesc.addEventListener("input", () => {
  charCount.textContent = `${problemDesc.value.length} / 300`;
});

// ---- Booking ----
bookBtn.addEventListener("click", async () => {
  if (!currentUser) {
    showToast("Please login first.", "error");
    return;
  }
  if (!selectedDoctor || !selectedDate) {
    showToast("Please select a doctor and date.", "error");
    return;
  }

  setButtonLoading(bookBtn, true, "Booking...");

  try {
    const date = selectedDate;
    const statsRef = doc(db, "doctorDailyStats", dailyStatsDocId(selectedDoctor.id, date));
    const desc = problemDesc.value.trim().slice(0, 300);
    const time = preferredTime.value.trim().slice(0, 60);

    await runTransaction(db, async (tx) => {
      const statsSnap = await tx.get(statsRef);
      const currentCount = statsSnap.exists() ? Number(statsSnap.data().bookedCount || 0) : 0;

      if (currentCount >= DAILY_CAPACITY) {
        throw new Error("This doctor is fully booked for the selected date.");
      }

      // Create appointment
      const apptRef = doc(collection(db, "appointments"));
      tx.set(apptRef, {
        userId: currentUser.uid,
        userEmail: currentUser.email || null,
        doctorId: selectedDoctor.id,
        doctorName: selectedDoctor.name,
        category: selectedDoctor.category || null,
        date,
        preferredTime: time || null,
        problemDescription: desc || null,
        status: "booked",
        createdAt: serverTimestamp(),
      });

      // Update daily count
      if (statsSnap.exists()) {
        tx.update(statsRef, {
          bookedCount: currentCount + 1,
          updatedAt: serverTimestamp(),
        });
      } else {
        tx.set(statsRef, {
          doctorId: selectedDoctor.id,
          date,
          bookedCount: 1,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
    });

    showToast(`Appointment booked for ${formatDateLabel(selectedDate)}!`, "success");
    preferredTime.value = "";
    problemDesc.value = "";
    charCount.textContent = "0 / 300";
    updateBookButton();
  } catch (err) {
    console.error(err);
    showToast(err?.message || "Booking failed.", "error");
  } finally {
    setButtonLoading(bookBtn, false);
  }
});

// ---- Init from URL ----
(function initFromQuery() {
  const { specialty, date, doctorId } = parseQueryParams();

  if (doctorId) prefillDoctorId = doctorId;

  const initialDate = date || todayStr();
  dateInput.value = initialDate;
  setSelectedDate(initialDate);

  if (specialty) {
    selectedCategory = specialty;
  }
})();
