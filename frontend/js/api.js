/**
 * CreditLens - API Service (api.js)
 * Central fetch wrapper with auth, error handling, and toast integration.
 */

const API_BASE = window.location.port === "5500" ? "http://localhost:8000" : window.location.origin;

// ---- Token management ----
const Auth = {
  getToken: () => localStorage.getItem("cl_token"),
  setToken: (t) => localStorage.setItem("cl_token", t),
  removeToken: () => localStorage.removeItem("cl_token"),
  getUser: () => {
    try { return JSON.parse(localStorage.getItem("cl_user") || "null"); } catch { return null; }
  },
  setUser: (u) => localStorage.setItem("cl_user", JSON.stringify(u)),
  removeUser: () => localStorage.removeItem("cl_user"),
  isLoggedIn: () => !!localStorage.getItem("cl_token"),
};

// ---- Core fetch wrapper ----
async function apiRequest(endpoint, options = {}) {
  const token = Auth.getToken();
  const headers = {
    "Content-Type": "application/json",
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...(options.headers || {}),
  };

  // Don't set Content-Type for FormData
  if (options.body instanceof FormData) {
    delete headers["Content-Type"];
  }

  let response;
  try {
    response = await fetch(`${API_BASE}${endpoint}`, {
      ...options,
      headers,
    });
  } catch (networkErr) {
    throw new Error("Cannot connect to server. Is the backend running on port 8000?");
  }

  if (response.status === 401) {
    Auth.removeToken();
    Auth.removeUser();
    throw new Error("Unauthorized request.");
  }

  if (!response.ok) {
    let detail = `Request failed (${response.status})`;
    try {
      const err = await response.json();
      detail = err.detail || err.message || detail;
    } catch {}
    throw new Error(detail);
  }

  // Handle empty responses
  const text = await response.text();
  return text ? JSON.parse(text) : {};
}

// Convenience methods
const api = {
  get:    (url, opts = {}) => apiRequest(url, { method: "GET", ...opts }),
  post:   (url, body, opts = {}) => apiRequest(url, { method: "POST", body: JSON.stringify(body), ...opts }),
  put:    (url, body, opts = {}) => apiRequest(url, { method: "PUT",  body: JSON.stringify(body), ...opts }),
  delete: (url, opts = {}) => apiRequest(url, { method: "DELETE", ...opts }),
  upload: (url, formData, opts = {}) => apiRequest(url, { method: "POST", body: formData, ...opts }),
};

// ---- Toast notifications ----
function showToast(type, title, message, duration = 4000) {
  const container = document.getElementById("toast-container") || (() => {
    const el = document.createElement("div");
    el.id = "toast-container";
    document.body.appendChild(el);
    return el;
  })();

  const icons = { success: "✅", error: "❌", warning: "⚠️", info: "ℹ️" };
  const toast = document.createElement("div");
  toast.className = `toast ${type}`;
  toast.innerHTML = `
    <span class="toast-icon">${icons[type] || "ℹ️"}</span>
    <div class="toast-content">
      <div class="toast-title">${title}</div>
      ${message ? `<div class="toast-msg">${message}</div>` : ""}
    </div>
    <button class="toast-close" onclick="this.parentElement.remove()">×</button>
  `;
  container.appendChild(toast);

  setTimeout(() => {
    toast.classList.add("removing");
    setTimeout(() => toast.remove(), 300);
  }, duration);
}

const toast = {
  success: (title, msg) => showToast("success", title, msg),
  error:   (title, msg) => showToast("error", title, msg),
  warning: (title, msg) => showToast("warning", title, msg),
  info:    (title, msg) => showToast("info", title, msg),
};

// ---- Loading skeleton helper ----
function skeletonHTML(lines = 3, card = true) {
  const rows = Array.from({ length: lines }, (_, i) => `
    <div class="skeleton" style="height:${i === 0 ? 20 : 14}px; width:${i === 0 ? 60 : 85}%; margin-bottom:8px;"></div>
  `).join("");
  return card ? `<div class="card">${rows}</div>` : rows;
}

// ---- Modal helpers ----
function openModal(id) {
  const el = document.getElementById(id);
  if (el) { el.style.display = "flex"; document.body.style.overflow = "hidden"; }
}
function closeModal(id) {
  const el = document.getElementById(id);
  if (el) { el.style.display = "none"; document.body.style.overflow = ""; }
}

// Close modal on overlay click
document.addEventListener("click", (e) => {
  if (e.target.classList.contains("modal-overlay")) {
    e.target.style.display = "none";
    document.body.style.overflow = "";
  }
});

// ---- Confirm dialog ----
function confirmAction(message) {
  return new Promise((resolve) => {
    const overlay = document.createElement("div");
    overlay.className = "modal-overlay";
    overlay.style.display = "flex";
    overlay.innerHTML = `
      <div class="modal" style="max-width:400px;">
        <div class="modal-header">
          <div class="modal-title">Confirm Action</div>
        </div>
        <div class="modal-body">
          <p style="color:var(--text-secondary);">${message}</p>
        </div>
        <div class="modal-footer">
          <button class="btn btn-outline" id="conf-cancel">Cancel</button>
          <button class="btn btn-danger"  id="conf-ok">Confirm</button>
        </div>
      </div>
    `;
    document.body.appendChild(overlay);
    document.getElementById("conf-ok").onclick    = () => { overlay.remove(); resolve(true); };
    document.getElementById("conf-cancel").onclick = () => { overlay.remove(); resolve(false); };
  });
}

