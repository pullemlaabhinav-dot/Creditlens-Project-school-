/**
 * CreditLens - Cost-Sensitive Analysis (cost-analysis.js)
 */

let costChart = null;
let recallChart = null;
let precisionChart = null;
let analysisData = null;

document.addEventListener("DOMContentLoaded", () => {
  if (!requireAuth()) return;
  loadDefaultCostMatrix();
  document.getElementById("cost-form").addEventListener("submit", runAnalysis);
});

async function loadDefaultCostMatrix() {
  try {
    const data = await api.get("/api/cost-analysis/default");
    document.getElementById("c-fp").value = data.false_positive_cost;
    document.getElementById("c-fn").value = data.false_negative_cost;
    document.getElementById("c-tp").value = data.true_positive_cost;
    document.getElementById("c-tn").value = data.true_negative_cost;
  } catch {}
}

async function runAnalysis(e) {
  e.preventDefault();
  const btn = document.getElementById("run-analysis-btn");
  btn.disabled = true;
  btn.innerHTML = `<span class="spinner"></span> Analyzing...`;
  document.getElementById("results-section").style.display = "none";

  const payload = {
    false_positive_cost: Number(document.getElementById("c-fp").value),
    false_negative_cost: Number(document.getElementById("c-fn").value),
    true_positive_cost:  Number(document.getElementById("c-tp").value),
    true_negative_cost:  Number(document.getElementById("c-tn").value),
  };

  try {
    const result = await api.post("/api/cost-analysis", payload);
    analysisData = result;
    renderAnalysis(result);
    document.getElementById("results-section").style.display = "block";
    document.getElementById("results-section").scrollIntoView({ behavior: "smooth" });
    toast.success("Analysis Complete", `Optimal threshold: ${result.optimal.threshold}`);
  } catch (err) {
    toast.error("Analysis failed", err.message);
  } finally {
    btn.disabled = false;
    btn.textContent = "Run Analysis";
  }
}

function renderAnalysis(result) {
  const { threshold_analysis, optimal } = result;

  // Optimal summary
  document.getElementById("opt-threshold").textContent = optimal.threshold;
  document.getElementById("opt-cost").textContent = "₹" + optimal.total_cost.toLocaleString();
  document.getElementById("opt-recall").textContent = (optimal.recall * 100).toFixed(1) + "%";
  document.getElementById("opt-precision").textContent = (optimal.precision * 100).toFixed(1) + "%";
  document.getElementById("opt-f1").textContent = (optimal.f1_score * 100).toFixed(1) + "%";
  document.getElementById("opt-accuracy").textContent = (optimal.accuracy * 100).toFixed(1) + "%";

  // Confusion matrix at optimal
  document.getElementById("cm-tp").textContent = optimal.tp;
  document.getElementById("cm-fp").textContent = optimal.fp;
  document.getElementById("cm-fn").textContent = optimal.fn;
  document.getElementById("cm-tn").textContent = optimal.tn;

  // Charts
  renderCostChart(threshold_analysis, optimal.threshold);
  renderRecallChart(threshold_analysis, optimal.threshold);
  renderPrecisionChart(threshold_analysis, optimal.threshold);

  // Table
  renderThresholdTable(threshold_analysis, optimal.threshold);
}

function renderCostChart(data, optThreshold) {
  if (costChart) costChart.destroy();
  const ctx = document.getElementById("chart-cost");
  if (!ctx) return;

  costChart = new Chart(ctx, {
    type: "line",
    data: {
      labels: data.map(d => d.threshold),
      datasets: [{
        label: "Total Business Cost (₹)",
        data: data.map(d => d.total_cost),
        borderColor: "#ef4444",
        backgroundColor: "rgba(239,68,68,0.08)",
        fill: true,
        tension: 0.4,
        pointRadius: data.map(d => d.threshold === optThreshold ? 8 : 3),
        pointBackgroundColor: data.map(d => d.threshold === optThreshold ? "#ef4444" : "#ef4444"),
        pointBorderColor: data.map(d => d.threshold === optThreshold ? "#fff" : "#ef4444"),
        pointBorderWidth: data.map(d => d.threshold === optThreshold ? 3 : 1),
      }],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: { position: "bottom" },
        annotation: {},
        tooltip: {
          callbacks: { label: (c) => ` ₹${c.raw.toLocaleString()}` }
        }
      },
      scales: {
        y: { beginAtZero: false, grid: { color: "#f1f5f9" }, ticks: { callback: v => "₹" + v.toLocaleString() } },
        x: { title: { display: true, text: "Threshold" }, grid: { display: false } },
      },
    },
  });
}

