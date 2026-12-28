/** Smart Farming Assistant - Cart & Checkout Script */
document.addEventListener("DOMContentLoaded", () => {
  const session = window.SFA_NAV.requireRole(["farmer", "admin"]);
  if (!session) return;

  const itemsRoot = document.getElementById("cart-items");
  const summaryRoot = document.getElementById("cart-summary");
  const paymentEl = document.getElementById("paymentMethod");
  const simNote = document.getElementById("payment-sim-note");

  paymentEl.addEventListener("change", () => {
    simNote.style.display = (paymentEl.value === "UPI" || paymentEl.value === "Card") ? "block" : "none";
  });

  function renderCart() {
    const { lines, subtotal, deliveryCharge, grandTotal } = window.SFA_STORE.calculateCartTotals(session.email);
    if (!lines.length) {
      itemsRoot.innerHTML = `<p style="color:var(--text-secondary);">Your cart is empty. <a href="tools.html" style="text-decoration:underline;">Browse tools</a>.</p>`;
      summaryRoot.innerHTML = "";
      return;
    }

    itemsRoot.innerHTML = lines.map((l) => `
      <div style="display:flex;justify-content:space-between;align-items:center;gap:0.75rem;padding:0.65rem 0;border-bottom:1px solid var(--border-color);flex-wrap:wrap;">
        <div><strong>${l.tool.image} ${l.tool.name}</strong><br><small style="color:var(--text-secondary);">${window.SFA_STORE.formatINR(l.tool.price)} each</small></div>
        <div class="stepper">
          <button type="button" data-dec="${l.toolId}">−</button>
          <span>${l.qty}</span>
          <button type="button" data-inc="${l.toolId}">+</button>
          <button type="button" class="btn btn-danger" data-rem="${l.toolId}">Remove</button>
        </div>
        <strong>${window.SFA_STORE.formatINR(l.lineTotal)}</strong>
      </div>
    `).join("");

    summaryRoot.innerHTML = `
      <div class="summary-row"><span>Subtotal</span><strong>${window.SFA_STORE.formatINR(subtotal)}</strong></div>
      <div class="summary-row"><span>Delivery charge</span><strong>${deliveryCharge === 0 ? "FREE" : window.SFA_STORE.formatINR(deliveryCharge)}</strong></div>
      <div class="summary-row total"><span>Grand total</span><span>${window.SFA_STORE.formatINR(grandTotal)}</span></div>
    `;
  }

  itemsRoot.addEventListener("click", (e) => {
    const dec = e.target.closest("[data-dec]");
    const inc = e.target.closest("[data-inc]");
    const rem = e.target.closest("[data-rem]");
    if (dec) window.SFA_STORE.updateCartQty(session.email, dec.dataset.dec, (window.SFA_STORE.getCart(session.email).find((i) => i.toolId === dec.dataset.dec)?.qty || 1) - 1);
    if (inc) window.SFA_STORE.updateCartQty(session.email, inc.dataset.inc, (window.SFA_STORE.getCart(session.email).find((i) => i.toolId === inc.dataset.inc)?.qty || 0) + 1);
    if (rem) window.SFA_STORE.updateCartQty(session.email, rem.dataset.rem, 0);
    renderCart();
  });

  document.getElementById("checkout-form").addEventListener("submit", (e) => {
    e.preventDefault();
    const fields = ["name", "phone", "address", "village", "district", "state", "pincode"];
    fields.forEach((f) => { document.getElementById(`err-${f}`).textContent = ""; });
    const data = Object.fromEntries(fields.map((f) => [f, document.getElementById(f).value.trim()]));
    data.paymentMethod = paymentEl.value;

    let valid = true;
    fields.forEach((f) => { if (!data[f]) { document.getElementById(`err-${f}`).textContent = "Required."; valid = false; } });
    if (data.phone && !/^\d{10}$/.test(data.phone)) { document.getElementById("err-phone").textContent = "Enter 10 digits."; valid = false; }
    if (data.pincode && !/^\d{6}$/.test(data.pincode)) { document.getElementById("err-pincode").textContent = "Enter 6 digits."; valid = false; }
    if (!window.SFA_STORE.getCart(session.email).length) { document.getElementById("err-name").textContent = "Cart is empty."; valid = false; }
    if (!valid) return;

    const spinner = document.getElementById("checkout-spinner");
    spinner.classList.add("visible");
    setTimeout(() => {
      spinner.classList.remove("visible");
      // BACKEND HOOK: POST /orders
      const res = window.SFA_STORE.placeOrder(session.email, data);
      if (!res.ok) { document.getElementById("err-name").textContent = res.message; return; }
      const success = document.getElementById("order-success");
      success.innerHTML = `<h3>Order Placed (${res.order.id})</h3><p>Total: <strong>${window.SFA_STORE.formatINR(res.order.total)}</strong> &bull; Status: <span class="status-badge status-Placed">Placed</span></p><a href="my-orders.html" class="btn btn-outline" style="margin-top:0.5rem;">View My Orders</a>`;
      success.classList.add("visible");
      renderCart();
    }, 1000);
  });

  renderCart();
});
