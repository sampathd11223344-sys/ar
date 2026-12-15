/* API base resolution.
   - Local dev / sandbox preview: the zero-dep server.js serves /api on the same origin.
   - Production (Vercel static site): API lives in the Supabase Edge Function "generate". */
window.APP_CONFIG = {
  apiBase: (function () {
    var h = location.hostname;
    if (h === "localhost" || h === "127.0.0.1" || /\.e2b\.app$/.test(h)) return "/api";
    return "https://gfmeabloxnumwtnhorgf.supabase.co/functions/v1/generate";
  })(),
};

function apiUrl(p) {
  return window.APP_CONFIG.apiBase + (p || "");
}
