import { copyFile, mkdir, rm } from "node:fs/promises";

const pages = [
  ["test-device", "index", "Test device"],
  ["sample-apps", "index", "Sample apps"],
  ["sample-apps", "clock", "Clock"],
  ["sample-apps", "carousel", "Carousel"],
  ["sample-apps", "unresponsive", "Silent page"],
  ["sample-apps", "misbehaving", "Fault injection"],
  ["sample-apps", "diagnostics", "Diagnostics"],
] as const;

export async function build() {
  const origin = process.env.TRUSTED_HOST_ORIGIN ?? "";
  if (
    origin &&
    (!/^https?:\/\//.test(origin) || new URL(origin).origin !== origin)
  ) {
    throw new Error(
      "TRUSTED_HOST_ORIGIN must be an exact HTTP(S) origin, without a trailing slash",
    );
  }
  await rm("dist", { recursive: true, force: true });
  await mkdir("dist/samples", { recursive: true });
  for (const [workspace, name, title] of pages) {
    const src = `apps/${workspace}/src/${name}`;
    const outdir = workspace === "sample-apps" ? "dist/samples" : "dist";
    const result = await Bun.build({
      entrypoints: [`${src}.tsx`],
      outdir,
      target: "browser",
      minify: true,
      define: { TRUSTED_HOST_ORIGIN: JSON.stringify(origin) },
    });
    if (!result.success)
      throw new AggregateError(result.logs, `Failed to build ${name}`);
    const css = await Bun.file(`${src}.css`).exists();
    if (css) await copyFile(`${src}.css`, `${outdir}/${name}.css`);
    await Bun.write(
      `${outdir}/${name}.html`,
      `<!doctype html>
<html lang="en"><head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="referrer" content="no-referrer">
<style>body{margin:0}</style><title>${title} · iframe-app</title>
${css ? `<link rel="stylesheet" href="./${name}.css">` : ""}
<script type="module" src="./${name}.js"></script>
</head><body><div id="app"></div></body></html>\n`,
    );
  }
}

if (import.meta.main) await build();
