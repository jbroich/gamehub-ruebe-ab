import {
  findJob,
  getaway,
  type Chaser,
  type Road,
} from "../../shared/minigames/getaway.ts";
import { idle, type Input, type Pawn } from "../../shared/movement.ts";
import { drawInteger, type Random } from "../../shared/random.ts";
import type { Autopilot } from "../room.ts";
import type { BotOptions, BotStrength } from "./minigame.ts";

/** What makes a bot human. Times are in steps. */
interface Weaknesses {
  /** So long it takes until it notices what has changed. */
  readonly reaction: number;
  /** How far beside its goal it drives or throws, in meters. */
  readonly sloppiness: number;
  /** How often it does not notice that a car is about to ram it. */
  readonly blindness: number;
}

const weaknesses: Record<BotStrength, Weaknesses> = {
  WEAK: { reaction: 17, sloppiness: 1.15, blindness: 0.7 },
  AVERAGE: { reaction: 11, sloppiness: 0.8, blindness: 0.45 },
  STRONG: { reaction: 7, sloppiness: 0.45, blindness: 0.2 },
};

/** Does its part of the work with nothing but the keys a player has. */
export function createGetawayBot(
  road: Road,
  { position, strength, random }: BotOptions,
): Autopilot {
  const { team, job } = findJob(road.details, position);
  const weakness = weaknesses[strength];
  return job === "DRIVER"
    ? createDriver(road, team, weakness, random)
    : createThrower(road, position, weakness, random);
}

function createDriver(
  road: Road,
  team: number,
  { reaction, sloppiness, blindness }: Weaknesses,
  random: Random,
): Autopilot {
  let thinksAgainAt = 0;
  let goal: number | undefined;
  let target = -1;

  function choose(van: Pawn, other: Pawn, chasers: readonly Chaser[]): void {
    const danger = chasers.find(
      ({ isWarning, x }) => isWarning && Math.abs(x - van.x) < 1.7,
    );
    if (danger && random() > blindness) {
      const isAtCurb = Math.abs(danger.x) > road.halfWidth - 2.5;
      const away = isAtCurb ? -Math.sign(danger.x) : van.x > danger.x ? 1 : -1;
      goal = danger.x + away * 2.3;
      return;
    }
    const rate = ({ id, x, z, kind }: Chaser) =>
      Math.abs(x - van.x) +
      // Whoever changes their mind all the time gets nothing.
      (id === target ? -1 : 0) +
      (kind === "TRUCK" ? -1.5 : 0) +
      (z > 9 ? 1 : 0) +
      // Somebody else is already there.
      (Math.abs(x - other.x) < 1 ? 2 : 0);
    const [best] = chasers
      .filter(({ isWarning, z }) => !isWarning && z < 12)
      .toSorted((one, two) => rate(one) - rate(two));
    target = best?.id ?? -1;
    goal = best && best.x + sloppiness * (2 * random() - 1);
  }

  return (pawns, step) => {
    const van = road.vanOf(pawns, team);
    const other = road.vanOf(pawns, 1 - team);
    if (!van || !other) return idle;
    if (step >= thinksAgainAt) {
      thinksAgainAt = step + drawInteger(random, reaction - 3, reaction + 6);
      choose(van, other, road.readChasers(pawns, step));
    }
    const missing = (goal ?? van.x) - van.x - van.velocityX * 0.1;
    return { ...idle, x: Math.abs(missing) < 0.25 ? 0 : Math.sign(missing) };
  };
}

function createThrower(
  road: Road,
  position: number,
  { reaction, sloppiness }: Weaknesses,
  random: Random,
): Autopilot {
  const press: Input = { ...idle, jump: true };
  let throwsAt = Infinity;
  let error = 0;

  return (pawns, step) => {
    const pawn = pawns[position];
    if (!pawn || pawn.shoveCoolDownSteps > 0) {
      throwsAt = Infinity;
      return idle;
    }
    if (throwsAt < Infinity) {
      if (step < throwsAt) return idle;
      throwsAt = Infinity;
      return press;
    }
    const isInFront = road
      .readChasers(pawns, step)
      .some(
        ({ x, z, kind }) =>
          z > getaway.van.halfLength + 1.5 &&
          z < 11 &&
          Math.abs(x + error - pawn.x) < getaway.chaser.halfWidth[kind] + 0.3,
      );
    if (isInFront) {
      throwsAt = step + drawInteger(random, reaction >> 1, reaction);
      error = sloppiness * (2 * random() - 1);
    }
    return idle;
  };
}
