/** Smart Farming Assistant - Admin Tools, Farmers, Orders & Bookings Console */
document.addEventListener("DOMContentLoaded", () => {
  const session = window.SFA_NAV.requireRole(["admin"]);
  if (!session) return;

  let tab = "tools";
  let orderSearch = "";
  let orderStatusFilter = "all";

  const kpisEl = document.getElementById("admin-kpis");
  const contentEl = document.getElementById("admin-content");
  const feedbackEl = document.getElementById("admin-feedback");
  const modal = document.getElementById("tool-modal");

  function renderKpis() {
    const tools = window.SFA_STORE.getTools();
    const orders = window.SFA_STORE.getOrders();
    const bookings = window.SFA_STORE.getBookings();
    const todayStr = new Date().toISOString().slice(0, 10);

    const lowStock = tools.filter((t) => t.stock <= 5).length;
    const ordersToday = orders.filter((o) => o.date.slice(0, 10) === todayStr && o.status !== "Cancelled").length;
    const pendingBookings = bookings.filter((b) => b.status === "Pending").length;
    const orderRev = orders.filter((o) => o.status !== "Cancelled").reduce((s, o) => s + o.total, 0);
    const bookRev = bookings.filter((b) => b.status === "Approved" || b.status === "Completed").reduce((s, b) => s + b.total, 0);

    kpisEl.innerHTML = `
      <div class="card"><div class="highlight-label">Total Tools</div><div class="highlight-value">${tools.length}</div></div>
      <div class="card"><div class="highlight-label">Low-Stock (≤5)</div><div class="highlight-value">${lowStock}</div></div>
      <div class="card"><div class="highlight-label">Orders Today / Pending BK</div><div class="highlight-value">${ordersToday} / ${pendingBookings}</div></div>
      <div class="card"><div class="highlight-label">Total Revenue</div><div class="highlight-value">${window.SFA_STORE.formatINR(orderRev + bookRev)}</div></div>
    `;
  }

  function openToolModal(tool = null) {
    ["tool-name", "tool-price", "tool-stock", "tool-desc"].forEach((k) => { document.getElementById(`err-${k}`).textContent = ""; });
    document.getElementById("tool-modal-title").textContent = tool ? `Edit ${tool.id}` : "Add Tool";
    document.getElementById("tool-id").value = tool ? tool.id : "";
    document.getElementById("tool-name").value = tool ? tool.name : "";
    document.getElementById("tool-emoji").value = tool ? tool.image : "🛠️";
    document.getElementById("tool-cat").value = tool ? tool.category : "Hand Tools";
    document.getElementById("tool-mode").value = tool ? tool.mode : "buy";
    document.getElementById("tool-price").value = tool ? tool.price : 500;
    document.getElementById("tool-rent").value = tool ? tool.rentPerDay : 0;
    document.getElementById("tool-stock").value = tool ? tool.stock : 10;
    document.getElementById("tool-rating").value = tool ? tool.rating : 4.5;
    document.getElementById("tool-desc").value = tool ? tool.description : "";
    modal.classList.add("open");
  }

  document.getElementById("close-tool-modal").addEventListener("click", () => modal.classList.remove("open"));

  document.getElementById("tool-form").addEventListener("submit", (e) => {
    e.preventDefault();
    const id = document.getElementById("tool-id").value;
    const name = document.getElementById("tool-name").value.trim();
    const price = Number(document.getElementById("tool-price").value);
    const stock = Number(document.getElementById("tool-stock").value);
    const description = document.getElementById("tool-desc").value.trim();
    let ok = true;
    if (!name) { document.getElementById("err-tool-name").textContent = "Required."; ok = false; }
    if (Number.isNaN(price) || price < 0) { document.getElementById("err-tool-price").textContent = "Invalid price."; ok = false; }
    if (Number.isNaN(stock) || stock < 0) { document.getElementById("err-tool-stock").textContent = "Invalid stock."; ok = false; }
    if (!description) { document.getElementById("err-tool-desc").textContent = "Required."; ok = false; }
    if (!ok) return;

    const tools = window.SFA_STORE.getTools();
    const payload = {
      id: id || `T${Date.now().toString().slice(-4)}`,
      name,
      image: document.getElementById("tool-emoji").value.trim() || "🛠️",
      category: document.getElementById("tool-cat").value,
      mode: document.getElementById("tool-mode").value,
      price,
      rentPerDay: Number(document.getElementById("tool-rent").value) || 0,
      stock,
      rating: Number(document.getElementById("tool-rating").value) || 4.5,
      description
    };

    if (id) {
      // BACKEND HOOK: PUT /admin/tools/<id>
      const idx = tools.findIndex((t) => t.id === id);
      if (idx >= 0) tools[idx] = payload;
    } else {
      // BACKEND HOOK: POST /admin/tools
      tools.unshift(payload);
    }
    window.SFA_STORE.saveTools(tools);
    modal.classList.remove("open");
    renderAll();
  });

  function render() {
    if (tab === "tools") {
      const tools = window.SFA_STORE.getTools();
      contentEl.innerHTML = `
        <div style="margin-bottom:0.75rem;"><button type="button" class="btn btn-primary" id="open-add-tool">+ Add Tool</button></div>
        <div class="table-wrap"><table class="data-table"><thead><tr><th>ID</th><th>Name</th><th>Category</th><th>Mode</th><th>Price / Rent</th><th>Stock</th><th>Actions</th></tr></thead><tbody>${
          tools.map((t) => `
            <tr>
              <td>${t.id}</td>
              <td>${t.image} <strong>${t.name}</strong></td>
              <td>${t.category}</td>
              <td>${t.mode}</td>
              <td>${window.SFA_STORE.formatINR(t.price)} / ${window.SFA_STORE.formatINR(t.rentPerDay)}d</td>
              <td>
                <div class="stepper">
                  <button type="button" data-stock-dec="${t.id}">−</button>
                  <span>${t.stock}</span>
                  <button type="button" data-stock-inc="${t.id}">+</button>
                </div>
              </td>
              <td style="display:flex;gap:0.4rem;flex-wrap:wrap;">
                <button type="button" class="btn btn-outline" data-edit="${t.id}">Edit</button>
                <button type="button" class="btn btn-danger" data-del="${t.id}">Delete</button>
              </td>
            </tr>
          `).join("")
        }</tbody></table></div>
      `;
    } else if (tab === "farmers") {
      // BACKEND HOOK: GET /admin/farmers
      const farmers = window.SFA_AUTH.getFarmers();
      contentEl.innerHTML = `
        <section class="card" style="margin-bottom:1.25rem;">
          <h2 style="font-size:1.15rem;margin-bottom:0.75rem;">Add Farmer</h2>
          <form id="add-farmer-form" class="form-grid form-grid-2" novalidate>
            <div class="form-group"><label for="fm-name">Name</label><input type="text" id="fm-name" name="name" required /><span class="error-msg" id="err-fm-name"></span></div>
            <div class="form-group"><label for="fm-email">Email</label><input type="email" id="fm-email" name="email" required /><span class="error-msg" id="err-fm-email"></span></div>
            <div class="form-group"><label for="fm-phone">Phone (10 digits)</label><input type="tel" id="fm-phone" name="phone" maxlength="10" required /><span class="error-msg" id="err-fm-phone"></span></div>
            <div class="form-group"><label for="fm-village">Village</label><input type="text" id="fm-village" name="village" required /><span class="error-msg" id="err-fm-village"></span></div>
            <div style="grid-column:1/-1;"><button type="submit" class="btn btn-primary">Add Farmer</button></div>
          </form>
        </section>
        <div class="table-wrap"><table class="data-table"><thead><tr><th>ID</th><th>Name</th><th>Email</th><th>Phone</th><th>Village</th><th>Status</th><th>Action</th></tr></thead><tbody>${
          farmers.map((f) => `
            <tr>
              <td>${f.id}</td>
              <td><strong>${f.name}</strong></td>
              <td>${f.email}</td>
              <td>${f.phone}</td>
              <td>${f.village}</td>
              <td><span class="status-badge ${f.active ? "status-Approved" : "status-Cancelled"}">${f.active ? "Active" : "Inactive"}</span></td>
              <td><button type="button" class="btn btn-outline" data-toggle-farmer="${f.id}">Toggle</button></td>
            </tr>
          `).join("")
        }</tbody></table></div>
      `;
    } else if (tab === "orders") {
      // BACKEND HOOK: GET /admin/orders
      const orders = window.SFA_STORE.getOrders().filter((o) => {
        const matchText = !orderSearch || o.id.toLowerCase().includes(orderSearch) || o.farmerEmail.toLowerCase().includes(orderSearch);
        const matchStatus = orderStatusFilter === "all" || o.status === orderStatusFilter;
        return matchText && matchStatus;
      });
      contentEl.innerHTML = `
        <div class="filter-bar">
          <input type="search" id="order-search" placeholder="Search order ID or farmer email" value="${orderSearch}" />
          <select id="order-status-filter">
            <option value="all">All Statuses</option>
            <option value="Placed">Placed</option><option value="Shipped">Shipped</option><option value="Delivered">Delivered</option><option value="Cancelled">Cancelled</option>
          </select>
        </div>
        <div class="table-wrap"><table class="data-table"><thead><tr><th>ID</th><th>Farmer</th><th>Total</th><th>Status</th><th>Move Status</th></tr></thead><tbody>${
          orders.map((o) => `
            <tr>
              <td><strong>${o.id}</strong></td><td>${o.farmerEmail}</td><td>${window.SFA_STORE.formatINR(o.total)}</td>
              <td><span class="status-badge status-${o.status}">${o.status}</span></td>
              <td style="display:flex;gap:0.35rem;flex-wrap:wrap;">
                ${["Placed", "Shipped", "Delivered", "Cancelled"].map((st) => `<button type="button" class="btn btn-outline" data-order-st="${o.id}|${st}">${st}</button>`).join("")}
              </td>
            </tr>
          `).join("")
        }</tbody></table></div>
      `;
    } else {
      // BACKEND HOOK: GET /admin/bookings
      const bookings = window.SFA_STORE.getBookings();
      contentEl.innerHTML = `
        <div class="table-wrap"><table class="data-table"><thead><tr><th>ID</th><th>Farmer</th><th>Equipment</th><th>Window</th><th>Status</th><th>Actions</th></tr></thead><tbody>${
          bookings.map((b) => `
            <tr>
              <td><strong>${b.id}</strong></td><td>${b.farmerEmail}</td><td>${b.toolName}</td><td>${b.startDate} (${b.days}d)</td>
              <td><span class="status-badge status-${b.status}">${b.status}</span></td>
              <td style="display:flex;gap:0.35rem;flex-wrap:wrap;">
                <button type="button" class="btn btn-primary" data-bk-approve="${b.id}">Approve</button>
                <button type="button" class="btn btn-danger" data-bk-reject="${b.id}">Reject</button>
                <button type="button" class="btn btn-outline" data-bk-complete="${b.id}">Completed</button>
              </td>
            </tr>
          `).join("")
        }</tbody></table></div>
      `;
    }
  }

  function renderAll() { renderKpis(); render(); }

  document.querySelectorAll(".tabs-bar .tab-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      document.querySelectorAll(".tabs-bar .tab-btn").forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      tab = btn.dataset.tab;
      feedbackEl.textContent = "";
      render();
    });
  });

  contentEl.addEventListener("click", (e) => {
    feedbackEl.textContent = "";
    if (e.target.id === "open-add-tool") return openToolModal(null);
    const edit = e.target.closest("[data-edit]");
    if (edit) return openToolModal(window.SFA_STORE.getToolById(edit.dataset.edit));
    const del = e.target.closest("[data-del]");
    if (del) {
      // BACKEND HOOK: DELETE /admin/tools/<id>
      window.SFA_STORE.saveTools(window.SFA_STORE.getTools().filter((t) => t.id !== del.dataset.del));
      return renderAll();
    }
    const dec = e.target.closest("[data-stock-dec]");
    if (dec) { window.SFA_STORE.adjustStock(dec.dataset.stockDec, -1); return renderAll(); }
    const inc = e.target.closest("[data-stock-inc]");
    if (inc) { window.SFA_STORE.adjustStock(inc.dataset.stockInc, 1); return renderAll(); }

    const tf = e.target.closest("[data-toggle-farmer]");
    if (tf) {
      // BACKEND HOOK: PUT /admin/farmers/<id>/status
      const farmers = window.SFA_AUTH.getFarmers().map((f) => f.id === tf.dataset.toggleFarmer ? { ...f, active: !f.active } : f);
      window.SFA_AUTH.saveFarmers(farmers);
      return renderAll();
    }

    const ost = e.target.closest("[data-order-st]");
    if (ost) {
      const [id, st] = ost.dataset.orderSt.split("|");
      // BACKEND HOOK: PUT /admin/orders/<id>/status
      window.SFA_STORE.updateOrderStatus(id, st);
      return renderAll();
    }

    const ba = e.target.closest("[data-bk-approve]");
    if (ba) {
      // BACKEND HOOK: PUT /admin/bookings/<id>/status
      const r = window.SFA_STORE.updateBookingStatus(ba.dataset.bkApprove, "Approved");
      if (!r.ok) feedbackEl.textContent = r.message;
      return renderAll();
    }
    const br = e.target.closest("[data-bk-reject]");
    if (br) {
      window.SFA_STORE.updateBookingStatus(br.dataset.bkReject, "Rejected", "Unavailable for requested window");
      return renderAll();
    }
    const bc = e.target.closest("[data-bk-complete]");
    if (bc) {
      window.SFA_STORE.updateBookingStatus(bc.dataset.bkComplete, "Completed");
      return renderAll();
    }
  });

  contentEl.addEventListener("submit", (e) => {
    if (e.target.id !== "add-farmer-form") return;
    e.preventDefault();
    const name = document.getElementById("fm-name").value.trim();
    const email = document.getElementById("fm-email").value.trim();
    const phone = document.getElementById("fm-phone").value.trim();
    const village = document.getElementById("fm-village").value.trim();

    document.getElementById("err-fm-name").textContent = name ? "" : "Required.";
    document.getElementById("err-fm-email").textContent = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ? "" : "Valid email required.";
    document.getElementById("err-fm-phone").textContent = /^\d{10}$/.test(phone) ? "" : "10 digits required.";
    document.getElementById("err-fm-village").textContent = village ? "" : "Required.";
    if (!name || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || !/^\d{10}$/.test(phone) || !village) return;

    // BACKEND HOOK: POST /admin/farmers
    const res = window.SFA_AUTH.addFarmer({ name, email, phone, village });
    if (!res.ok) { feedbackEl.textContent = res.message; return; }
    feedbackEl.textContent = `Added farmer ${res.farmer.name} (${res.farmer.email}).`;
    renderAll();
  });

  contentEl.addEventListener("input", (e) => {
    if (e.target.id === "order-search") { orderSearch = e.target.value.trim().toLowerCase(); render(); }
    if (e.target.id === "order-status-filter") { orderStatusFilter = e.target.value; render(); }
  });

  document.getElementById("export-csv-btn").addEventListener("click", () => {
    const orders = window.SFA_STORE.getOrders().map((o) => ["Order", o.id, o.date, o.farmerEmail, o.total, o.status]);
    const bookings = window.SFA_STORE.getBookings().map((b) => ["Booking", b.id, b.date, b.farmerEmail, b.total, b.status]);
    window.SFA_STORE.exportCsv("sfa-orders-bookings.csv", ["Type", "ID", "Date", "Farmer", "Total", "Status"], [...orders, ...bookings]);
  });

  document.getElementById("reset-demo-btn").addEventListener("click", () => {
    window.SFA_STORE.resetDemoData();
    feedbackEl.textContent = "Demo catalogue, orders, and bookings reset.";
    renderAll();
  });

  renderAll();
});
