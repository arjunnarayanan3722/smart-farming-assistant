/**
 * Smart Farming Assistant - Yield Prediction Page Script
 */
document.addEventListener("DOMContentLoaded", () => {
  const session = window.SFA_NAV.requireRole(["farmer", "admin"]);
  if (!session) return;

  const stateDistrictData = {
    Kerala: ["Palakkad", "Thrissur", "Wayanad", "Alappuzha"],
    Karnataka: ["Mandya", "Belagavi", "Mysuru", "Dharwad"],
    "Tamil Nadu": ["Thanjavur", "Coimbatore", "Erode", "Madurai"]
  };

  const baseCropYield = { Rice: 3.4, Wheat: 3.1, Maize: 4.2, Coconut: 6.8, Sugarcane: 72.0, Cotton: 1.9 };

  const stateSelect = document.getElementById("state");
  const districtSelect = document.getElementById("district");
  const form = document.getElementById("yield-form");
  const placeholder = document.getElementById("yield-placeholder");
  const spinner = document.getElementById("yield-spinner");
  const resultCard = document.getElementById("yield-result");

  Object.keys(stateDistrictData).forEach((stateName) => {
    const opt = document.createElement("option");
    opt.value = stateName;
    opt.textContent = stateName;
    stateSelect.appendChild(opt);
  });

  stateSelect.addEventListener("change", () => {
    const selectedState = stateSelect.value;
    clearError("state");
    clearError("district");
    districtSelect.innerHTML = "";
    if (!selectedState) {
      districtSelect.disabled = true;
      districtSelect.innerHTML = `<option value="">-- Select State First --</option>`;
      return;
    }
    districtSelect.disabled = false;
    districtSelect.innerHTML = `<option value="">-- Select District --</option>`;
    stateDistrictData[selectedState].forEach((districtName) => {
      const opt = document.createElement("option");
      opt.value = districtName;
      opt.textContent = districtName;
      districtSelect.appendChild(opt);
    });
  });

  function showError(id, msg) {
    const el = document.getElementById(id);
    const err = document.getElementById(`error-${id}`);
    if (el) el.classList.add("input-error");
    if (err) err.textContent = msg;
  }

  function clearError(id) {
    const el = document.getElementById(id);
    const err = document.getElementById(`error-${id}`);
    if (el) el.classList.remove("input-error");
    if (err) err.textContent = "";
  }

  ["district", "season", "crop", "year", "area"].forEach((id) => {
    const el = document.getElementById(id);
    el.addEventListener("input", () => clearError(id));
    el.addEventListener("change", () => clearError(id));
  });

  function validateForm() {
    let valid = true;
    const state = stateSelect.value;
    const district = districtSelect.value;
    const season = document.getElementById("season").value;
    const crop = document.getElementById("crop").value;
    const yearRaw = document.getElementById("year").value.trim();
    const areaRaw = document.getElementById("area").value.trim();

    if (!state) { showError("state", "Please select a state."); valid = false; }
    if (!district) { showError("district", "Please select a district."); valid = false; }
    if (!season) { showError("season", "Please choose a cropping season."); valid = false; }
    if (!crop) { showError("crop", "Please choose a crop."); valid = false; }

    const year = Number(yearRaw);
    if (!yearRaw || Number.isNaN(year) || year < 2000 || year > 2030) {
      showError("year", "Enter a valid year between 2000 and 2030.");
      valid = false;
    }

    const area = Number(areaRaw);
    if (!areaRaw || Number.isNaN(area) || area < 0.1 || area > 10000) {
      showError("area", "Enter cultivated area between 0.1 and 10,000 ha.");
      valid = false;
    }

    return valid ? { state, district, season, crop, year, area } : null;
  }

  function getDemoYieldForecast(data) {
    const base = baseCropYield[data.crop] || 3.0;
    const seasonFactor = data.season === "Kharif" ? 1.06 : data.season === "Rabi" ? 1.02 : 0.96;
    const districtOffset = (data.district.length % 5) * 0.03;
    const yieldPerHa = Number((base * seasonFactor + districtOffset).toFixed(2));
    const totalTonnes = Number((yieldPerHa * data.area).toFixed(2));
    return { yieldPerHa, totalTonnes };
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
      const r = window.SFA_API("predict/yield", "POST", payload);
      if (!r.ok) { alert(r.message); placeholder.style.display = "block"; return; }
      const { yieldPerHa, total: totalTonnes, unit } = r;
      document.getElementById("predicted-yield-rate").textContent = `${yieldPerHa} ${unit} / ha`;
      document.getElementById("total-production").textContent = `${totalTonnes.toLocaleString()} ${unit}`;
      document.getElementById("yield-summary-text").textContent = `Estimated for ${payload.area} ha of ${payload.crop} in ${payload.district}, ${payload.state} (${r.season} ${payload.year}).`;
      resultCard.classList.add("visible");
    }, 1000);
  });
});
