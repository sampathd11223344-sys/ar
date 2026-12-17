/* Upload → generate → AR page logic. */

var pickedFile = null;
var pickedDataURL = null;

function $(id) { return document.getElementById(id); }

function show(el) { el.hidden = false; }
function hide(el) { el.hidden = true; }

/* ---- image pick + client-side compress (keeps requests small & fast) ---- */

function compressImage(file, maxSide, quality) {
  return new Promise(function (resolve, reject) {
    var img = new Image();
    var url = URL.createObjectURL(file);
    img.onload = function () {
      URL.revokeObjectURL(url);
      var scale = Math.min(1, maxSide / Math.max(img.width, img.height));
      var w = Math.max(1, Math.round(img.width * scale));
      var h = Math.max(1, Math.round(img.height * scale));
      var canvas = document.createElement("canvas");
      canvas.width = w; canvas.height = h;
      canvas.getContext("2d").drawImage(img, 0, 0, w, h);
      var dataURL = canvas.toDataURL("image/jpeg", quality);
      resolve({ dataURL: dataURL, w: w, h: h });
    };
    img.onerror = function () { reject(new Error("could not read image")); };
    img.src = url;
  });
}

function fmtKB(b64len) { return Math.round(b64len * 0.75 / 1024) + " KB"; }

async function onFile(file) {
  if (!file || !/^image\//.test(file.type)) {
    showError("Please choose an image file (JPG, PNG or WebP).");
    return;
  }
  try {
    var out = await compressImage(file, 1600, 0.85);
    pickedFile = file;
    pickedDataURL = out.dataURL;
    $("preview").src = out.dataURL;
    $("size-note").textContent = out.w + "×" + out.h + " · " + fmtKB(out.dataURL.length) + " after compression";
    if (!$("name").value) {
      $("name").value = (file.name || "").replace(/\.[^.]+$/, "").replace(/[-_]+/g, " ").slice(0, 40);
    }
    show($("preview-row"));
  } catch (e) {
    showError(String(e.message || e));
  }
}

/* ---- QR modal ---- */

function ensureModal() {
  if ($("qr-modal")) return;
  var bg = document.createElement("div");
  bg.className = "modal-bg";
  bg.id = "qr-modal";
  bg.innerHTML =
    '<div class="modal">' +
    '<h3 id="qr-title">Scan to view in AR</h3>' +
    '<div class="qr-box"><canvas id="qr-canvas"></canvas></div>' +
    '<div class="url-text" id="qr-url"></div>' +
    '<div class="close-row"><button class="btn secondary" id="qr-close">Close</button></div>' +
    "</div>";
  document.body.appendChild(bg);
  bg.addEventListener("click", function (e) { if (e.target === bg) bg.classList.remove("open"); });
  bg.querySelector("#qr-close").addEventListener("click", function () { bg.classList.remove("open"); });
}

function showQR(title, url) {
  ensureModal();
  $("qr-title").textContent = title;
  $("qr-url").textContent = url;
  QRCode.toCanvas($("qr-canvas"), url, { width: 232, margin: 1, color: { dark: "#17233d", light: "#ffffff" } })
    .then(function () { $("qr-modal").classList.add("open"); })
    .catch(function (err) { alert("QR error: " + err); });
}

/* ---- progress UI ---- */

var stepOrder = ["upload", "generate", "finish", "done"];

function setProgress(pct, activeStep, note) {
  $("bar-fill").style.width = Math.max(2, Math.min(100, pct)) + "%";
  var idx = stepOrder.indexOf(activeStep);
  var items = $("steps").querySelectorAll("li");
  items.forEach(function (li, i) {
    li.classList.toggle("done", i < idx);
    li.classList.toggle("active", i === idx);
  });
  if (note) $("progress-note").textContent = note;
}

function mapStatus(job) {
  if (!job) return { pct: 5, step: "upload" };
  if (job.status === "queued") return { pct: 5, step: "upload" };
  if (job.status === "processing") {
    var p = 10 + Math.round((job.progress || 0) * 0.7);
    return { pct: p, step: p < 45 ? "upload" : "generate" };
  }
  if (job.status === "optimising") return { pct: 92, step: "finish" };
  if (job.status === "done") return { pct: 100, step: "done" };
  return { pct: 5, step: "upload" };
}

/* ---- generate + poll ---- */

var pollTimer = null;

function showError(msg) {
  hide($("pick-card")); hide($("progress-card")); hide($("result-card"));
  $("error-text").textContent = msg;
  show($("error-card"));
}

