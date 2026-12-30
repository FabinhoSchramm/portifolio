// Servidor local, no mesmo caminho do GitHub Pages:
//   bun tools/servir.ts                  http://127.0.0.1:4321/portifolio/
//   HOST=0.0.0.0 bun tools/servir.ts     também na rede de casa
const RAIZ = `${import.meta.dir}/..`;
const BASE = "/portifolio/";

const naoAchado = () => new Response("404", { status: 404 });

async function responder(pedido: Request) {
  const caminho = decodeURIComponent(new URL(pedido.url).pathname);
  if (caminho === "/" || caminho === "/portifolio") return Response.redirect(BASE, 302);
  if (!caminho.startsWith(BASE) || caminho.includes("..") || caminho.includes("/.")) return naoAchado();

  const pagina = caminho.endsWith("/") ? "index.html" : "";
  const arquivo = Bun.file(`${RAIZ}/${caminho.slice(BASE.length)}${pagina}`);
  if (!(await arquivo.exists())) return naoAchado();
  return new Response(arquivo, { headers: { "cache-control": "no-cache" } });
}

const servidor = Bun.serve({
  port: Number(process.env.PORT ?? 4321),
  hostname: process.env.HOST ?? "127.0.0.1",
  fetch: responder,
});
console.log(`http://${servidor.hostname}:${servidor.port}${BASE}`);
