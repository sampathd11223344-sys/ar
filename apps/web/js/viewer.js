/* Model viewer page logic.
   Supports clean URLs  /m/<id>  (via server/vercel rewrite) and  /m.html?id=<id>. */

function absUrl(path) {
  return new URL(path, window.location.href).href;
}

function getModelId() {
  const q = new URLSearchParams(window.location.search).get("id");
  if (q) return q;
  const m = window.location.pathname.match(/\/m\/([^/]+)\/?$/);
  return m ? decodeURIComponent(m[1]) : null;
}

function ensureModal() {
  if (document.getElementById("qr-modal")) return;
  const bg = document.createElement("div");
  bg.className = "modal-bg";
  bg.id = "qr-modal";
  bg.innerHTML = `
    <div class="modal">
      <h3 id="qr-title">Scan to view in AR</h3>
      <div class="qr-box"><canvas id="qr-canvas"></canvas></div>
      <div class="url-text" id="qr-url"></div>
      <div class="close-row"><button class="btn secondary" id="qr-close">Close</button></div>
    </div>`;
  document.body.appendChild(bg);
  bg.addEventListener("click", (e) => { if (e.target === bg) bg.classList.remove("open"); });
  bg.querySelector("#qr-close").addEventListener("click", () => bg.classList.remove("open"));
}

function showQR(title, url) {
  ensureModal();
  document.getElementById("qr-title").textContent = title;
  document.getElementById("qr-url").textContent = url;
  const canvas = document.getElementById("qr-canvas");
  QRCode.toCanvas(canvas, url, { width: 232, margin: 1, color: { dark: "#17233d", light: "#ffffff" } })
    .then(() => document.getElementById("qr-modal").classList.add("open"))
    .catch((err) => alert("QR error: " + err));
}

async function loadViewer() {
  const status = document.getElementById("vstatus");
  const mv = document.getElementById("mv");

  const showStatus = (msg, isErr) => {
    status.textContent = msg;
    status.classList.add("show");
    status.classList.toggle("err", !!isErr);
  };

  // Diagnostic: did the model-viewer component register at all?
  if (!window.customElements || !customElements.get("model-viewer")) {
    showStatus("3D viewer library failed to load (vendor/model-viewer.min.js). " +
      "Please refresh, or open this page in a modern browser.", true);
    return;
  }

  const id = getModelId();
  if (!id) {
    showStatus("No model id in the URL. Go back to the gallery and pick a model.", true);
    return;
  }

  let model;
  try {
    const res = await fetch("data/models.json");
    const data = await res.json();
    model = data.models.find((m) => m.id === id);
    if (!model) throw new Error("Unknown model id: " + id);
  } catch (err) {
    showStatus("Error: " + err.message, true);
    return;
  }

  document.title = model.name + " — AR view";
  document.getElementById("vname").textContent = "🧊 " + model.name;
  document.getElementById("vtitle").textContent = model.name;
  document.getElementById("vnote").textContent = model.note || "";

  const src = "models/" + model.id + ".glb";
  mv.setAttribute("src", src);
  if (model.animated) mv.setAttribute("autoplay", "");

  const pageUrl = absUrl("m.html?id=" + encodeURIComponent(model.id));

  document.getElementById("btn-ar").addEventListener("click", () => {
    try { mv.activateAR(); }
    catch (e) { showStatus("AR is not available on this device/browser. Open on a phone with ARCore (Android) or Quick Look (iPhone).", true); }
  });
  document.getElementById("btn-qr").addEventListener("click", () =>
    showQR(model.name + " — scan to view in AR", pageUrl));
  document.getElementById("btn-download").addEventListener("click", () => {
    const a = document.createElement("a");
    a.href = src;
    a.download = model.file;
    a.click();
  });

  mv.addEventListener("load", () => { status.classList.remove("show"); });
  mv.addEventListener("error", (e) =>
    showStatus("Could not load the 3D model (" + (e.detail || src) + "). Please refresh or try another model.", true));

  showStatus("Loading 3D model… (first load may take a moment)");
}

document.addEventListener("DOMContentLoaded", loadViewer);
