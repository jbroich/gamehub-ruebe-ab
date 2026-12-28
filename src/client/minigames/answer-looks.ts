import type { Happening } from "./minigame.ts";

// How the picture answers whatever somebody does. The scene cuts these shapes
// out of cardboard, the flat picture paints them, so both say the same.

type FlatPoint = readonly [x: number, y: number];
export type AnswerKind = Happening["kind"];

/** One shape on top of the one before. The first one gets the outline. */
export interface AnswerLayer {
  readonly corners: readonly FlatPoint[];
  readonly color: string;
}

export interface AnswerLook {
  /** In meters, about a head larger than a head. */
  readonly layers: readonly AnswerLayer[];
  readonly seconds: number;
  /**
   * What somebody takes is in their hands. Whatever is larger than that belongs
   * above the face, because everybody wants to see the face they make.
   */
  readonly height: number;
}

const ink = "#120d18";
const bone = "#efe4c8";
const acid = "#f4d01c";
const red = "#e5341c";
const sky = "#7cc4d6";

/** Every second tip is shorter, because nobody draws a perfect star in a hurry. */
function cutStar(
  tips: number,
  outer: number,
  inner: number,
  shorter = 0.78,
): FlatPoint[] {
  return Array.from({ length: 2 * tips }, (_, corner) => {
    const angle = (corner * Math.PI) / tips + Math.PI / 2;
    const tip = corner % 4 === 0 ? outer : outer * shorter;
    const reach = corner % 2 === 1 ? inner : tip;
    return [Math.cos(angle) * reach, Math.sin(angle) * reach] as const;
  });
}

function resize(points: readonly FlatPoint[], size: number): FlatPoint[] {
  return points.map(([x, y]) => [x * size, y * size] as const);
}

const check: readonly FlatPoint[] = [
  [-0.24, 0.03],
  [-0.14, 0.13],
  [-0.05, 0.02],
  [0.17, 0.27],
  [0.28, 0.17],
  [-0.05, -0.2],
];
const cross: readonly FlatPoint[] = [
  [-0.24, 0.15],
  [-0.15, 0.24],
  [0, 0.09],
  [0.15, 0.24],
  [0.24, 0.15],
  [0.09, 0],
  [0.24, -0.15],
  [0.15, -0.24],
  [0, -0.09],
  [-0.15, -0.24],
  [-0.24, -0.15],
  [-0.09, 0],
];
const sign: readonly FlatPoint[] = [
  [0, 0.52],
  [0.56, -0.4],
  [0.47, -0.48],
  [-0.47, -0.48],
  [-0.56, -0.4],
];
const stroke: readonly FlatPoint[] = [
  [-0.08, 0.24],
  [0.08, 0.24],
  [0.05, -0.12],
  [-0.05, -0.12],
];
const point: readonly FlatPoint[] = [
  [-0.06, -0.2],
  [0.06, -0.2],
  [0.06, -0.32],
  [-0.06, -0.32],
];

export const answerLooks: Readonly<Record<AnswerKind, AnswerLook>> = {
  /** It sparkles in the hand. */
  TAKE: {
    layers: [
      { corners: cutStar(4, 0.46, 0.13, 0.7), color: acid },
      { corners: cutStar(4, 0.24, 0.08, 0.7), color: "#fffbe0" },
    ],
    seconds: 0.36,
    height: 1.0,
  },
  /** Ticked off, so nobody asks whether it counted. */
  BRING: {
    layers: [
      { corners: cutStar(12, 0.46, 0.35, 0.9), color: acid },
      { corners: cutStar(12, 0.36, 0.28, 0.9), color: bone },
      { corners: resize(check, 0.85), color: ink },
    ],
    seconds: 0.62,
    height: 1.85,
  },
  /** Small and quickly gone, so that nobody misses the face behind it. */
  HIT: {
    layers: [
      { corners: cutStar(9, 0.46, 0.25), color: ink },
      { corners: cutStar(9, 0.4, 0.2), color: acid },
      { corners: cutStar(9, 0.23, 0.12), color: bone },
    ],
    seconds: 0.26,
    height: 0.8,
  },
  /** Crossed out, and then it falls down. */
  LOSE: {
    layers: [
      { corners: cutStar(8, 0.33, 0.27, 0.86), color: sky },
      { corners: resize(cross, 0.75), color: ink },
    ],
    seconds: 0.62,
    height: 1.85,
  },
  WARN: {
    layers: [
      { corners: resize(sign, 0.8), color: acid },
      { corners: resize(sign, 0.62), color: red },
      { corners: resize(stroke, 0.8), color: bone },
      { corners: resize(point, 0.8), color: bone },
    ],
    seconds: 0.85,
    height: 1.85,
  },
};

/**
 * How far from the middle of a figure somebody touches it who shoves it. A bit
 * less than its body, because a hand does not stop at the surface.
 */
const touchDistance = 0.38;

/** Where a blow lands on somebody, seen from above. */
export function findContact(
  victim: { readonly x: number; readonly z: number },
  shover: { readonly x: number; readonly z: number },
): { x: number; z: number } {
  const [x, z] = [shover.x - victim.x, shover.z - victim.z];
  const share = touchDistance / Math.max(touchDistance, Math.hypot(x, z));
  return { x: victim.x + x * share, z: victim.z + z * share };
}

/** How an answer moves while it is to be seen. */
export interface AnswerPose {
  readonly scale: number;
  /** In meters. */
  readonly rise: number;
  /** As an angle. */
  readonly turn: number;
}

/** @param share From 0, when it appears, to 1, when it is gone. */
export function poseAnswer(kind: AnswerKind, share: number): AnswerPose {
  const pop = Math.min(1, share * 6);
  // Larger than life for a moment, like a stamp that is slammed onto paper.
  const slam = pop + 0.35 * Math.sin(Math.PI * Math.min(1, share * 3));
  const fade = Math.min(1, (1 - share) * 5);
  switch (kind) {
    case "TAKE":
      return { scale: slam * fade, rise: 0.35 * share, turn: 1.6 * share };
    case "BRING":
      return { scale: slam * fade, rise: 0.2 * share, turn: -0.14 };
    case "HIT":
      // Whoever was hit makes a face that nobody should miss.
      return { scale: (pop + slam) * 0.5 * fade, rise: 0, turn: share / 2 };
    case "LOSE":
      return {
        scale: slam * fade,
        rise: 0.25 * share - 1.3 * share ** 2,
        turn: -0.9 * share ** 2,
      };
    case "WARN":
      return {
        scale: slam * fade * (1 + 0.1 * Math.sin(share * 26)),
        rise: 0.05,
        turn: 0.14 * Math.sin(share * 26),
      };
  }
}

/** Points down to where somebody should go. Its tip is at 0. */
export const arrowCorners: readonly FlatPoint[] = [
  [0, 0],
  [0.5, 0.5],
  [0.22, 0.5],
  [0.22, 1.05],
  [-0.22, 1.05],
  [-0.22, 0.5],
  [-0.5, 0.5],
];

/** How high it bounces, in meters. */
export function bounceArrow(seconds: number): number {
  return 0.42 * Math.abs(Math.sin(seconds * 4.6));
}
