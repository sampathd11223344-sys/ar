// Supabase Edge Function "generate" — Image → 3D → AR pipeline API.
// This file is the head of a generated bundle: head + apps/web/server-lib/pipeline.js + tail.
// Deploy with deploy/build-edge-function.sh (concatenates the three parts).

const CORS = {
  "access-control-allow-origin": "*",
  "access-control-allow-headers": "content-type, authorization, apikey",
  "access-control-allow-methods": "GET,POST,OPTIONS",
};

function respond(status, obj) {
  return new Response(obj == null ? null : JSON.stringify(obj), {
    status: status,
    headers: Object.assign({ "content-type": "application/json" }, CORS),
  });
}
/* Image → 3D → AR pipeline — universal JS.
   Runs inside Supabase Edge Functions (Deno) and Node (local dev via server.js).
   No imports, no Node/Deno-specific APIs: store + provider deps are injected. */

/* ---------- small utils ---------- */

function b64ToBytes(b64) {
  const clean = String(b64).replace(/^data:[^,]+,/, "");
  const bin = atob(clean);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

function newId(prefix) {
  return prefix + Math.random().toString(16).slice(2, 10) + Date.now().toString(16).slice(-6);
}

function slugify(name) {
  const s = String(name || "model").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 32);
  return s || "model";
}

/* ---------- multipart/form-data body (for Tripo file upload) ---------- */

function buildMultipart(fieldName, filename, bytes, contentType) {
  const boundary = "----arform" + Math.random().toString(16).slice(2);
  const enc = new TextEncoder();
  const head = enc.encode(
    "--" + boundary + "\r\nContent-Disposition: form-data; name=\"" + fieldName +
    "\"; filename=\"" + filename + "\"\r\nContent-Type: " + contentType + "\r\n\r\n"
  );
  const tail = enc.encode("\r\n--" + boundary + "--\r\n");
  const body = new Uint8Array(head.length + bytes.length + tail.length);
  body.set(head, 0);
  body.set(bytes, head.length);
  body.set(tail, head.length + bytes.length);
  return { boundary: boundary, body: body };
}

/* ---------- Supabase REST store ---------- */

function makeSupabaseStore(url, serviceKey) {
  const baseHeaders = { "apikey": serviceKey, "Authorization": "Bearer " + serviceKey };

  async function rest(path, opts) {
    const res = await fetch(url + "/rest/v1/" + path, opts);
    const txt = await res.text();
    if (!res.ok) throw new Error("supabase " + path.slice(0, 40) + " -> " + res.status + " " + txt.slice(0, 160));
    if (!txt) return null;
    try { return JSON.parse(txt); } catch (e) { return null; }
  }

  function one(rows) {
    return Array.isArray(rows) ? (rows[0] || null) : rows;
  }

  return {
    kind: "supabase",
    insertJob: (job) => rest("jobs", {
      method: "POST",
      headers: Object.assign({ "Content-Type": "application/json", "Prefer": "return=representation" }, baseHeaders),
      body: JSON.stringify(job),
    }).then(one),
    updateJob: (id, patch) => rest("jobs?id=eq." + encodeURIComponent(id), {
      method: "PATCH",
      headers: Object.assign({ "Content-Type": "application/json", "Prefer": "return=representation" }, baseHeaders),
      body: JSON.stringify(Object.assign({ updated_at: new Date().toISOString() }, patch)),
    }).then(one),
    getJob: (id) => rest("jobs?id=eq." + encodeURIComponent(id) + "&limit=1", { headers: baseHeaders }).then(one),
    insertModel: (m) => rest("models", {
      method: "POST",
      headers: Object.assign({ "Content-Type": "application/json", "Prefer": "return=representation" }, baseHeaders),
      body: JSON.stringify(m),
    }).then(one),
    getModel: (id) => rest("models?id=eq." + encodeURIComponent(id) + "&limit=1", { headers: baseHeaders }).then(one),
    listModels: async (limit) => {
      const rows = await rest("models?order=created_at.desc&limit=" + (limit || 12), { headers: baseHeaders });
      return Array.isArray(rows) ? rows : [];
    },
    uploadGlb: async (path, bytes, contentType) => {
      const res = await fetch(url + "/storage/v1/object/models/" + path, {
        method: "POST",
        headers: Object.assign({ "Content-Type": contentType || "model/gltf-binary", "x-upsert": "true" }, baseHeaders),
        body: bytes,
      });
      if (!res.ok) throw new Error("storage upload -> " + res.status + " " + (await res.text()).slice(0, 160));
      return url + "/storage/v1/object/public/models/" + path;
    },
  };
}

