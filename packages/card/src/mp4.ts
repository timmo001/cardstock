/**
 * The parts of mediabunny an MP4 export uses, in a module of their own so
 * `export.ts` can load them when a video is saved. Importing mediabunny
 * whole on demand would bring all of it, three times the size.
 */
export {
  AudioBufferSource,
  BufferTarget,
  CanvasSource,
  canEncodeVideo,
  getFirstEncodableAudioCodec,
  Mp4OutputFormat,
  Output,
  QUALITY_HIGH,
} from "mediabunny";
