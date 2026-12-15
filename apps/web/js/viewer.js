/* Model viewer page logic.
   Page URL forms supported: m.html?id=<id> (primary), /m/<id> (redirects here). */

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

/* The <model-viewer> component may register slightly late (or the local copy
   may fail on an exotic browser). We set the model immediately — the element
   picks up its attributes whenever it upgrades — and only diagnose after a
   generous grace period, with a CDN fallback build. */
function ensureViewerComponent(showStatus) {
  const registered = () => !!(window.customElements && customElements.get("model-viewer"));
  if (registered()) return;

  window.addEventListener("load", () => {
    setTimeout(() => {
      if (registered()) return;
      // Fallback: official CDN module build.
      const s = document.createElement("script");
      s.type = "module";
      s.src = "https://cdn.jsdelivr.net/npm/@google/model-viewer@4.4.0/dist/model-viewer-module.min.js";
      s.onerror = () => showStatus("3D viewer library failed to load. Check your connection and refresh.", true);
      document.head.appendChild(s);
      setTimeout(() => {
        if (!registered()) {
          showStatus("3D viewer could not start in this browser. Try Chrome/Safari on your phone — AR works best there.", true);
        }
      }, 4000);
    }, 2500);
  });
}

/* Seeded models live in data/models.json; generated models come from the API. */
async function resolveModel(id) {
  try {
    const res = await fetch("data/models.json");
    const data = await res.json();
    const m = (data.models || []).find((x) => x.id === id);
    if (m) return m;
  } catch (e) { /* fall through to the API */ }
  const r = await fetch(apiUrl("/models/" + encodeURIComponent(id)));
  if (!r.ok) throw new Error("Unknown model id: " + id);
  const j = await r.json();
  const rec = j.model || {};
  return {
    id: id,
    name: rec.name || id,
    note: rec.note || "",
    animated: !!rec.animated,
    glbUrl: rec.glb_url,
    file: String(rec.glb_url || "").split("/").pop() || id + ".glb",
  };
}

async function loadViewer() {
  const status = document.getElementById("vstatus");
  const mv = document.getElementById("mv");

  const showStatus = (msg, isErr) => {
    status.textContent = msg;
    status.classList.add("show");
    status.classList.toggle("err", !!isErr);
  };

  ensureViewerComponent(showStatus);

  const id = getModelId();
  if (!id) {
    showStatus("No model id in the URL. Go back to the gallery and pick a model.", true);
    return;
  }

  let model;
  try {
    model = await resolveModel(id);
  } catch (err) {
    showStatus("Error: " + err.message, true);
    return;
  }

  document.title = model.name + " — AR view";
  document.getElementById("vname").textContent = "🧊 " + model.name;
  document.getElementById("vtitle").textContent = model.name;
  document.getElementById("vnote").textContent = model.note || "";

  const src = model.glbUrl || ("models/" + model.id + ".glb");
  mv.setAttribute("src", src);
  if (model.animated) mv.setAttribute("autoplay", "");

  const pageUrl = absUrl("m.html?id=" + encodeURIComponent(model.id));

  document.getElementById("btn-ar").addEventListener("click", () => {
    try { mv.activateAR(); }
    catch (e) {
      showStatus("AR is not available on this device/browser. Open on a phone with ARCore (Android) or Quick Look (iPhone).", true);
    }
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
