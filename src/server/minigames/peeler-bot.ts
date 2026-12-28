import {
  findRoller,
  peeler,
  type PeelerDetails,
  stepsOutside,
} from "../../shared/minigames/peeler.ts";
import { idle } from "../../shared/movement.ts";
import type { Autopilot } from "../room.ts";
import type { BotOptions, BotStrength } from "./minigame.ts";

/** What makes a bot human. Times are in steps. */
interface Weaknesses {
  /** How long it needs until its hand moves. */
  reaction: number;
  /** Nobody is equally awake all the time. */
  spread: number;
  /** Closer than this, it does not trust its reaction anymore. */
  respect: number;
  /** How often a feint is enough to scare it away. */
  fear: number;
  /** How often it notices that everybody else is out already. */
  overview: number;
}

const weaknesses: Record<BotStrength, Weaknesses> = {
  WEAK: {
    reaction: 11.5,
    spread: 4.5,
    respect: 0.56,
    fear: 0.4,
    overview: 0.4,
  },
  AVERAGE: {
    reaction: 9.7,
    spread: 3,
    respect: 0.44,
    fear: 0.15,
    overview: 0.8,
  },
  STRONG: {
    reaction: 7.4,
    spread: 1.4,
    respect: 0.36,
    fear: 0.02,
    overview: 1,
  },
};

/** Plays Schälmaschine. Knows nothing but what every page has been told. */
export function createPeelerBot(
  readDetails: () => PeelerDetails,
  { position, strength, random }: BotOptions,
): Autopilot {
  const { reaction, spread, respect, fear, overview } = weaknesses[strength];
  let round = -1;
  let known = -1;
  /** When it will pull, unless the roller calms down before. */
  let pullsAt = Infinity;
  let limit = 0;
  let patience = Infinity;
  let isWatchingOthers = false;

  return (pawns, step) => {
    const { rounds, moves } = readDetails();
    const pawn = pawns[position];
    const now = rounds.at(-1);
    if (!pawn || !now || now.endsAt !== undefined) return idle;
    if (now.from !== round) {
      round = now.from;
      pullsAt = Infinity;
      // Not always equally brave.
      limit = respect + 0.24 * (random() - 0.5);
      const { loading, longest } = peeler;
      patience = now.from + loading + (0.5 + 0.7 * random()) * longest;
      isWatchingOthers = random() < overview;
    }
    if (stepsOutside(pawn) > 0) return idle;
    const latest = moves.at(-1);
    if (latest && latest.step !== known) {
      known = latest.step;
      const isRushing = latest.speed <= -peeler.strikeSpeed;
      const delay = reaction + spread * (random() + random() - 1);
      if (isRushing) pullsAt = latest.step + delay;
      // It was only a feint. Some have pulled already, in their minds.
      else if (random() >= fear) pullsAt = Infinity;
    }
    const isTooClose = findRoller(moves, step) < limit;
    if ((isTooClose || step >= patience) && pullsAt === Infinity) {
      pullsAt = step + reaction * random();
    }
    // Being the last one pays twice, and staying any longer only a bit more.
    const isLast = pawns.every(
      (other, at) => at === position || stepsOutside(other) > 0,
    );
    if (isLast && isWatchingOthers && pullsAt === Infinity) {
      pullsAt = step + reaction * (1 + random());
    }
    if (step < pullsAt) return idle;
    // Between two steps, like the key of a person.
    return { ...idle, jump: true, seenStep: pullsAt };
  };
}