/* ---------- providers ---------- */

/* Demo provider: instant result using a seeded GLB that ships with the site.
   Lets the whole upload → 3D → AR → QR flow work before any API key exists. */
function makeDemoProvider(seedList) {
  let n = 0;
  return {
    kind: "demo",
    start: async () => ({ providerTaskId: "demo:" + seedList[n++ % seedList.length] }),
    check: async (job) => ({
      state: "success",
      progress: 100,
      seedModelId: String(job.provider_task_id || "demo:tree-2").split(":")[1] || "tree-2",
    }),
  };
}

/* Tripo v3 provider (https://developers.tripo3d.ai):
   POST /v3/files (multipart) -> file_token
   POST /v3/generation/image-to-model -> task_id
   GET  /v3/tasks/{id} -> status/progress + output.model_url (GLB) */
function makeTripoProvider(apiKey) {
  const base = "https://openapi.tripo3d.ai/v3";
  const auth = { "Authorization": "Bearer " + (apiKey || "") };

  return {
    kind: "tripo",
    start: async (name, bytes, mime) => {
      const mp = buildMultipart("file", slugify(name) + ".jpg", bytes, mime || "image/jpeg");
      const up = await fetch(base + "/files", {
        method: "POST",
        headers: Object.assign({}, auth, { "Content-Type": "multipart/form-data; boundary=" + mp.boundary }),
        body: mp.body,
      });
      const upJson = await up.json();
      if (!up.ok || upJson.code !== 0) throw new Error("tripo upload failed: " + JSON.stringify(upJson).slice(0, 200));

      const cr = await fetch(base + "/generation/image-to-model", {
        method: "POST",
        headers: Object.assign({}, auth, { "Content-Type": "application/json" }),
        body: JSON.stringify({
          input: upJson.data.file_token,
          model: "v3.1-20260211",
          texture: true,
          pbr: true,
          texture_quality: "standard",
          face_limit: 30000,
          auto_size: true,
          enable_image_autofix: true,
        }),
      });
      const crJson = await cr.json();
      if (!cr.ok || crJson.code !== 0) throw new Error("tripo task create failed: " + JSON.stringify(crJson).slice(0, 200));
      return { providerTaskId: crJson.data.task_id };
    },
    check: async (job) => {
      const res = await fetch(base + "/tasks/" + encodeURIComponent(job.provider_task_id), { headers: auth });
      const j = await res.json();
      if (!res.ok || j.code !== 0) throw new Error("tripo query failed: " + JSON.stringify(j).slice(0, 200));
      const d = j.data || {};
      if (d.status === "success") {
        return {
          state: "success",
          progress: 100,
          modelUrl: (d.output && d.output.model_url) || "",
          posterUrl: (d.output && d.output.rendered_image_url) || "",
        };
      }
      if (d.status === "failed" || d.status === "cancelled" || d.status === "banned" || d.status === "expired") {
        return { state: "failed", error: String(d.error_message || "generation failed") + (d.error_code ? " (" + d.error_code + ")" : "") };
      }
      return { state: "running", progress: typeof d.progress === "number" ? d.progress : 10 };
    },
  };
}

/* ---------- job state machine ---------- */
/* queued -> processing -> optimising -> done | failed
   The create request starts the provider immediately, so the uploaded image
   never needs to be stored. Polling requests advance the pipeline. */

