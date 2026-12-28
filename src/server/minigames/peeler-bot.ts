import {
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
  /** So many steps it wants to have left after it has seen the roller fall. */
  margin: number;
  /** How often it pulls when it rattles, although there would be time. */
  fear: number;
  /** How often it stays in although it would be too late then. */
  greed: number;
  /** The share of the longest round after which it has seen enough. */
  patience: number;
  /** How often it notices that everybody else is out already. */
  overview: number;
}

const weaknesses: Record<BotStrength, Weaknesses> = {
  WEAK: {
    reaction: 11.5,
    spread: 4.5,
    margin: -1,
    fear: 0.35,
    greed: 0.45,
    patience: 0.4,
    overview: 0.4,
  },
  AVERAGE: {
    reaction: 10,
    spread: 3,
    margin: 0,
    fear: 0.16,
    greed: 0.32,
    patience: 0.5,
    overview: 0.8,
  },
  STRONG: {
    reaction: 7.6,
    spread: 1.6,
    margin: 1,
    fear: 0.02,
    greed: 0.1,
    patience: 0.85,
    overview: 1,
  },
};

/** Plays Schälmaschine. Knows nothing but what every page has been told. */
export function createPeelerBot(
  readDetails: () => PeelerDetails,
  { position, strength, random }: BotOptions,
): Autopilot {
  const { reaction, spread, margin, fear, greed, patience, overview } =
    weaknesses[strength];
  let round = -1;
  let known = -1;
  /** When it will pull, unless the roller calms down before. */
  let pullsAt = Infinity;
  let leavesAt = Infinity;
  let isWatchingOthers = false;

  return (pawns, step) => {
    const { rounds, moves } = readDetails();
    const pawn = pawns[position];
    const now = rounds.at(-1);
    if (!pawn || !now || now.endsAt !== undefined) return idle;
    if (now.from !== round) {
      round = now.from;
      pullsAt = Infinity;
      const { loading, longest } = peeler;
      leavesAt = now.from + loading + (patience + 0.7 * random()) * longest;
      isWatchingOthers = random() < overview;
    }
    if (stepsOutside(pawn) > 0) return idle;
    const latest = moves.at(-1);
    if (latest && latest.step !== known) {
      known = latest.step;
      const isRushing = latest.speed <= -peeler.strikeSpeed;
      const delay = reaction + spread * (random() + random() - 1);
      const left = latest.height / peeler.strikeSpeed;
      const isTooClose = left < reaction + margin + 3 * (random() - 0.5);
      if (latest.isAlarm) {
        const isPulling = random() < (isTooClose ? 1 - greed : fear);
        if (isPulling) pullsAt = latest.step + delay;
      } else if (isRushing) {
        // Too late for that, maybe, but everybody tries.
        pullsAt = Math.min(pullsAt, latest.step + delay);
      }
      // It was only a feint, and the hand is still in there.
      else pullsAt = Infinity;
    }
    if (step >= leavesAt && pullsAt === Infinity) {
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
