import type { FigureName } from "../../scene/figures/cast.ts";

/**
 * When everything happens after a game was decided, in seconds. The picture, the
 * texts and the sounds all follow this one, so they cannot drift apart.
 */
export interface FinalePlan {
  /** The game itself is gone, and the stage of the winner is there. */
  readonly stageAt: number;
  /** Who won, in large letters. */
  readonly titleAt: number;
  /** Kresse says what she thinks of it. */
  readonly judgedAt: number;
  /** The first tomato hits whoever did not win. */
  readonly peltedAt: number;
  /** The coins begin to fly, and so long the numbers count. */
  readonly paidAt: number;
  readonly payingSeconds: number;
  /** The whole ranking. Comes last, because it tells the name once more. */
  readonly rankedAt: number;
  /** From now on, a key means that somebody has seen enough. */
  readonly skippableAt: number;
  readonly seconds: number;
}

/** With so much time or less, there is just enough to see who won. */
const shortest: FinalePlan = {
  stageAt: 0.8,
  titleAt: 1,
  judgedAt: 1.4,
  peltedAt: 1.25,
  paidAt: 1.3,
  payingSeconds: 0.6,
  rankedAt: 1.6,
  skippableAt: 1.4,
  seconds: 2.5,
};
const longest: FinalePlan = {
  stageAt: 1.35,
  titleAt: 2.1,
  judgedAt: 2.7,
  peltedAt: 2.75,
  paidAt: 3.4,
  payingSeconds: 1.3,
  rankedAt: 4.3,
  skippableAt: 2.5,
  seconds: 6.8,
};

/** @param seconds How long the end takes in total. */
export function planFinale(seconds: number): FinalePlan {
  const range = longest.seconds - shortest.seconds;
  const share = Math.min(1, Math.max(0, (seconds - shortest.seconds) / range));
  const mix = (key: keyof FinalePlan) =>
    shortest[key] + (longest[key] - shortest[key]) * share;
  return {
    stageAt: mix("stageAt"),
    titleAt: mix("titleAt"),
    judgedAt: mix("judgedAt"),
    peltedAt: mix("peltedAt"),
    paidAt: mix("paidAt"),
    payingSeconds: mix("payingSeconds"),
    rankedAt: mix("rankedAt"),
    skippableAt: mix("skippableAt"),
    seconds,
  };
}

/** What the audience has brought along, and whom it is meant for. */
export interface Missile {
  readonly kind: "TOMATO" | "EGG";
  /** By the position of the pawns. */
  readonly target: number;
  /** When it hits, in seconds since the game was decided. */
  readonly landsAt: number;
  /** Which one it is for this target, from 0. */
  readonly number: number;
}

/** So long before it lands, it comes into the picture. */
export const missileSeconds = 0.5;
const betweenTargets = 0.17;
const betweenSalvos = 0.62;

/**
 * Whoever did not win gets something thrown at them, and the worst one most of
 * it. If nobody won, all of them have to share.
 * @param groups Positions from best to worst.
 */
export function planMissiles(
  groups: readonly (readonly number[])[],
  { peltedAt }: Pick<FinalePlan, "peltedAt">,
): Missile[] {
  const isDraw = groups.length < 2;
  const losers = isDraw ? groups : groups.slice(1);
  return losers
    .flatMap((group, rank) =>
      group.map((target) => ({
        target,
        count: isDraw ? 1 : rank === losers.length - 1 ? 3 : 2,
      })),
    )
    .flatMap(({ target, count }, index) =>
      Array.from({ length: count }, (_, number): Missile => ({
        kind: (index + number) % 3 === 1 ? "EGG" : "TOMATO",
        target,
        number,
        landsAt: peltedAt + index * betweenTargets + number * betweenSalvos,
      })),
    )
    .toSorted((one, other) => one.landsAt - other.landsAt);
}

/**
 * What everybody does as a winner, in seconds since they appeared. Belongs to the
 * movements in `scene/figures/finales`.
 */
export const beats = {
  /** The crate bursts. */
  KNARZ: { crushes: 0.8 },
  ZUNDER: { spitsFrom: 1.02, spitsUntil: 2.2 },
  /** The coat flies open, and a coin goes up and comes down again. */
  BARON: { flings: 0.5, flicks: 2.05, catches: 3.1 },
  SPLITTER: { strokes: [0.66, 1.1, 1.5, 1.9, 2.3, 2.87] },
  LOCKE: { swings: [0.35, 0.85], slams: 1.46 },
  KOLBEN: { pops: [0.85, 1, 1.18, 1.4] },
} as const satisfies Record<FigureName, unknown>;
