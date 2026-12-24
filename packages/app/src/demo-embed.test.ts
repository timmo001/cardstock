/**
 * The docs demo's build stays in the demo's folder: it carries its mark and
 * its own storage keys, and the app that's installed carries none of it.
 */
import { expect, test } from "bun:test";
import path from "node:path";
import { BunServices } from "@effect/platform-bun";
import { Effect, FileSystem } from "effect";
import { ChildProcess } from "effect/process";
import { buildDemo } from "./build-demo.ts";
import { demoCard, marker } from "./demo-embed/data.ts";

const root = path.join(import.meta.dir, "..");

/** Every text file a build wrote, joined, with their names. */
const read = Effect.fn("read")(function* (folder: string) {
  const fs = yield* FileSystem.FileSystem;
  const names = yield* fs.readDirectory(folder, { recursive: true });

  const texts = yield* Effect.forEach(
    names.filter((name) => /\.(?:css|html|js|json|webmanifest)$/u.test(name)),
    (name) => fs.readFileString(path.join(folder, name)),
  );

  return { names, text: texts.join("\n") };
});

test("the demo has its mark, and the installed app has none of the demo", async () => {
  await Effect.gen(function* () {
    const fs = yield* FileSystem.FileSystem;
    const outDir = yield* fs.makeTempDirectoryScoped();

    yield* Effect.promise(() => buildDemo(outDir));

    const demo = yield* read(outDir);

    expect(demo.text).toContain(marker);
    expect(demo.text).toContain("cardstock-demo:theme");
    expect(demo.text).toContain("cardstock-demo:muted");
    expect(demo.text).not.toContain("cardstock:muted");
    expect(demo.text).not.toContain("cardstock:kept");
    expect(demo.text).not.toContain("/api/fetch");
    expect(demo.text).not.toContain("challenges.cloudflare.com");
    expect(demo.names).not.toContain("sw.js");
    expect(demo.names).not.toContain("manifest.webmanifest");

    const build = yield* ChildProcess.make("bun", ["run", "src/build.ts"], {
      cwd: root,
      stdout: "inherit",
      stderr: "inherit",
    });

    expect(Number(yield* build.exitCode)).toBe(0);

    const card = yield* demoCard;
    const app = yield* read(path.join(root, "dist"));

    expect(app.text).not.toContain(marker);
    expect(app.text).not.toContain("cardstock-demo");
    expect(app.text).not.toContain(card.front.title);
    // The demo fetches no pictures or music, so its card has none
    expect(card.media).toEqual([]);
  }).pipe(Effect.scoped, Effect.provide(BunServices.layer), Effect.runPromise);
}, 60_000);
