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