async function advanceJob(deps, jobId) {
  const store = deps.store;
  let job = await store.getJob(jobId);
  if (!job) return null;

  const done = () => ({ job: job, model: job.model_id ? null : null });
  if (job.status === "done" || job.status === "failed") {
    const model = job.model_id ? await store.getModel(job.model_id) : null;
    return { job: job, model: model };
  }

  const provider = job.provider === "tripo" ? deps.tripo : deps.demo;

  try {
    if (job.status === "queued") {
      job = (await store.updateJob(job.id, { status: "processing", progress: 5 })) || job;
    }

    const r = await provider.check(job);

    if (r.state === "failed") {
      job = (await store.updateJob(job.id, { status: "failed", progress: 100, error: String(r.error || "generation failed").slice(0, 300) })) || job;
      return { job: job, model: null };
    }

    if (r.state !== "success") {
      const prog = Math.max(job.progress || 0, r.progress || 0);
      job = (await store.updateJob(job.id, { progress: prog })) || job;
      return { job: job, model: null };
    }

    /* success -> finalise: download + rehost the GLB (Tripo URLs expire in 7 days) */
    job = (await store.updateJob(job.id, { status: "optimising", progress: 90 })) || job;

    let modelId, glbUrl, note;
    if (r.seedModelId) {
      /* demo result: the seeded GLB already ships with the site */
      modelId = "gen-" + slugify(job.name) + "-" + Math.random().toString(16).slice(2, 6);
      glbUrl = "models/" + r.seedModelId + ".glb";
      note = "demo result";
    } else {
      if (!r.modelUrl) throw new Error("provider returned no model url");
      const dl = await fetch(r.modelUrl);
      if (!dl.ok) throw new Error("model download failed (" + dl.status + ")");
      const bytes = new Uint8Array(await dl.arrayBuffer());
      modelId = slugify(job.name) + "-" + Math.random().toString(16).slice(2, 6);
      glbUrl = await store.uploadGlb(modelId + ".glb", bytes, "model/gltf-binary");
      note = "generated with Tripo";
    }

    await store.insertModel({
      id: modelId,
      name: job.name || "Your model",
      glb_url: glbUrl,
      note: note,
      animated: false,
      source_job_id: job.id,
    });

    job = (await store.updateJob(job.id, { status: "done", progress: 100, model_id: modelId })) || job;
    return { job: job, model: await store.getModel(modelId) };
  } catch (e) {
    job = (await store.updateJob(job.id, { status: "failed", progress: 100, error: String((e && e.message) || e).slice(0, 300) })) || job;
    return { job: job, model: null };
  }
}

/* ---------- router ---------- */
/* Route table (paths relative to the API base):
   POST /             create job (JSON {name, imageBase64, mime})
   GET  /health       config state
   GET  /jobs/:id     advance + return {job, model}
   GET  /models/:id   return {model}                                  */

