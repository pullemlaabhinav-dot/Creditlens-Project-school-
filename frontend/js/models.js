/**
 * CreditLens - Model Comparison (models.js)
 */

let chartInstances = {};

document.addEventListener("DOMContentLoaded", () => {
  if (!requireAuth()) return;
  loadModelData();
});

async function loadModelData() {
  showLoadingState();
  try {
    const [models, features] = await Promise.all([
      api.get("/api/models/compare"),
      api.get("/api/models/feature-importance"),
    ]);
    renderModelsTable(models);
    renderMetricsCharts(models);
    renderFeatureImportance(features);
    highlightBestModel(models);
  } catch (err) {
    toast.error("Error", err.message);
  }
}

function showLoadingState() {
  document.getElementById("model-tbody").innerHTML = Array.from({length: 5}, () =>
    `<tr>${Array.from({length: 10}, () => `<td><div class="skeleton" style="height:14px;width:80%;"></div></td>`).join("")}</tr>`
  ).join("");
}

function renderModelsTable(models) {
  const best = models.reduce((a, b) => a.business_cost < b.business_cost ? a : b);
  const tbody = document.getElementById("model-tbody");
  tbody.innerHTML = models.map(m => `
    <tr class="${m.model_name === best.model_name ? 'model-best-row' : ''}">
      <td>
        <div style="display:flex;align-items:center;gap:8px;">
          ${m.model_name === best.model_name ? '<span class="badge badge-success">Best</span>' : ''}
          <strong>${m.model_name}</strong>
        </div>
      </td>
      <td>${(m.accuracy*100).toFixed(2)}%</td>
      <td>${(m.precision*100).toFixed(2)}%</td>
      <td>${(m.recall*100).toFixed(2)}%</td>
      <td>${(m.f1_score*100).toFixed(2)}%</td>
      <td>${(m.roc_auc*100).toFixed(2)}%</td>
      <td>${(m.pr_auc*100).toFixed(2)}%</td>
      <td style="color:${m.model_name===best.model_name?'var(--success)':'inherit'};font-weight:${m.model_name===best.model_name?700:400};">
        ₹${m.business_cost.toLocaleString()}
      </td>
      <td>${m.training_time}s</td>
    </tr>
  `).join("");
}

function renderMetricsCharts(models) {
  destroyAll();

  // ROC-AUC comparison
  chartInstances.roc = new Chart(document.getElementById("chart-roc"), {
    type: "bar",
    data: {
      labels: models.map(m => m.model_name),
      datasets: [{
        label: "ROC-AUC",
        data: models.map(m => m.roc_auc),
        backgroundColor: models.map((m, i) => ["#3b82f6","#22c55e","#f59e0b","#ef4444","#7c3aed"][i % 5]),
        borderRadius: 6,
      }],
    },
    options: barOpts("ROC-AUC Score", true),
  });

  // F1 Score
  chartInstances.f1 = new Chart(document.getElementById("chart-f1"), {
    type: "bar",
    data: {
      labels: models.map(m => m.model_name),
      datasets: [{
        label: "F1 Score",
        data: models.map(m => m.f1_score),
        backgroundColor: models.map((m, i) => ["#3b82f6","#22c55e","#f59e0b","#ef4444","#7c3aed"][i % 5]),
        borderRadius: 6,
      }],
    },
    options: barOpts("F1 Score", true),
  });

  // Business cost
  chartInstances.cost = new Chart(document.getElementById("chart-cost-model"), {
    type: "bar",
    data: {
      labels: models.map(m => m.model_name),
      datasets: [{
        label: "Business Cost (₹)",
        data: models.map(m => m.business_cost),
        backgroundColor: "#ef4444",
        borderRadius: 6,
      }],
    },
    options: {
      ...barOpts("Business Cost"),
      plugins: { legend: { display: false },
        tooltip: { callbacks: { label: c => ` ₹${c.raw.toLocaleString()}` } } },
      scales: {
        y: { beginAtZero: true, ticks: { callback: v => "₹"+v.toLocaleString() }, grid: { color: "#f1f5f9" } },
        x: { grid: { display: false }, ticks: { font: { size: 10 } } },
      },
    },
  });

  // Radar
  chartInstances.radar = new Chart(document.getElementById("chart-radar"), {
    type: "radar",
    data: {
      labels: ["Accuracy", "Precision", "Recall", "F1", "ROC-AUC"],
      datasets: models.map((m, i) => ({
        label: m.model_name,
        data: [m.accuracy, m.precision, m.recall, m.f1_score, m.roc_auc],
        borderColor: ["#3b82f6","#22c55e","#f59e0b","#ef4444","#7c3aed"][i % 5],
        backgroundColor: ["rgba(59,130,246,0.1)","rgba(34,197,94,0.1)","rgba(245,158,11,0.1)","rgba(239,68,68,0.1)","rgba(124,58,237,0.1)"][i % 5],
        pointRadius: 3,
      })),
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: { legend: { position: "bottom", labels: { font: { size: 11 }, padding: 12 } } },
      scales: { r: { beginAtZero: true, max: 1 } },
    },
  });
}

function barOpts(label, pct = false) {
  return {
    responsive: true,
    maintainAspectRatio: false,
    plugins: {
      legend: { display: false },
      tooltip: { callbacks: { label: (c) => ` ${pct ? (c.raw*100).toFixed(2)+"%" : c.raw}` } },
    },
    scales: {
      y: {
        beginAtZero: true,
        max: pct ? 1 : undefined,
        grid: { color: "#f1f5f9" },
        ticks: { font: { size: 11 }, callback: pct ? (v) => (v*100).toFixed(0)+"%" : undefined },
      },
      x: { grid: { display: false }, ticks: { font: { size: 10 } } },
    },
  };
}

function renderFeatureImportance(features) {
  const container = document.getElementById("feature-importance-bars");
  if (!container || !features.length) return;
  const max = features[0].importance;
  container.innerHTML = features.map(f => `
    <div class="feat-bar-row">
      <div class="feat-bar-label">
        <span>${f.feature}</span>
        <span style="color:var(--accent);font-weight:600;">${(f.importance*100).toFixed(1)}%</span>
      </div>
      <div class="feat-bar-track">
        <div class="feat-bar-fill" style="width:${(f.importance/max*100).toFixed(1)}%;"></div>
      </div>
    </div>
  `).join("");
}

function highlightBestModel(models) {
  const best = models.reduce((a, b) => a.business_cost < b.business_cost ? a : b);
  const el = document.getElementById("best-model-name");
  if (el) el.textContent = best.model_name;
  const costEl = document.getElementById("best-model-cost");
  if (costEl) costEl.textContent = "₹" + best.business_cost.toLocaleString();
}

function destroyAll() {
  Object.values(chartInstances).forEach(c => c.destroy());
  chartInstances = {};
}
