/**
 * CreditLens - Prediction History (history.js)
 */

let currentPage = 1;
let totalPages = 1;
let currentRisk = "";
let currentDefault = "";
let allHistory = [];

document.addEventListener("DOMContentLoaded", () => {
  if (!requireAuth()) return;
  loadHistory();
  document.getElementById("risk-filter")?.addEventListener("change", () => {
    currentRisk = document.getElementById("risk-filter").value;
    currentPage = 1;
    loadHistory();
  });
  document.getElementById("default-filter")?.addEventListener("change", () => {
    currentDefault = document.getElementById("default-filter").value;
    currentPage = 1;
    loadHistory();
  });
  document.getElementById("history-search")?.addEventListener("input", () => {
    const q = document.getElementById("history-search").value.trim().toLowerCase();
    const filtered = !q ? allHistory : allHistory.filter(p =>
      String(p.id).includes(q) ||
      String(p.customer_id || "").includes(q) ||
      (p.model_name || "").toLowerCase().includes(q)
    );
    renderTable(filtered, filtered.length);
  });
});

async function loadHistory() {
  showSkeleton();
  try {
    const params = new URLSearchParams({
      page: currentPage, size: 20,
      ...(currentRisk    ? { risk_level: currentRisk } : {}),
      ...(currentDefault !== "" ? { predicted_default: currentDefault } : {}),
    });
    const data = await api.get(`/api/predictions?${params}`);
    allHistory = data.data;
    totalPages = data.pages;
    renderTable(data.data, data.total);
    renderPagination("pagination", currentPage, totalPages, `(p) => { currentPage = p; loadHistory(); }`);
  } catch (err) {
    toast.error("Error", err.message);
    document.getElementById("history-tbody").innerHTML = `<tr><td colspan="10" class="text-center" style="padding:40px;color:var(--text-muted);">${err.message}</td></tr>`;
  }
}

function renderTable(predictions, total) {
  document.getElementById("history-count").textContent = total;
  const tbody = document.getElementById("history-tbody");

  if (!predictions.length) {
    tbody.innerHTML = `
      <tr><td colspan="10">
        <div class="empty-state">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><path d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2"/></svg>
          <h3>No predictions yet</h3>
          <p>Run a prediction on the Prediction page to see history here.</p>
        </div>
      </td></tr>`;
    return;
  }

  tbody.innerHTML = predictions.map(p => `
    <tr>
      <td><span style="font-family:monospace;font-size:0.8rem;">#${p.id}</span></td>
      <td>${p.customer_id ? `<a href="customers.html" style="color:var(--accent);">#${p.customer_id}</a>` : "—"}</td>
      <td>${fmtDateTime(p.created_at)}</td>
      <td>
        <div style="display:flex;align-items:center;gap:6px;">
          <div style="width:60px;height:6px;border-radius:3px;background:var(--border-light);overflow:hidden;">
            <div style="width:${(p.probability*100).toFixed(0)}%;height:100%;background:${p.probability>0.5?'var(--danger)':p.probability>0.3?'var(--warning)':'var(--success)'};border-radius:3px;"></div>
          </div>
          ${(p.probability*100).toFixed(1)}%
        </div>
      </td>
      <td>${riskBadge(p.risk_level)}</td>
      <td>${p.predicted_default ? '<span class="badge badge-danger">Default</span>' : '<span class="badge badge-success">No Default</span>'}</td>
      <td><span style="font-size:0.8125rem;color:var(--text-secondary);">${p.model_name}</span></td>
      <td><code style="font-size:0.8rem;background:var(--bg);padding:2px 6px;border-radius:4px;">${p.threshold}</code></td>
      <td><span style="font-weight:600;">${p.risk_score}/100</span></td>
      <td>
        <button class="btn btn-outline btn-sm" onclick="viewPrediction(${p.id})" title="View Details">👁️</button>
      </td>
    </tr>
  `).join("");
}

async function viewPrediction(id) {
  try {
    const p = await api.get(`/api/predictions/${id}`);
    document.getElementById("view-pred-title").textContent = `Prediction #${p.id}`;
    const factors = (p.top_factors || []).map(f =>
      `<li style="margin-bottom:4px;"><strong>${f.feature}</strong>: ${f.explanation || ""} (importance: ${Number(f.importance || 0).toFixed(1)}%)</li>`
    ).join("");
    document.getElementById("view-pred-body").innerHTML = `
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px;font-size:0.875rem;margin-bottom:14px;">
        <div><strong>Prediction ID:</strong> #${p.id}</div>
        <div><strong>Customer ID:</strong> ${p.customer_id ? "#" + p.customer_id : "Ad-hoc"}</div>
        <div><strong>Date:</strong> ${fmtDateTime(p.created_at)}</div>
        <div><strong>Model Used:</strong> ${p.model_name}</div>
        <div><strong>Default Probability:</strong> ${(p.probability * 100).toFixed(2)}%</div>
        <div><strong>Threshold:</strong> ${p.threshold}</div>
        <div><strong>Risk Score:</strong> ${p.risk_score}/100</div>
        <div><strong>Risk Level:</strong> ${riskBadge(p.risk_level)}</div>
        <div style="grid-column:span 2;"><strong>Predicted Outcome:</strong> ${p.predicted_default ? '<span class="badge badge-danger">Default</span>' : '<span class="badge badge-success">No Default</span>'}</div>
      </div>
      ${factors ? `<div><strong>Top Risk Factors:</strong><ul style="margin-top:6px;padding-left:18px;font-size:0.8125rem;color:var(--text-secondary);">${factors}</ul></div>` : ""}
    `;
    openModal("view-prediction-modal");
  } catch (err) {
    toast.error("Error", err.message);
  }
}

function showSkeleton() {
  const tbody = document.getElementById("history-tbody");
  if (!tbody) return;
  tbody.innerHTML = Array.from({length: 8}, () =>
    `<tr>${Array.from({length: 10}, () => `<td><div class="skeleton" style="height:14px;width:85%;"></div></td>`).join("")}</tr>`
  ).join("");
}

function exportHistory() {
  exportCSV(allHistory, "creditlens_history.csv");
}
