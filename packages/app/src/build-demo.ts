/**
 * Builds the docs demo into `docs/public/embeds/demo/`, which the docs site
 * serves at `/embeds/demo/`: the viewer playing a made-up card, from
 * `demo-embed/`. The app's own build never touches that folder.
 */
import { rm } from "node:fs/promises";
import path from "node:path";
import { themeBootScript } from "@timmo001/groundwork-tokens/page";
import { fontFaces, themeCss } from "./build-page.ts";
import { demoThemeSettings } from "./demo-embed/theme.ts";

const source = import.meta.dir;
const demo = path.join(source, "demo-embed");

export const buildDemo = async (outDir: string) => {
  await rm(outDir, { recursive: true, force: true });

  const result = await Bun.build({
    entrypoints: [path.join(demo, "main.ts")],
    outdir: outDir,
    target: "browser",
    minify: true,
    splitting: true,
    naming: {
      entry: "index.[ext]",
      // Beside the entry: a sound or font's address is relative to the chunk
      // naming it, but is asked for from the page
      chunk: "[name]-[hash].[ext]",
      asset: "assets/[name]-[hash].[ext]",
    },
    plugins: [
      {
        name: "cardstock-demo",
        setup(build) {
          // The player saves the mute choice through `sound.ts`
          build.onResolve({ filter: /^\.\/sound\.ts$/ }, (args) =>
            path.dirname(args.importer) === source
              ? { path: path.join(demo, "sound.ts") }
              : undefined,
          );
        },
      },
    ],
  });

  if (!result.success) {
    throw new AggregateError(result.logs, "The demo didn't build");
  }

  const theme = await themeCss();
  const fonts = await fontFaces(outDir);
  const page = await Bun.file(path.join(demo, "index.html")).text();

  await Bun.write(
    path.join(outDir, "index.html"),
    page.replace("<!-- cardstock:theme -->", () =>
      [
        `<style id="cardstock-fonts">${fonts.css}</style>`,
        `<style id="cardstock-theme">${theme}</style>`,
        `<script>${themeBootScript(demoThemeSettings)}</script>`,
      ].join("\n    "),
    ),
  );
  await Bun.write(
    path.join(outDir, "logo.svg"),
    Bun.file(path.join(source, "logo.svg")),
  );
  await Bun.write(
    path.join(outDir, "sealed.webp"),
    Bun.file(path.join(demo, "sealed.webp")),
  );
};

if (import.meta.main) {
  const outDir = path.join(source, "../../../docs/public/embeds/demo");

  await buildDemo(outDir);
  console.log(`Built the demo into ${path.relative(process.cwd(), outDir)}/`);
}
