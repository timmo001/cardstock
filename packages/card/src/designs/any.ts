/**
 * Any occasion: bright white stock with a choice of quiet foil artwork on
 * the front (a pair of sprigs in a fine frame, tall stems, a rising sun, or
 * overlapping rings), and the title printed in Fraunces where the artwork
 * places it, with one more sprig on the inside cover. A kraft envelope lined
 * in navy with foil dots.
 */
import { artOf } from "../registry.ts";
import { cardFonts } from "../render/fonts.ts";
import { anyArt } from "./any-art.ts";
import { defineDesign } from "./define.ts";
import { flourish, frame, pattern, sprig } from "./ornaments.ts";
import {
  back,
  coverShared,
  fill,
  foiled,
  frontPicture,
  handwritten,
  insidePicture,
  measure,
  title,
} from "./paint.ts";

export const any = defineDesign({
  id: "any",
  paper: { roughness: 0.88, grain: 0.6 },
  colours: {
    paper: "#f8f6f1",
    inside: "#f8f6f1",
    ink: "#26262b",
    pen: "#1d2747",
    accent: "#3a5a78",
    foil: "#c2a46e",
    envelope: "#c9a77c",
    liner: "#233a5c",
  },
  palettes: {
    kraft: {
      paper: "#c4a079",
      inside: "#f6f0e4",
      ink: "#3a2a1a",
      pen: "#1d2747",
      accent: "#6b4a2b",
      foil: "#f1ebdf",
      envelope: "#f6f0e4",
      liner: "#8a6a46",
    },
    sky: {
      paper: "#d3e3ef",
      inside: "#f8fafc",
      ink: "#1f3550",
      pen: "#1d2747",
      accent: "#3a5a78",
      foil: "#4a6a92",
      envelope: "#f8f6f1",
      liner: "#9fbcd6",
    },
    ink: {
      paper: "#202026",
      inside: "#f6f4ef",
      ink: "#ecebe6",
      pen: "#1d2747",
      accent: "#c2a46e",
      foil: "#dcbc7c",
      envelope: "#c9a77c",
      liner: "#202026",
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
    // sit in a fine frame with the title under them
    const place = picture.ornaments
      ? anyArt[artOf({ design: "any", art: build.card.art })](front, build)
      : { top: 0.6, size: 0.11, flourish: true };

    if (!picture.ornaments) {
      foiled(front, colours.foil, (paint) => frame(paint, front, unit * 0.06));
    }

    if (picture.framed.length > 0) {
      coverShared(
        front.colour,
        picture.framed,
        {
          x: width / 2 - unit * 0.35,
          y: unit * 0.15,
          width: unit * 0.7,
          height: height * 0.5,
        },
        unit * 0.02,
      );
    }

    const end = title(front, build, {
      top: height * place.top,
      largest: Math.round(unit * place.size),
      weight: 500,
      ink: colours.ink,
    });

    if (place.flourish) {
      foiled(front, colours.foil, (paint) =>
        flourish(paint, width / 2, end + unit * 0.06, unit * 0.26),
      );
    }

    fill(insideLeft, colours.inside);
    foiled(insideLeft, colours.foil, (paint) =>
      sprig(
        paint,
        insideLeft.width / 2,
        insideLeft.height * 0.88,
        measure(insideLeft) * 0.14,
        0,
      ),
    );
    insidePicture(insideLeft, build);
    handwritten(insideRight, build);
    back(faces.back, build);

    fill(liner, colours.liner);
    foiled(liner, colours.foil, (paint) => {
      pattern(paint, liner, liner.width * 0.06, (draw, x, y) => {
        draw.beginPath();
        draw.arc(x, y, liner.width * 0.005, 0, Math.PI * 2);
        draw.fill();
      });
    });
  },
});
