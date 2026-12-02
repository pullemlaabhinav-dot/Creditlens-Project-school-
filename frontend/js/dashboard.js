/**
 * CreditLens - Dashboard (dashboard.js)
 */

let chartInstances = {};

document.addEventListener("DOMContentLoaded", async () => {
  if (!requireAuth()) return;
  await Promise.all([loadStats(), loadCharts(), loadRiskDistribution(), loadModelComparison(), loadCostThresholdChart()]);
});

async function loadStats() {
  showKPISkeletons();
  try {
    const data = await api.get("/api/dashboard/stats");
    document.getElementById("kpi-customers").textContent   = data.total_customers.toLocaleString();
    document.getElementById("kpi-predictions").textContent = data.total_predictions.toLocaleString();
    document.getElementById("kpi-highrisk").textContent    = data.high_risk_customers.toLocaleString();
    document.getElementById("kpi-defaultrate").textContent = data.default_rate + "%";
    document.getElementById("kpi-loss").textContent        = "₹" + data.total_estimated_loss.toLocaleString();
  } catch (err) {
    toast.error("Dashboard Error", err.message);
  }
}

function showKPISkeletons() {
  ["kpi-customers","kpi-predictions","kpi-highrisk","kpi-defaultrate","kpi-loss"].forEach(id => {
    const el = document.getElementById(id);
    if (el) { el.innerHTML = `<div class="skeleton" style="height:28px;width:60px;"></div>`; }
  });
}

async function loadCharts() {
  try {
    const data = await api.get("/api/dashboard/charts");
    renderDefaultDistribution(data.default_distribution);
    renderMonthlyTrend(data.monthly_trend);
  } catch (err) {
    console.error("Chart error:", err);
  }
}

async function loadRiskDistribution() {
  try {
    const data = await api.get("/api/dashboard/risk-distribution");
    renderRiskDistribution(data);
  } catch (err) {
    console.error("Risk dist error:", err);
  }
}

async function loadModelComparison() {
  try {
    const models = await api.get("/api/models/compare");
    renderModelComparisonBar(models);
  } catch (err) {
    console.error("Model comparison error:", err);
  }
}

// ---- Chart renderers ----

function renderDefaultDistribution(data) {
  destroyChart("chart-default-dist");
  const ctx = document.getElementById("chart-default-dist");
  if (!ctx) return;
  chartInstances["chart-default-dist"] = new Chart(ctx, {
    type: "doughnut",
    data: {
      labels: data.labels,
      datasets: [{ data: data.data, backgroundColor: ["#ef4444", "#22c55e"], borderWidth: 0, hoverOffset: 8 }],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: { position: "bottom", labels: { font: { size: 12 }, padding: 16 } },
        tooltip: {
          callbacks: {
            label: (ctx) => ` ${ctx.label}: ${ctx.raw} (${((ctx.raw / ctx.dataset.data.reduce((a,b)=>a+b,0))*100).toFixed(1)}%)`,
          }
        }
      },
      cutout: "68%",
    },
  });
}

function renderRiskDistribution(data) {
  destroyChart("chart-risk-dist");
  const ctx = document.getElementById("chart-risk-dist");
  if (!ctx) return;
  chartInstances["chart-risk-dist"] = new Chart(ctx, {
    type: "bar",
    data: {
      labels: data.labels,
      datasets: [{
        label: "Customers",
        data: data.data,
        backgroundColor: data.colors,
        borderRadius: 6,
      }],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: { legend: { display: false } },
      scales: {
        y: { beginAtZero: true, grid: { color: "#f1f5f9" }, ticks: { font: { size: 11 } } },
        x: { grid: { display: false }, ticks: { font: { size: 11 } } },
      },
    },
  });
}

function renderMonthlyTrend(monthly) {
  destroyChart("chart-monthly");
  const ctx = document.getElementById("chart-monthly");
  if (!ctx) return;
  chartInstances["chart-monthly"] = new Chart(ctx, {
    type: "line",
    data: {
      labels: monthly.map(m => m.month),
      datasets: [{
        label: "Predictions",
        data: monthly.map(m => m.count),
        borderColor: "#3b82f6",
        backgroundColor: "rgba(59,130,246,0.08)",
        fill: true,
        tension: 0.4,
        pointRadius: 4,
        pointBackgroundColor: "#3b82f6",
      }],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: { legend: { display: false } },
      scales: {
        y: { beginAtZero: true, grid: { color: "#f1f5f9" }, ticks: { font: { size: 11 } } },
        x: { grid: { display: false }, ticks: { font: { size: 11 } } },
      },
    },
  });
}

function renderModelComparisonBar(models) {
  destroyChart("chart-model-compare");
  const ctx = document.getElementById("chart-model-compare");
  if (!ctx) return;
  chartInstances["chart-model-compare"] = new Chart(ctx, {
    type: "bar",
    data: {
      labels: models.map(m => m.model_name),
      datasets: [
        { label: "ROC-AUC",  data: models.map(m => m.roc_auc),  backgroundColor: "#3b82f6", borderRadius: 4 },
        { label: "F1 Score", data: models.map(m => m.f1_score), backgroundColor: "#22c55e", borderRadius: 4 },
      ],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: { legend: { position: "bottom", labels: { font: { size: 11 }, padding: 16 } } },
      scales: {
        y: { beginAtZero: true, max: 1, grid: { color: "#f1f5f9" }, ticks: { font: { size: 11 } } },
        x: { grid: { display: false }, ticks: { font: { size: 10 } } },
      },
    },
  });
}

function destroyChart(id) {
  if (chartInstances[id]) {
    chartInstances[id].destroy();
    delete chartInstances[id];
  }
}

async function loadCostThresholdChart() {
  try {
    const res = await api.post("/api/cost-analysis", {
      false_positive_cost: 100,
      false_negative_cost: 500,
      true_positive_cost: 0,
      true_negative_cost: 0,
    });
    const rows = res.threshold_analysis || [];
    const optThresh = res.optimal?.threshold;
    destroyChart("chart-cost-threshold");
    const ctx = document.getElementById("chart-cost-threshold")?.getContext("2d");
    if (!ctx || !rows.length) return;
    chartInstances["chart-cost-threshold"] = new Chart(ctx, {
      type: "line",
      data: {
        labels: rows.map(r => r.threshold.toFixed(2)),
        datasets: [{
          label: "Total Business Cost (₹)",
          data: rows.map(r => r.total_cost),
          borderColor: "#0f2544",
          backgroundColor: "rgba(59,130,246,0.1)",
          fill: true,
          tension: 0.3,
          pointBackgroundColor: rows.map(r => r.threshold === optThresh ? "#22c55e" : "#3b82f6"),
          pointRadius: rows.map(r => r.threshold === optThresh ? 6 : 3),
        }],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: { legend: { position: "bottom", labels: { font: { size: 11 }, padding: 14 } } },
        scales: {
          y: { beginAtZero: true, grid: { color: "#f1f5f9" }, ticks: { font: { size: 11 } } },
          x: { grid: { display: false }, ticks: { font: { size: 10 } } },
        },
      },
    });
  } catch (err) {
    console.warn("Cost threshold chart skipped:", err.message);
  }
}
