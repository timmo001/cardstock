/**
 * Builds the app into `dist/`, which the Worker serves: the page script and
 * its CSS, then the page with Cardstock's solved theme and the theme boot
 * script inlined, so the theme applies before the first paint. `buildPwa`
 * then adds the manifest, the icons from the logo, the service worker and
 * the head tags.
 */
import { rm } from "node:fs/promises";
import path from "node:path";
import { buildPwa } from "@timmo001/groundwork-pwa/build";
import { themeBootScript } from "@timmo001/groundwork-tokens/page";
import config from "../pwa.config.ts";
import { fontFaces, themeCss } from "./build-page.ts";
import { themeSettings } from "./theme.ts";

const root = path.join(import.meta.dir, "..");
const outDir = path.join(root, "dist");

await rm(outDir, { recursive: true, force: true });

const result = await Bun.build({
  // Browse's fronts paint, and saved GIFs encode, in workers of their own,
  // off the page's thread
  entrypoints: [
    path.join(root, "src/index.ts"),
    path.join(root, "src/paint-worker.ts"),
    path.join(root, "src/gif-worker.ts"),
  ],
  outdir: outDir,
  target: "browser",
  minify: true,
  // The viewer, with the renderer, is its own chunk, loaded on card pages
  splitting: true,
  naming: {
    entry: "[name].[ext]",
    chunk: "chunks/[name]-[hash].[ext]",
    asset: "assets/[name]-[hash].[ext]",
  },
});

if (!result.success) {
  for (const log of result.logs) console.error(log);

  process.exit(1);
}

const theme = await themeCss();

// The link preview every card shares, rendered from the preview page with `&og`
await Bun.write(
  path.join(outDir, "og-envelope.png"),
  Bun.file(path.join(root, "src/og-envelope.png")),
);

const fonts = await fontFaces(outDir);

// Every page's text is in Figtree's Latin set, so it's fetched with the page
// rather than once the page's laid out, and the text never swaps font
const uiFont = fonts.files.find((file) =>
  file.includes("figtree-latin-wght-normal"),
);

const html = await Bun.file(path.join(root, "src/index.html")).text();

await Bun.write(
  path.join(outDir, "index.html"),
  html.replace(
    "<!-- cardstock:theme -->",
    [
      uiFont === undefined
        ? ""
        : `<link rel="preload" href="${uiFont}" as="font" type="font/woff2" crossorigin />`,
      `<style id="cardstock-fonts">${fonts.css}</style>`,
      `<style id="cardstock-theme">${theme}</style>`,
      `<script>${themeBootScript(themeSettings)}</script>`,
    ]
      .filter((line) => line !== "")
      .join("\n    "),
  ),
);

const built = await buildPwa(config, {
  outDir,
  worker: path.join(root, "src/sw.ts"),
  logo: path.join(root, "src/logo.svg"),
});

console.log(
  `Built ${built.version} into ${path.relative(process.cwd(), outDir)}/`,
);