// ---- Pagination helper ----
function renderPagination(containerId, currentPage, totalPages, onPageChange) {
  const container = document.getElementById(containerId);
  if (!container) return;
  if (totalPages <= 1) { container.innerHTML = ""; return; }

  let html = `<button class="pagination-btn" ${currentPage <= 1 ? "disabled" : ""} onclick="(${onPageChange})(${currentPage - 1})">‹</button>`;
  for (let p = 1; p <= totalPages; p++) {
    if (totalPages > 7 && Math.abs(p - currentPage) > 2 && p !== 1 && p !== totalPages) {
      if (p === currentPage - 3 || p === currentPage + 3) html += `<span style="padding:0 4px;color:var(--text-muted)">…</span>`;
      continue;
    }
    html += `<button class="pagination-btn ${p === currentPage ? "active" : ""}" onclick="(${onPageChange})(${p})">${p}</button>`;
  }
  html += `<button class="pagination-btn" ${currentPage >= totalPages ? "disabled" : ""} onclick="(${onPageChange})(${currentPage + 1})">›</button>`;
  container.innerHTML = html;
}

// ---- CSV Export helper ----
function exportCSV(data, filename = "export.csv") {
  if (!data.length) { toast.warning("No data", "Nothing to export."); return; }
  const headers = Object.keys(data[0]);
  const rows = data.map(row => headers.map(h => JSON.stringify(row[h] ?? "")).join(","));
  const csv = [headers.join(","), ...rows].join("\n");
  const blob = new Blob([csv], { type: "text/csv" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url; a.download = filename; a.click();
  URL.revokeObjectURL(url);
  toast.success("Exported", `Saved as ${filename}`);
}

// ---- Risk badge helper ----
function riskBadge(level) {
  const map = { LOW: "badge-success", MEDIUM: "badge-warning", HIGH: "badge-danger" };
  return `<span class="badge ${map[level] || "badge-neutral"}">${level || "N/A"}</span>`;
}

// ---- Format helpers ----
function fmtDate(str) {
  if (!str) return "—";
  return new Date(str).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });
}
function fmtDateTime(str) {
  if (!str) return "—";
  return new Date(str).toLocaleString("en-IN", { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
}
function fmtCurrency(val) {
  if (val == null) return "—";
  return new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 }).format(val);
}
function fmtPct(val) {
  if (val == null) return "—";
  return (val * 100).toFixed(1) + "%";
}
function fmtNum(val, decimals = 2) {
  if (val == null) return "—";
  return Number(val).toFixed(decimals);
}

// ---- Sidebar active link ----
function setActiveNav() {
  const path = window.location.pathname.split("/").pop();
  document.querySelectorAll(".nav-link").forEach(link => {
    link.classList.toggle("active", link.getAttribute("href") === path);
  });
}

// ---- Mobile sidebar toggle ----
function initSidebarToggle() {
  const toggle = document.getElementById("sidebar-toggle");
  const sidebar = document.getElementById("sidebar");
  const overlay = document.getElementById("sidebar-overlay");
  if (!toggle || !sidebar) return;

  toggle.addEventListener("click", () => {
    sidebar.classList.toggle("open");
    overlay.classList.toggle("show");
  });
  overlay?.addEventListener("click", () => {
    sidebar.classList.remove("open");
    overlay.classList.remove("show");
  });
}

// ---- User menu dropdown ----
function initUserMenu() {
  const menu = document.getElementById("user-menu");
  const dropdown = document.getElementById("user-dropdown");
  if (!menu || !dropdown) return;

  menu.addEventListener("click", (e) => {
    e.stopPropagation();
    dropdown.style.display = dropdown.style.display === "block" ? "none" : "block";
  });
  document.addEventListener("click", () => { if (dropdown) dropdown.style.display = "none"; });
}

// ---- Populate user info in sidebar/topbar ----
function populateUserUI() {
  const user = Auth.getUser() || { name: "Credit Analyst", email: "analyst@creditlens.local" };
  document.querySelectorAll(".user-name-display").forEach(el => el.textContent = user.name);
  document.querySelectorAll(".user-email-display").forEach(el => el.textContent = user.email);
  document.querySelectorAll(".user-initials").forEach(el => el.textContent = (user.name || "C")[0].toUpperCase());
}

// ---- Logout ----
async function logout() {
  try { await api.post("/api/auth/logout"); } catch {}
  Auth.removeToken();
  Auth.removeUser();
  window.location.href = "index.html";
}

// ---- Auth guard disabled (open dashboard access) ----
function requireAuth() {
  return true;
}

// ---- On page load ----
document.addEventListener("DOMContentLoaded", () => {
  setActiveNav();
  initSidebarToggle();
  initUserMenu();
  populateUserUI();

  // Logout buttons
  document.querySelectorAll(".logout-btn").forEach(btn => {
    btn.addEventListener("click", () => logout());
  });
});
