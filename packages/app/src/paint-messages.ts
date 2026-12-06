/**
 * What Browse and its paint worker say to each other: a front to paint, and
 * the front painted. Both sides decode what arrives, as a message is untyped
 * once it crosses.
 */
import { Schema } from "effect";

/** A front to paint: a template's, `width` pixels wide, answered by `key`. */
export const PaintRequest = Schema.Struct({
  key: Schema.String,
  template: Schema.String,
  width: Schema.Number,
});

export interface PaintRequest extends Schema.Schema.Type<typeof PaintRequest> {}

/** The painted front as a WebP, or none where it couldn't be painted. */
export const PaintReply = Schema.Struct({
  key: Schema.String,
  front: Schema.optional(Schema.instanceOf(Blob)),
});

export interface PaintReply extends Schema.Schema.Type<typeof PaintReply> {}
