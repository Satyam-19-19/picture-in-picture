const { ipcRenderer } = require("electron");

const urlInput = document.getElementById("urlInput");
const goBtn = document.getElementById("goBtn");
const refreshBtn = document.getElementById("refreshBtn");
const browserBtn = document.getElementById("browserBtn");

const zoomInBtn = document.getElementById("zoomInBtn");
const zoomOutBtn = document.getElementById("zoomOutBtn");
const resetZoomBtn = document.getElementById("resetZoomBtn");

const zoomLabel = document.getElementById("zoomLabel");

const devicePreset = document.getElementById("devicePreset");

const screenshotBtn = document.getElementById("screenshotBtn");

const opacityRange = document.getElementById("opacityRange");

const clickThroughBtn = document.getElementById("clickThroughBtn");

const statusText = document.getElementById("statusText");

const iframe = document.getElementById("previewFrame");

let currentUrl = "";
let currentZoom = 1;
let clickThrough = false;

function setStatus(message) {
  statusText.textContent = message;
}

function loadUrl(url) {
  if (!url) return;

  if (!/^https?:\/\//i.test(url)) {
    url = "http://" + url;
  }

  currentUrl = url;

  urlInput.value = url;

  iframe.src = url;

  setStatus(`Loaded: ${url}`);

  ipcRenderer.send("pip-save-url", url);
}

function refreshPage() {
  try {
    iframe.contentWindow.location.reload();
  } catch {
    iframe.src = iframe.src;
  }
}

function updateZoom() {
  iframe.style.transform = `scale(${currentZoom})`;

  iframe.style.transformOrigin = "top left";

  zoomLabel.textContent = `${Math.round(currentZoom * 100)}%`;

  ipcRenderer.send("pip-save-zoom", currentZoom);
}

zoomInBtn.addEventListener("click", () => {
  currentZoom += 0.1;

  if (currentZoom > 3) {
    currentZoom = 3;
  }

  updateZoom();
});

zoomOutBtn.addEventListener("click", () => {
  currentZoom -= 0.1;

  if (currentZoom < 0.5) {
    currentZoom = 0.5;
  }

  updateZoom();
});

resetZoomBtn.addEventListener("click", () => {
  currentZoom = 1;
  updateZoom();
});

goBtn.addEventListener("click", () => {
  loadUrl(urlInput.value.trim());
});

refreshBtn.addEventListener("click", refreshPage);

browserBtn.addEventListener("click", () => {
  if (!currentUrl) return;

  ipcRenderer.send("pip-open-browser", currentUrl);
});

urlInput.addEventListener("keydown", (event) => {
  if (event.key === "Enter") {
    loadUrl(urlInput.value.trim());
  }
});

devicePreset.addEventListener("change", () => {
  if (!devicePreset.value) return;

  const [width, height] = devicePreset.value.split("x").map(Number);

  window.resizeTo(width, height + 100);

  setStatus(`Preset: ${width} × ${height}`);
});

opacityRange.addEventListener("input", () => {
  const value = Number(opacityRange.value) / 100;

  ipcRenderer.send("pip-set-opacity", value);
});

clickThroughBtn.addEventListener("click", () => {
  clickThrough = !clickThrough;

  clickThroughBtn.classList.toggle("active", clickThrough);

  ipcRenderer.send("pip-set-click-through", clickThrough);
});

screenshotBtn.addEventListener("click", () => {
  setStatus("Screenshot feature coming soon");
});

window.addEventListener("keydown", (event) => {
  if (event.ctrlKey && event.key === "r") {
    event.preventDefault();
    refreshPage();
  }

  if (event.ctrlKey && event.key === "l") {
    event.preventDefault();

    urlInput.focus();
    urlInput.select();
  }

  if (event.ctrlKey && event.key === "+") {
    event.preventDefault();

    currentZoom += 0.1;

    updateZoom();
  }

  if (event.ctrlKey && event.key === "-") {
    event.preventDefault();

    currentZoom -= 0.1;

    updateZoom();
  }
});

ipcRenderer.on("restore-state", (event, state) => {
  if (state.url) {
    loadUrl(state.url);
  }

  if (state.zoom) {
    currentZoom = state.zoom;

    updateZoom();
  }
});

ipcRenderer.on("server-found", (event, url) => {
  if (!currentUrl || iframe.src === "about:blank") {
    loadUrl(url);
  }
});

setStatus("Waiting for preview...");
