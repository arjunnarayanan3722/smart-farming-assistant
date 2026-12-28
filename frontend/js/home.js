/**
 * Smart Farming Assistant - Home Page Weather Widget & Side Tool Store Drawer
 */
document.addEventListener("DOMContentLoaded", () => {
  const session = window.SFA_NAV.requireRole(["farmer", "admin"]);
  if (!session) return;

  const stationSelect = document.getElementById("weather-station");
  const refreshBtn = document.getElementById("refresh-weather-btn");
  const weatherBody = document.getElementById("weather-body");

  const stations = window.SFA_WEATHER.stations;
  const existing = window.SFA_WEATHER.getCurrent();
  if (existing && stations[existing.stationKey]) {
    stationSelect.value = existing.stationKey;
  }

  function formatCurrentTime() {
    return new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  }

  function renderWeather(stationKey, addMicroVariation = false) {
    const data = stations[stationKey] || stations.keralam;
    const tempOffset = addMicroVariation ? (Math.random() > 0.5 ? 1 : 0) : 0;
    const humOffset = addMicroVariation ? Math.floor(Math.random() * 3) - 1 : 0;
    const rainOffset = addMicroVariation ? Math.floor(Math.random() * 5) - 2 : 0;

    const liveTemp = data.temp + tempOffset;
    const liveHumidity = data.humidity + humOffset;
    const liveRainfall = Math.max(20, data.rainfall + rainOffset);
    const timestamp = formatCurrentTime();

    document.getElementById("weather-icon").textContent = data.icon;
    document.getElementById("weather-temp").textContent = `${liveTemp}°C`;
    document.getElementById("weather-condition").textContent = `${data.condition} • Feels like ${data.feelsLike + tempOffset}°C`;
    document.getElementById("weather-humidity").textContent = `${liveHumidity}%`;
    document.getElementById("weather-wind").textContent = data.wind;
    document.getElementById("weather-rain").textContent = `${data.rainChance}%`;
    document.getElementById("weather-tip").innerHTML = `<strong>Field Advisory:</strong> ${data.advisory}`;
    document.getElementById("weather-updated").textContent = `Updated at ${timestamp}`;

    window.SFA_WEATHER.save({
      stationKey,
      stationName: data.name,
      temperature: liveTemp,
      humidity: liveHumidity,
      rainfall: liveRainfall,
      updatedAt: timestamp
    });
  }

  renderWeather(stationSelect.value, false);
  stationSelect.addEventListener("change", () => renderWeather(stationSelect.value, false));
  refreshBtn.addEventListener("click", () => {
    weatherBody.style.opacity = "0.5";
    setTimeout(() => {
      renderWeather(stationSelect.value, true);
      weatherBody.style.opacity = "1";
    }, 350);
  });

  // Side Tool Store text-only trigger & drawer
  const toggleBtn = document.getElementById("side-store-toggle");
  const backdrop = document.getElementById("side-store-backdrop");
  const closeBtn = document.getElementById("close-side-store");
  const listEl = document.getElementById("side-store-list");

  if (toggleBtn && backdrop && listEl && window.SFA_STORE) {
    toggleBtn.replaceChildren(document.createTextNode("Tool Store"));

    const renderSideList = () => {
      const tools = window.SFA_STORE.getTools().slice(0, 5);
      listEl.innerHTML = tools.map((t) => `
        <div class="card" style="padding:0.9rem;">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:0.5rem;">
            <strong>${t.image} ${t.name}</strong>
            <span class="stock-badge ${t.stock === 0 ? "out" : t.stock <= 5 ? "low" : ""}">${t.stock} left</span>
          </div>
          <p style="font-size:0.85rem;color:var(--text-secondary);margin:0.35rem 0 0.65rem;">${t.mode === "book" ? `${window.SFA_STORE.formatINR(t.rentPerDay)}/day` : window.SFA_STORE.formatINR(t.price)}</p>
          <a href="tool-details.html?id=${t.id}" class="btn btn-outline" style="padding:0.4rem 0.85rem;font-size:0.85rem;">View details</a>
        </div>
      `).join("");
    };

    toggleBtn.addEventListener("click", () => {
      renderSideList();
      backdrop.classList.add("open");
      toggleBtn.setAttribute("aria-expanded", "true");
    });

    const closeDrawer = () => {
      backdrop.classList.remove("open");
      toggleBtn.setAttribute("aria-expanded", "false");
    };

    if (closeBtn) closeBtn.addEventListener("click", closeDrawer);
    backdrop.addEventListener("click", (e) => { if (e.target === backdrop) closeDrawer(); });
  }
});
