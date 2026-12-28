/** Smart Farming Assistant - Tool Details & Booking Script */
document.addEventListener("DOMContentLoaded", () => {
  const session = window.SFA_NAV.requireRole(["farmer", "admin"]);
  if (!session) return;

  const params = new URLSearchParams(window.location.search);
  const id = params.get("id") || "T01";
  const tool = window.SFA_STORE.getToolById(id);
  const root = document.getElementById("details-root");

  if (!tool) {
    root.innerHTML = `<div class="card"><h2>Tool not found</h2><p>Return to <a href="tools.html">Tool Store</a>.</p></div>`;
    return;
  }

  const today = new Date().toISOString().slice(0, 10);
  const blockedDates = window.SFA_STORE.getBlockedDates(tool.id);
  const canBuy = tool.mode === "buy" || tool.mode === "both";
  const canBook = tool.mode === "book" || tool.mode === "both";

  root.innerHTML = `
    <div class="tool-layout">
      <section class="card">
        <div class="tool-emoji-box tool-emoji-hero" aria-hidden="true">${tool.image}</div>
        <div class="meta-row">
          <span class="stock-badge ${tool.stock === 0 ? "out" : tool.stock <= 5 ? "low" : ""}">${tool.stock > 0 ? `In stock (${tool.stock})` : "Out of stock"}</span>
          <span>⭐ ${tool.rating}</span>
        </div>
        <h1>${tool.name}</h1>
        <p style="color:var(--text-secondary);margin:0.5rem 0 1rem;">${tool.description}</p>
        <ul style="padding-left:1.2rem;color:var(--text-secondary);">
          <li><strong>ID:</strong> ${tool.id}</li>
          <li><strong>Category:</strong> ${tool.category}</li>
          <li><strong>Mode:</strong> ${tool.mode}</li>
          ${canBuy ? `<li><strong>Buy Price:</strong> ${window.SFA_STORE.formatINR(tool.price)}</li>` : ""}
          ${canBook ? `<li><strong>Rent Per Day:</strong> ${window.SFA_STORE.formatINR(tool.rentPerDay)}</li>` : ""}
        </ul>
      </section>

      <aside class="card">
        ${canBuy ? `
          <h2 style="font-size:1.2rem;margin-bottom:0.75rem;">Purchase</h2>
          <div class="form-group">
            <label for="buy-qty">Quantity</label>
            <div class="stepper">
              <button type="button" id="qty-dec" aria-label="Decrease quantity">−</button>
              <input type="number" id="buy-qty" name="qty" min="1" max="${Math.max(1, tool.stock)}" value="1" style="width:80px;text-align:center;" />
              <button type="button" id="qty-inc" aria-label="Increase quantity">+</button>
            </div>
            <span class="error-msg" id="err-buy-qty" aria-live="polite"></span>
          </div>
          <div style="display:flex;gap:0.6rem;flex-wrap:wrap;margin-top:0.5rem;">
            <button type="button" class="btn btn-outline" id="add-cart-btn" ${tool.stock === 0 ? "disabled" : ""}>Add to cart</button>
            <button type="button" class="btn btn-primary" id="buy-now-btn" ${tool.stock === 0 ? "disabled" : ""}>Buy now</button>
          </div>
          <p id="buy-feedback" class="error-msg" aria-live="polite" style="margin-top:0.5rem;"></p>
        ` : ""}

        ${canBook ? `
          <h2 style="font-size:1.2rem;margin:${canBuy ? "1.5rem" : "0"} 0 0.5rem;">Book Equipment</h2>
          ${blockedDates.length ? `<p style="font-size:0.84rem;color:var(--brand-soil);margin-bottom:0.75rem;">Blocked dates: ${blockedDates.join(", ")}</p>` : ""}
          <form id="booking-form" novalidate>
            <div class="form-group">
              <label for="startDate">Start date</label>
              <input type="date" id="startDate" name="startDate" min="${today}" required />
              <span class="error-msg" id="err-startDate" aria-live="polite"></span>
            </div>
            <div class="form-group">
              <label for="days">Number of days (1–30)</label>
              <input type="number" id="days" name="days" min="1" max="30" value="3" required />
              <span class="error-msg" id="err-days" aria-live="polite"></span>
            </div>
            <div class="form-group">
              <label for="deliveryOption">Delivery option</label>
              <select id="deliveryOption" name="deliveryOption">
                <option value="Pickup">Pickup</option>
                <option value="Delivery">Delivery</option>
              </select>
            </div>
            <div class="form-group">
              <label for="village">Farmer address or village</label>
              <input type="text" id="village" name="village" required placeholder="e.g., Kuzhalmannam, Palakkad" />
              <span class="error-msg" id="err-village" aria-live="polite"></span>
            </div>
            <div class="summary-box" id="booking-summary" aria-live="polite"></div>
            <button type="submit" class="btn btn-primary" ${tool.stock === 0 ? "disabled" : ""}>Confirm Booking</button>
          </form>
          <div class="spinner-box" id="booking-spinner"><div class="spinner"></div><p>Submitting booking...</p></div>
          <div class="card result-card" id="booking-confirmation" style="margin-top:1rem;"></div>
        ` : ""}
      </aside>
    </div>
  `;

  if (canBuy) {
    const qtyEl = document.getElementById("buy-qty");
    document.getElementById("qty-dec").addEventListener("click", () => { qtyEl.value = Math.max(1, Number(qtyEl.value) - 1); });
    document.getElementById("qty-inc").addEventListener("click", () => { qtyEl.value = Math.min(tool.stock, Number(qtyEl.value) + 1); });

    const submitCart = (redirectToCart) => {
      const qty = Number(qtyEl.value);
      if (!qty || qty < 1 || qty > tool.stock) {
        document.getElementById("err-buy-qty").textContent = `Enter 1 to ${tool.stock}.`;
        return;
      }
      // BACKEND HOOK: POST /cart/add
      const res = window.SFA_STORE.addToCart(session.email, tool.id, qty);
      if (!res.ok) {
        document.getElementById("buy-feedback").textContent = res.message;
        return;
      }
      if (redirectToCart) window.location.href = "cart.html";
      else document.getElementById("buy-feedback").textContent = "Added to cart.";
    };

    document.getElementById("add-cart-btn").addEventListener("click", () => submitCart(false));
    document.getElementById("buy-now-btn").addEventListener("click", () => submitCart(true));
  }

  if (canBook) {
    const form = document.getElementById("booking-form");
    const summary = document.getElementById("booking-summary");
    const updateSummary = () => {
      const days = Math.max(1, Math.min(30, Number(document.getElementById("days").value) || 1));
      const rent = tool.rentPerDay * days;
      const deposit = Math.round(rent * 0.2);
      const delivery = document.getElementById("deliveryOption").value === "Delivery" ? 250 : 0;
      summary.innerHTML = `
        <div class="summary-row"><span>Rent (${days} days)</span><strong>${window.SFA_STORE.formatINR(rent)}</strong></div>
        <div class="summary-row"><span>Refundable deposit (20%)</span><strong>${window.SFA_STORE.formatINR(deposit)}</strong></div>
        <div class="summary-row"><span>Delivery fee</span><strong>${window.SFA_STORE.formatINR(delivery)}</strong></div>
        <div class="summary-row total"><span>Total</span><span>${window.SFA_STORE.formatINR(rent + deposit + delivery)}</span></div>
      `;
    };
    updateSummary();
    ["days", "deliveryOption"].forEach((id) => document.getElementById(id).addEventListener("input", updateSummary));

    form.addEventListener("submit", (e) => {
      e.preventDefault();
      ["startDate", "days", "village"].forEach((k) => { document.getElementById(`err-${k}`).textContent = ""; });
      const startDate = document.getElementById("startDate").value;
      const days = Number(document.getElementById("days").value);
      const deliveryOption = document.getElementById("deliveryOption").value;
      const village = document.getElementById("village").value.trim();
      let valid = true;

      if (!startDate || startDate < today) { document.getElementById("err-startDate").textContent = "Choose today or a future date."; valid = false; }
      if (!days || days < 1 || days > 30) { document.getElementById("err-days").textContent = "Days must be between 1 and 30."; valid = false; }
      if (!village) { document.getElementById("err-village").textContent = "Address or village is required."; valid = false; }
      if (!valid) return;

      const blocked = new Set(window.SFA_STORE.getBlockedDates(tool.id));
      if (window.SFA_STORE.dateRange(startDate, days).some((d) => blocked.has(d))) {
        document.getElementById("err-startDate").textContent = "Selected range overlaps an existing booking.";
        return;
      }

      const spinner = document.getElementById("booking-spinner");
      const confirmCard = document.getElementById("booking-confirmation");
      spinner.classList.add("visible");
      setTimeout(() => {
        spinner.classList.remove("visible");
        // BACKEND HOOK: POST /bookings
        const res = window.SFA_STORE.createBooking(session.email, { toolId: tool.id, startDate, days, deliveryOption, address: village });
        if (!res.ok) {
          document.getElementById("err-startDate").textContent = res.message;
          return;
        }
        confirmCard.innerHTML = `<h3>Booking Pending</h3><p>ID: <strong>${res.booking.id}</strong></p><p>Total: <strong>${window.SFA_STORE.formatINR(res.booking.total)}</strong></p><a href="my-orders.html" class="btn btn-outline" style="margin-top:0.5rem;">View in My Orders</a>`;
        confirmCard.classList.add("visible");
      }, 1000);
    });
  }
});
