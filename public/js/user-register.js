import { auth, db } from "./firebase-init.js";
//Give me access to login system + database
import { qs, showToast, setButtonLoading } from "./utils.js";
//utils functions

import {
  createUserWithEmailAndPassword,
} from "https://www.gstatic.com/firebasejs/10.12.5/firebase-auth.js";

import {
  doc,
  setDoc,
  serverTimestamp,
} from "https://www.gstatic.com/firebasejs/10.12.5/firebase-firestore.js";

const form = qs("#registerForm");
const btn = qs("#registerBtn");

form?.addEventListener("submit", async (e) => {
  e.preventDefault();
  setButtonLoading(btn, true, "Creating...");

  try {
    const email = qs("#email").value.trim();
    const password = qs("#password").value;
    const confirm = qs("#confirmPassword").value;

    if (password.length < 6) {
      showToast("Password should be at least 6 characters (Firebase requirement).", "error");
      return;
    }
    if (password !== confirm) {
      showToast("Passwords do not match.", "error");
      return;
    }

    const cred = await createUserWithEmailAndPassword(auth, email, password);

    // Create a basic profile doc (optional but useful)
    await setDoc(doc(db, "users", cred.user.uid), {
      email,
      role: "user",
      createdAt: serverTimestamp(),
    });

    showToast("Account created! Redirecting...", "success");
    window.location.href = "/user/dashboard.html";
  } catch (err) {
    console.error(err);
    showToast(err?.message || "Registration failed.", "error");
  } finally {
    setButtonLoading(btn, false);
  }
});
