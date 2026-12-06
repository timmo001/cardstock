/**
 * The worker that encodes a saved GIF off the page's thread: it takes each
 * frame's pixels as the page draws them, cuts them to 256 colours and writes
 * them, then hands back the whole file. An app builds it as an entry of its
 * own and passes `exportCard` a way to start it.
 */
import { Option, Schema } from "effect";
import {
  type GifDone,
  GifRequest,
  type GifWritten,
  type GifWriter,
  gifWriter,
} from "./gif.ts";

const decodeRequest = Schema.decodeUnknownOption(GifRequest);

let writer: GifWriter = gifWriter();

addEventListener("message", (event) => {
  if (!(event instanceof MessageEvent)) return;

  const request = decodeRequest(event.data);

  if (Option.isNone(request)) return;

  if (request.value.kind === "frame") {
    const { pixels, width, height, delay } = request.value;

    writer.write(new Uint8ClampedArray(pixels), width, height, delay);

    const written: GifWritten = { kind: "written" };

    postMessage(written);

    return;
  }

  const bytes = writer.finish();
  const done: GifDone = { kind: "done", bytes };

  // Ready for another GIF, should the page ask
  writer = gifWriter();
  postMessage(done, { transfer: [bytes] });
});
