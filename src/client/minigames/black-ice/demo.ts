import {
  blackIce as rules,
  createBlackIceRules,
  findAimKeys,
  findReach,
  type IceRink,
} from "../../../shared/minigames/black-ice.ts";
import { idle, type Input, type Pawn } from "../../../shared/movement.ts";
import type { Demo, DemoRound } from "../minigame.ts";

/** What somebody does with one block. */
interface Push {
  /** In steps after the block came. */
  readonly at: number;
  /** How much further than the middle it would slide, in meters. */
  readonly further: number;
  /** How far next to the middle, in radians. */
  readonly aside: number;
}

/** Too weak at first, so that the block breaks through the ice. */
const firstPush: Push = { at: 36, further: -2.3, aside: 0 };
/**
 * The last push of all. It knocks away whoever is in the middle, and stays there.
 * Found with
 * a small script, because others are in the way with every number of figures.
 */
const lastPushes: Readonly<Record<number, Push>> = {
  2: { at: 44, further: 1.6, aside: -0.06 },
  3: { at: 44, further: 1.2, aside: 0.06 },
  4: { at: 44, further: 0.8, aside: -0.02 },
  5: { at: 44, further: 0.8, aside: 0.02 },
  6: { at: 44, further: 0.8, aside: -0.02 },
};
/** What everybody else does, one after the other. */
const others: readonly (readonly Push[])[] = [
  [
    { at: 14, further: -0.35, aside: 0 },
    { at: 6, further: -1.5, aside: 0.14 },
  ],
  [
    { at: 26, further: -1.4, aside: 0.14 },
    { at: 18, further: -1.7, aside: -0.22 },
  ],
  // Whoever else is there stays out of the way.
  [
    { at: 20, further: -1.7, aside: -0.2 },
    { at: 12, further: -2.3, aside: 0.25 },
  ],
];

export const blackIceDemo: Demo = {
  start(figureCount, own): DemoRound {
    // The rules draw nothing but the seed.
    const round = createBlackIceRules({ figureCount, random: () => 0.27 });
    const { rink } = round;
    const homes = rink.createPawns();
    const star = Math.max(0, own);
    return {
      rules: round,
      star,
      length: 245,
      captions: [
        { from: 0, text: "Zielen und Schwung holen" },
        { from: 62, text: "Zu schwach: Außen bricht das Eis" },
        { from: 112, text: "Mehr Schwung rempelt andere weg" },
        { from: 160, text: "Am nächsten am Dorsch: 3 Punkte" },
      ],
      steer: (pawns, step) =>
        pawns.map((pawn, position) => {
          const home = homes[position] ?? pawn;
          // Counted from the star, so that it is the same for everybody.
          const place = (position - star + pawns.length) % pawns.length;
          const pushes =
            place === 0
              ? [firstPush, lastPushes[pawns.length] ?? firstPush]
              : others[Math.min(place, others.length) - 1];
          const turn = rink.findTurn(step) % rules.turnsPerGame;
          const push = pushes?.[turn];
          return push ? steer(rink, pawn, home, push, step) : idle;
        }),
    };
  },
};

function steer(
  rink: IceRink,
  pawn: Pawn,
  home: Pawn,
  { at, further, aside }: Push,
  step: number,
): Input {
  const age = step - (rink.turns[rink.findTurn(step)]?.begins ?? 0);
  if (age < at) {
    // The sine of the angle between the face and the middle of the plate.
    const off = pawn.facingX * home.facingZ - pawn.facingZ * home.facingX;
    const missing = aside - off;
    const isOff = Math.abs(missing) > rules.turn * 0.6;
    return isOff && age > 1 ? findAimKeys(home, Math.sign(missing)) : idle;
  }
  const distance = rink.plateRadius + rules.homeDistance;
  const reach = distance - rules.blockDistance + further;
  const isDone = findReach(pawn.windUpSteps ?? 0) >= reach;
  const hasPushed = pawn.shoveCoolDownSteps > 0;
  return { ...idle, jump: !isDone && !hasPushed };
}
