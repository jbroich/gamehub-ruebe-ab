import {
  canDrop,
  crateCraze,
  findHookX,
  windAt,
  type Yard,
} from "../../shared/minigames/crate-craze.ts";
import { shapeOf } from "../../shared/minigames/crate-tower.ts";
import { idle } from "../../shared/movement.ts";
import type { Random } from "../../shared/random.ts";
import type { Autopilot } from "../room.ts";
import type { BotOptions, BotStrength } from "./minigame.ts";

/** What makes a bot human. */
export interface Builder {
  /** It lets go up to this many steps too early or too late. */
  timingError: number;
  /** How likely it lets the crate pass once more, to see it calm down. */
  patience: number;
  /** How well it puts crates to where they hold up a tower that leans. */
  foresight: number;
}

const builders: Record<BotStrength, Builder> = {
  WEAK: { timingError: 6.5, patience: 0.3, foresight: 0 },
  AVERAGE: { timingError: 4.5, patience: 0.45, foresight: 0.35 },
  STRONG: { timingError: 3, patience: 0.5, foresight: 0.7 },
};

/** With more wind than this, only fools let go. */
const strongWind = 0.35;
/** After that, even the most careful bot lets go. */
const mostPasses = 4;

/** Plays Stapelwahn with nothing but the key a player has. */
export function createCrateCrazeBot(
  yard: Yard,
  { position, strength, random }: BotOptions,
): Autopilot {
  return createBuilderBot(yard, position, builders[strength], random);
}

/** The same for any mix of skills, to find out which ones pay off. */
export function createBuilderBot(
  yard: Yard,
  position: number,
  { timingError, patience, foresight }: Builder,
  random: Random,
): Autopilot {
  /** The crate it thinks about. */
  let number = -1;
  /** How often the crate still passes the tower before it is right. */
  let passes = 0;
  let mistake = 0;
  let side = 0;
  /** Once it has made up its mind, in how many steps it lets go. */
  let letsGoAt = Infinity;

  return (_, step) => {
    const site = yard.siteAt(position, step - 1);
    if (!canDrop(site, step)) return idle;
    const wind = windAt(yard.gusts, step);
    const { top, strains } = shapeOf(site.tower);
    const strain = strains.reduce((sum, one) => sum + one, 0);
    const goal = top.x - foresight * 0.25 * Math.max(-1, Math.min(1, strain));
    // It sees where the crate will be once its finger has moved.
    const ahead = Math.ceil(timingError / 2);
    const x = findHookX(site, step + ahead, wind);
    const nextSide = Math.sign(x - goal);
    if (site.number !== number) {
      number = site.number;
      passes = 0;
      while (passes < mostPasses && random() < patience) passes++;
      // The sum of two numbers is rarely close to the largest mistake.
      mistake = Math.round(timingError * (random() + random() - 1));
      letsGoAt = Infinity;
      side = nextSide;
    }
    if (nextSide !== side) {
      side = nextSide;
      const isLastChance = step + crateCraze.swingSteps > crateCraze.buildSteps;
      if (wind > strongWind && foresight > 0 && !isLastChance) passes++;
      if (passes-- <= 0 && letsGoAt === Infinity) {
        letsGoAt = Math.max(step, step + ahead + mistake);
      }
    }
    return { ...idle, jump: step >= letsGoAt };
  };
}
