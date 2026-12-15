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
  // Strip the function mount path: /functions/v1/generate/jobs/x → /jobs/x
  let path = url.pathname.replace(/^\/functions\/v1\/[^/]+/, "");
  if (path === "") path = "/";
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
