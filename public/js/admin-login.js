import { qs, showToast, setButtonLoading, sha256Hex, setSession } from "./utils.js";

const ADMIN_USER = "admin";
// sha256("admin")
const ADMIN_PASS_HASH = "8c6976e5b5410415bde908bd4dee15dfb167a9c873fc4bb8a81f6f2ab448a918";

const form = qs("#adminLoginForm");
const btn = qs("#loginBtn");

form?.addEventListener("submit", async (e) => {
  e.preventDefault();
  setButtonLoading(btn, true, "Logging in...");

  try {
    const username = qs("#username").value.trim();
    const password = qs("#password").value;

    if (username !== ADMIN_USER) {
      showToast("Invalid admin login ID.", "error");
      return;
    }

    const h = await sha256Hex(password);
    if (h !== ADMIN_PASS_HASH) {
      showToast("Invalid password.", "error");
      return;
    }

    setSession({
      role: "admin",
      username,
      loginAt: Date.now(),
    });

    showToast("Welcome, Admin!", "success");
    window.location.href = "/admin/dashboard.html";
  } catch (err) {
    console.error(err);
    showToast("Login failed. Check console for details.", "error");
  } finally {
    setButtonLoading(btn, false);
  }
});
