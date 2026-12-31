// Gags fall from the sky into some minigames. Whoever picks it up shoves
// with it the next time, or something happens to them at once. This is only what
// it does to a pawn. Where it falls is up to `minigames/gag-rain.ts`.

/**
 * - GLOVE: a boxing glove on a spring. The next shove reaches across half of the
 *   field and sends somebody flying.
 * - BUCKET: ends up on the head of whoever is shoved next. Inside, left is right.
 * - BEANS: the next shove goes off backwards, and everybody around is blown away.
 * - CHILI: whoever eats it runs like mad and cannot stop.
 * - MANURE: makes a vegetable grow so large that it runs over everybody.
 */
export const gagKinds = [
  "GLOVE",
  "BUCKET",
  "BEANS",
  "CHILI",
  "MANURE",
] as const;
export type GagKind = (typeof gagKinds)[number];

/** Every number of it. Lengths are in meters, speeds in meters per second. */
export const gags = {
  /** Compared to 10 for a usual shove. */
  gloveSpeed: 15,
  /** Between the middles of both. */
  gloveReach: 5,
  /** Cosine of the angle to both sides in which the glove finds somebody. */
  gloveSpread: 0.6,
  beansSpeed: 12,
  beansReach: 2.9,
  /** How high somebody is lifted by their own beans. */
  beansLift: 5.5,
  chiliPace: 1.6,
  giantPace: 0.9,
  giantSpeed: 13,
  /** How fast somebody flies who is only in the way of a giant. */
  trampleSpeed: 9,
  /** Between the middles of both. The bodies touch each other at 1. */
  trampleReach: 1.3,
  /** A giant that stands still tramples nobody. */
  trampleFrom: 2,
} as const;

/** How long it lasts, in steps, beginning with the shove or with the first bite. */
export const gagSteps: Readonly<Record<GagKind, number>> = {
  GLOVE: 14,
  BUCKET: 75,
  BEANS: 26,
  CHILI: 80,
  MANURE: 120,
};

/** These do something as soon as somebody has them, and not with a shove. */
const instantKinds: ReadonlySet<GagKind> = new Set(["CHILI", "MANURE"]);

/** Nobody has more than one of these at a time. */
export interface CarriedGag {
  /** Which of all that has fallen from the sky, so that it is not there twice. */
  readonly id: number;
  readonly kind: GagKind;
  /** For how many more steps it does something. Missing as long as it waits. */
  readonly stepsLeft?: number;
}

export interface GagCarrier {
  readonly gag?: CarriedGag | undefined;
}

/** What somebody has right after picking it up. */
export function pickUpGag(id: number, kind: GagKind): CarriedGag {
  return instantKinds.has(kind) ? useGag({ id, kind }) : { id, kind };
}

export function useGag({ id, kind }: CarriedGag): CarriedGag {
  return { id, kind, stepsLeft: gagSteps[kind] };
}

/** Whether somebody still has it in their hands. */
export function holdsGag({ gag }: GagCarrier, kind: GagKind): boolean {
  return gag?.kind === kind && gag.stepsLeft === undefined;
}

/** Whether it does something to them right now. */
export function feelsGag({ gag }: GagCarrier, kind: GagKind): boolean {
  return gag?.kind === kind && gag.stepsLeft !== undefined;
}

/** One step later. Nothing at all once it is over. */
export function wearOffGag({ gag }: GagCarrier): CarriedGag | undefined {
  if (gag?.stepsLeft === undefined) return gag;
  if (gag.stepsLeft <= 1) return undefined;
  return { ...gag, stepsLeft: gag.stepsLeft - 1 };
}

interface Direction {
  readonly x: number;
  readonly z: number;
}

/** Where somebody really goes who wants to go somewhere. */
export function steerWithGag<Wish extends Direction>(
  pawn: GagCarrier & { readonly facingX: number; readonly facingZ: number },
  wish: Wish,
): Wish {
  // With a bucket on the head, nobody knows where they are.
  if (feelsGag(pawn, "BUCKET")) return { ...wish, x: -wish.x, z: -wish.z };
  if (!feelsGag(pawn, "CHILI")) return wish;
  const length = Math.sqrt(wish.x * wish.x + wish.z * wish.z);
  // Standing still is no option with a burning mouth.
  if (length === 0) return { ...wish, x: pawn.facingX, z: pawn.facingZ };
  const haste = Math.max(1, 1 / length);
  return { ...wish, x: wish.x * haste, z: wish.z * haste };
}

/** How fast somebody walks, compared to everybody else. */
export function findGagPace(pawn: GagCarrier): number {
  if (feelsGag(pawn, "CHILI")) return gags.chiliPace;
  return feelsGag(pawn, "MANURE") ? gags.giantPace : 1;
}
