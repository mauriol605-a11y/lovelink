// Cloudflare Pages : transmet /api au serveur LoveLink hébergé sur Render. Le navigateur ne parle qu'à ce domaine : le cookie de session admin reste valide.
export async function proxy({ request, env }) {
  const backend = (env.BACKEND_URL || "").replace(/\/+$/, "");
  if (!backend) return new Response(JSON.stringify({ error: "BACKEND_URL n'est pas configuré." }), { status: 500, headers: { "Content-Type": "application/json" } });
  const url = new URL(request.url);
  const headers = new Headers(request.headers);
  headers.delete("host");
  headers.set("x-forwarded-for", request.headers.get("cf-connecting-ip") || "");
  headers.set("x-forwarded-host", url.host);
  const res = await fetch(backend + url.pathname + url.search, { method: request.method, headers, body: ["GET", "HEAD"].includes(request.method) ? undefined : request.body, redirect: "manual" });
  return new Response(res.body, { status: res.status, headers: res.headers });
}