function renderRecallChart(data, optThreshold) {
  if (recallChart) recallChart.destroy();
  const ctx = document.getElementById("chart-recall");
  if (!ctx) return;

  recallChart = new Chart(ctx, {
    type: "line",
    data: {
      labels: data.map(d => d.threshold),
      datasets: [
        {
          label: "Recall",
          data: data.map(d => d.recall),
          borderColor: "#22c55e",
          backgroundColor: "rgba(34,197,94,0.08)",
          fill: true,
          tension: 0.4,
          pointRadius: 3,
        },
        {
          label: "Precision",
          data: data.map(d => d.precision),
          borderColor: "#3b82f6",
          backgroundColor: "rgba(59,130,246,0.08)",
          fill: false,
          tension: 0.4,
          pointRadius: 3,
        },
      ],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: { legend: { position: "bottom" } },
      scales: {
        y: { beginAtZero: true, max: 1, grid: { color: "#f1f5f9" }, ticks: { callback: v => (v*100).toFixed(0)+"%" } },
        x: { title: { display: true, text: "Threshold" }, grid: { display: false } },
      },
    },
  });
}

function renderPrecisionChart(data, optThreshold) {
  if (precisionChart) precisionChart.destroy();
  const ctx = document.getElementById("chart-fnfp");
  if (!ctx) return;

  precisionChart = new Chart(ctx, {
    type: "line",
    data: {
      labels: data.map(d => d.threshold),
      datasets: [
        {
          label: "False Negative Rate",
          data: data.map(d => d.false_negative_rate),
          borderColor: "#ef4444",
          tension: 0.4, pointRadius: 3, fill: false,
        },
        {
          label: "False Positive Rate",
          data: data.map(d => d.false_positive_rate),
          borderColor: "#f59e0b",
          tension: 0.4, pointRadius: 3, fill: false,
        },
      ],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: { legend: { position: "bottom" } },
      scales: {
        y: { beginAtZero: true, max: 1, grid: { color: "#f1f5f9" }, ticks: { callback: v => (v*100).toFixed(0)+"%" } },
        x: { title: { display: true, text: "Threshold" }, grid: { display: false } },
      },
    },
  });
}

function renderThresholdTable(data, optThreshold) {
  const tbody = document.getElementById("threshold-tbody");
  if (!tbody) return;
  tbody.innerHTML = data.map(d => `
    <tr class="${d.threshold === optThreshold ? 'optimal-row' : ''}">
      <td>${d.threshold}${d.threshold === optThreshold ? " ⭐" : ""}</td>
      <td>${(d.accuracy*100).toFixed(1)}%</td>
      <td>${(d.precision*100).toFixed(1)}%</td>
      <td>${(d.recall*100).toFixed(1)}%</td>
      <td>${(d.f1_score*100).toFixed(1)}%</td>
      <td>${(d.specificity*100).toFixed(1)}%</td>
      <td>${d.tp} / ${d.fp} / ${d.fn} / ${d.tn}</td>
      <td style="font-weight:${d.threshold===optThreshold?700:400};color:${d.threshold===optThreshold?'var(--danger)':'inherit'};">
        ₹${d.total_cost.toLocaleString()}
      </td>
      <td>₹${Number(d.avg_cost).toFixed(2)}</td>
    </tr>
  `).join("");
}
