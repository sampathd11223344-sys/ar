/* Gallery page logic: lists models from /data/models.json, builds cards + QR modal. */

const KIND_EMOJI = { person: "🧑", object: "📦", scan: "🎯", animated: "🎬" };

function fmtSize(bytes) {
  if (bytes >= 1024 * 1024) return (bytes / (1024 * 1024)).toFixed(1) + " MB";
  return Math.round(bytes / 1024) + " KB";
}

function absUrl(path) {
  return new URL(path, window.location.href).href;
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

/* ---- Gallery ---- */
function esc(s) {
  return String(s == null ? "" : s).replace(/[&<>"']/g, (c) =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}

async function loadCreations() {
  const wrap = document.getElementById("creations");
  const grid = document.getElementById("creations-grid");
  if (!wrap || !grid) return;
  try {
    const res = await fetch(apiUrl("/models"));
    if (!res.ok) return;
    const data = await res.json();
    const list = data.models || [];
    if (!list.length) return;

    list.forEach((m) => {
      const card = document.createElement("div");
      card.className = "card";
      const viewUrl = "m.html?id=" + encodeURIComponent(m.id);
      const abs = absUrl(viewUrl);
      const glb = m.glb_url || ("models/" + m.id + ".glb");
      card.innerHTML = `
        <div class="cover object">✨</div>
        <div class="body">
          <span class="badge object">your creation</span>
          <h3>${esc(m.name || m.id)}</h3>
          <div class="meta">${esc(m.note || "generated model")}</div>
          <div class="actions">
            <a class="btn green" href="${viewUrl}">👁 View in AR</a>
            <button class="btn secondary" data-qr="${abs}" data-name="${esc(m.name || m.id)}">📱 QR</button>
          </div>
        </div>`;
      card.querySelector("[data-qr]").addEventListener("click", (e) => {
        showQR(e.currentTarget.dataset.name + " — scan to view in AR", e.currentTarget.dataset.qr);
      });
      grid.appendChild(card);
    });
    wrap.hidden = false;
  } catch (e) { /* API unavailable — gallery still works */ }
}

async function loadGallery() {
  const grid = document.getElementById("grid");
  const status = document.getElementById("status");
  try {
    const res = await fetch("data/models.json");
    const data = await res.json();

    // Best-effort file sizes via HEAD.
    const sizes = await Promise.all(
      data.models.map((m) =>
        fetch("models/" + m.id + ".glb", { method: "HEAD" })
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
        <div class="cover ${m.kind}">${KIND_EMOJI[m.kind] || "✨"}</div>
        <div class="body">
          <span class="badge ${m.kind}">${m.kind}</span>
          <h3>${m.name}</h3>
          <div class="meta">${m.note || ""}${sizes[i] ? " · " + fmtSize(sizes[i]) : ""}</div>
          <div class="actions">
            <a class="btn green" href="${viewUrl}">👁 View in AR</a>
            <button class="btn secondary" data-qr="${abs}" data-name="${m.name}">📱 QR</button>
          </div>
        </div>`;
      card.querySelector("[data-qr]").addEventListener("click", (e) => {
        showQR(e.currentTarget.dataset.name + " — scan to view in AR", e.currentTarget.dataset.qr);
      });
      grid.appendChild(card);
    });

    document.getElementById("count").textContent = data.models.length + " models · AR-ready";
    status.textContent = "Tip: open this page on your phone and tap “View in AR” directly.";
    status.classList.add("show");
  } catch (err) {
    status.textContent = "Failed to load models: " + err;
    status.classList.add("show", "err");
  }
}

document.addEventListener("DOMContentLoaded", () => {
  loadGallery();
  loadCreations();
});
