import { auth } from "./firebase-init.js";
import { qs, showToast, setButtonLoading } from "./utils.js";

import {
  signInWithEmailAndPassword,
} from "https://www.gstatic.com/firebasejs/10.12.5/firebase-auth.js";

const form = qs("#loginForm");
const btn = qs("#loginBtn");

function getNextUrl() {
  const params = new URLSearchParams(window.location.search);
  const next = params.get("next");
  if (next && next.startsWith("/")) return next;
  return "/user/dashboard.html";
}

form?.addEventListener("submit", async (e) => {
  e.preventDefault();
  setButtonLoading(btn, true, "Signing in...");

  try {
    const email = qs("#email").value.trim();
    const password = qs("#password").value;

    await signInWithEmailAndPassword(auth, email, password);

    showToast("Logged in!", "success");
    window.location.href = getNextUrl();
  } catch (err) {
    console.error(err);
    showToast(err?.message || "Login failed.", "error");
  } finally {
    setButtonLoading(btn, false);
  }
});
