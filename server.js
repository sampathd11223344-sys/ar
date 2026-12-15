/**
 * Phase 0 static server for the Image → 3D → AR gallery.
 * Zero dependencies — plain Node.js.
 *
 *   node server.js            (default port 3000, binds 0.0.0.0)
 *   PORT=8080 node server.js
 *
 * Routes:
 *   /                 → apps/web/index.html   (gallery)
 *   /m.html?id=<id>   → apps/web/m.html       (AR viewer page)
 *   /models/<id>      → model file (optimised copy if present, else repo root original)
 *   /models/<id>?download=1 → same file as attachment
 *   everything else   → static files from apps/web
 */

const http = require("http");
const fs = require("fs");
const path = require("path");

const ROOT = __dirname;
const WEB = path.join(ROOT, "apps", "web");
const MODELS_JSON = path.join(WEB, "data", "models.json");
const OPTIMISED_DIR = path.join(WEB, "models"); // optional optimised copies (gitignored)
const PORT = Number(process.env.PORT || 3000);

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".svg": "image/svg+xml",
  ".glb": "model/gltf-binary",
  ".gltf": "model/gltf+json",
  ".usdz": "model/vnd.usdz+zip",
  ".ico": "image/x-icon",
};

function loadModelMap() {
  try {
    const data = JSON.parse(fs.readFileSync(MODELS_JSON, "utf8"));
    const map = new Map();
    for (const m of data.models) map.set(m.id, m);
    return map;
  } catch (err) {
    console.error("Cannot read models.json:", err.message);
    return new Map();
  }
}

const MODEL_MAP = loadModelMap();

function send(res, status, headers, body) {
  res.writeHead(status, headers);
  if (body) res.end(body);
  else res.end();
}

function serveFile(res, filePath, downloadName) {
  fs.stat(filePath, (err, stat) => {
    if (err || !stat.isFile()) {
      send(res, 404, { "Content-Type": "text/plain" }, "404 Not Found");
      return;
    }
    const ext = path.extname(filePath).toLowerCase();
    const headers = {
      "Content-Type": MIME[ext] || "application/octet-stream",
      "Content-Length": stat.size,
      "Access-Control-Allow-Origin": "*",
      "Cache-Control": "public, max-age=3600",
    };
    if (downloadName) {
      headers["Content-Disposition"] = `attachment; filename="${downloadName.replace(/"/g, "")}"`;
      headers["Cache-Control"] = "no-store";
    }
    res.writeHead(200, headers);
    fs.createReadStream(filePath).pipe(res);
  });
}

function resolveModel(id) {
  if (id.endsWith(".glb")) id = id.slice(0, -4); // /models/<id>.glb → /models/<id>
  const meta = MODEL_MAP.get(id);
  if (!meta) return null;
  // Prefer optimised copy if it exists (e.g. apps/web/models/<id>.glb).
  const optPath = path.join(OPTIMISED_DIR, id + ".glb");
  if (fs.existsSync(optPath)) return { filePath: optPath, downloadName: meta.file };
  // Original at repo root.
  const origPath = path.join(ROOT, meta.file);
  if (fs.existsSync(origPath)) return { filePath: origPath, downloadName: meta.file };
  return null;
}

const server = http.createServer((req, res) => {
  try {
    const url = new URL(req.url, "http://localhost");
    const pathname = decodeURIComponent(url.pathname);

    // Model endpoints (HEAD + GET).
    if (pathname.startsWith("/models/")) {
      const id = pathname.slice("/models/".length);
      const resolved = resolveModel(id);
      if (!resolved) {
        send(res, 404, { "Content-Type": "text/plain" }, "Unknown model id: " + id);
        return;
      }
      const wantDownload = url.searchParams.get("download") === "1";
      if (req.method === "HEAD") {
        fs.stat(resolved.filePath, (err, stat) => {
          if (err) return send(res, 404, { "Content-Type": "text/plain" }, "404");
          send(res, 200, {
            "Content-Type": MIME[path.extname(resolved.filePath).toLowerCase()] || "application/octet-stream",
            "Content-Length": stat.size,
            "Access-Control-Allow-Origin": "*",
          });
        });
        return;
      }
      serveFile(res, resolved.filePath, wantDownload ? resolved.downloadName : null);
      return;
    }

    // Clean model page URL: /m/<id> → redirect to /m.html?id=<id> (relative-URL safe).
    const mMatch = pathname.match(/^\/m\/([^/]+)\/?$/);
    if (mMatch) {
      send(res, 302, { "Location": "/m.html?id=" + encodeURIComponent(mMatch[1]) });
      return;
    }

    // Static files from apps/web.
    let rel = pathname === "/" ? "/index.html" : pathname;
    const filePath = path.normalize(path.join(WEB, rel));
    if (!filePath.startsWith(WEB)) {
      send(res, 403, { "Content-Type": "text/plain" }, "Forbidden");
      return;
    }
    if (req.method === "HEAD") {
      fs.stat(filePath, (err, stat) => {
        if (err) return send(res, 404, { "Content-Type": "text/plain" }, "404");
        send(res, 200, {
          "Content-Type": MIME[path.extname(filePath).toLowerCase()] || "application/octet-stream",
          "Content-Length": stat.size,
        });
      });
      return;
    }
    serveFile(res, filePath, null);
  } catch (err) {
    console.error(err);
    send(res, 500, { "Content-Type": "text/plain" }, "500 Internal Server Error");
  }
});

server.listen(PORT, "0.0.0.0", () => {
  console.log(`Image → 3D → AR gallery running at http://0.0.0.0:${PORT}`);
  console.log(`Models registered: ${MODEL_MAP.size}`);
});
