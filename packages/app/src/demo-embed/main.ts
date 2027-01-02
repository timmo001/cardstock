/**
 * The docs demo: the viewer playing a made-up card, with the app's own player
 * and sounds. This is all the docs home page loads before the first press: on
 * its stage it shows a still of the sealed card, and `show.ts`, with the card,
 * the 3D and the sound, comes with the press. Opened by itself, it loads that
 * at once.
 */
import "../index.css";
import "./stage.css";
import {
  type HostThemeMessage,
  hostThemeMessage,
} from "@timmo001/groundwork-tokens/choices";
import { joinStage } from "@timmo001/groundwork-tokens/stage";
import { marker } from "./marker.ts";
import type { Asked, Look } from "./data.ts";

const load = () => import("./show.ts");

document.documentElement.dataset["demo"] = marker;

const page = document.querySelector("main.viewer");
const canvas = page?.querySelector("canvas");
const still = page?.querySelector(".demo-still");
const open = still?.querySelector("button");

if (
  page instanceof HTMLElement &&
  still instanceof HTMLElement &&
  canvas &&
  open
) {
  const parts = { page, canvas, still };

  let started:
    Promise<(asked: Asked, look: Look | undefined) => void> | undefined;

  // The docs page's light or dark, till `show.ts` follows its theme
  let hostTheme: Partial<HostThemeMessage> | undefined;

  window.addEventListener("message", (event) => {
    if (event.source !== window.parent || event.origin !== location.origin) {
      return;
    }

    if (event.data?.type !== hostThemeMessage) return;

    hostTheme = event.data;

    const root = document.documentElement;
    const { mode } = event.data;

    if (mode === "light" || mode === "dark") {
      root.setAttribute("data-gw-mode", mode);
    } else root.removeAttribute("data-gw-mode");
  });

  const unavailable = () => {
    canvas.hidden = true;
    still.hidden = true;
    page.querySelector(".viewer-loading")?.setAttribute("hidden", "");
    page.querySelector(".viewer-missing")?.removeAttribute("hidden");
  };

  /** Opens `look`, or the look `asked` for, once the rest has loaded. */
  const show = (asked: Asked, look?: Look) => {
    const joined = stage;

    if (joined === undefined) return;

    still.setAttribute("aria-busy", "true");
    started ??= load().then(
      (demo) =>
        new Promise((resolve) => {
          demo.stageDemo(parts, joined, hostTheme, resolve);
        }),
    );
    started.then((ready) => {
      ready(asked, look);
    }, unavailable);
  };

  const stage = joinStage<Asked>({
    apply: (change) => {
      show(change);
    },
    first: () => (still.hidden ? canvas : open),
  });

  if (stage === undefined) {
    load().then((demo) => {
      demo.aloneDemo(parts);
    }, unavailable);
  } else {
    const img = still.querySelector("img");

    if (img !== null) img.src = "sealed.webp";

    page.querySelector(".viewer-loading")?.setAttribute("hidden", "");
    still.hidden = false;
    // Out of the keyboard's way till there's a card on it
    canvas.style.visibility = "hidden";
    still.addEventListener("click", () => {
      if (still.getAttribute("aria-busy") === "true") return;

      const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;

      stage.changed(
        { look: "demo" },
        calm ? "Opening the card." : "Opening the envelope, then the card.",
      );
      show({}, "demo");
    });

    // Loading starts as someone reaches for the stage, its quick jumps
    // included, so the press waits no longer than it has to
    const around = window.frameElement?.closest("[data-gw-stage]") ?? still;

    const warm = () => {
      load().catch(() => {});
    };

    for (const type of ["pointerenter", "focusin", "touchstart"]) {
      around.addEventListener(type, warm, { once: true, passive: true });
    }

    // The link under the stage goes back to the one it was built with, after
    // Reset: the card's the same, so it isn't sealed again
    window.parent.postMessage(
      { type: "cardstock-demo:card", link: null },
      location.origin,
    );

    // Once the picture's there, so the first thing to press can be seen
    Promise.resolve(img?.decode()).then(stage.ready, stage.ready);
  }
}
