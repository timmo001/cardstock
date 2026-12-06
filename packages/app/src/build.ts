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
import { parseTheme, runtimeTheme } from "@timmo001/groundwork-tokens/runtime";
import config from "../pwa.config.ts";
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

// Cardstock's theme, solved into light and dark. It's the only theme, so a
// contrast miss fails the build rather than ship
const parsed = parseTheme(
  await Bun.file(path.join(root, "src/theme/cardstock.json")).text(),
);

// A plain script, so the decode's failure is read as data, not with Effect
if ("failure" in parsed) {
  console.error(`cardstock.json doesn't decode: ${String(parsed.failure)}`);
  process.exit(1);
}

const solved = runtimeTheme(parsed.success);
const misses = solved.checks.filter((check) => !check.passes);

if (misses.length > 0) {
  for (const miss of misses) {
    console.error(
      `Cardstock theme, ${miss.mode}: ${miss.role} at ${miss.ratio.toFixed(2)}, under ${miss.target}`,
    );
  }

  process.exit(1);
}

// The link preview every card shares, rendered from the preview page with `&og`
await Bun.write(
  path.join(outDir, "og-envelope.png"),
  Bun.file(path.join(root, "src/og-envelope.png")),
);

/**
 * The UI fonts' faces, with their files copied beside the page under a
 * content hash. Imported from CSS, Bun's bundler inlines them as Base64,
 * which put all eight, 140 KB, in the stylesheet that holds up the first
 * paint; as files, the browser fetches only the ones its text needs.
 */
const fontFaces = async (packages: readonly string[]) => {
  const faces: string[] = [];
  const files: string[] = [];

  for (const name of packages) {
    const sheet = Bun.resolveSync(`${name}/index.css`, root);
    const css = await Bun.file(sheet).text();

    faces.push(
      await replaceAsync(
        css,
        /url\(\.\/files\/([\w-]+)\.woff2\)/gu,
        async (file) => {
          const bytes = await Bun.file(
            path.join(path.dirname(sheet), "files", `${file}.woff2`),
          ).bytes();

          const hash = new Bun.CryptoHasher("sha256")
            .update(bytes)
            .digest("base64url")
            .slice(0, 8);

          const built = `assets/${file}-${hash}.woff2`;

          await Bun.write(path.join(outDir, built), bytes);
          files.push(built);

          return `url(${built})`;
        },
      ),
    );
  }

  return { css: faces.join("\n"), files };
};

/** `String.replace` with an async replacer, run once per match. */
const replaceAsync = async (
  text: string,
  pattern: RegExp,
  replace: (group: string) => Promise<string>,
) => {
  const matches = [...text.matchAll(pattern)];

  const replaced = await Promise.all(
    matches.map((match) => replace(match[1] ?? "")),
  );

  return matches.reduceRight(
    (result, match, at) =>
      result.slice(0, match.index) +
      replaced[at] +
      result.slice(match.index + match[0].length),
    text,
  );
};

const fonts = await fontFaces([
  "@fontsource-variable/figtree",
  "@fontsource-variable/geist-mono",
]);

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
      `<style id="cardstock-theme">${solved.css}</style>`,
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
