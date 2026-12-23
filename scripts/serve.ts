import { build } from "./build";

await build();
const files = new Set(
  Array.from(new Bun.Glob("**/*").scanSync({ cwd: "dist", onlyFiles: true })),
);
const server = Bun.serve({
  hostname: process.env.HOST ?? "127.0.0.1",
  port: Number(process.env.PORT ?? 8030),
  fetch(request) {
    const path = new URL(request.url).pathname.slice(1);
    const name = !path || path.endsWith("/") ? `${path}index.html` : path;
    if (!files.has(name)) return new Response("Not found", { status: 404 });
    return new Response(Bun.file(`dist/${name}`), {
      headers: { "Cache-Control": "no-store" },
    });
  },
});
console.log(`Serving iframe-app at ${server.url}`);
