/* Gallery page logic: lists models from /data/models.json, builds cards + QR modal. */

const KIND_EMOJI = { person: "🧑", object: "📦", scan: "🎯", animated: "🎬" };

function fmtSize(bytes) {
  if (bytes >= 1024 * 1024) return (bytes / (1024 * 1024)).toFixed(1) + " MB";
  return Math.round(bytes / 1024) + " KB";
}

function absUrl(path) {
  return new URL(path, window.location.origin).href;
}

/* ---- QR modal ---- */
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

/* ---- Gallery ---- */
async function loadGallery() {
  const grid = document.getElementById("grid");
  const status = document.getElementById("status");
  try {
    const res = await fetch("/data/models.json");
    const data = await res.json();

    // Fetch actual file sizes via HEAD requests (best effort).
    const sizes = await Promise.all(
      data.models.map((m) =>
        fetch("/models/" + m.id, { method: "HEAD" })
          .then((r) => Number(r.headers.get("content-length") || 0))
          .catch(() => 0)
      )
    );

    data.models.forEach((m, i) => {
      const card = document.createElement("div");
      card.className = "card";
      const viewUrl = "m.html?id=" + encodeURIComponent(m.id);
      const abs = absUrl(viewUrl);
      card.innerHTML = `
        <span class="badge ${m.kind}">${KIND_EMOJI[m.kind] || "✨"} ${m.kind}</span>
        <h3>${m.name}</h3>
        <div class="meta">${m.note || ""}${sizes[i] ? " · " + fmtSize(sizes[i]) : ""}${m.animated ? " · animation" : ""}</div>
        <div class="actions">
          <a class="btn green" href="${viewUrl}">👁 View in AR</a>
          <button class="btn secondary" data-qr="${abs}" data-name="${m.name}">📱 QR</button>
        </div>`;
      card.querySelector("[data-qr]").addEventListener("click", (e) => {
        showQR(e.currentTarget.dataset.name + " — scan to view in AR", e.currentTarget.dataset.qr);
      });
      grid.appendChild(card);
    });

    status.textContent = data.models.length + " models ready · tap View in AR on your phone";
    status.classList.add("show");
  } catch (err) {
    status.textContent = "Failed to load models: " + err;
    status.classList.add("show");
  }
}

document.addEventListener("DOMContentLoaded", loadGallery);
