/* Model viewer page logic: /m.html?id=<model-id> — loads model into <model-viewer>, QR + download. */

function absUrl(path) {
  return new URL(path, window.location.origin).href;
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
  QRCode.toCanvas(canvas, url, { width: 232, margin: 1, color: { dark: "#0b1020", light: "#ffffff" } })
    .then(() => document.getElementById("qr-modal").classList.add("open"))
    .catch((err) => alert("QR error: " + err));
}

async function loadViewer() {
  const params = new URLSearchParams(window.location.search);
  const id = params.get("id");
  const status = document.getElementById("vstatus");
  const mv = document.getElementById("mv");

  const showStatus = (msg) => { status.textContent = msg; status.style.display = "block"; };

  if (!id) {
    showStatus("No model id given. Go back to the gallery.");
    return;
  }

  let model;
  try {
    const res = await fetch("/data/models.json");
    const data = await res.json();
    model = data.models.find((m) => m.id === id);
    if (!model) throw new Error("Unknown model id: " + id);
  } catch (err) {
    showStatus("Error: " + err.message);
    return;
  }

  document.title = model.name + " — AR view";
  document.getElementById("vname").textContent = model.name;
  document.getElementById("vnote").textContent = model.note || "";

  const src = "/models/" + model.id;
  mv.setAttribute("src", src);
  if (model.animated) mv.setAttribute("autoplay", "");

  const pageUrl = absUrl("m.html?id=" + encodeURIComponent(model.id));

  document.getElementById("btn-qr").addEventListener("click", () =>
    showQR(model.name + " — scan to view in AR", pageUrl));
  document.getElementById("btn-download").addEventListener("click", () => {
    const a = document.createElement("a");
    a.href = src + "?download=1";
    a.download = model.file;
    a.click();
  });

  mv.addEventListener("load", () => { status.style.display = "none"; });
  mv.addEventListener("error", (e) => showStatus("Could not load model: " + (e.detail || src)));

  showStatus("Loading 3D model… (large files may take a moment)");
}

document.addEventListener("DOMContentLoaded", loadViewer);
