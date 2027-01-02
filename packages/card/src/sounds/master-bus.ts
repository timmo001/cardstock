/**
 * The one way to the speakers: music and foley each on a bus of their own,
 * into a limiter, then a soft clip that no signal gets past, then the mute.
 * The live card, a preview and a saved video all play through it, so none can
 * spike. Also here: the gain that tames a sender's own music, and the trim
 * that keeps a saved video's true peak under its ceiling.
 */

/** Where the soft clip starts to bend: -3 dBFS. Under it, sound is untouched. */
const clipKnee = 0.708;

/** What the soft clip never passes: -1 dBFS. */
export const clipCeiling = 0.891;

/** The loudness a sender's own music is brought to: -21 dBFS RMS. */
const externalRms = 10 ** (-21 / 20);

/** The highest peak a sender's own music is left with: -3 dBFS. */
const externalPeak = 0.708;

/** A saved video's true-peak ceiling: -1.5 dBTP. */
export const exportCeiling = 0.8414;

/** Sample `x` through the soft clip: a `tanh` knee up to the ceiling. */
const softClip = (x: number) => {
  const level = Math.abs(x);

  if (level <= clipKnee) return x;

  const room = clipCeiling - clipKnee;

  return (
    Math.sign(x) * (clipKnee + room * Math.tanh((level - clipKnee) / room))
  );
};

/** The soft clip as a `WaveShaperNode`'s curve, over -1 to 1. */
export const softClipCurve = (points = 8193) =>
  Float32Array.from({ length: points }, (_, index) =>
    softClip((index / (points - 1)) * 2 - 1),
  );

export interface MasterBus {
  /** Where the card's music plays into. */
  readonly musicBus: GainNode;
  /** Where the paper and cracker sounds play into. */
  readonly foleyBus: GainNode;
  readonly setMuted: (muted: boolean) => void;
}

export const createMasterBus = (
  context: BaseAudioContext,
  options: { readonly muted: boolean },
): MasterBus => {
  const musicBus = context.createGain();
  const foleyBus = context.createGain();
  const limiter = context.createDynamicsCompressor();
  const clip = context.createWaveShaper();
  const masterGain = context.createGain();

  musicBus.gain.value = 1;
  foleyBus.gain.value = 0.75;

  limiter.threshold.value = -6;
  limiter.knee.value = 3;
  limiter.ratio.value = 20;
  limiter.attack.value = 0.001;
  limiter.release.value = 0.08;

  clip.curve = softClipCurve();
  clip.oversample = "4x";

  masterGain.gain.value = options.muted ? 0 : 1;

  musicBus.connect(limiter);
  foleyBus.connect(limiter);
  limiter.connect(clip);
  clip.connect(masterGain);
  masterGain.connect(context.destination);

  return {
    musicBus,
    foleyBus,
    setMuted: (muted) => {
      masterGain.gain.setTargetAtTime(muted ? 0 : 1, context.currentTime, 0.05);
    },
  };
};

/** The parts of an `AudioBuffer` that measuring and scaling it need. */
export type Samples = Pick<
  AudioBuffer,
  "numberOfChannels" | "length" | "getChannelData"
>;

const channelsOf = (buffer: Samples) =>
  Array.from({ length: buffer.numberOfChannels }, (_, channel) =>
    buffer.getChannelData(channel),
  );

/**
 * The gain that brings a sender's own music to the built-in tracks' level:
 * -21 dBFS RMS, its peak no higher than -3 dBFS, within 0.05 to 1.5.
 */
export const normalizeExternalGain = (buffer: Samples) => {
  let squares = 0;
  let peak = 0;

  for (const samples of channelsOf(buffer)) {
    for (const sample of samples) {
      squares += sample * sample;
      peak = Math.max(peak, Math.abs(sample));
    }
  }

  // Silence stays as it is
  if (peak === 0) return 1;

  const rms = Math.sqrt(squares / (buffer.length * buffer.numberOfChannels));
  const gain = Math.min(externalRms / rms, externalPeak / peak);

  return Math.min(1.5, Math.max(0.05, gain));
};

/** Multiplies every sample of `buffer` by `gain`, in place. */
export const scaleSamples = (buffer: Samples, gain: number) => {
  for (const samples of channelsOf(buffer)) {
    for (let index = 0; index < samples.length; index++) {
      samples[index] = (samples[index] ?? 0) * gain;
    }
  }
};

/** Samples each side of a point that its value between samples is drawn from. */
const reach = 8;

/**
 * Windowed-sinc filters for the points a quarter, half and three quarters of
 * the way between two samples: 4x oversampling.
 */
const betweens = [0.25, 0.5, 0.75].map((offset) =>
  Float64Array.from({ length: reach * 2 }, (_, tap) => {
    const distance = tap - (reach - 1) - offset;
    const window = 0.5 + 0.5 * Math.cos((Math.PI * distance) / reach);

    return (window * Math.sin(Math.PI * distance)) / (Math.PI * distance);
  }),
);

/** The highest level `samples` reach, between samples as well as on them. */
export const truePeak = (samples: Float32Array) => {
  let peak = 0;

  for (let index = 0; index < samples.length; index++) {
    peak = Math.max(peak, Math.abs(samples[index] ?? 0));

    for (const filter of betweens) {
      let value = 0;

      for (let tap = 0; tap < filter.length; tap++) {
        value += (samples[index + tap - (reach - 1)] ?? 0) * (filter[tap] ?? 0);
      }

      peak = Math.max(peak, Math.abs(value));
    }
  }

  return peak;
};

/**
 * Turns the whole of `buffer` down, in place, when any sample or point between
 * samples is over `ceiling`. One gain for all of it, so nothing pumps.
 */
export const trimExportPeaks = <Buffer extends Samples>(
  buffer: Buffer,
  ceiling = exportCeiling,
) => {
  const peak = Math.max(0, ...channelsOf(buffer).map(truePeak));

  if (peak > ceiling) scaleSamples(buffer, ceiling / peak);

  return buffer;
};
