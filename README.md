# MediBook – Doctor Appointment Booking (Frontend + Firebase Backend) – Free (No Storage)

This is a full working Doctor Appointment Booking System built with **HTML/CSS/JavaScript** and **Firebase (Auth + Firestore)**.

✅ **Free-mode:** This project is configured **without Firebase Storage** so it can run on the **Spark (free) plan** (no billing required).
- Doctor images use a local default avatar: `public/assets/default-doctor.svg`
- Admin can optionally paste an **external image URL** for a doctor (host it anywhere you like)

---

## What’s new in this update

- **More optional doctor details** (qualification, university/medical college, special degrees, experience, license, fee, chamber address, languages, services/tags, bio).
- **Dedicated Doctor Profile page**: `/doctor-profile.html?doctorId=...`
  - Shows all available doctor info (only fields that exist).
  - Shows availability by **daily capacity** (max **20 bookings per doctor per day**) with a date picker.
- **Simplified booking (no doctor login, no time slots):**
  - A doctor is available all day.
  - When a doctor reaches **20 bookings** for a selected date, they become **Unavailable** for that date.
- **“View Profile” button** is added wherever a doctor appears (landing featured list, Find Doctors page, patient dashboard list + history, admin dashboard tables).

It is based on your uploaded:
- Core landing page HTML design
- Functionality report (Admin / User roles, optional problem description)

---

## Roles

### 1) Admin
- Login ID: `admin`
- Password: `admin`
- Add doctors (name, category, optional photo URL + optional fields)
- Assign/update category
- Delete doctor (appointments remain for record)
- View all appointments

### 2) User (Patient)
- Register with **email + password** (Firebase Authentication)
- Browse doctors by category
- Pick a date and book (optional preferred time + optional problem description)
- View appointment history

---

## Firebase Setup (Required)

1. Create a Firebase project in Firebase Console.
2. Enable these services:
   - **Authentication → Email/Password**
   - **Firestore Database**
3. You do **NOT** need to enable Firebase Storage for this project.
4. Copy your Firebase Web App config into:

`public/js/firebase-config.js`

---

## Run Locally

### Option A (simplest): Python static server
From the project root:

```bash
python -m http.server 5500 --directory public
```

Open:
- http://localhost:5500/

> Important: Don’t open files via `file://` (double click). Use a local server.

---

## Pages / URLs

- Landing page: `/index.html`

- Find Doctors (public browse + availability): `/find-doctors.html`

- Doctor Profile (public): `/doctor-profile.html?doctorId=...`

- User:
  - Register: `/user/register.html`
  - Login: `/user/login.html`
  - Dashboard: `/user/dashboard.html`

- Admin:
  - Login: `/admin/login.html`
  - Dashboard: `/admin/dashboard.html`

---

## Notes About Security

This project ships with **development Firebase rules** (open read/write) so it runs easily and matches many student demos.

Before any real production use, you should:
- Lock down Firestore rules
- Use Firebase Auth for doctors/admin with proper roles (custom claims) or a secure backend

---

## Data Model (Firestore)

Collections used:
- `doctors`
- `doctorDailyStats` (1 doc per doctor per date)
- `appointments`

When a patient books:
- A transaction creates an `appointments` document
- The transaction increments `doctorDailyStats/{doctorId}__{YYYY-MM-DD}.bookedCount`
- If `bookedCount` is already **20**, the transaction fails and the UI shows **Unavailable**
