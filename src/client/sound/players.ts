import type { Curve, Studio, Target } from "./studio.ts";

/** What every wind instrument has to know about a note. */
export interface Breath {
  readonly at?: number;
  /** In hertz */
  readonly pitch: Curve;
  readonly seconds: number;
  readonly volume?: number;
  readonly into?: Target;
}

function scale(pitch: Curve, factor: number): Curve {
  return typeof pitch === "number"
    ? pitch * factor
    : pitch.map(([seconds, value]) => [seconds, value * factor]);
}

function highestOf(pitch: Curve): number {
  return typeof pitch === "number"
    ? pitch
    : Math.max(...pitch.map(([, value]) => value));
}

/**
 * A dented trombone from the flea market. Starts a bit too low, gets brighter as
 * soon as there is enough air, and growls.
 */
export function blowHorn(
  studio: Studio,
  { at = 0, pitch, seconds, volume = 1, into }: Breath,
): void {
  const base = highestOf(pitch);
  const release = 0.09;
  const bell = studio.filter("highpass", 90, 0.7, into);
  const growl = studio.flutter(31, 0.16, bell);
  // The brightness follows the breath, that is what makes brass sound like brass.
  const brightness = studio.filter(
    "lowpass",
    [
      [0, base * 1.4],
      [at, base * 1.4],
      [at + 0.055, base * 6.5],
      [at + Math.max(0.12, seconds * 0.6), base * 4.2],
      [at + seconds + release, base * 1.6],
    ],
    1.1,
    studio.dirt(2.4, growl),
  );
  const envelope = [
    [0, 0.02],
    [0.035, 0.8 * volume],
    [Math.max(0.05, seconds * 0.5), 0.62 * volume],
    [Math.max(0.06, seconds), 0.55 * volume],
    [Math.max(0.06, seconds) + release, 0],
  ] as const;
  const scoop: Curve =
    typeof pitch === "number"
      ? [
          [0, pitch * 0.955],
          [0.045, pitch * 1.004],
          [0.09, pitch],
        ]
      : pitch;
  const vibrato = {
    perSecond: 5.3,
    depth: [
      [0, 0.0001],
      [0.3, 0.0012],
      [0.7, 0.007],
    ],
  } as const;
  studio.tone({
    at,
    pitch: scoop,
    shape: "sawtooth",
    vibrato,
    volume: envelope,
    into: brightness,
  });
  // The lips never close completely.
  studio.noise({
    at,
    volume: [
      [0, 0.1 * volume],
      [0.05, 0.03 * volume],
      [Math.max(0.06, seconds), 0],
    ],
    into: studio.filter("bandpass", base * 3, 1, into),
  });
}

/** How much each harmonic of a reed sounds. The third one is what bites. */
const reed = [
  1, 0.55, 0.62, 0.3, 0.36, 0.18, 0.22, 0.12, 0.13, 0.08, 0.08, 0.05,
];

/**
 * An accordion that has seen better days: two reeds that do not agree, and a
 * third one an octave above.
 */
export function squeezeAccordion(
  studio: Studio,
  {
    at = 0,
    pitch,
    seconds,
    volume = 1,
    into,
    isRunningOut = false,
  }: Breath & { readonly isRunningOut?: boolean },
): void {
  const base = highestOf(pitch);
  const box = studio.filter(
    "lowpass",
    Math.min(6000, base * 11),
    0.8,
    studio.filter("highpass", 140, 0.7, into),
  );
  const rest = isRunningOut ? 0.12 : 0.75;
  const envelope = (share: number) =>
    [
      [0, 0.02],
      [0.028, share * volume],
      [seconds * 0.4, share * volume * 0.85],
      [seconds, share * volume * rest],
      [seconds + 0.07, 0],
    ] as const;
  for (const [factor, share] of [
    [0.9965, 0.42],
    [1.0042, 0.42],
    [2.003, 0.12],
  ] as const) {
    studio.tone({
      at,
      pitch: scale(pitch, factor),
      shape: reed,
      volume: envelope(share),
      into: box,
    });
  }
  // The bellows can be heard as well.
  studio.noise({
    at,
    volume: [
      [0, 0.001],
      [0.04, 0.035 * volume],
      [seconds, isRunningOut ? 0.09 * volume : 0.012 * volume],
      [seconds + 0.06, 0],
    ],
    into: studio.filter("bandpass", 1500, 0.7, into),
  });
}
