/**
 * Smart Farming Assistant - Crop Recommendation Page Script
 * Auto-fills temperature, humidity, and rainfall from Live Field Weather.
 */
document.addEventListener("DOMContentLoaded", () => {
  const session = window.SFA_NAV.requireRole(["farmer", "admin"]);
  if (!session) return;

  const form = document.getElementById("crop-form");
  const resetBtn = document.getElementById("reset-crop-form");
  const resyncBtn = document.getElementById("resync-weather-btn");
  const syncText = document.getElementById("weather-sync-text");
  const presetChips = document.querySelectorAll(".preset-chip");
  const placeholder = document.getElementById("crop-placeholder");
  const spinner = document.getElementById("crop-spinner");
  const resultCard = document.getElementById("crop-result");

  const weatherFields = ["temperature", "humidity", "rainfall"];

  const soilPresets = {
    paddy: { N: 88, P: 46, K: 42, ph: 6.4, temperature: 26.5, humidity: 82, rainfall: 215 },
    wheat: { N: 65, P: 52, K: 38, ph: 6.8, temperature: 18.0, humidity: 58, rainfall: 75 },
    cotton: { N: 115, P: 48, K: 55, ph: 7.2, temperature: 29.0, humidity: 64, rainfall: 95 },
    maize: { N: 75, P: 45, K: 35, ph: 6.3, temperature: 24.5, humidity: 68, rainfall: 125 }
  };

  const fieldRules = {
    N: { label: "Nitrogen (N)", min: 0, max: 140 },
    P: { label: "Phosphorus (P)", min: 5, max: 145 },
    K: { label: "Potassium (K)", min: 5, max: 205 },
    ph: { label: "Soil pH", min: 3.5, max: 9.5 },
    temperature: { label: "Temperature", min: 8, max: 45 },
    humidity: { label: "Humidity", min: 14, max: 100 },
    rainfall: { label: "Rainfall", min: 20, max: 300 }
  };

  function clearActivePreset() {
    presetChips.forEach((chip) => chip.classList.remove("active"));
  }

  function showFieldError(fieldName, message) {
    const input = document.getElementById(fieldName);
    const errorSpan = document.getElementById(`error-${fieldName}`);
    if (input) input.classList.add("input-error");
    if (errorSpan) errorSpan.textContent = message;
  }

  function clearFieldError(fieldName) {
    const input = document.getElementById(fieldName);
    const errorSpan = document.getElementById(`error-${fieldName}`);
    if (input) input.classList.remove("input-error");
    if (errorSpan) errorSpan.textContent = "";
  }

  function applyLiveWeatherToForm() {
    const live = window.SFA_WEATHER.getCurrent();
    document.getElementById("temperature").value = live.temperature;
    document.getElementById("humidity").value = live.humidity;
    document.getElementById("rainfall").value = live.rainfall;
    weatherFields.forEach(clearFieldError);
    if (syncText) {
      syncText.textContent = `📡 Auto-filled from ${live.stationName} (${live.temperature}°C, ${live.humidity}% humidity, ${live.rainfall} mm)`;
    }
  }

  applyLiveWeatherToForm();

  window.addEventListener("storage", (e) => {
    if (e.key === "sfa-live-weather") {
      clearActivePreset();
      applyLiveWeatherToForm();
    }
  });

  if (resyncBtn) {
    resyncBtn.addEventListener("click", () => {
      clearActivePreset();
      applyLiveWeatherToForm();
    });
  }

  presetChips.forEach((chip) => {
    chip.addEventListener("click", () => {
      const values = soilPresets[chip.dataset.preset];
      if (!values) return;
      clearActivePreset();
      chip.classList.add("active");
      Object.entries(values).forEach(([key, val]) => {
        const input = document.getElementById(key);
        if (input) { input.value = val; clearFieldError(key); }
      });
      if (syncText) {
        syncText.textContent = `🧪 Using "${chip.textContent.trim()}" preset climate values (click Re-sync Weather for live station data)`;
      }
    });
  });

  if (resetBtn) {
    resetBtn.addEventListener("click", () => {
      form.reset();
      clearActivePreset();
      Object.keys(fieldRules).forEach(clearFieldError);
      applyLiveWeatherToForm();
      resultCard.classList.remove("visible");
      spinner.classList.remove("visible");
      placeholder.style.display = "block";
    });
  }

  Object.keys(fieldRules).forEach((fieldName) => {
    const input = document.getElementById(fieldName);
    input.addEventListener("input", () => {
      clearFieldError(fieldName);
      clearActivePreset();
      if (weatherFields.includes(fieldName) && syncText) {
        syncText.textContent = "✏️ Manual weather override active (click Re-sync Weather to restore live readings)";
      }
    });
  });

  function validateForm() {
    let isValid = true;
    const payload = {};
    for (const [name, rule] of Object.entries(fieldRules)) {
      const rawValue = document.getElementById(name).value.trim();
      const numValue = Number(rawValue);
      if (rawValue === "" || Number.isNaN(numValue)) {
        showFieldError(name, `${rule.label} is required.`);
        isValid = false;
      } else if (numValue < rule.min || numValue > rule.max) {
        showFieldError(name, `Enter a value between ${rule.min} and ${rule.max}.`);
        isValid = false;
      } else {
        clearFieldError(name);
        payload[name] = numValue;
      }
    }
    return isValid ? payload : null;
  }

  function getDemoCropPrediction(data) {
    if (data.rainfall > 160 && data.humidity > 70) {
      return [
        { name: "Rice", probability: 86, note: "High rainfall and warm humidity strongly favor paddy cultivation." },
        { name: "Jute", probability: 64, note: "Well-suited to alluvial moisture and humid conditions." },
        { name: "Coconut", probability: 48, note: "Thrives in high-rainfall tropical zones with balanced K." }
      ];
    }
    if (data.temperature < 22 && data.rainfall < 110) {
      return [
        { name: "Wheat", probability: 89, note: "Cooler temperatures and moderate moisture match wheat requirements." },
        { name: "Chickpea", probability: 71, note: "Performs well in low-to-moderate rainfall with neutral soil pH." },
        { name: "Mustard", probability: 53, note: "Strong secondary winter crop option for your NPK profile." }
      ];
    }
    if (data.N > 90 && data.K > 45) {
      return [
        { name: "Cotton", probability: 84, note: "High nitrogen and potassium availability support boll development." },
        { name: "Maize", probability: 69, note: "Responsive to nitrogen-rich soils under warm temperatures." },
        { name: "Banana", probability: 52, note: "Benefits from elevated potassium levels and steady warmth." }
      ];
    }
    return [
      { name: "Maize", probability: 82, note: "Balanced soil nutrients and moderate climate suit hybrid maize." },
      { name: "Groundnut", probability: 67, note: "Adapts well to slightly acidic-to-neutral pH levels." },
      { name: "Pigeon Pea", probability: 49, note: "Resilient legume option that naturally enriches soil nitrogen." }
    ];
  }

  function renderCropResult(predictions) {
    const bestCrop = predictions[0];
    document.getElementById("best-crop-name").textContent = bestCrop.name;
    document.getElementById("best-crop-note").textContent = bestCrop.note;
    const barsContainer = document.getElementById("crop-bars");
    barsContainer.innerHTML = "";
    predictions.forEach((item) => {
      const row = document.createElement("div");
      row.innerHTML = `<div class="bar-label-row"><span>${item.name}</span><span>${item.probability}%</span></div><div class="bar-track"><div class="bar-fill" data-target="${item.probability}"></div></div>`;
      barsContainer.appendChild(row);
    });
    resultCard.classList.add("visible");
    requestAnimationFrame(() => {
      barsContainer.querySelectorAll(".bar-fill").forEach((bar) => { bar.style.width = `${bar.dataset.target}%`; });
    });
  }

  form.addEventListener("submit", (event) => {
    event.preventDefault();
    const payload = validateForm();
    if (!payload) return;
    placeholder.style.display = "none";
    resultCard.classList.remove("visible");
    spinner.classList.add("visible");
    setTimeout(() => {
      spinner.classList.remove("visible");
      const r = window.SFA_API("predict/crop", "POST", payload);
      if (r.ok) renderCropResult(r.result); else { alert(r.message); placeholder.style.display = "block"; }
    }, 1000);
  });
});
