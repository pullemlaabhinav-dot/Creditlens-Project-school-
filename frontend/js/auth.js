/**
 * CreditLens - Authentication (auth.js)
 * Handles login and registration forms.
 */

document.addEventListener("DOMContentLoaded", () => {
  // If already logged in, go to dashboard
  if (Auth.isLoggedIn()) {
    window.location.href = "dashboard.html";
    return;
  }

  const loginForm    = document.getElementById("login-form");
  const registerForm = document.getElementById("register-form");

  // ---- Login ----
  if (loginForm) {
    loginForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      clearErrors("login-form");

      const email    = document.getElementById("login-email").value.trim();
      const password = document.getElementById("login-password").value;
      let valid = true;

      if (!email) { showError("login-email-error", "Email is required"); valid = false; }
      else if (!/\S+@\S+\.\S+/.test(email)) { showError("login-email-error", "Enter a valid email"); valid = false; }
      if (!password) { showError("login-password-error", "Password is required"); valid = false; }
      if (!valid) return;

      const btn = loginForm.querySelector("button[type=submit]");
      setLoading(btn, true, "Signing in...");

      try {
        const data = await api.post("/api/auth/login", { email, password });
        Auth.setToken(data.access_token);
        Auth.setUser(data.user);
        toast.success("Welcome back!", `Hello, ${data.user.name}!`);
        setTimeout(() => window.location.href = "dashboard.html", 500);
      } catch (err) {
        toast.error("Login failed", err.message);
        setLoading(btn, false, "Sign In");
      }
    });
  }

  // ---- Register ----
  if (registerForm) {
    registerForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      clearErrors("register-form");

      const name     = document.getElementById("reg-name").value.trim();
      const email    = document.getElementById("reg-email").value.trim();
      const password = document.getElementById("reg-password").value;
      const confirm  = document.getElementById("reg-confirm").value;
      let valid = true;

      if (!name)  { showError("reg-name-error", "Name is required"); valid = false; }
      if (!email) { showError("reg-email-error", "Email is required"); valid = false; }
      else if (!/\S+@\S+\.\S+/.test(email)) { showError("reg-email-error", "Enter a valid email"); valid = false; }
      if (password.length < 6) { showError("reg-password-error", "Password must be at least 6 characters"); valid = false; }
      if (password !== confirm) { showError("reg-confirm-error", "Passwords do not match"); valid = false; }
      if (!valid) return;

      const btn = registerForm.querySelector("button[type=submit]");
      setLoading(btn, true, "Creating account...");

      try {
        const data = await api.post("/api/auth/register", { name, email, password });
        Auth.setToken(data.access_token);
        Auth.setUser(data.user);
        toast.success("Account created!", `Welcome, ${data.user.name}!`);
        setTimeout(() => window.location.href = "dashboard.html", 600);
      } catch (err) {
        toast.error("Registration failed", err.message);
        setLoading(btn, false, "Create Account");
      }
    });
  }
});

function showError(id, msg) {
  const el = document.getElementById(id);
  if (el) { el.textContent = msg; el.style.display = "block"; }
}

function clearErrors(formId) {
  const form = document.getElementById(formId);
  if (!form) return;
  form.querySelectorAll(".form-error").forEach(el => { el.textContent = ""; el.style.display = "none"; });
  form.querySelectorAll(".form-control").forEach(el => el.classList.remove("error"));
}

function setLoading(btn, loading, label) {
  if (!btn) return;
  btn.disabled = loading;
  btn.innerHTML = loading
    ? `<span class="spinner"></span> ${label}`
    : label;
}
