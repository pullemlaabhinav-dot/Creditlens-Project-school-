/**
 * CreditLens - Customer Management (customers.js)
 */

let currentPage = 1;
let totalPages  = 1;
let currentSearch = "";
let currentRisk   = "";
let currentSort   = "created_at";
let currentDir    = "desc";
let editingId     = null;
let allCustomers  = [];

const SEX_MAP  = { 1: "Male", 2: "Female" };
const EDU_MAP  = { 1: "Graduate", 2: "University", 3: "High School", 4: "Other" };
const MAR_MAP  = { 1: "Married", 2: "Single", 3: "Other" };

document.addEventListener("DOMContentLoaded", () => {
  if (!requireAuth()) return;
  loadCustomers();
  initSearch();
  initFilters();
  initAddForm();
});

function initSearch() {
  const inp = document.getElementById("customer-search");
  if (!inp) return;
  let timer;
  inp.addEventListener("input", () => {
    clearTimeout(timer);
    timer = setTimeout(() => {
      currentSearch = inp.value.trim();
      currentPage = 1;
      loadCustomers();
    }, 400);
  });
}

function initFilters() {
  const riskFilter = document.getElementById("risk-filter");
  if (riskFilter) {
    riskFilter.addEventListener("change", () => {
      currentRisk = riskFilter.value;
      currentPage = 1;
      loadCustomers();
    });
  }
}

function initAddForm() {
  const form = document.getElementById("customer-form");
  if (!form) return;
  form.addEventListener("submit", handleSaveCustomer);

  document.getElementById("add-customer-btn")?.addEventListener("click", () => {
    editingId = null;
    form.reset();
    document.getElementById("modal-title").textContent = "Add Customer";
    openModal("customer-modal");
  });
}

async function loadCustomers() {
  showTableSkeleton();
  try {
    const params = new URLSearchParams({
      page: currentPage, size: 15,
      sort_by: currentSort, sort_dir: currentDir,
      ...(currentSearch ? { search: currentSearch } : {}),
      ...(currentRisk   ? { risk_level: currentRisk } : {}),
    });
    const data = await api.get(`/api/customers?${params}`);
    allCustomers = data.data;
    totalPages = data.pages;
    renderTable(data.data, data.total);
    renderPagination("pagination", currentPage, totalPages, `(p) => { currentPage = p; loadCustomers(); }`);
  } catch (err) {
    toast.error("Load Error", err.message);
    document.getElementById("customer-tbody").innerHTML = `<tr><td colspan="13" class="text-center" style="padding:40px;color:var(--text-muted);">${err.message}</td></tr>`;
  }
}

function renderTable(customers, total) {
  document.getElementById("customer-count").textContent = total;
  const tbody = document.getElementById("customer-tbody");
  if (!customers.length) {
    tbody.innerHTML = `
      <tr><td colspan="13">
        <div class="empty-state">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75"/></svg>
          <h3>No customers found</h3>
          <p>Add your first customer or adjust the search filters.</p>
        </div>
      </td></tr>`;
    return;
  }
  tbody.innerHTML = customers.map(c => `
    <tr>
      <td><span style="font-family:monospace;font-size:0.8rem;">${c.customer_number}</span></td>
      <td>₹${Number(c.limit_balance).toLocaleString()}</td>
      <td>${c.age}</td>
      <td>${SEX_MAP[c.sex] || c.sex}</td>
      <td>${EDU_MAP[c.education] || c.education}</td>
      <td>${MAR_MAP[c.marriage] || c.marriage}</td>
      <td>${Number(c.avg_repayment_status).toFixed(2)}</td>
      <td>${c.risk_score != null ? c.risk_score + "/100" : "—"}</td>
      <td>${c.risk_level ? riskBadge(c.risk_level) : '<span class="badge badge-neutral">Unassessed</span>'}</td>
      <td>${c.predicted_default != null ? (c.predicted_default ? '<span class="badge badge-danger">Yes</span>' : '<span class="badge badge-success">No</span>') : "—"}</td>
      <td>${fmtDate(c.last_prediction_date)}</td>
      <td>
        <div class="flex gap-2">
          <button class="btn btn-outline btn-sm" onclick="viewCustomer(${c.id})" title="View Details">👁️</button>
          <button class="btn btn-outline btn-sm" onclick="predictCustomer(${c.id})" title="Predict">🔮</button>
          <button class="btn btn-outline btn-sm" onclick="editCustomer(${c.id})" title="Edit">✏️</button>
          <button class="btn btn-danger btn-sm" onclick="deleteCustomer(${c.id})" title="Delete">🗑️</button>
        </div>
      </td>
    </tr>
  `).join("");
}

function showTableSkeleton() {
  const tbody = document.getElementById("customer-tbody");
  if (!tbody) return;
  tbody.innerHTML = Array.from({length: 6}, () => `
    <tr>${Array.from({length: 12}, () => `<td><div class="skeleton" style="height:14px;width:80%;"></div></td>`).join("")}<td></td></tr>
  `).join("");
}

