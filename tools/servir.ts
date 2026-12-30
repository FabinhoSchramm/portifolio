// Na rede de casa: HOST=0.0.0.0 bun tools/servir.ts
// Servidor local: bun tools/servir.ts  ->  http://127.0.0.1:4321/portifolio/
const raiz = import.meta.dir + "/..";
const s = Bun.serve({ port: Number(process.env.PORT ?? 4321), hostname: process.env.HOST ?? "127.0.0.1", async fetch(r) {
  let p = decodeURIComponent(new URL(r.url).pathname);
  if (p === "/" || p === "/portifolio") return Response.redirect("/portifolio/", 302);
  if (!p.startsWith("/portifolio/") || p.includes("..") || p.includes("/.")) return new Response("404", { status: 404 });
  p = p.slice(11); if (p.endsWith("/")) p += "index.html";
  const f = Bun.file(raiz + p);
  return (await f.exists()) ? new Response(f, { headers: { "cache-control": "no-cache" } }) : new Response("404", { status: 404 });
} });
console.log(`http://${s.hostname}:${s.port}/portifolio/`);
