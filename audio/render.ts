/**
 * Renders every Blood score in `audio/scores/` to the card's `.m4a` assets and checks each one
 * before and after encoding.
 *
 * Usage: BLOOD_SOUND_ROOT=<blood-sound 0.2.0 checkout> bun audio/render.ts [id...]
 *
 * The checkout must be writable: the scores are copied into its `examples/scores/`. Nothing is
 * ever played. Needs `ffmpeg` and Blood on the PATH.
 */
import { mkdir, mkdtemp, rm, stat } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

const tracks = [
  "birthday-music-box",
  "birthday-celesta-harp",
  "twinkle-music-box",
  "jingle-bells-chimes",
  "silent-night-harp",
  "winter-carol-choir",
  "auld-lang-syne-piano",
  "canon-harp-celesta",
  "lullaby-music-box",
  "warm-felt-piano",
  "sunny-kalimba-marimba",
  "acoustic-hearth-guitar",
];
const foley = ["flap", "slide", "open", "snap"];

const root = process.env.BLOOD_SOUND_ROOT;
if (!root)
  throw new Error("Set BLOOD_SOUND_ROOT to a blood-sound 0.2.0 checkout.");

const sounds = resolve(import.meta.dir, "../packages/card/src/sounds");
const env = {
  ...process.env,
  BLOOD_SOUND_SILENT: "1",
  // blood-sound 0.2.0 pins a toolchain that newer Blood releases refuse.
  BLOOD_TOOLCHAIN: process.env.BLOOD_TOOLCHAIN ?? "local",
};

const run = async (command: string[], cwd = root) => {
  const child = Bun.spawn(command, {
    cwd,
    env,
    stdout: "pipe",
    stderr: "pipe",
  });
  const [stdout, stderr, code] = await Promise.all([
    new Response(child.stdout).text(),
    new Response(child.stderr).text(),
    child.exited,
  ]);
  return { stdout, stderr, code };
};

const moduleName = (id: string) => `cardstock_${id.replaceAll("-", "_")}`;

const install = async (id: string) =>
  Bun.write(
    join(root, "examples/scores", `${moduleName(id)}.blood`),
    await Bun.file(join(import.meta.dir, "scores", `${id}.blood`)).text(),
  );

/** Integrated loudness and true peak of an encoded file, as ffmpeg's EBU R128 meter reads them. */
const measure = async (file: string) => {
  const { stderr, code } = await run([
    "ffmpeg",
    "-nostats",
    "-i",
    file,
    "-af",
    "ebur128=peak=true",
    "-f",
    "null",
    "-",
  ]);
  const summary = stderr.slice(stderr.lastIndexOf("Summary:"));
  const lufs = Number(/I:\s+(-?[\d.]+) LUFS/.exec(summary)?.[1]);
  const peak = Number(/Peak:\s+(-?[\d.]+) dBFS/.exec(summary)?.[1]);
  if (code !== 0 || Number.isNaN(lufs) || Number.isNaN(peak)) {
    throw new Error(`ffmpeg could not measure ${file}`);
  }
  return { lufs, peak };
};

const build = async (id: string, work: string) => {
  const music = tracks.includes(id);
  const wav = join(work, `${id}.wav`);
  await install(id);
  const render = await run(["./scripts/sounds", "render", moduleName(id), wav]);
  if (!(await Bun.file(wav).exists())) {
    throw new Error(
      `${id}: render failed\n${(render.stdout + render.stderr).slice(-2000)}`,
    );
  }

  // `qa` also judges loudness, which means nothing for a half-second effect, so read the numbers
  // rather than its exit code.
  const check = await run([
    "./scripts/sounds",
    music ? "loop-verify" : "qa",
    wav,
    "--lufs",
    "-21.0",
    "--json",
  ]);
  const report = JSON.parse(check.stdout.slice(check.stdout.indexOf("{")));

  const out = join(sounds, music ? "tracks" : "", `${id}.m4a`);
  const encode = await run([
    "ffmpeg",
    "-v",
    "error",
    "-y",
    "-i",
    wav,
    "-map_metadata",
    "-1",
    "-fflags",
    "+bitexact",
    "-c:a",
    "aac",
    "-b:a",
    "96k",
    "-ar",
    "48000",
    "-ac",
    "2",
    "-movflags",
    "+faststart",
    out,
  ]);
  if (encode.code !== 0)
    throw new Error(`${id}: encode failed\n${encode.stderr}`);
  const encoded = await measure(out);

  const wavOk = music
    ? report.passed === true &&
      report.seam_ok === true &&
      report.click_count === 0 &&
      report.clipped_samples === 0 &&
      report.true_peak_dbtp <= -3 &&
      Math.abs(report.integrated_lufs + 21) <= 0.5
    : report.clipped_samples === 0 && report.true_peak_dbtp <= -6;
  const encodedOk = music
    ? Math.abs(encoded.lufs + 21) <= 0.7 && encoded.peak <= -1.5
    : encoded.peak <= -5;

  return {
    ok: wavOk && encodedOk,
    row: [
      `${music ? "tracks/" : ""}${id}.m4a`,
      (report.duration_ms / 1000).toFixed(2),
      ((await stat(out)).size / 1024).toFixed(0),
      report.integrated_lufs.toFixed(2),
      report.true_peak_dbtp.toFixed(2),
      `${report.click_count}/${report.seam_ok}`,
      encoded.lufs.toFixed(1),
      encoded.peak.toFixed(1),
      wavOk && encodedOk ? "pass" : "FAIL",
    ],
  };
};

const all = [...tracks, ...foley];
const wanted = process.argv.slice(2);
const unknown = wanted.filter((id) => !all.includes(id));
if (unknown.length > 0) throw new Error(`Unknown sound: ${unknown.join(", ")}`);

await mkdir(join(sounds, "tracks"), { recursive: true });
const work = await mkdtemp(join(tmpdir(), "cardstock-audio-"));
try {
  await install("common");
  console.log(
    "| file | s | KB | WAV LUFS | WAV dBTP | clicks/seam_ok | m4a LUFS | m4a dBTP | gate |",
  );
  console.log("| --- | --- | --- | --- | --- | --- | --- | --- | --- |");
  // One at a time: each render builds into the shared checkout.
  for (const id of wanted.length > 0 ? wanted : all) {
    const { ok, row } = await build(id, work);
    console.log(`| ${row.join(" | ")} |`);
    if (!ok) process.exitCode = 1;
  }
} finally {
  await rm(work, { recursive: true, force: true });
}
