/**
 * CreditLens - Prediction (prediction.js)
 */

let gaugeChart = null;

document.addEventListener("DOMContentLoaded", () => {
  if (!requireAuth()) return;

  // Pre-fill customer_id from query string
  const params = new URLSearchParams(window.location.search);
  const cid = params.get("customer_id");
  if (cid) {
    document.getElementById("f-customer-id").value = cid;
    prefillCustomer(cid);
  }

  document.getElementById("predict-form").addEventListener("submit", handlePredict);
  document.getElementById("reset-btn")?.addEventListener("click", resetForm);
  document.getElementById("threshold-range")?.addEventListener("input", (e) => {
    document.getElementById("threshold-display").textContent = Number(e.target.value).toFixed(2);
  });
});

async function prefillCustomer(id) {
  try {
    const c = await api.get(`/api/customers/${id}`);
    document.getElementById("f-limit").value     = c.limit_balance;
    document.getElementById("f-sex").value       = c.sex;
    document.getElementById("f-education").value = c.education;
    document.getElementById("f-marriage").value  = c.marriage;
    document.getElementById("f-age").value       = c.age;
    document.getElementById("f-repayment").value = c.avg_repayment_status;
    document.getElementById("f-payment").value   = c.avg_payment_amount;
    document.getElementById("f-bill").value      = c.avg_bill_amount;
    toast.info("Pre-filled", `Customer ${c.customer_number} data loaded.`);
  } catch {}
}

async function handlePredict(e) {
  e.preventDefault();
  const btn = document.getElementById("predict-btn");
  btn.disabled = true;
  btn.innerHTML = `<span class="spinner"></span> Analyzing...`;
  document.getElementById("result-section").style.display = "none";

  const thresholdVal = document.getElementById("threshold-range")?.value;
  const payload = {
    limit_balance:        Number(document.getElementById("f-limit").value),
    sex:                  Number(document.getElementById("f-sex").value),
    education:            Number(document.getElementById("f-education").value),
    marriage:             Number(document.getElementById("f-marriage").value),
    age:                  Number(document.getElementById("f-age").value),
    avg_repayment_status: Number(document.getElementById("f-repayment").value),
    avg_payment_amount:   Number(document.getElementById("f-payment").value),
    avg_bill_amount:      Number(document.getElementById("f-bill").value),
  };

  const cidEl = document.getElementById("f-customer-id");
  if (cidEl?.value) payload.customer_id = Number(cidEl.value);
  if (thresholdVal) payload.threshold = Number(thresholdVal);

  try {
    const result = await api.post("/api/predict", payload);
    renderResult(result);
    document.getElementById("result-section").style.display = "block";
    document.getElementById("result-section").scrollIntoView({ behavior: "smooth" });
    toast.success("Prediction Complete", `Risk level: ${result.risk_level}`);
  } catch (err) {
    toast.error("Prediction failed", err.message);
  } finally {
    btn.disabled = false;
    btn.innerHTML = `🔮 Run Prediction`;
  }
}

function renderResult(r) {
  const level = r.risk_level.toLowerCase();
  const levelMap = { low: "low", medium: "medium", high: "high" };
  const cls = levelMap[level] || "medium";

  // Main result card
  const card = document.getElementById("risk-result-card");
  card.className = `risk-result-card ${cls}`;
  document.getElementById("r-risk-label").className = `risk-label ${cls}`;
  document.getElementById("r-risk-label").textContent = r.risk_level + " RISK";
  document.getElementById("r-probability").className = `risk-prob ${cls}`;
  document.getElementById("r-probability").textContent = (r.probability * 100).toFixed(1) + "%";
  document.getElementById("r-no-default-prob").textContent = (r.probability_no_default * 100).toFixed(1) + "%";
  document.getElementById("r-verdict").textContent = r.predicted_default ? "⚠️ Predicted: DEFAULT" : "✅ Predicted: NON-DEFAULT";
  document.getElementById("r-verdict").style.color = r.predicted_default ? "var(--danger)" : "var(--success)";

  // Metrics
  document.getElementById("r-score").textContent     = r.risk_score + " / 100";
  document.getElementById("r-threshold").textContent = (r.threshold * 100).toFixed(0) + "%";
  document.getElementById("r-action").textContent    = r.recommended_action;
  document.getElementById("r-model").textContent     = r.model_name;

  // Risk gauge
  renderGauge(r.risk_score);

  // Risk factors
  renderFactors(r.risk_factors);

  // Alert bar
  const alertEl = document.getElementById("r-alert");
  if (r.predicted_default) {
    alertEl.className = "alert alert-danger mt-4";
    alertEl.textContent = "⚠️ High default risk detected. Recommend credit review or decline.";
  } else {
    alertEl.className = "alert alert-success mt-4";
    alertEl.textContent = "✅ Low default risk. Customer appears creditworthy at this threshold.";
  }
}

function renderGauge(score) {
  const ctx = document.getElementById("gauge-chart");
  if (!ctx) return;
  if (gaugeChart) gaugeChart.destroy();

  const color = score < 35 ? "#22c55e" : score < 65 ? "#f59e0b" : "#ef4444";

  gaugeChart = new Chart(ctx, {
    type: "doughnut",
    data: {
      datasets: [{
        data: [score, 100 - score],
        backgroundColor: [color, "#f1f5f9"],
        borderWidth: 0,
        circumference: 180,
        rotation: 270,
      }],
    },
    options: {
      responsive: true,
      maintainAspectRatio: true,
      cutout: "75%",
      plugins: {
        legend: { display: false },
        tooltip: { enabled: false },
      },
    },
    plugins: [{
      id: "gaugeText",
      afterDraw(chart) {
        const { ctx, chartArea: { width, height, top } } = chart;
        ctx.save();
        ctx.font = "bold 28px Inter, sans-serif";
        ctx.fillStyle = color;
        ctx.textAlign = "center";
        ctx.fillText(score, width / 2, top + height * 0.68);
        ctx.font = "12px Inter, sans-serif";
        ctx.fillStyle = "#64748b";
        ctx.fillText("Risk Score", width / 2, top + height * 0.82);
        ctx.restore();
      }
    }],
  });
}

function renderFactors(factors) {
  const container = document.getElementById("r-factors");
  if (!container || !factors) return;
  container.innerHTML = factors.map(f => `
    <div style="border:1px solid var(--border);border-radius:var(--radius);padding:12px;margin-bottom:10px;border-left:4px solid ${f.direction === 'risk' ? 'var(--danger)' : 'var(--success)'};">
      <div style="display:flex;justify-content:space-between;margin-bottom:4px;">
        <span style="font-weight:600;font-size:0.875rem;">${f.feature}</span>
        <span class="badge ${f.direction === 'risk' ? 'badge-danger' : 'badge-success'}">${f.importance}% importance</span>
      </div>
      <p style="font-size:0.8125rem;color:var(--text-secondary);">${f.explanation}</p>
    </div>
  `).join("");
}

function resetForm() {
  document.getElementById("predict-form").reset();
  document.getElementById("result-section").style.display = "none";
  document.getElementById("threshold-display").textContent = "0.21";
  if (gaugeChart) { gaugeChart.destroy(); gaugeChart = null; }
}
