/**
 * Signing a card by hand, in the editor: a pad to sign on, or draw something
 * small, with a finger, a pen or the mouse. Its strokes are kept as the
 * card's ink, drawn where it's signed off in the design's pen or in foil.
 */
import {
  decodeStroke,
  drawInk,
  encodeStroke,
  type Ink,
  inkAspect,
  inkLimits,
  type InkPoint,
} from "@timmo001/cardstock-card";
import { GwButton, GwDialog, GwSwitch } from "@timmo001/groundwork-ui";

const dialog = document.querySelector(".card-ink-dialog");
const pad = dialog?.querySelector(".card-ink-pad");
const foil = dialog?.querySelector(".card-ink-foil");
const clear = dialog?.querySelector(".card-ink-clear");
const keep = dialog?.querySelector(".card-ink-keep");

/** The strokes so far, and the one being drawn. */
let strokes: InkPoint[][] = [];
let drawing: InkPoint[] | undefined;
let done: ((ink: Ink | undefined) => void) | undefined;

/** Draws the strokes so far over a clear pad, sized to its pixels. */
const redraw = () => {
  if (!(pad instanceof HTMLCanvasElement)) return;

  const scale = devicePixelRatio;
  const width = Math.round(pad.clientWidth * scale);
  const height = Math.round(pad.clientHeight * scale);

  if (pad.width !== width || pad.height !== height) {
    pad.width = width;
    pad.height = height;
  }

  const paint = pad.getContext("2d");

  if (paint === null) return;

  paint.clearRect(0, 0, width, height);
  paint.strokeStyle = getComputedStyle(pad).color;
  drawInk(paint, strokes, { x: 0, y: 0, width, height });

  if (keep instanceof GwButton) keep.disabled = strokes.length === 0;
};

/** Where on the pad a pointer is, from 0 to 1 each way. */
const pointOf = (event: PointerEvent): InkPoint => {
  if (!(pad instanceof HTMLCanvasElement)) return { x: 0, y: 0 };

  const box = pad.getBoundingClientRect();

  return {
    x: (event.clientX - box.left) / Math.max(box.width, 1),
    y: (event.clientY - box.top) / Math.max(box.height, 1),
  };
};

pad?.addEventListener("pointerdown", (event) => {
  if (!(event instanceof PointerEvent) || !(pad instanceof HTMLElement)) return;

  if (strokes.length >= inkLimits.strokes) return;

  pad.setPointerCapture(event.pointerId);
  drawing = [pointOf(event)];
  strokes.push(drawing);
  redraw();
});

pad?.addEventListener("pointermove", (event) => {
  if (!(event instanceof PointerEvent) || drawing === undefined) return;

  // Every point the pointer passed since the last frame, for a smooth line,
  // or the one it's at where the browser doesn't say
  const passed = event.getCoalescedEvents();

  for (const each of passed.length > 0 ? passed : [event]) {
    if (drawing.length < inkLimits.points) drawing.push(pointOf(each));
  }

  redraw();
});

for (const ending of ["pointerup", "pointercancel"]) {
  pad?.addEventListener(ending, () => {
    drawing = undefined;
  });
}

clear?.addEventListener("click", () => {
  strokes = [];
  redraw();
});

keep?.addEventListener("click", () => {
  if (!(dialog instanceof GwDialog) || strokes.length === 0) return;

  const packed = strokes
    .map(encodeStroke)
    .filter((stroke) => stroke.length >= 2);

  done?.(
    foil instanceof GwSwitch && foil.checked
      ? { strokes: packed, foil: true }
      : { strokes: packed },
  );
  done = undefined;
  dialog.close("keep");
});

dialog?.addEventListener("close", () => {
  done?.(undefined);
  done = undefined;
});

/**
 * Opens the pad, with `ink` already on it if there is some. Answers with the
 * ink as it's kept, or nothing when it's closed without keeping it.
 */
export const signIt = (ink: Ink | undefined) =>
  new Promise<Ink | undefined>((resolve) => {
    if (!(dialog instanceof GwDialog) || !(pad instanceof HTMLElement)) {
      resolve(undefined);

      return;
    }

    strokes = ink?.strokes.map((stroke) => [...decodeStroke(stroke)]) ?? [];
    drawing = undefined;
    done = resolve;

    if (foil instanceof GwSwitch) foil.checked = ink?.foil === true;

    pad.style.aspectRatio = String(inkAspect);
    dialog.show();

    // Sized once it's laid out
    requestAnimationFrame(redraw);
  });
