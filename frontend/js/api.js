// Replaces the localStorage demo logic with calls to the Flask backend.
(() => {
  const call = (url, method = "GET", data) => {
    const x = new XMLHttpRequest();
    x.open(method, "/api/" + url, false);
    x.setRequestHeader("X-SFA", "1");
    if (data) x.setRequestHeader("Content-Type", "application/json");
    x.send(data ? JSON.stringify(data) : null);
    try { return JSON.parse(x.responseText); } catch (_) { return { ok: false, message: "Server error." }; }
  };
  const list = (u) => { const r = call(u); return Array.isArray(r) ? r : []; };
  const A = window.SFA_AUTH, S = window.SFA_STORE;
  if (A) {
    if (A.getSession() && !call("me").session) localStorage.removeItem(A.SESSION_KEY);
    A.login = (d) => { const r = call("login", "POST", { ...d, password: document.getElementById("password")?.value }); if (r.ok) localStorage.setItem(A.SESSION_KEY, JSON.stringify(r.session)); return r; };
    const out = A.logout.bind(A);
    A.logout = () => { call("logout", "POST"); out(); };
    A.getFarmers = () => list("farmers");
    A.saveFarmers = (l) => call("farmers", "PUT", { list: l });
    A.addFarmer = (f) => call("farmers", "POST", f);
  }
  if (S) {
    S.getTools = () => list("tools");
    S.saveTools = (l) => call("tools", "PUT", { list: l });
    S.getOrders = () => list("orders");
    S.getBookings = () => list("bookings");
    S.resetDemoData = () => call("reset", "POST");
    S.placeOrder = (email, details) => { const r = call("orders", "POST", { items: S.getCart(email), details }); if (r.ok) S.saveCart(email, []); return r; };
    S.createBooking = (_, p) => call("bookings", "POST", p);
    const set = (kind, id, status, reason) => { const r = call(`${kind}/${id}/status`, "PUT", { status, reason }); if (!r.ok) alert(r.message); return r; };
    S.updateOrderStatus = (id, s) => set("orders", id, s).ok;
    S.updateBookingStatus = (id, s, why) => set("bookings", id, s, why);
  }
  window.SFA_API = call;
})();
