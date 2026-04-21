import { db } from "./firebase-init.js";
// Firebase Firestore imports
import {
  collection,
  onSnapshot,
  query,
  where,
} from "https://www.gstatic.com/firebasejs/10.12.5/firebase-firestore.js";
//firstore functions

const featuredGrid = document.getElementById("featuredDoctorsGrid");
const emptyMsg = document.getElementById("featuredDoctorsEmpty");

const DAILY_CAPACITY = 20;

//Security Function — escapeHtml
function escapeHtml(str) {
  return String(str || "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

//Getting Today’s Date — todayStr()
function todayStr() {
  const d = new Date();
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd}`;
}

if (featuredGrid) {
  let allDoctors = [];
  let bookedCountByDoctor = new Map();

  function getBookedCount(doctorId) {
    return bookedCountByDoctor.get(doctorId) || 0;
  }

  function getRemaining(doctorId) {
    return DAILY_CAPACITY - getBookedCount(doctorId);
  }

  function render() {
    const date = todayStr();

    // Landing page shows ONLY doctors available today.
    const available = allDoctors
      .filter((d) => d.isActive !== false)
      .map((d) => ({
        ...d,
        bookedCount: getBookedCount(d.id),
        remaining: getRemaining(d.id),
      }))
      .filter((d) => d.remaining > 0)
      .sort((a, b) => String(a.name || "").localeCompare(String(b.name || "")));

    if (!available.length) {
      featuredGrid.innerHTML = "";
      if (emptyMsg) emptyMsg.style.display = "block";
      return;
    }

    if (emptyMsg) emptyMsg.style.display = "none";

    featuredGrid.innerHTML = available
      .map((d) => {
        const photo = d.photoURL || "/assets/default-doctor.svg";
        const cat = d.category || "";
        const loc = d.location || "";
        const label = `Remaining today: ${Math.max(0, d.remaining)}/${DAILY_CAPACITY}`;

        return `
          <div class="doctor-card">
            <div class="doctor-img-container">
              <img src="${escapeHtml(photo)}" alt="Doctor" />
            </div>
            <div class="doctor-info">
              <h3>${escapeHtml(d.name)}</h3>
              <span class="doctor-spec">${escapeHtml(cat)}</span>
              ${loc ? `<div style="color:var(--text-light); font-size:0.9rem; margin-bottom:0.75rem;"><i class="fa-solid fa-location-dot"></i> ${escapeHtml(loc)}</div>` : ""}
              <div class="doctor-rating">
                <i class="fa-solid fa-circle-check"></i>
                <span style="color:var(--text-light); margin-left:0.25rem;">${escapeHtml(label)}</span>
              </div>
              <div style="display:flex; gap:10px; flex-wrap:wrap;">
                <a href="/doctor-profile.html?doctorId=${encodeURIComponent(d.id)}&date=${encodeURIComponent(date)}" class="btn btn-outline">
                  <i class="fa-solid fa-id-badge"></i> View Profile
                </a>
                <a href="/user/dashboard.html?doctorId=${encodeURIComponent(d.id)}&date=${encodeURIComponent(date)}" class="btn btn-outline">
                  <i class="fa-solid fa-calendar-plus"></i> Book Now
                </a>
              </div>
            </div>
          </div>
        `;
      })
      .join("");
  }

  // Doctors
  onSnapshot(collection(db, "doctors"), (snap) => {
    allDoctors = snap.docs
      .map((docSnap) => ({ id: docSnap.id, ...docSnap.data() }))
      .filter((d) => d.isActive !== false);
    render();
  });

  // Daily stats for today
  onSnapshot(query(collection(db, "doctorDailyStats"), where("date", "==", todayStr())), (snap) => {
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
