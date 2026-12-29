import {
  findInsect,
  type Insect,
  insects,
  isCleaning,
  isSitting,
} from "../../shared/minigames/cake-guests.ts";
import {
  type Cake,
  findWay,
  flySwatter,
  readSwatter,
} from "../../shared/minigames/fly-swatter.ts";
import { idle, type Input, type Pawn } from "../../shared/movement.ts";
import { drawInteger } from "../../shared/random.ts";
import type { Autopilot } from "../room.ts";
import type { BotOptions, BotStrength } from "./minigame.ts";

/** What makes a bot human. */
interface Weaknesses {
  /** So many steps pass until it does something about what it sees. */
  readonly reaction: number;
  /** So long it looks around before it goes for the next one. */
  readonly pause: number;
  /** How far from the middle of the swatter it still strikes, in meters. */
  readonly precision: number;
  /** How far it misjudges where an insect sits. */
  readonly error: number;
  /** How likely it strikes too early, in every step close to something. */
  readonly haste: number;
  /** How likely it does not see that something next to it is a wasp. */
  readonly blindness: number;
  /** Whether it goes slowly for the last bit. */
  readonly sneaking: number;
}

const weaknesses: Record<BotStrength, Weaknesses> = {
  WEAK: {
    reaction: 16,
    pause: 26,
    precision: 0.55,
    error: 0.72,
    haste: 0.03,
    blindness: 0.5,
    sneaking: 0.2,
  },
  AVERAGE: {
    reaction: 13,
    pause: 15,
    precision: 0.6,
    error: 0.54,
    haste: 0.018,
    blindness: 0.25,
    sneaking: 0.5,
  },
  STRONG: {
    reaction: 9,
    pause: 7,
    precision: 0.66,
    error: 0.34,
    haste: 0.006,
    blindness: 0.1,
    sneaking: 0.8,
  },
};

interface Plan {
  readonly id: number;
  readonly errorX: number;
  readonly errorZ: number;
  readonly isSneaking: boolean;
  readonly isBlind: boolean;
  readonly until: number;
}

/** Swings a swatter with nothing but the keys a player has. */
export function createFlySwatterBot(
  cake: Cake,
  { position, strength, random }: BotOptions,
): Autopilot {
  const weakness = weaknesses[strength];
  /** What it saw, because nobody reacts at once. */
  const memory: (readonly Insect[])[] = [];
  let plan: Plan | undefined;
  let pressedAt = -Infinity;
  let looksUntil = 0;
  let shunned = { x: 0, z: 0, until: 0 };

  return (pawns, step): Input => {
    memory.push(cake.details.insects);
    if (memory.length > weakness.reaction) memory.shift();
    const seenStep = step - memory.length + 1;
    const me = pawns[position];
    if (!me) return idle;
    const { strike, outcome, swollen, cream } = readSwatter(me);
    if (strike > 0) {
      // Whoever met another swatter leaves the place to it for a moment.
      if (outcome === "BLOCKED") shunned = { ...me, until: step + 45 };
      plan = undefined;
      looksUntil = step + drawInteger(random, 0, 2 * weakness.pause);
      return idle;
    }
    if (step < looksUntil) return idle;
    const known = (memory[0] ?? []).filter((insect) =>
      isSitting(insect, seenStep),
    );
    let target = known.find(({ id }) => id === plan?.id);
    if (!target || !plan || step > plan.until) {
      const isShunned = (insect: Insect) =>
        step < shunned.until && findWay(shunned, insect) < 1.6;
      const free = known.filter((insect) => !isShunned(insect));
      target = choose(me, pawns, free, seenStep);
      plan = target && createPlan(target, step);
    }
    if (!target || !plan) return idle;
    const goal = { x: target.x + plan.errorX, z: target.z + plan.errorZ };
    const way = findWay(me, goal);
    const steer = steerTo(me, goal, plan.isSneaking && way < 1.5, step);
    const isReady = swollen === 0 && cream === 0 && step > pressedAt + 4;
    const isThere = way < weakness.precision * flySwatter.reach;
    const isHasty = way < 1.6 && random() < weakness.haste;
    // Whoever sees another swatter come down there tries somewhere else.
    const isLate = pawns.some(
      (other, index) =>
        index !== position &&
        readSwatter(other).strike > 0 &&
        findWay(me, other) < flySwatter.clash.reach,
    );
    if (isLate && isThere && random() < 0.6) {
      shunned = { ...goal, until: step + 25 };
      plan = undefined;
      return idle;
    }
    if (isReady && (isThere || isHasty)) {
      pressedAt = step;
      return { ...idle, jump: true };
    }
    return steer;
  };

  function createPlan({ id }: Insect, step: number): Plan {
    const wobble = () => weakness.error * (random() + random() - 1) * 1.6;
    return {
      id,
      errorX: wobble(),
      errorZ: wobble(),
      isSneaking: random() < weakness.sneaking,
      isBlind: random() < weakness.blindness,
      until: step + 75,
    };
  }

  /** Whatever is close, worth something, and does not sit next to a wasp. */
  function choose(
    me: Pawn,
    pawns: readonly Pawn[],
    known: readonly Insect[],
    seenStep: number,
  ): Insect | undefined {
    const wasps = known.filter(({ kind }) => kind === "WASP");
    const isBlind = random() < weakness.blindness;
    let best: Insect | undefined;
    let highest = -Infinity;
    for (const insect of known) {
      if (insect.kind === "WASP") continue;
      const place = findInsect(insect, seenStep) ?? insect;
      const isGuarded = wasps.some(
        (wasp) => findWay(wasp, place) < flySwatter.reach + 0.45,
      );
      if (isGuarded && !isBlind) continue;
      const company = known.filter(
        (other) => other.kind === "FLY" && findWay(other, place) < 0.8,
      ).length;
      const isTaken = pawns.some(
        (pawn, index) =>
          index !== position &&
          findWay(pawn, place) < Math.min(2, findWay(me, place) + 0.3),
      );
      const value =
        1.1 * insects[insect.kind].points +
        0.8 * company +
        (isCleaning(insect, seenStep) ? 0.7 : 0) -
        1.2 * findWay(me, place) -
        (isTaken ? 3 : 0) +
        1.5 * random();
      if (value > highest) [best, highest] = [insect, value];
    }
    return best;
  }
}

/** Taps the keys instead of holding them, to be slow. */
function steerTo(
  me: Pawn,
  goal: { x: number; z: number },
  isSlow: boolean,
  step: number,
): Input {
  if (isSlow && step % 7 > 2) return idle;
  // A swatter does not stop at once.
  const press = (way: number, speed: number) => {
    const missing = way - speed * 0.12;
    return Math.abs(missing) > 0.18 ? Math.sign(missing) : 0;
  };
  return {
    ...idle,
    x: press(goal.x - me.x, me.velocityX),
    z: press(goal.z - me.z, me.velocityZ),
  };
}
