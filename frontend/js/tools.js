/** Smart Farming Assistant - Storefront Page Script */
document.addEventListener("DOMContentLoaded", () => {
  const session = window.SFA_NAV.requireRole(["farmer", "admin"]);
  if (!session) return;

  let activeTab = "buy";
  const grid = document.getElementById("tools-grid");
  const feedback = document.getElementById("store-feedback");
  const searchEl = document.getElementById("tool-search");
  const categoryEl = document.getElementById("tool-category");
  const sortEl = document.getElementById("tool-sort");
  const stockOnlyEl = document.getElementById("in-stock-only");

  function render() {
    // BACKEND HOOK: GET /tools
    const tools = window.SFA_STORE.getTools();
    const q = searchEl.value.trim().toLowerCase();
    const cat = categoryEl.value;
    const stockOnly = stockOnlyEl.checked;

    let filtered = tools.filter((t) => {
      const modeOk = activeTab === "buy" ? (t.mode === "buy" || t.mode === "both") : (t.mode === "book" || t.mode === "both");
      const searchOk = !q || t.name.toLowerCase().includes(q) || t.description.toLowerCase().includes(q);
      const catOk = cat === "all" || t.category === cat;
      const stockOk = !stockOnly || t.stock > 0;
      return modeOk && searchOk && catOk && stockOk;
    });

    const priceVal = (t) => (activeTab === "buy" ? t.price : t.rentPerDay);
    if (sortEl.value === "asc") filtered.sort((a, b) => priceVal(a) - priceVal(b));
    if (sortEl.value === "desc") filtered.sort((a, b) => priceVal(b) - priceVal(a));

    if (!filtered.length) {
      grid.innerHTML = `<div class="card" style="grid-column:1/-1;text-align:center;"><strong>No matching tools found.</strong><p style="color:var(--text-secondary);">Try clearing filters or switching tabs.</p></div>`;
      return;
    }

    grid.innerHTML = filtered.map((t) => {
      const stockClass = t.stock === 0 ? "out" : t.stock <= 5 ? "low" : "";
      const stockText = t.stock === 0 ? "Out of stock" : t.stock <= 5 ? `Low stock (${t.stock})` : `In stock (${t.stock})`;
      const priceText = activeTab === "buy"
        ? `${window.SFA_STORE.formatINR(t.price)}`
        : `${window.SFA_STORE.formatINR(t.rentPerDay)} / day`;
      const actionBtn = activeTab === "buy"
        ? `<button type="button" class="btn btn-primary" data-add="${t.id}" ${t.stock === 0 ? "disabled" : ""}>Add to cart</button>`
        : `<a href="tool-details.html?id=${t.id}#booking-form" class="btn btn-primary">Book now</a>`;

      return `
        <article class="card feature-card">
          <div class="tool-emoji-box" aria-hidden="true">${t.image}</div>
          <h3>${t.name}</h3>
          <p style="margin-bottom:0.5rem;">${t.description}</p>
          <div class="meta-row">
            <strong>${priceText}</strong>
            <span class="stock-badge ${stockClass}">${stockText}</span>
            <span style="font-size:0.88rem;">⭐ ${t.rating}</span>
          </div>
          <div style="display:flex;gap:0.5rem;flex-wrap:wrap;">
            <a href="tool-details.html?id=${t.id}" class="btn btn-outline">View details</a>
            ${actionBtn}
          </div>
        </article>
      `;
    }).join("");
  }

  document.querySelectorAll(".tab-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      document.querySelectorAll(".tab-btn").forEach((b) => { b.classList.remove("active"); b.setAttribute("aria-selected", "false"); });
      btn.classList.add("active");
      btn.setAttribute("aria-selected", "true");
      activeTab = btn.dataset.tab;
      render();
    });
  });

  [searchEl, categoryEl, sortEl, stockOnlyEl].forEach((el) => el.addEventListener("input", render));

  grid.addEventListener("click", (e) => {
    const addBtn = e.target.closest("[data-add]");
    if (!addBtn) return;
    // BACKEND HOOK: POST /cart/add
    const res = window.SFA_STORE.addToCart(session.email, addBtn.dataset.add, 1);
    feedback.textContent = res.ok ? "Added to cart." : res.message;
    render();
  });

  render();
});