function showResult(model) {
  hide($("pick-card")); hide($("progress-card")); hide($("error-card"));
  var src = model.glb_url || ("models/" + model.id + ".glb");
  var mv = $("rmv");

  if (!window.customElements || !customElements.get("model-viewer")) {
    var s = document.createElement("script");
    s.type = "module";
    s.src = "https://cdn.jsdelivr.net/npm/@google/model-viewer@4.4.0/dist/model-viewer-module.min.js";
    document.head.appendChild(s);
  }
  mv.addEventListener("load", function () {
    $("result-note").textContent = model.note ? ("Note: " + model.note) : "";
  });
  mv.addEventListener("error", function () {
    $("result-note").textContent = "Could not load the 3D preview — refresh the page and try again.";
  });
  mv.setAttribute("src", src);

  $("result-title").textContent = "🎉 " + (model.name || "Your model") + " is ready!";
  $("result-note").textContent = "Loading 3D preview…";
  var pageURL = new URL("m.html?id=" + encodeURIComponent(model.id), location.href).href;
  $("r-ar").onclick = function () {
    try { mv.activateAR(); }
    catch (e) { alert("AR is not available in this browser — open the AR page on your phone instead."); }
  };
  $("r-qr").onclick = function () { showQR((model.name || "Your model") + " — scan to view in AR", pageURL); };
  $("r-page").href = "m.html?id=" + encodeURIComponent(model.id);
  $("r-dl").href = src;
  show($("result-card"));
}

function handleJobPayload(data) {
  if (!data || !data.job) { showError("Unexpected server response."); return; }
  var job = data.job;
  if (job.status === "failed") {
    showError(job.error || "Generation failed. Please try another photo.");
    return;
  }
  if (job.status === "done" && data.model) {
    setProgress(100, "done", "Done!");
    showResult(data.model);
    return;
  }
  var m = mapStatus(job);
  setProgress(m.pct, m.step, "Still generating — usually 1–3 minutes. Keep this page open.");
}

async function pollJob(jobId) {
  try {
    var res = await fetch(apiUrl("/jobs/" + encodeURIComponent(jobId)));
    var data = await res.json();
    handleJobPayload(data);
    if (data && data.job && data.job.status !== "done" && data.job.status !== "failed") {
      pollTimer = setTimeout(function () { pollJob(jobId); }, 2500);
    }
  } catch (e) {
    /* transient network error — keep polling */
    pollTimer = setTimeout(function () { pollJob(jobId); }, 4000);
  }
}

async function generate() {
  if (!pickedDataURL) { showError("Please choose a photo first."); return; }
  hide($("pick-card")); hide($("result-card")); hide($("error-card"));
  show($("progress-card"));
  setProgress(5, "upload", "Uploading photo…");

  try {
    var res = await fetch(apiUrl(""), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: $("name").value || "My model",
        imageBase64: pickedDataURL,
        mime: "image/jpeg",
      }),
    });
    var data = await res.json();
    if (!res.ok) throw new Error((data && data.error) || ("server error " + res.status));
    handleJobPayload(data);
    if (data && data.job && data.job.status !== "done" && data.job.status !== "failed") {
      pollTimer = setTimeout(function () { pollJob(data.job.id); }, 2500);
    }
  } catch (e) {
    showError(String((e && e.message) || e));
  }
}

function reset() {
  if (pollTimer) { clearTimeout(pollTimer); pollTimer = null; }
  pickedFile = null; pickedDataURL = null;
  $("file").value = ""; $("preview").src = "";
  hide($("preview-row"));
  hide($("progress-card")); hide($("result-card")); hide($("error-card"));
  show($("pick-card"));
}

/* ---- wire up ---- */

document.addEventListener("DOMContentLoaded", function () {
  var drop = $("drop");

  drop.addEventListener("click", function () { $("file").click(); });
  $("file").addEventListener("change", function (e) {
    if (e.target.files && e.target.files[0]) onFile(e.target.files[0]);
  });

  ["dragover", "dragenter"].forEach(function (ev) {
    drop.addEventListener(ev, function (e) { e.preventDefault(); drop.classList.add("over"); });
  });
  ["dragleave", "drop"].forEach(function (ev) {
    drop.addEventListener(ev, function (e) { e.preventDefault(); drop.classList.remove("over"); });
  });
  drop.addEventListener("drop", function (e) {
    if (e.dataTransfer.files && e.dataTransfer.files[0]) onFile(e.dataTransfer.files[0]);
  });

  $("go").addEventListener("click", generate);
  $("again").addEventListener("click", reset);
  $("retry").addEventListener("click", reset);
  $("cancel").addEventListener("click", reset);
});
