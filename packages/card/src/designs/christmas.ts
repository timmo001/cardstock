/**
 * Christmas: deep green stock with a choice of foil artwork on the front (a
 * line-drawn wreath, an engraved tree, hanging baubles, a star of rays, or
 * snow over hills), and the title set in Fraunces italic where the artwork
 * places it. Cream pages inside, and a red envelope lined in green printed
 * with gold.
 */
import { artOf } from "../registry.ts";
import { cardFonts } from "../render/fonts.ts";
import { christmasArt } from "./christmas-art.ts";
import { defineDesign } from "./define.ts";
import { flourish, frame, pattern, sprig, star } from "./ornaments.ts";
import {
  back,
  framePictures,
  fill,
  foiled,
  frontPicture,
  handwritten,
  insidePicture,
  measure,
  title,
} from "./paint.ts";

export const christmas = defineDesign({
  id: "christmas",
  paper: { roughness: 0.86, grain: 0.7 },
  colours: {
    paper: "#163b2f",
    inside: "#f7f3ea",
    ink: "#e9dfc8",
    pen: "#1d2747",
    accent: "#b3322c",
    foil: "#e3bf6b",
    envelope: "#7a1c21",
    liner: "#1d4636",
  },
  palettes: {
    red: {
      paper: "#7d1d24",
      inside: "#f7f3ea",
      ink: "#f3e6cc",
      pen: "#1d2747",
      accent: "#f2e3c2",
      foil: "#e3bf6b",
      envelope: "#1d4636",
      liner: "#5e151b",
    },
    midnight: {
      paper: "#172038",
      inside: "#f5f2ec",
      ink: "#e6e1d3",
      pen: "#1d2747",
      accent: "#c0392b",
      foil: "#d5dbe4",
      envelope: "#2a3550",
      liner: "#0f1628",
    },
  },
  fonts: { display: cardFonts.serif, hand: cardFonts.hand },
  build: (faces, build) => {
    const { colours } = build;
    const { front, insideLeft, insideRight, liner } = faces;
    const { width, height } = front;
    const unit = measure(front);

    fill(front, colours.paper);

    const picture = frontPicture(front, build);

    // The card's artwork places its own title; with pictures instead, they
    // sit in the fine frame with the title under them
    const place = picture.ornaments
      ? christmasArt[artOf({ design: "christmas", art: build.card.art })](
          front,
          build,
        )
      : { top: 0.68, size: 0.105, flourish: true };

    if (!picture.ornaments) {
      foiled(front, colours.foil, (paint) => frame(paint, front, unit * 0.055));
    }

    if (picture.framed.length > 0) {
      framePictures(
        front,
        build,
        picture.framed,
        {
          x: width / 2 - unit * 0.36,
          y: unit * 0.14,
          width: unit * 0.72,
          height: height * 0.5,
        },
        unit * 0.004,
      );
    }

    const end = title(front, build, {
      top: height * place.top,
      largest: Math.round(unit * place.size),
      italic: true,
      weight: 400,
    });

    if (place.flourish) {
      foiled(front, colours.foil, (paint) =>
        flourish(paint, width / 2, end + unit * 0.06, unit * 0.3),
      );
    }

    // Inside left: cream, with a small sprig low down
    fill(insideLeft, colours.inside);
    foiled(insideLeft, colours.foil, (paint) => {
      paint.globalAlpha = 0.85;
      sprig(
        paint,
        insideLeft.width / 2 - unit * 0.02,
        insideLeft.height * 0.86,
        unit * 0.16,
        -0.5,
      );
      sprig(
        paint,
        insideLeft.width / 2 + unit * 0.02,
        insideLeft.height * 0.86,
        unit * 0.14,
        0.5,
      );
    });

    insidePicture(insideLeft, build);
    handwritten(insideRight, build);
    back(faces.back, build);

    // The liner: green printed with small gold stars
    fill(liner, colours.liner);
    foiled(liner, colours.foil, (paint) => {
      pattern(paint, liner, liner.width * 0.09, (draw, x, y) =>
        star(draw, x, y, liner.width * 0.012),
      );
    });
  },
});
