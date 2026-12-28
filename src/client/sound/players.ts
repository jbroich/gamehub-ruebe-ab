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

/** A note that is never quite steady, as with everybody who has to breathe. */
function wobble(
  studio: Studio,
  pitch: number,
  { cents, scoop, seconds }: { cents: number; scoop: number; seconds: number },
): Curve {
  const points: [number, number][] = [
    [0, pitch * 2 ** (scoop / 1200)],
    [studio.between(0.03, 0.055), pitch * 2 ** (scoop / -9000)],
  ];
  for (let at = 0.12; at < seconds; at += studio.between(0.09, 0.17)) {
    points.push([at, pitch * 2 ** (studio.between(-cents, cents) / 1200)]);
  }
  points.push([Math.max(0.2, seconds + 0.1), pitch]);
  return points;
}

/** How loud every harmonic is that lies on this hill. */
function shapeHarmonics(
  pitch: number,
  loudnessAt: (hertz: number, number: number) => number,
): number[] {
  const count = Math.min(40, Math.floor(15_000 / pitch));
  return Array.from({ length: count }, (_, index) =>
    loudnessAt(pitch * (index + 1), index + 1),
  );
}

/**
 * Brass, one or several of them. What makes it brass is that its high harmonics
 * come later than the low ones, and go first. So the same note is there twice,
 * dark and bright, and only the dark one is held.
 */
export function playBrass(
  studio: Studio,
  {
    at = 0,
    pitch,
    seconds,
    volume = 1,
    into,
    players = 1,
    bell = 620,
    bite = 1,
  }: Omit<Breath, "pitch"> & {
    readonly pitch: number;
    readonly players?: number;
    /** In hertz, where the instrument itself is loudest. Large ones are low. */
    readonly bell?: number;
    /** How sharply it is blown. */
    readonly bite?: number;
  },
): void {
  const hill = (hertz: number, center: number, width: number) =>
    Math.exp(-(Math.log2(hertz / center) ** 2) / width);
  const dark = shapeHarmonics(
    pitch,
    (hertz) => 0.18 / (1 + (hertz / bell) ** 2.4) + hill(hertz, bell, 1.3),
  );
  const bright = shapeHarmonics(
    pitch,
    (hertz) => hill(hertz, bell * 2.6, 2) + 0.5 * hill(hertz, bell * 5, 1.2),
  );
  for (let player = 0; player < players; player++) {
    const start = at + (player === 0 ? 0 : studio.between(0.002, 0.02));
    const share = volume / Math.sqrt(players);
    const tune =
      2 ** (studio.between(-1, 1) * (players > 1 ? 7 : 2) * (1 / 1200));
    const curve = wobble(studio, pitch * tune, {
      cents: 3.5,
      scoop: studio.between(-75, -35),
      seconds,
    });
    const vibrato = {
      perSecond: studio.between(4.9, 5.7),
      depth: [
        [0, 0.0001],
        [0.35, 0.0008],
        [0.8, studio.between(0.004, 0.008)],
      ],
    } as const;
    const end = Math.max(0.08, seconds);
    studio.tone({
      at: start,
      pitch: curve,
      shape: dark,
      vibrato,
      volume: [
        [0, 0.01],
        [0.028, 0.85 * share],
        [Math.min(0.07, end * 0.7), 0.7 * share],
        [Math.max(0.075, end * 0.6), 0.74 * share],
        [end, 0.6 * share],
        [end + 0.09, 0],
      ],
      into,
    });
    studio.tone({
      at: start,
      pitch: curve,
      shape: bright,
      vibrato,
      volume: [
        [0, 0.001],
        [0.022, 0.12 * share * bite],
        [0.045, 0.62 * share * bite],
        [Math.max(0.05, Math.min(0.15, end * 0.8)), 0.3 * share * bite],
        [Math.max(0.055, end * 0.75), 0.24 * share * bite],
        [end + 0.03, 0],
      ],
      into,
    });
    // The lips, before there is a note.
    studio.noise({
      at: start,
      volume: [
        [0, 0.12 * share],
        [0.03, 0.05 * share],
        [end, 0.012 * share],
        [end + 0.05, 0],
      ],
      into: studio.filter("bandpass", Math.min(4000, bell * 3), 0.8, into),
    });
  }
}

/** One reed and a wooden tube, which leaves out every second harmonic. */
export function playClarinet(
  studio: Studio,
  {
    at = 0,
    pitch,
    seconds,
    volume = 1,
    into,
  }: Omit<Breath, "pitch"> & { readonly pitch: number },
): void {
  const soft = shapeHarmonics(pitch, (hertz, number) =>
    number % 2 ? 1 / number ** 1.5 : 0.05 / (1 + (1500 / hertz) ** 2),
  );
  const reedy = shapeHarmonics(
    pitch,
    (hertz, number) =>
      (number % 2 ? 1 : 0.35) * Math.exp(-(Math.log2(hertz / 1900) ** 2) / 1.6),
  );
  const curve = wobble(studio, pitch, { cents: 2.5, scoop: -28, seconds });
  const vibrato = {
    perSecond: 5.1,
    depth: [
      [0, 0.0001],
      [0.3, 0.001],
      [0.7, 0.0045],
    ],
  } as const;
  const end = Math.max(0.08, seconds);
  studio.tone({
    at,
    pitch: curve,
    shape: soft,
    vibrato,
    volume: [
      [0, 0.02],
      [0.03, 0.75 * volume],
      [end * 0.5 + 0.04, 0.8 * volume],
      [end, 0.62 * volume],
      [end + 0.08, 0],
    ],
    into,
  });
  studio.tone({
    at,
    pitch: curve,
    shape: reedy,
    vibrato,
    volume: [
      [0, 0.001],
      [0.028, 0.2 * volume],
      [end * 0.5 + 0.03, 0.13 * volume],
      [end + 0.03, 0],
    ],
    into,
  });
  studio.noise({
    at,
    volume: [
      [0, 0.09 * volume],
      [0.04, 0.03 * volume],
      [end, 0.02 * volume],
      [end + 0.06, 0],
    ],
    into: studio.filter("bandpass", 2600, 0.7, into),
  });
}

/** Two lips and nothing else. Every note is found from a bit below. */
export function whistleNote(
  studio: Studio,
  {
    at = 0,
    pitch,
    seconds,
    volume = 1,
    into,
  }: Omit<Breath, "pitch"> & { readonly pitch: number },
): void {
  const end = Math.max(0.08, seconds);
  const curve = wobble(studio, pitch, {
    cents: 5,
    scoop: studio.between(-130, -70),
    seconds,
  });
  studio.tone({
    at,
    pitch: curve,
    shape: [1, 0.035, 0.012],
    vibrato: {
      perSecond: 5.6,
      depth: [
        [0, 0.0001],
        [0.22, 0.0015],
        [0.6, 0.009],
      ],
    },
    volume: [
      [0, 0.02],
      [0.04, 0.8 * volume],
      [end * 0.6 + 0.02, 0.9 * volume],
      [end, 0.6 * volume],
      [end + 0.07, 0],
    ],
    into,
  });
  // More air than anybody would admit.
  studio.noise({
    at,
    volume: [
      [0, 0.5 * volume],
      [0.05, 0.3 * volume],
      [end, 0.22 * volume],
      [end + 0.07, 0],
    ],
    into: studio.filter("bandpass", pitch, 14, into),
  });
  studio.noise({
    at,
    volume: [
      [0, 0.05 * volume],
      [end, 0.02 * volume],
      [end + 0.05, 0],
    ],
    into: studio.filter("bandpass", 3800, 0.7, into),
  });
}
