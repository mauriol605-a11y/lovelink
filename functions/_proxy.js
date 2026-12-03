// Cloudflare Pages : transmet /api et /uploads au serveur LoveLink hébergé sur Render.
// Le navigateur ne parle qu'à un seul domaine (celui du site) : les cookies de connexion restent donc valides.
export async function proxy({ request, env }) {
  const backend = (env.BACKEND_URL || "").replace(/\/+$/, "");
  if (!backend) return new Response(JSON.stringify({ error: "BACKEND_URL n'est pas configuré." }), { status: 500, headers: { "Content-Type": "application/json" } });
  const url = new URL(request.url);
  const headers = new Headers(request.headers);
  headers.delete("host");
  // Adresse réelle du visiteur (utile aux limites anti-abus) : on écrase toute valeur envoyée par le navigateur
  headers.set("x-forwarded-for", request.headers.get("cf-connecting-ip") || "");
  headers.set("x-forwarded-host", url.host);
  const res = await fetch(backend + url.pathname + url.search, {
    method: request.method,
    headers,
    body: ["GET", "HEAD"].includes(request.method) ? undefined : request.body,
    redirect: "manual",
  });
  return new Response(res.body, { status: res.status, headers: res.headers });
}
