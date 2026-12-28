/**
 * Smart Farming Assistant - Shared Store Logic (localStorage)
 * Storage keys: "sfa-tools", "sfa-cart-<email>", "sfa-orders", "sfa-bookings"
 */

window.SFA_STORE = {
  KEYS: {
    TOOLS: "sfa-tools",
    ORDERS: "sfa-orders",
    BOOKINGS: "sfa-bookings"
  },

  cartKey(email) {
    return `sfa-cart-${(email || "guest").toLowerCase().trim()}`;
  },

  // BACKEND HOOK: GET /tools
  getTools() {
    try {
      const raw = localStorage.getItem(this.KEYS.TOOLS);
      if (raw) return JSON.parse(raw);
    } catch (_) {}
    const seeded = (window.SFA_DEMO_TOOLS || []).map((t) => ({ ...t }));
    localStorage.setItem(this.KEYS.TOOLS, JSON.stringify(seeded));
    return seeded;
  },

  saveTools(tools) {
    localStorage.setItem(this.KEYS.TOOLS, JSON.stringify(tools));
  },

  resetDemoData() {
    // BACKEND HOOK: POST /admin/tools/reset-demo
    const seeded = (window.SFA_DEMO_TOOLS || []).map((t) => ({ ...t }));
    this.saveTools(seeded);
    localStorage.setItem(this.KEYS.ORDERS, JSON.stringify([]));
    localStorage.setItem(this.KEYS.BOOKINGS, JSON.stringify([]));
  },

  getToolById(id) {
    return this.getTools().find((t) => t.id === id) || null;
  },

  // BACKEND HOOK: PUT /admin/tools/<id> (stock update)
  adjustStock(toolId, delta) {
    const tools = this.getTools();
    const tool = tools.find((t) => t.id === toolId);
    if (!tool) return false;
    const nextStock = tool.stock + delta;
    if (nextStock < 0) return false;
    tool.stock = nextStock;
    this.saveTools(tools);
    return true;
  },

  getCart(email) {
    try {
      return JSON.parse(localStorage.getItem(this.cartKey(email))) || [];
    } catch (_) {
      return [];
    }
  },

  saveCart(email, cart) {
    localStorage.setItem(this.cartKey(email), JSON.stringify(cart));
    this.updateCartBadge(email);
  },

  // BACKEND HOOK: POST /cart/add
  addToCart(email, toolId, qty = 1) {
    const tool = this.getToolById(toolId);
    if (!tool || tool.mode === "book" || tool.stock <= 0) {
      return { ok: false, message: "Item unavailable for purchase." };
    }
    const cart = this.getCart(email);
    const existing = cart.find((item) => item.toolId === toolId);
    const desiredQty = (existing ? existing.qty : 0) + qty;
    if (desiredQty > tool.stock) {
      return { ok: false, message: `Only ${tool.stock} in stock.` };
    }
    if (existing) existing.qty = desiredQty;
    else cart.push({ toolId, qty });
    this.saveCart(email, cart);
    return { ok: true };
  },

  updateCartQty(email, toolId, qty) {
    const tool = this.getToolById(toolId);
    let cart = this.getCart(email);
    if (qty <= 0) {
      cart = cart.filter((i) => i.toolId !== toolId);
    } else {
      const clamped = tool ? Math.min(qty, tool.stock) : qty;
      cart = cart.map((i) => (i.toolId === toolId ? { ...i, qty: clamped } : i));
    }
    this.saveCart(email, cart);
  },

  updateCartBadge(email) {
    const badge = document.getElementById("nav-cart-badge");
    if (!badge) return;
    const count = this.getCart(email).reduce((sum, i) => sum + i.qty, 0);
    badge.textContent = String(count);
  },

  calculateCartTotals(email) {
    const cart = this.getCart(email);
    const lines = cart
      .map((item) => {
        const tool = this.getToolById(item.toolId);
        if (!tool) return null;
        const lineTotal = tool.price * item.qty;
        return { ...item, tool, lineTotal };
      })
      .filter(Boolean);
    const subtotal = lines.reduce((s, l) => s + l.lineTotal, 0);
    const deliveryCharge = subtotal === 0 || subtotal > 2000 ? 0 : 120;
    const grandTotal = subtotal + deliveryCharge;
    return { lines, subtotal, deliveryCharge, grandTotal };
  },

  getOrders() {
    try {
      return JSON.parse(localStorage.getItem(this.KEYS.ORDERS)) || [];
    } catch (_) {
      return [];
    }
  },

  saveOrders(orders) {
    localStorage.setItem(this.KEYS.ORDERS, JSON.stringify(orders));
  },

  nextOrderId(orders) {
    const maxNum = orders.reduce((m, o) => Math.max(m, Number(String(o.id).replace("OD-", "")) || 1000), 1000);
    return `OD-${maxNum + 1}`;
  },

  // BACKEND HOOK: POST /orders
  placeOrder(email, checkoutDetails) {
    const { lines, subtotal, deliveryCharge, grandTotal } = this.calculateCartTotals(email);
    if (!lines.length) return { ok: false, message: "Your cart is empty." };

    for (const line of lines) {
      if (line.qty > line.tool.stock) {
        return { ok: false, message: `Insufficient stock for ${line.tool.name}.` };
      }
    }

    for (const line of lines) {
      this.adjustStock(line.toolId, -line.qty);
    }

    const orders = this.getOrders();
    const order = {
      id: this.nextOrderId(orders),
      farmerEmail: email,
      date: new Date().toISOString(),
      items: lines.map((l) => ({ toolId: l.toolId, name: l.tool.name, price: l.tool.price, qty: l.qty, lineTotal: l.lineTotal })),
      subtotal,
      deliveryCharge,
      total: grandTotal,
      paymentMethod: checkoutDetails.paymentMethod,
      customer: {
        name: checkoutDetails.name,
        phone: checkoutDetails.phone,
        address: checkoutDetails.address,
        village: checkoutDetails.village,
        district: checkoutDetails.district,
        state: checkoutDetails.state,
        pincode: checkoutDetails.pincode
      },
      status: "Placed"
    };

    orders.unshift(order);
    this.saveOrders(orders);
    this.saveCart(email, []);
    return { ok: true, order };
  },

  // BACKEND HOOK: PUT /admin/orders/<id>/status
  updateOrderStatus(orderId, nextStatus) {
    const orders = this.getOrders();
    const order = orders.find((o) => o.id === orderId);
    if (!order) return false;
    const prevStatus = order.status;
    if (nextStatus === "Cancelled" && prevStatus !== "Cancelled") {
      order.items.forEach((item) => this.adjustStock(item.toolId, item.qty));
    }
    order.status = nextStatus;
    this.saveOrders(orders);
    return true;
  },

  getBookings() {
    try {
      return JSON.parse(localStorage.getItem(this.KEYS.BOOKINGS)) || [];
    } catch (_) {
      return [];
    }
  },

  saveBookings(bookings) {
    localStorage.setItem(this.KEYS.BOOKINGS, JSON.stringify(bookings));
  },

  nextBookingId(bookings) {
    const maxNum = bookings.reduce((m, b) => Math.max(m, Number(String(b.id).replace("BK-", "")) || 1000), 1000);
    return `BK-${maxNum + 1}`;
  },

  dateRange(startDateStr, days) {
    const start = new Date(`${startDateStr}T00:00:00`);
    const dates = [];
    for (let i = 0; i < days; i++) {
      const d = new Date(start);
      d.setDate(start.getDate() + i);
      dates.push(d.toISOString().slice(0, 10));
    }
    return dates;
  },

  getBlockedDates(toolId, ignoreBookingId = null) {
    const bookings = this.getBookings().filter(
      (b) => b.toolId === toolId && b.id !== ignoreBookingId && (b.status === "Approved" || b.status === "Pending")
    );
    const set = new Set();
    bookings.forEach((b) => {
      this.dateRange(b.startDate, b.days).forEach((dt) => set.add(dt));
    });
    return Array.from(set).sort();
  },

  hasApprovedClash(toolId, startDateStr, days, ignoreBookingId = null) {
    const requested = new Set(this.dateRange(startDateStr, days));
    const approved = this.getBookings().filter(
      (b) => b.toolId === toolId && b.id !== ignoreBookingId && b.status === "Approved"
    );
    return approved.some((b) => this.dateRange(b.startDate, b.days).some((dt) => requested.has(dt)));
  },

  // BACKEND HOOK: POST /bookings
  createBooking(email, payload) {
    const tool = this.getToolById(payload.toolId);
    if (!tool || tool.mode === "buy" || tool.stock <= 0) {
      return { ok: false, message: "Equipment is not available for booking." };
    }
    const requestedDates = this.dateRange(payload.startDate, payload.days);
    const blocked = new Set(this.getBlockedDates(payload.toolId));
    if (requestedDates.some((d) => blocked.has(d))) {
      return { ok: false, message: "One or more selected dates are already booked." };
    }

    const rentSubtotal = tool.rentPerDay * payload.days;
    const deposit = Math.round(rentSubtotal * 0.2);
    const deliveryFee = payload.deliveryOption === "Delivery" ? 250 : 0;
    const total = rentSubtotal + deposit + deliveryFee;

    const bookings = this.getBookings();
    const booking = {
      id: this.nextBookingId(bookings),
      farmerEmail: email,
      toolId: tool.id,
      toolName: tool.name,
      date: new Date().toISOString(),
      startDate: payload.startDate,
      days: payload.days,
      deliveryOption: payload.deliveryOption,
      address: payload.address,
      rentPerDay: tool.rentPerDay,
      rentSubtotal,
      deposit,
      deliveryFee,
      total,
      status: "Pending",
      rejectReason: ""
    };

    bookings.unshift(booking);
    this.saveBookings(bookings);
    return { ok: true, booking };
  },

  // BACKEND HOOK: PUT /admin/bookings/<id>/status
  updateBookingStatus(bookingId, nextStatus, rejectReason = "") {
    const bookings = this.getBookings();
    const booking = bookings.find((b) => b.id === bookingId);
    if (!booking) return { ok: false, message: "Booking not found." };

    if (nextStatus === "Approved") {
      if (this.hasApprovedClash(booking.toolId, booking.startDate, booking.days, booking.id)) {
        return { ok: false, message: "Date clash with another approved booking." };
      }
      if (booking.status !== "Approved" && !this.adjustStock(booking.toolId, -1)) {
        return { ok: false, message: "No stock available to approve booking." };
      }
    } else if (nextStatus === "Cancelled" || nextStatus === "Rejected") {
      if (booking.status === "Approved") {
        this.adjustStock(booking.toolId, 1);
      }
      if (nextStatus === "Rejected") booking.rejectReason = rejectReason || "Rejected by admin";
    } else if (nextStatus === "Completed" && booking.status === "Approved") {
      this.adjustStock(booking.toolId, 1);
    }

    booking.status = nextStatus;
    this.saveBookings(bookings);
    return { ok: true };
  },

  exportCsv(filename, headers, rows) {
    const esc = (val) => `"${String(val ?? "").replace(/"/g, '""')}"`;
    const csv = [headers.map(esc).join(","), ...rows.map((r) => r.map(esc).join(","))].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  },

  formatINR(amount) {
    return `₹${Number(amount || 0).toLocaleString("en-IN")}`;
  }
};
