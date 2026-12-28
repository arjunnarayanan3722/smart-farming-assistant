/** Smart Farming Assistant - Farmer Orders & Bookings Script */
document.addEventListener("DOMContentLoaded", () => {
  const session = window.SFA_NAV.requireRole(["farmer", "admin"]);
  if (!session) return;

  let tab = "purchases";
  let pendingAction = null;
  const root = document.getElementById("orders-root");
  const modal = document.getElementById("confirm-modal");

  function openConfirm(text, cb) {
    pendingAction = cb;
    document.getElementById("confirm-msg").textContent = text;
    modal.classList.add("open");
  }

  document.getElementById("confirm-no").addEventListener("click", () => { modal.classList.remove("open"); pendingAction = null; });
  document.getElementById("confirm-yes").addEventListener("click", () => {
    if (pendingAction) pendingAction();
    modal.classList.remove("open");
    pendingAction = null;
    render();
  });

  function printInvoice(title, rowsHtml, total) {
    const w = window.open("", "_blank");
    if (!w) return;
    w.document.write(`<html><head><title>${title}</title><style>body{font-family:system-ui;padding:2rem}table{width:100%;border-collapse:collapse}th,td{border:1px solid #ccc;padding:8px;text-align:left}</style></head><body><h2>Smart Farming Assistant — ${title}</h2><table>${rowsHtml}</table><h3>Total: ${total}</h3><script>window.print();<\/script></body></html>`);
    w.document.close();
  }

  function render() {
    if (tab === "purchases") {
      // BACKEND HOOK: GET /orders
      const orders = window.SFA_STORE.getOrders().filter((o) => o.farmerEmail === session.email);
      if (!orders.length) { root.innerHTML = `<div class="card">No purchases yet.</div>`; return; }
      root.innerHTML = `<div class="table-wrap"><table class="data-table"><thead><tr><th>ID</th><th>Date</th><th>Items</th><th>Total</th><th>Status</th><th class="no-print">Actions</th></tr></thead><tbody>${
        orders.map((o) => `
          <tr>
            <td><strong>${o.id}</strong></td>
            <td>${new Date(o.date).toLocaleDateString()}</td>
            <td>${o.items.map((i) => `${i.name} ×${i.qty}`).join(", ")}</td>
            <td>${window.SFA_STORE.formatINR(o.total)}</td>
            <td><span class="status-badge status-${o.status}">${o.status}</span></td>
            <td class="no-print" style="display:flex;gap:0.4rem;flex-wrap:wrap;">
              ${o.status === "Placed" ? `<button type="button" class="btn btn-danger" data-cancel-order="${o.id}">Cancel</button>` : ""}
              <button type="button" class="btn btn-outline" data-inv-order="${o.id}">Download invoice</button>
            </td>
          </tr>
        `).join("")
      }</tbody></table></div>`;
    } else {
      // BACKEND HOOK: GET /bookings
      const bookings = window.SFA_STORE.getBookings().filter((b) => b.farmerEmail === session.email);
      if (!bookings.length) { root.innerHTML = `<div class="card">No bookings yet.</div>`; return; }
      root.innerHTML = `<div class="table-wrap"><table class="data-table"><thead><tr><th>ID</th><th>Date</th><th>Equipment &amp; Window</th><th>Total</th><th>Status</th><th class="no-print">Actions</th></tr></thead><tbody>${
        bookings.map((b) => `
          <tr>
            <td><strong>${b.id}</strong></td>
            <td>${new Date(b.date).toLocaleDateString()}</td>
            <td>${b.toolName} (${b.startDate}, ${b.days}d, ${b.deliveryOption})${b.rejectReason ? `<br><small style="color:var(--error-color);">Reason: ${b.rejectReason}</small>` : ""}</td>
            <td>${window.SFA_STORE.formatINR(b.total)}</td>
            <td><span class="status-badge status-${b.status}">${b.status}</span></td>
            <td class="no-print" style="display:flex;gap:0.4rem;flex-wrap:wrap;">
              ${b.status === "Pending" ? `<button type="button" class="btn btn-danger" data-cancel-booking="${b.id}">Cancel</button>` : ""}
              <button type="button" class="btn btn-outline" data-inv-booking="${b.id}">Download invoice</button>
            </td>
          </tr>
        `).join("")
      }</tbody></table></div>`;
    }
  }

  document.querySelectorAll(".tab-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      document.querySelectorAll(".tab-btn").forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      tab = btn.dataset.tab;
      render();
    });
  });

  root.addEventListener("click", (e) => {
    const co = e.target.closest("[data-cancel-order]");
    const cb = e.target.closest("[data-cancel-booking]");
    const io = e.target.closest("[data-inv-order]");
    const ib = e.target.closest("[data-inv-booking]");

    if (co) openConfirm(`Cancel order ${co.dataset.cancelOrder}? Stock will be restored.`, () => window.SFA_STORE.updateOrderStatus(co.dataset.cancelOrder, "Cancelled"));
    if (cb) openConfirm(`Cancel booking ${cb.dataset.cancelBooking}?`, () => window.SFA_STORE.updateBookingStatus(cb.dataset.cancelBooking, "Cancelled"));
    if (io) {
      const o = window.SFA_STORE.getOrders().find((x) => x.id === io.dataset.invOrder);
      if (o) printInvoice(`Invoice ${o.id}`, o.items.map((i) => `<tr><td>${i.name}</td><td>${i.qty}</td><td>${window.SFA_STORE.formatINR(i.lineTotal)}</td></tr>`).join(""), window.SFA_STORE.formatINR(o.total));
    }
    if (ib) {
      const b = window.SFA_STORE.getBookings().find((x) => x.id === ib.dataset.invBooking);
      if (b) printInvoice(`Booking ${b.id}`, `<tr><td>${b.toolName} (${b.startDate}, ${b.days}d)</td><td>1</td><td>${window.SFA_STORE.formatINR(b.total)}</td></tr>`, window.SFA_STORE.formatINR(b.total));
    }
  });

  render();
});
