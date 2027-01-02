/**
 * The levels the card's sound is held to: nothing the soft clip is handed gets
 * past -1 dBFS, a sender's own music is brought down to the tracks' level, and
 * a saved video's true peak stays under -1.5 dBTP.
 */
import { describe, expect, test } from "bun:test";
import {
  clipCeiling,
  normalizeExternalGain,
  type Samples,
  softClipCurve,
  trimExportPeaks,
  truePeak,
} from "./master-bus.ts";

const bufferOf = (samples: Float32Array<ArrayBuffer>): Samples => ({
  numberOfChannels: 1,
  length: samples.length,
  getChannelData: () => samples,
});

/** What a `WaveShaperNode` with `curve` makes of `x`, as Web Audio defines it. */
const throughCurve = (curve: Float32Array, x: number) => {
  const last = curve.length - 1;
  const at = Math.min(last, Math.max(0, ((x + 1) / 2) * last));
  const below = Math.floor(at);
  const low = curve[below] ?? 0;
  const high = curve[Math.min(last, below + 1)] ?? 0;

  return low + (high - low) * (at - below);
};

describe("master bus", () => {
  test("the soft clip caps a signal 6 dB over full scale, and leaves a quiet one alone", () => {
    const curve = softClipCurve();
    const hot = 10 ** (6 / 20);

    for (let step = -1000; step <= 1000; step++) {
      const x = (step / 1000) * hot;

      expect(Math.abs(throughCurve(curve, x))).toBeLessThanOrEqual(clipCeiling);

      if (Math.abs(x) <= 0.7) expect(throughCurve(curve, x)).toBeCloseTo(x, 6);
    }
  });

  test("a sender's loud or peaky music is turned down to the tracks' level", () => {
    const loud = new Float32Array(1000).map((_, index) =>
      index % 2 === 0 ? 1 : -1,
    );

    const peaky = new Float32Array(100_000);

    peaky[10] = 1;

    expect(normalizeExternalGain(bufferOf(loud))).toBeCloseTo(
      10 ** (-21 / 20),
      4,
    );
    expect(normalizeExternalGain(bufferOf(peaky))).toBeCloseTo(0.708, 4);
    expect(normalizeExternalGain(bufferOf(loud.map((x) => x * 0.01)))).toBe(
      1.5,
    );
  });

  test("a peak between samples is trimmed under the export's ceiling", () => {
    // A quarter of the sample rate, off phase: its samples stop at -3 dB of
    // the level it reaches between them
    const between = new Float32Array(4000).map((_, index) =>
      Math.sin((Math.PI / 2) * index + Math.PI / 4),
    );

    expect(Math.max(...between)).toBeLessThan(0.71);

    trimExportPeaks(bufferOf(between));

    expect(truePeak(between)).toBeCloseTo(0.8414, 3);
  });
});
