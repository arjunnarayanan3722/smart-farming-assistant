/**
 * Smart Farming Assistant - Shared UI, Weather Telemetry, Phone/Desktop Toggle & Role Navbar
 */

window.SFA_WEATHER = {
  stations: {
    keralam: { name: "Keralam (Regional)", icon: "⛅", temp: 31, feelsLike: 33, condition: "Mostly Cloudy", humidity: 50, rainfall: 95, wind: "2 mph NW", rainChance: 9, advisory: "Dry, warm daytime conditions—suitable for foliar spraying and fertilizer application." },
    palakkad: { name: "Palakkad, Kerala", icon: "☀️", temp: 33, feelsLike: 35, condition: "Partly Sunny", humidity: 46, rainfall: 70, wind: "4 mph W", rainChance: 5, advisory: "High daytime evaporation—schedule paddy irrigation for early morning or late evening." },
    mandya: { name: "Mandya, Karnataka", icon: "🌤️", temp: 28, feelsLike: 29, condition: "Clear & Breezy", humidity: 54, rainfall: 110, wind: "6 mph NE", rainChance: 10, advisory: "Ideal temperature window for sugarcane intercultural operations and weed scouting." },
    thanjavur: { name: "Thanjavur, Tamil Nadu", icon: "⛅", temp: 30, feelsLike: 32, condition: "Scattered Clouds", humidity: 62, rainfall: 145, wind: "5 mph NE", rainChance: 15, advisory: "Moderate humidity—monitor lower paddy leaves for early fungal spots." }
  },
  getCurrent() {
    try {
      const saved = JSON.parse(localStorage.getItem("sfa-live-weather"));
      if (saved && typeof saved.temperature === "number") return saved;
    } catch (_) {}
    const def = this.stations.keralam;
    return { stationKey: "keralam", stationName: def.name, temperature: def.temp, humidity: def.humidity, rainfall: def.rainfall, updatedAt: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) };
  },
  save(payload) {
    localStorage.setItem("sfa-live-weather", JSON.stringify(payload));
  }
};

window.SFA_NAV = {
  getSession() {
    if (window.SFA_AUTH && typeof window.SFA_AUTH.getSession === "function") {
      return window.SFA_AUTH.getSession();
    }
    try {
      return JSON.parse(localStorage.getItem("sfa-session"));
    } catch (_) {
      return null;
    }
  },
  requireRole(allowedRoles) {
    if (window.SFA_AUTH && typeof window.SFA_AUTH.requireRole === "function") {
      return window.SFA_AUTH.requireRole(allowedRoles);
    }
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
  },
  syncNavbar() {
    const navLinks = document.getElementById("nav-links");
    const controls = document.querySelector(".nav-controls");
    const session = this.getSession();
    const currentPage = window.location.pathname.split("/").pop() || "index.html";

    if (navLinks) {
      navLinks.querySelectorAll("[data-dynamic-nav]").forEach((el) => el.remove());

      if (session) {
        const toolsLi = document.createElement("li");
        toolsLi.setAttribute("data-dynamic-nav", "true");
        toolsLi.innerHTML = `<a href="tools.html" class="${["tools.html", "tool-details.html", "cart.html"].includes(currentPage) ? "active" : ""}">Tool Store</a>`;
        const aboutLi = navLinks.querySelector('a[href="about.html"]')?.parentElement;
        navLinks.insertBefore(toolsLi, aboutLi || null);

        if (session.role === "admin") {
          const adminLi = document.createElement("li");
          adminLi.setAttribute("data-dynamic-nav", "true");
          adminLi.innerHTML = `<a href="admin-tools.html" class="${currentPage === "admin-tools.html" ? "active" : ""}">Manage Tools</a>`;
          navLinks.insertBefore(adminLi, aboutLi || null);
        }
      }
    }

    if (controls) {
      let cartLink = controls.querySelector("#nav-cart-link");
      let logoutBtn = controls.querySelector("#nav-logout-btn");

      if (session) {
        if (!cartLink) {
          cartLink = document.createElement("a");
          cartLink.id = "nav-cart-link";
          cartLink.href = "cart.html";
          cartLink.className = "icon-btn cart-btn";
          cartLink.setAttribute("aria-label", "Shopping cart");
          cartLink.innerHTML = `🛒<span class="cart-badge" id="nav-cart-badge" aria-live="polite">0</span>`;
          controls.prepend(cartLink);
        }
        if (window.SFA_STORE) {
          window.SFA_STORE.updateCartBadge(session.email);
        }
        if (!logoutBtn) {
          logoutBtn = document.createElement("button");
          logoutBtn.id = "nav-logout-btn";
          logoutBtn.type = "button";
          logoutBtn.className = "icon-btn mode-btn";
          logoutBtn.textContent = "Logout";
          logoutBtn.addEventListener("click", () => {
            if (window.SFA_AUTH) window.SFA_AUTH.logout();
            else { localStorage.removeItem("sfa-session"); window.location.replace("login.html"); }
          });
          controls.appendChild(logoutBtn);
        }
      } else {
        if (cartLink) cartLink.remove();
        if (logoutBtn) logoutBtn.remove();
      }
    }
  }
};

document.addEventListener("DOMContentLoaded", () => {
  // 1. Light / Dark Theme Persistence
  const themeToggleBtn = document.getElementById("theme-toggle");
  const rootEl = document.documentElement;
  const savedTheme = localStorage.getItem("sfa-theme");

  const applyTheme = (theme) => {
    if (theme === "dark") {
      rootEl.setAttribute("data-theme", "dark");
      if (themeToggleBtn) themeToggleBtn.textContent = "☀️";
    } else {
      rootEl.removeAttribute("data-theme");
      if (themeToggleBtn) themeToggleBtn.textContent = "🌙";
    }
  };

  if (savedTheme) applyTheme(savedTheme);
  else if (window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches) applyTheme("dark");

  if (themeToggleBtn) {
    themeToggleBtn.addEventListener("click", () => {
      const nextTheme = rootEl.getAttribute("data-theme") === "dark" ? "light" : "dark";
      applyTheme(nextTheme);
      localStorage.setItem("sfa-theme", nextTheme);
    });
  }

  // 2. Desktop / Phone Mode Switch Persistence
  const viewModeBtn = document.getElementById("view-mode-toggle");
  const applyViewMode = (mode) => {
    if (mode === "phone") {
      document.body.classList.add("phone-mode");
      if (viewModeBtn) viewModeBtn.textContent = "🖥️ Desktop Mode";
    } else {
      document.body.classList.remove("phone-mode");
      if (viewModeBtn) viewModeBtn.textContent = "📱 Phone Mode";
    }
  };

  applyViewMode(localStorage.getItem("sfa-view-mode") || "desktop");
  if (viewModeBtn) {
    viewModeBtn.addEventListener("click", () => {
      const nextMode = document.body.classList.contains("phone-mode") ? "desktop" : "phone";
      applyViewMode(nextMode);
      localStorage.setItem("sfa-view-mode", nextMode);
    });
  }

  // 3. Mobile Hamburger Menu
  const menuToggleBtn = document.getElementById("menu-toggle");
  const navLinks = document.getElementById("nav-links");
  if (menuToggleBtn && navLinks) {
    menuToggleBtn.addEventListener("click", () => {
      const isOpen = navLinks.classList.toggle("open");
      menuToggleBtn.setAttribute("aria-expanded", String(isOpen));
      menuToggleBtn.textContent = isOpen ? "✕" : "☰";
    });
  }

  window.SFA_NAV.syncNavbar();
});
