/**
 * Paints Browse's card fronts off the page's thread. A front is a whole
 * design drawn on 2D canvases, and a page of them painted on the page's own
 * thread held it up as they came into view; here they paint one at a time
 * while the page stays free. Built as its own entry, `paint-worker.js`.
 */
import { templates } from "@timmo001/cardstock-card";
import { paintFront } from "@timmo001/cardstock-card/flat";
import { Effect, Exit, Option, Schema } from "effect";
import { type PaintReply, PaintRequest } from "./paint-messages.ts";

const decodeRequest = Schema.decodeUnknownOption(PaintRequest);

/** The template's front as a WebP, or none where it can't be painted. */
const paint = (request: PaintRequest) => {
  const template = templates.find((each) => each.id === request.template);

  if (template === undefined) return Promise.resolve(undefined);

  return Effect.runPromiseExit(
    paintFront(template.card, request.width).pipe(
      Effect.flatMap((canvas) =>
        Effect.promise(() => canvas.convertToBlob({ type: "image/webp" })),
      ),
    ),
  ).then((made) => (Exit.isSuccess(made) ? made.value : undefined));
};

addEventListener("message", (event) => {
  if (!(event instanceof MessageEvent)) return;

  const request = decodeRequest(event.data);

  if (Option.isNone(request)) return;

  const { key } = request.value;

  void paint(request.value).then((front) => {
    const reply: PaintReply = front === undefined ? { key } : { key, front };

    postMessage(reply);
  });
});
