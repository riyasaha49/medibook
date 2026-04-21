import { db } from "./firebase-init.js";
import {
  qs,
  showToast,
  setButtonLoading,
  requireRole,
  clearSession,
  toLowerSafe,
} from "./utils.js";

import {
  collection,
  doc,
  setDoc,
  getDocs,
  query,
  where,
  onSnapshot,
  deleteDoc,
  updateDoc,
  serverTimestamp,
  writeBatch,
} from "https://www.gstatic.com/firebasejs/10.12.5/firebase-firestore.js";

// ---- Guard ----
const session = requireRole("admin");
if (!session) {
  window.location.replace("/admin/login.html");
}

// ---- Logout ----
qs("#logoutBtn")?.addEventListener("click", () => {
  clearSession();
  window.location.href = "/admin/login.html";
});

// ---- Add Doctor ----
const addDoctorForm = qs("#addDoctorForm");
const addDoctorBtn = qs("#addDoctorBtn");

function parseCsvList(str) {
  const items = String(str || "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  return items.length ? items : null;
}

addDoctorForm?.addEventListener("submit", async (e) => {
  e.preventDefault();
  setButtonLoading(addDoctorBtn, true, "Adding...");

  try {
    const name = qs("#docName").value.trim();
    const category = qs("#docCategory").value.trim();
    const location = qs("#docLocation").value.trim();
    const photoURLInput = (qs("#docPhotoUrl")?.value || "").trim();

    // Optional profile fields
    const qualification = (qs("#docQualification")?.value || "").trim();
    const university = (qs("#docUniversity")?.value || "").trim();
    const degrees = (qs("#docDegrees")?.value || "").trim();
    const experienceYearsRaw = (qs("#docExperienceYears")?.value || "").trim();
    const licenseNumber = (qs("#docLicense")?.value || "").trim();
    const consultationFee = (qs("#docFee")?.value || "").trim();
    const chamberAddress = (qs("#docChamber")?.value || "").trim();
    const languages = parseCsvList(qs("#docLanguages")?.value || "");
    const services = parseCsvList(qs("#docServices")?.value || "");
    const bio = (qs("#docBio")?.value || "").trim().slice(0, 600);

    const experienceYears = experienceYearsRaw ? Number(experienceYearsRaw) : null;

    if (!name || !category) {
      showToast("Please fill name and category.", "error");
      return;
    }

    // Ensure unique doctor name (simple rule)
    const nameLower = toLowerSafe(name);
    const existing = await getDocs(
      query(collection(db, "doctors"), where("nameLower", "==", nameLower))
    );
    if (!existing.empty) {
      showToast("A doctor with this name already exists.", "error");
      return;
    }

    const doctorRef = doc(collection(db, "doctors"));

    // Free mode: no Firebase Storage uploads.
    // Use a default avatar, or allow the admin to paste an external image URL.
    let photoURL = "/assets/default-doctor.svg";
    if (photoURLInput) {
      photoURL = photoURLInput;
    }

    await setDoc(doctorRef, {
      name,
      nameLower,
      category,
      categoryLower: toLowerSafe(category),
      photoURL,
      location: location || null,

      // Optional details
      qualification: qualification || null,
      university: university || null,
      degrees: degrees || null,
      experienceYears: Number.isFinite(experienceYears) ? experienceYears : null,
      licenseNumber: licenseNumber || null,
      consultationFee: consultationFee || null,
      chamberAddress: chamberAddress || null,
      languages,
      services,
      bio: bio || null,

      isActive: true,
      createdAt: serverTimestamp(),
    });

    addDoctorForm.reset();
    showToast("Doctor added successfully.", "success");
  } catch (err) {
    console.error(err);
    showToast("Failed to add doctor. Check console.", "error");
  } finally {
    setButtonLoading(addDoctorBtn, false);
  }
});

// ---- Doctors List ----
const doctorsTbody = qs("#doctorsTbody");

function renderDoctors(doctors) {
  if (!doctors.length) {
    doctorsTbody.innerHTML = `<tr><td colspan="3" class="muted">No doctors yet. Add one from the form.</td></tr>`;
    return;
  }
// Renders the list of doctors in the admin table
  doctorsTbody.innerHTML = doctors
    .map((d) => {
      const safeLoc = d.location ? `<div class="muted small">${escapeHtml(d.location)}</div>` : "";
      return `
      <tr data-id="${d.id}">
        <td>
          <div style="display:flex; gap:10px; align-items:center;">
            <div style="width:44px; height:44px; border-radius:12px; overflow:hidden; background:#e2e8f0; flex:0 0 auto;">
              <img src="${d.photoURL || "/assets/default-doctor.svg"}" alt="Doctor" style="width:100%; height:100%; object-fit:cover;" />
            </div>
            <div>
              <div style="font-weight:800; color:var(--secondary-color);">${escapeHtml(d.name)}</div>
              ${safeLoc}
            </div>
          </div>
        </td>
        <td style="min-width:220px;">
          <input class="input category-input" type="text" value="${escapeAttr(d.category || "")}" />
        </td>
        <td style="min-width:220px;">
          <div style="display:flex; gap:10px; flex-wrap:wrap;">
            <a class="btn btn-outline btn-sm" href="/doctor-profile.html?doctorId=${encodeURIComponent(
              d.id
            )}" target="_blank" rel="noopener">
              <i class="fa-solid fa-id-badge"></i> View Profile
            </a>
            <button class="btn btn-outline btn-sm update-category" type="button">
              <i class="fa-solid fa-pen-to-square"></i> Update
            </button>
            <button class="btn btn-danger btn-sm delete-doctor" type="button">
              <i class="fa-solid fa-trash"></i> Delete
            </button>
          </div>
        </td>
      </tr>`;
    })
    .join("");
}

function escapeHtml(str) {
  return String(str || "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

function escapeAttr(str) {
  return escapeHtml(str).replaceAll("`", "&#096;");
}

// Fetches and listens to doctors collection in real-time
onSnapshot(collection(db, "doctors"), (snap) => {
  const doctors = snap.docs
    .map((d) => ({ id: d.id, ...d.data() }))
    .filter((d) => d.isActive !== false)
    .sort((a, b) => String(a.name || "").localeCompare(String(b.name || "")));
  renderDoctors(doctors);
});

// ---- Doctor Actions (update category, delete) ----
doctorsTbody?.addEventListener("click", async (e) => {
  const tr = e.target.closest("tr[data-id]");
  if (!tr) return;
  const doctorId = tr.dataset.id;

  if (e.target.closest(".update-category")) {
    const input = tr.querySelector(".category-input");
    const newCategory = input.value.trim();
    if (!newCategory) {
      showToast("Category cannot be empty.", "error");
      return;
    }
    try {
      await updateDoc(doc(db, "doctors", doctorId), {
        category: newCategory,
        categoryLower: toLowerSafe(newCategory),
      });
      showToast("Category updated.", "success");
    } catch (err) {
      console.error(err);
      showToast("Failed to update category.", "error");
    }
  }

  if (e.target.closest(".delete-doctor")) {
    const ok = confirm("Delete this doctor? Appointments remain as records.");
    if (!ok) return;

    try {
      // Delete doctor doc
      await deleteDoc(doc(db, "doctors", doctorId));

      showToast("Doctor deleted.", "success");
    } catch (err) {
      console.error(err);
      showToast("Failed to delete doctor.", "error");
    }
  }
});

// ---- Appointments ----
const apptsTbody = qs("#apptsTbody");

function tsToMillis(ts) {
  if (!ts) return 0;
  if (typeof ts.toMillis === "function") return ts.toMillis();
  return 0;
}

function renderAppointments(appts) {
  if (!appts.length) {
    apptsTbody.innerHTML = `<tr><td colspan="6" class="muted">No appointments yet.</td></tr>`;
    return;
  }
  apptsTbody.innerHTML = appts
    .slice(0, 50)
    .map((a) => `
      <tr>
        <td>
          <div style="display:flex; gap:8px; align-items:center; flex-wrap:wrap;">
            <span>${escapeHtml(a.doctorName || "-")}</span>
            ${a.doctorId ? `<a class="btn btn-outline btn-xs" href="/doctor-profile.html?doctorId=${encodeURIComponent(a.doctorId)}" target="_blank" rel="noopener">View Profile</a>` : ""}
          </div>
        </td>
        <td>${escapeHtml(a.userEmail || a.userId || "-")}</td>
        <td>${escapeHtml(a.date || "-")}</td>
        <td>${escapeHtml(a.preferredTime || "-")}</td>
        <td style="max-width:320px;">${escapeHtml(a.problemDescription || "")}</td>
        <td>${escapeHtml(a.status || "booked")}</td>
      </tr>
    `)
    .join("");
}

onSnapshot(collection(db, "appointments"), (snap) => {
  const appts = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
  appts.sort((a, b) => tsToMillis(b.createdAt) - tsToMillis(a.createdAt));
  renderAppointments(appts);
});