function createRouter(deps) {
  return async function routeRequest(method, rawPath, bodyObj) {
    /* The API may be mounted under different prefixes (/api/..., /functions/v1/generate/...).
       Normalise to the known route suffix so any mount point works. */
    const origPath = String(rawPath || "");
    let path = origPath;
    const nm = origPath.match(/(\/health|\/jobs\/[^/]+|\/models\/[^/]+|\/models)\/?$/);
    if (nm) path = nm[1];
    else path = "/";

    if (method === "GET" && path === "/health") {
      return {
        status: 200,
        json: {
          ok: true,
          store: deps.store.kind,
          provider: deps.providerKind === "tripo" ? "tripo" : "demo",
          now: new Date().toISOString(),
        },
      };
    }

    if (method === "POST" && (path === "/" || path === "")) {
      const name = String((bodyObj && bodyObj.name) || "").slice(0, 60);
      const imageBase64 = bodyObj && bodyObj.imageBase64;
      if (!imageBase64 || typeof imageBase64 !== "string") {
        return { status: 400, json: { error: "imageBase64 required" } };
      }
      let bytes;
      try {
        bytes = b64ToBytes(imageBase64);
      } catch (e) {
        return { status: 400, json: { error: "invalid base64 image" } };
      }
      if (!bytes.length) return { status: 400, json: { error: "empty image" } };
      if (bytes.length > 6 * 1024 * 1024) {
        return { status: 400, json: { error: "image too large (max 4.5 MB after compression)" } };
      }

      const useTripo = deps.providerKind === "tripo" && !(bodyObj && (bodyObj.demo === true || bodyObj.demo === "true"));
      const provider = useTripo ? deps.tripo : deps.demo;
      const jobId = newId("job_");

      await deps.store.insertJob({
        id: jobId,
        name: name,
        status: "queued",
        progress: 0,
        provider: useTripo ? "tripo" : "demo",
        provider_task_id: null,
        error: null,
        model_id: null,
      });

      try {
        const started = await provider.start(name, bytes, (bodyObj && bodyObj.mime) || "image/jpeg");
        await deps.store.updateJob(jobId, { provider_task_id: started.providerTaskId, status: "processing", progress: 5 });
      } catch (e) {
        const failed = await deps.store.updateJob(jobId, { status: "failed", progress: 100, error: String((e && e.message) || e).slice(0, 300) });
        return { status: 200, json: { job: failed, model: null } };
      }

      /* fast path: demo completes right here inside the create request */
      const adv = await advanceJob(deps, jobId);
      return { status: 200, json: adv };
    }

    let m;
    if (method === "GET" && (m = path.match(/^\/jobs\/([^/]+)$/))) {
      const adv = await advanceJob(deps, decodeURIComponent(m[1]));
      if (!adv) return { status: 404, json: { error: "job not found" } };
      return { status: 200, json: adv };
    }

    if (method === "GET" && (m = path.match(/^\/models\/([^/]+)$/))) {
      const model = await deps.store.getModel(decodeURIComponent(m[1]));
      if (!model) return { status: 404, json: { error: "model not found" } };
      return { status: 200, json: { model: model } };
    }

    if (method === "GET" && path === "/models") {
      const list = await deps.store.listModels(12);
      return { status: 200, json: { models: list } };
    }

    return { status: 404, json: { error: "not found", got: origPath } };
  };
}

/* UMD footer so Node (local dev) can require() this file. Deno skips it. */
if (typeof module !== "undefined" && module.exports) {
  module.exports = {
    b64ToBytes: b64ToBytes,
    buildMultipart: buildMultipart,
    makeSupabaseStore: makeSupabaseStore,
    makeDemoProvider: makeDemoProvider,
    makeTripoProvider: makeTripoProvider,
    advanceJob: advanceJob,
    createRouter: createRouter,
    newId: newId,
    slugify: slugify,
  };
}
// ---- bootstrap (Supabase Edge runtime) ----
const SUPABASE_URL = Deno.env.get("SUPABASE_URL") || "";
const SERVICE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "";
const TRIPO_KEY = Deno.env.get("TRIPO_API_KEY") || "";

const deps = {
  store: makeSupabaseStore(SUPABASE_URL, SERVICE_KEY),
  tripo: makeTripoProvider(TRIPO_KEY),
  demo: makeDemoProvider(["tree-2", "human-heart", "chinnasai", "guna", "devimadam", "saii"]),
  providerKind: TRIPO_KEY ? "tripo" : "demo",
};
const route = createRouter(deps);

Deno.serve(async (req) => {
  const url = new URL(req.url);
  // The router normalises any mount prefix; pass the raw path through.
  const path = url.pathname || "/";
  if (req.method === "OPTIONS") return respond(204, null);
  let bodyObj = null;
  if (req.method === "POST") {
    try {
      bodyObj = await req.json();
    } catch (e) {
      return respond(400, { error: "invalid JSON body" });
    }
  }
  try {
    const r = await route(req.method, path, bodyObj);
    return respond(r.status, r.json);
  } catch (e) {
    return respond(500, { error: String((e && e.message) || e).slice(0, 300) });
  }
});
