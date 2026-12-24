/**
 * What the app's build and the docs demo's build both put in their page:
 * the UI fonts' faces and Cardstock's solved theme.
 */
import path from "node:path";
import { parseTheme, runtimeTheme } from "@timmo001/groundwork-tokens/runtime";

const root = path.join(import.meta.dir, "..");

/**
 * Cardstock's theme, solved into light and dark. It's the only theme, so a
 * contrast miss fails the build rather than ship
 */
export const themeCss = async () => {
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

  return solved.css;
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

/**
 * The UI fonts' faces, with their files copied beside the page under a
 * content hash. Imported from CSS, Bun's bundler inlines them as Base64,
 * which put all eight, 140 KB, in the stylesheet that holds up the first
 * paint; as files, the browser fetches only the ones its text needs.
 */
export const fontFaces = async (outDir: string) => {
  const faces: string[] = [];
  const files: string[] = [];

  for (const name of [
    "@fontsource-variable/figtree",
    "@fontsource-variable/geist-mono",
  ]) {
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
