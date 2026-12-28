import {
  findError,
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
  /** How much worse that gets if the scales are rigged. */
  confusion: number;
}

const weaknesses: Record<BotStrength, Weaknesses> = {
  WEAK: { spread: 9, confusion: 1.5 },
  AVERAGE: { spread: 6.5, confusion: 1.4 },
  STRONG: { spread: 4.5, confusion: 1.25 },
};

/** Everybody rather stops too early, because too much is worse. */
const caution = 1.2;

/** Plays Falsche Waage. Knows nothing but what every page has been told. */
export function createRiggedScalesBot(
  readDetails: () => RiggedScalesDetails,
  { position, strength, random }: BotOptions,
): Autopilot {
  const { spread, confusion } = weaknesses[strength];
  let known: number | undefined;
  let beginsAt = 0;
  let goal = 0;

  function plan(round: ScalesRound): void {
    const { announcement } = riggedScales;
    beginsAt = round.from + announcement + drawInteger(random, 6, 28);
    // The sum of three numbers is rarely close to the largest mistake.
    const mood = random() + random() + random() - 1.5;
    const effort = round.fault.kind === "NONE" ? 1 : confusion;
    const mistake = spread * effort * mood * 1.1 - caution;
    goal = Math.max(riggedScales.shortestHold, findBest(round) + mistake);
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
function findBest({ goods, target }: ScalesRound): number {
  let best = 0;
  for (let held = 0; held <= riggedScales.opening; held++) {
    const isBetter =
      findError(weigh(goods, held), target) <
      findError(weigh(goods, best), target);
    if (isBetter) best = held;
  }
  return best;
}
