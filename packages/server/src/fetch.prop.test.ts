/**
 * Tear property test for `/api/fetch`: whatever address is asked for and
 * whatever type its site gives, the fetcher only hands back https files of
 * a kind a card shows, so it can't be used as a general proxy.
 */
import { afterAll, expect } from "bun:test";
import { gen, property } from "@anomaly/tear/pbt";
import { propTest } from "@anomaly/tear/pbt/bun";
import { Effect, Option } from "effect";
import { localApi } from "./local.ts";

/** What a card shows, as the fetcher may answer. */
const shown = new Set([
  "image/png",
  "image/jpeg",
  "image/webp",
  "image/gif",
  "image/avif",
  "image/svg+xml",
  "video/mp4",
  "video/webm",
  "audio/mpeg",
  "audio/ogg",
  "audio/mp4",
  "audio/wav",
  "audio/flac",
  "text/vnd.abc",
]);

const given = gen.constantFrom(
  "image/png",
  "text/html",
  "application/javascript",
  "image/svg+xml",
  "",
  "IMAGE/PNG",
);

/** Every address loads, with the type the property gives it. */
let type = "";

const app = localApi(() =>
  Effect.succeed(Option.some({ type, bytes: new Uint8Array([1, 2, 3]) })),
);

afterAll(() => app.dispose());

propTest(
  "the fetcher only hands back https files a card shows",
  property(
    gen.constantFrom("https", "http", "HTTPS", "javascript", "file", "data"),
    gen.constantFrom(
      "/photo.png",
      "/page.html",
      "/photo",
      "/a.PNG",
      "/x.svg",
      "/tune.abc",
      "/a.png/",
      "/a.png?x=.html",
      "/a.html#.png",
      "/.png",
    ),
    given,
    async (scheme, path, siteType) => {
      type = siteType;

      const url = `${scheme}://example.com${path}`;

      const response = await app.handler(
        new Request(
          `https://cards.timmo.dev/api/fetch?url=${encodeURIComponent(url)}`,
          { headers: { "cf-connecting-ip": "192.0.2.1" } },
        ),
      );

      if (response.status !== 200) {
        expect([400, 404]).toContain(response.status);

        return;
      }

      expect(new URL(url).protocol).toBe("https:");
      expect(shown.has(response.headers.get("content-type") ?? "")).toBe(true);
      expect(response.headers.get("x-content-type-options")).toBe("nosniff");
    },
  ),
);