async function handleSaveCustomer(e) {
  e.preventDefault();
  const btn = document.getElementById("save-customer-btn");
  btn.disabled = true;
  btn.innerHTML = `<span class="spinner"></span> Saving...`;

  const payload = {
    limit_balance: Number(document.getElementById("f-limit").value),
    sex:       Number(document.getElementById("f-sex").value),
    education: Number(document.getElementById("f-education").value),
    marriage:  Number(document.getElementById("f-marriage").value),
    age:       Number(document.getElementById("f-age").value),
    avg_repayment_status: Number(document.getElementById("f-repayment").value),
    avg_payment_amount:   Number(document.getElementById("f-payment").value),
    avg_bill_amount:      Number(document.getElementById("f-bill").value),
  };

  try {
    if (editingId) {
      await api.put(`/api/customers/${editingId}`, payload);
      toast.success("Updated", "Customer updated successfully.");
    } else {
      await api.post("/api/customers", payload);
      toast.success("Added", "Customer added successfully.");
    }
    closeModal("customer-modal");
    loadCustomers();
  } catch (err) {
    toast.error("Save failed", err.message);
  } finally {
    btn.disabled = false;
    btn.textContent = "Save Customer";
  }
}

async function editCustomer(id) {
  try {
    const c = await api.get(`/api/customers/${id}`);
    editingId = id;
    document.getElementById("f-limit").value     = c.limit_balance;
    document.getElementById("f-sex").value       = c.sex;
    document.getElementById("f-education").value = c.education;
    document.getElementById("f-marriage").value  = c.marriage;
    document.getElementById("f-age").value       = c.age;
    document.getElementById("f-repayment").value = c.avg_repayment_status;
    document.getElementById("f-payment").value   = c.avg_payment_amount;
    document.getElementById("f-bill").value      = c.avg_bill_amount;
    document.getElementById("modal-title").textContent = "Edit Customer";
    openModal("customer-modal");
  } catch (err) {
    toast.error("Error", err.message);
  }
}

async function deleteCustomer(id) {
  const confirmed = await confirmAction("Are you sure you want to delete this customer? This action cannot be undone.");
  if (!confirmed) return;
  try {
    await api.delete(`/api/customers/${id}`);
    toast.success("Deleted", "Customer removed.");
    loadCustomers();
  } catch (err) {
    toast.error("Error", err.message);
  }
}

function predictCustomer(id) {
  window.location.href = `prediction.html?customer_id=${id}`;
}

async function viewCustomer(id) {
  try {
    const c = await api.get(`/api/customers/${id}`);
    document.getElementById("view-customer-title").textContent = `Customer ${c.customer_number}`;
    document.getElementById("view-customer-body").innerHTML = `
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px;font-size:0.875rem;">
        <div><strong>Customer ID:</strong> ${c.customer_number}</div>
        <div><strong>Credit Limit:</strong> ₹${Number(c.limit_balance).toLocaleString()}</div>
        <div><strong>Age:</strong> ${c.age}</div>
        <div><strong>Gender:</strong> ${SEX_MAP[c.sex] || c.sex}</div>
        <div><strong>Education:</strong> ${EDU_MAP[c.education] || c.education}</div>
        <div><strong>Marriage Status:</strong> ${MAR_MAP[c.marriage] || c.marriage}</div>
        <div><strong>Avg Repayment Status:</strong> ${Number(c.avg_repayment_status).toFixed(2)}</div>
        <div><strong>Avg Payment Amount:</strong> ₹${Number(c.avg_payment_amount).toLocaleString()}</div>
        <div><strong>Avg Bill Amount:</strong> ₹${Number(c.avg_bill_amount).toLocaleString()}</div>
        <div><strong>Risk Score:</strong> ${c.risk_score != null ? c.risk_score + "/100" : "—"}</div>
        <div><strong>Risk Level:</strong> ${c.risk_level ? riskBadge(c.risk_level) : '<span class="badge badge-neutral">Unassessed</span>'}</div>
        <div><strong>Predicted Default:</strong> ${c.predicted_default != null ? (c.predicted_default ? '<span class="badge badge-danger">Yes</span>' : '<span class="badge badge-success">No</span>') : "—"}</div>
        <div style="grid-column:span 2;"><strong>Last Prediction Date:</strong> ${fmtDateTime(c.last_prediction_date)}</div>
      </div>
    `;
    openModal("view-customer-modal");
  } catch (err) {
    toast.error("Error", err.message);
  }
}

function exportCustomers() {
  if (!allCustomers.length) { toast.warning("No data", "Load customers first."); return; }
  exportCSV(allCustomers, "creditlens_customers.csv");
}

function sortBy(col) {
  if (currentSort === col) currentDir = currentDir === "asc" ? "desc" : "asc";
  else { currentSort = col; currentDir = "asc"; }
  loadCustomers();
}
