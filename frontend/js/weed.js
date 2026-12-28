/**
 * Smart Farming Assistant - Weed Detection Page Script
 */
document.addEventListener("DOMContentLoaded", () => {
  const session = window.SFA_NAV.requireRole(["farmer", "admin"]);
  if (!session) return;

  const MAX_FILE_SIZE_BYTES = 5 * 1024 * 1024;
  const ALLOWED_TYPES = ["image/jpeg", "image/png", "image/webp"];

  const form = document.getElementById("weed-form");
  const dropZone = document.getElementById("drop-zone");
  const fileInput = document.getElementById("image-input");
  const errorMsg = document.getElementById("error-image");
  const previewBox = document.getElementById("preview-box");
  const previewImg = document.getElementById("preview-img");
  const previewFilename = document.getElementById("preview-filename");
  const removeBtn = document.getElementById("remove-img-btn");
  const placeholder = document.getElementById("weed-placeholder");
  const spinner = document.getElementById("weed-spinner");
  const resultCard = document.getElementById("weed-result");

  let selectedFile = null;
  let previewDataUrl = "";

  function setError(message) { errorMsg.textContent = message; }
  function clearError() { errorMsg.textContent = ""; }

  function resetUpload() {
    selectedFile = null;
    previewDataUrl = "";
    fileInput.value = "";
    previewImg.src = "";
    previewBox.classList.remove("visible");
    clearError();
  }

  function handleFileSelection(file) {
    clearError();
    if (!file) return;
    if (!ALLOWED_TYPES.includes(file.type)) {
      resetUpload();
      setError("Invalid file format. Please upload a JPG, PNG, or WebP image.");
      return;
    }
    if (file.size > MAX_FILE_SIZE_BYTES) {
      resetUpload();
      setError("File is too large. Maximum allowed size is 5 MB.");
      return;
    }
    selectedFile = file;
    const reader = new FileReader();
    reader.onload = (e) => {
      previewDataUrl = e.target.result;
      previewImg.src = previewDataUrl;
      previewFilename.textContent = `${file.name} (${Math.round(file.size / 1024)} KB)`;
      previewBox.classList.add("visible");
    };
    reader.readAsDataURL(file);
  }

  dropZone.addEventListener("click", () => fileInput.click());
  dropZone.addEventListener("keydown", (e) => {
    if (e.key === "Enter" || e.key === " ") { e.preventDefault(); fileInput.click(); }
  });
  fileInput.addEventListener("change", () => {
    if (fileInput.files && fileInput.files[0]) handleFileSelection(fileInput.files[0]);
  });

  ["dragenter", "dragover"].forEach((ev) => dropZone.addEventListener(ev, (e) => { e.preventDefault(); dropZone.classList.add("drag-over"); }));
  ["dragleave", "drop"].forEach((ev) => dropZone.addEventListener(ev, (e) => { e.preventDefault(); dropZone.classList.remove("drag-over"); }));
  dropZone.addEventListener("drop", (e) => { if (e.dataTransfer?.files?.[0]) handleFileSelection(e.dataTransfer.files[0]); });

  removeBtn.addEventListener("click", () => {
    resetUpload();
    resultCard.classList.remove("visible");
    placeholder.style.display = "block";
  });

  function getDemoWeedClassification(file) {
    const lowerName = file.name.toLowerCase();
    if (lowerName.includes("crop") || lowerName.includes("healthy") || lowerName.includes("rice")) {
      return { label: "Healthy Crop Seedling", confidence: 93, advice: "No invasive weed detected. Continue standard irrigation and nutrient schedule." };
    }
    const demoWeeds = [
      { label: "Broadleaf Weed (Amaranthus viridis)", confidence: 89, advice: "Early-stage broadleaf weed detected. Recommend manual hoeing or targeted pre-flowering removal." },
      { label: "Grassy Weed (Echinochloa crus-galli)", confidence: 85, advice: "Barnyard grass signature detected. Inspect field borders and apply selective spot control." }
    ];
    return demoWeeds[file.size % demoWeeds.length];
  }

  form.addEventListener("submit", (event) => {
    event.preventDefault();
    if (!selectedFile) { setError("Please upload a field plant image before submitting."); return; }
    placeholder.style.display = "none";
    resultCard.classList.remove("visible");
    spinner.classList.add("visible");
    const barEl = document.getElementById("weed-confidence-bar");
    barEl.style.width = "0%";
    setTimeout(async () => {
      spinner.classList.remove("visible");
      const body = new FormData(); body.append("image", selectedFile);
      const prediction = await fetch("/api/predict/weed", { method: "POST", headers: { "X-SFA": "1" }, body }).then((r) => r.json()).catch(() => ({ ok: false, message: "Server error." }));
      if (!prediction.ok) { setError(prediction.message); placeholder.style.display = "block"; return; }
      document.getElementById("result-img").src = previewDataUrl;
      document.getElementById("weed-class").textContent = prediction.label;
      document.getElementById("weed-advice").textContent = prediction.advice;
      document.getElementById("weed-confidence-text").textContent = `${prediction.confidence}%`;
      resultCard.classList.add("visible");
      requestAnimationFrame(() => { barEl.style.width = `${prediction.confidence}%`; });
    }, 1000);
  });
});
