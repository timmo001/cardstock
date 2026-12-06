/**
 * Encoding a GIF a frame at a time: cutting each frame down to its 256
 * colours and writing it out. That's the slow part of saving a GIF, so it
 * runs in a worker when the page gives one (`gif-worker.ts` is its body),
 * and the page only draws the frames; without a worker it runs in place.
 * The two sides speak in the messages here, decoded as they arrive.
 */
import { Effect, Option, Schema } from "effect";
import { applyPalette, GIFEncoder, quantize } from "gifenc";

/** A frame for the worker to write: its RGBA pixels, handed over whole. */
export const GifFrame = Schema.Struct({
  kind: Schema.Literal("frame"),
  pixels: Schema.instanceOf(ArrayBuffer),
  width: Schema.Number,
  height: Schema.Number,
  delay: Schema.Number,
});

export interface GifFrame extends Schema.Schema.Type<typeof GifFrame> {}

/** Asks the worker for the finished file. */
export const GifFinish = Schema.Struct({ kind: Schema.Literal("finish") });

export interface GifFinish extends Schema.Schema.Type<typeof GifFinish> {}

export const GifRequest = Schema.Union([GifFrame, GifFinish]);

export type GifRequest = GifFrame | GifFinish;

/** A frame written, so the page can send the next. */
export const GifWritten = Schema.Struct({ kind: Schema.Literal("written") });

export interface GifWritten extends Schema.Schema.Type<typeof GifWritten> {}

/** The finished file's bytes. */
export const GifDone = Schema.Struct({
  kind: Schema.Literal("done"),
  bytes: Schema.instanceOf(ArrayBuffer),
});

export interface GifDone extends Schema.Schema.Type<typeof GifDone> {}

export const GifReply = Schema.Union([GifWritten, GifDone]);

export type GifReply = GifWritten | GifDone;

/** Writes frames as they come, then the whole file. */
export interface GifWriter {
  readonly write: (
    pixels: Uint8ClampedArray<ArrayBuffer>,
    width: number,
    height: number,
    delay: number,
  ) => void;
  readonly finish: () => ArrayBuffer;
}

/** A writer with gifenc, wherever it runs. */
export const gifWriter = (): GifWriter => {
  const encoder = GIFEncoder();

  return {
    write: (pixels, width, height, delay) => {
      const palette = quantize(pixels, 256);

      encoder.writeFrame(applyPalette(pixels, palette), width, height, {
        palette,
        delay,
      });
    },
    finish: () => {
      encoder.finish();

      return new Uint8Array(encoder.bytes()).buffer;
    },
  };
};

/** Frames handed to the worker and not written yet, at most. */
const inFlight = 4;

/** Encodes a GIF the page draws, frame by frame. */
export interface GifEncoding {
  /** Adds a frame; waits while the worker has its hands full. */
  readonly add: (
    pixels: Uint8ClampedArray<ArrayBuffer>,
    width: number,
    height: number,
    delay: number,
  ) => Promise<void>;
  /** The whole file, once every frame's written. */
  readonly finish: () => Promise<ArrayBuffer>;
}

const decodeReply = Schema.decodeUnknownOption(GifReply);

/** Encodes in place, on the page's own thread. */
const inPlace = (): GifEncoding => {
  const writer = gifWriter();

  return {
    add: (pixels, width, height, delay) => {
      writer.write(pixels, width, height, delay);

      return Promise.resolve();
    },
    finish: () => Promise.resolve(writer.finish()),
  };
};

/** Encodes in `worker`, keeping a few frames in hand so memory stays small. */
const inWorker = (worker: Worker): GifEncoding => {
  let waiting = 0;
  let failed: Error | undefined;
  const ready: (() => void)[] = [];
  let done: ((bytes: ArrayBuffer) => void) | undefined;
  let refuse: ((error: Error) => void) | undefined;

  const fail = (error: Error) => {
    failed = error;
    refuse?.(error);

    for (const wake of ready.splice(0)) wake();
  };

  worker.addEventListener("message", (event) => {
    const reply = decodeReply(event.data);

    if (Option.isNone(reply)) return;

    if (reply.value.kind === "written") {
      waiting -= 1;
      ready.shift()?.();

      return;
    }

    done?.(reply.value.bytes);
  });

  worker.addEventListener("error", (event) => {
    event.preventDefault();
    fail(new Error(event.message || "The GIF's worker stopped"));
  });

  return {
    add: async (pixels, width, height, delay) => {
      if (waiting >= inFlight) {
        await new Promise<void>((wake) => {
          ready.push(wake);
        });
      }

      if (failed !== undefined) throw failed;

      waiting += 1;

      const frame: GifFrame = {
        kind: "frame",
        pixels: pixels.buffer,
        width,
        height,
        delay,
      };

      worker.postMessage(frame, [pixels.buffer]);
    },
    finish: () =>
      new Promise<ArrayBuffer>((resolve, reject) => {
        if (failed !== undefined) {
          reject(failed);

          return;
        }

        done = resolve;
        refuse = reject;

        const finish: GifFinish = { kind: "finish" };

        worker.postMessage(finish);
      }),
  };
};

/**
 * A GIF encoding for this scope: in the worker `makeWorker` starts, ended
 * with the scope, or in place where there's none or it won't start.
 */
export const gifEncoding = (makeWorker: (() => Worker) | undefined) =>
  Effect.gen(function* () {
    if (makeWorker === undefined) return inPlace();

    const worker = yield* Effect.acquireRelease(
      Effect.try(makeWorker).pipe(Effect.option),
      (started) =>
        Effect.sync(() => {
          if (Option.isSome(started)) started.value.terminate();
        }),
    );

    return Option.isSome(worker) ? inWorker(worker.value) : inPlace();
  });
