import {
  distort,
  findError,
  type GoodsKind,
  countHeld,
  isOpen,
  countResting,
  riggedScales,
  type RiggedScalesDetails,
  type ScalesRound,
  weigh,
} from "../../shared/minigames/rigged-scales.ts";
import { idle } from "../../shared/movement.ts";
import { drawInteger } from "../../shared/random.ts";
import type { Autopilot } from "../room.ts";
import type { BotOptions, BotStrength } from "./minigame.ts";

/** What makes a bot human. Times are in steps. */
interface Weaknesses {
  /** How much too early or too late it lets go. */
  spread: number;
  /** How often it forgets what hangs on the scales. */
  oblivion: number;
}

const weaknesses: Record<BotStrength, Weaknesses> = {
  WEAK: { spread: 11, oblivion: 0.3 },
  AVERAGE: { spread: 8, oblivion: 0.16 },
  STRONG: { spread: 5, oblivion: 0.05 },
};

/** Plays Falsche Waage. Knows nothing but what every page has been told. */
export function createRiggedScalesBot(
  readDetails: () => RiggedScalesDetails,
  { position, strength, random }: BotOptions,
): Autopilot {
  const { spread, oblivion } = weaknesses[strength];
  let known: number | undefined;
  let beginsAt = 0;
  let goal = 0;

  function plan(round: ScalesRound): void {
    const { announcement } = riggedScales;
    beginsAt = round.from + announcement + drawInteger(random, 6, 28);
    // The sum of three numbers is rarely close to the largest mistake.
    const mood = random() + random() + random() - 1.5;
    const mistake = spread * mood;
    const isForgetful = random() < oblivion;
    const wanted = isForgetful
      ? // Lets go when the scale shows what is wanted, like the first time.
        round.target - distort(0, round.fault)
      : round.target;
    const best = findBest(round.goods, wanted);
    goal = Math.max(riggedScales.shortestHold, best + mistake);
  }

  return (pawns, step) => {
    const round = readDetails().rounds.at(-1);
    const pawn = pawns[position];
    if (!round || !pawn) return idle;
    if (round.from !== known) {
      known = round.from;
      plan(round);
    }
    const isFilling =
      isOpen(round, step) &&
      step >= beginsAt &&
      countResting(pawn) === 0 &&
      countHeld(pawn) < goal;
    return { ...idle, jump: isFilling };
  };
}

/** For how many steps the key has to be down. */
function findBest(goods: GoodsKind, wanted: number): number {
  let best = 0;
  for (let held = 0; held <= riggedScales.opening; held++) {
    const isBetter =
      findError(weigh(goods, held), wanted) <
      findError(weigh(goods, best), wanted);
    if (isBetter) best = held;
  }
  return best;
}
