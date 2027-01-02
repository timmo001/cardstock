/// <reference types="bun" />
/**
 * Takes the still of the sealed card the docs home page shows before the first
 * press, from the demo's own viewer, into `demo-embed/sealed.webp`. Run it
 * with `bun run still` after the demo card or its drawing changes, once
 * `playwright-core install chromium-headless-shell` has fetched the browser.
 */
import path from "node:path";
import { chromium } from "playwright-core";
import sharp from "sharp";
import { buildDemo } from "../../packages/app/src/build-demo.ts";

const still = path.join(
  import.meta.dir,
  "../../packages/app/src/demo-embed/sealed.webp",
);

const built = path.join(import.meta.dir, "../public/embeds/demo");

await buildDemo(built);

const server = Bun.serve({
  port: 0,
  fetch: (request) => {
    const name = new URL(request.url).pathname.replace("/embeds/demo/", "");

    return new Response(Bun.file(path.join(built, name || "index.html")));
  },
});

// Headless and muted, drawing on the GPU where there is one. `CHROMIUM` names a
// browser to use instead of Playwright's own
const browser = await chromium.launch({
  executablePath: process.env["CHROMIUM"],
  args: ["--mute-audio", "--use-angle=gl-egl", "--ignore-gpu-blocklist"],
});

// The shape the camera frames a card in, 2.5 by 1.9
const page = await browser.newPage({
  viewport: { width: 750, height: 570 },
  deviceScaleFactor: 2,
  colorScheme: "light",
});

await page.goto(new URL("/embeds/demo/", server.url).href);
await page.addStyleTag({
  content: `
    html, body, main { background: transparent !important; }
    .player-foot, .player-prompt, .player-mute, .viewer-edit { display: none !important; }
  `,
});
await page.locator(".viewer-loading").waitFor({ state: "hidden" });
await page.waitForTimeout(3000);

// Read off the canvas in the frame it's drawn in, as a WebGL canvas keeps
// nothing after it
const shot = await page.evaluate(
  () =>
    new Promise<string>((resolve) => {
      requestAnimationFrame(() => {
        resolve(document.querySelector("canvas")?.toDataURL("image/png") ?? "");
      });
    }),
);

await browser.close();
await server.stop(true);
await sharp(Buffer.from(shot.split(",")[1] ?? "", "base64"))
  .resize(1200)
  .webp({ quality: 82 })
  .toFile(still);
await buildDemo(built);

console.log(`Wrote ${path.relative(process.cwd(), still)}`);
