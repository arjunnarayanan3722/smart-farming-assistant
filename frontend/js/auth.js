/**
 * Smart Farming Assistant - Client-Side Auth, Farmer Directory & Route Guard
 * DEMO ONLY: Replace with Flask /auth/login, /admin/farmers, and session verification.
 */
window.SFA_AUTH = {
  SESSION_KEY: "sfa-session",
  FARMERS_KEY: "sfa-farmers",

  getFarmers() {
    try {
      const raw = localStorage.getItem(this.FARMERS_KEY);
      if (raw) return JSON.parse(raw);
    } catch (_) {}
    const seeded = [
      { id: "FM-101", name: "Arjun Nair", email: "farmer@example.com", phone: "9876543210", village: "Palakkad", active: true }
    ];
    localStorage.setItem(this.FARMERS_KEY, JSON.stringify(seeded));
    return seeded;
  },

  saveFarmers(farmers) {
    localStorage.setItem(this.FARMERS_KEY, JSON.stringify(farmers));
  },

  // BACKEND HOOK: POST /admin/farmers
  addFarmer({ name, email, phone, village }) {
    const cleanEmail = (email || "").trim().toLowerCase();
    const farmers = this.getFarmers();
    if (farmers.some((f) => f.email === cleanEmail)) {
      return { ok: false, message: "A farmer with this email already exists." };
    }
    const nextNum = farmers.reduce((m, f) => Math.max(m, Number(String(f.id).replace("FM-", "")) || 100), 100) + 1;
    const farmer = {
      id: `FM-${nextNum}`,
      name: (name || "").trim(),
      email: cleanEmail,
      phone: (phone || "").trim(),
      village: (village || "").trim(),
      active: true
    };
    farmers.unshift(farmer);
    this.saveFarmers(farmers);
    return { ok: true, farmer };
  },

  getSession() {
    try {
      return JSON.parse(localStorage.getItem(this.SESSION_KEY));
    } catch (_) {
      return null;
    }
  },

  // BACKEND HOOK: POST /auth/login
  login({ name, email, role }) {
    const cleanRole = role === "admin" ? "admin" : "farmer";
    const cleanEmail = (email || "").trim().toLowerCase();

    if (cleanRole === "farmer") {
      const match = this.getFarmers().find((f) => f.email === cleanEmail);
      if (!match) {
        return { ok: false, message: "Farmer account not found. Ask an admin to add your email." };
      }
      if (!match.active) {
        return { ok: false, message: "This farmer account is inactive." };
      }
      const session = {
        name: (name || "").trim() || match.name,
        email: match.email,
        role: "farmer",
        loggedInAt: new Date().toISOString()
      };
      localStorage.setItem(this.SESSION_KEY, JSON.stringify(session));
      return { ok: true, session };
    }

    const session = {
      name: (name || "").trim() || "Store Admin",
      email: cleanEmail || "admin@example.com",
      role: "admin",
      loggedInAt: new Date().toISOString()
    };
    localStorage.setItem(this.SESSION_KEY, JSON.stringify(session));
    return { ok: true, session };
  },

  // BACKEND HOOK: POST /auth/logout
  logout() {
    localStorage.removeItem(this.SESSION_KEY);
    window.location.replace("login.html");
  },

  requireRole(allowedRoles) {
    const session = this.getSession();
    if (!session) {
      window.location.replace("login.html");
      return null;
    }
    if (session.role === "admin") return session;
    if (!allowedRoles.includes(session.role)) {
      window.location.replace("index.html");
      return null;
    }
    return session;
  }
};
