import {
  findBeam,
  isFleeing,
  isLit,
  listObstacles,
  nightWatchman,
  type NightWatchmanDetails,
  type Place,
  watchAt,
  type WatchEvent,
} from "../../shared/minigames/night-watchman.ts";
import {
  idle,
  type Input,
  type Pawn,
  stepsPerSecond,
} from "../../shared/movement.ts";
import { drawInteger, type Random } from "../../shared/random.ts";
import type { Autopilot } from "../room.ts";
import type { BotOptions, BotStrength } from "./minigame.ts";
import { WayFinder } from "./way-finder.ts";

/** What makes a bot human. Times are in steps. */
interface Weaknesses {
  /** So late, it notices what the watchman does. */
  reaction: number;
  /** How often it only stops once the torch goes on, which may be too late. */
  greed: number;
  /** How often it runs as soon as he sleeps. */
  haste: number;
  /** Whether it dares to go on while the light is somewhere else. */
  courage: number;
  /** How likely it uses a chance to shove, in every step. */
  aggression: number;
}

const weaknesses: Record<BotStrength, Weaknesses> = {
  WEAK: {
    reaction: 12,
    greed: 0.3,
    haste: 0.5,
    courage: 0.1,
    aggression: 0.04,
  },
  AVERAGE: {
    reaction: 10,
    greed: 0.22,
    haste: 0.7,
    courage: 0.35,
    aggression: 0.08,
  },
  STRONG: {
    reaction: 8,
    greed: 0.14,
    haste: 0.85,
    courage: 0.65,
    aggression: 0.12,
  },
};

/** A bit less than a shove reaches, because nobody estimates that perfectly. */
const shoveRange = 1.7;
/** Light that is closer than this counts as here, in radians. */
const respect = 0.16;
const shortestRun = 0.7 * stepsPerSecond;
/** So long, it runs at most before it listens to him again. */
const longestRun = 3 * stepsPerSecond;

/** What it has decided about one time the watchman stirs. */
interface Plan {
  readonly event: WatchEvent;
  /** When it stops, if it notices anything at all. */
  readonly stopsAt: number;
  readonly isGreedy: boolean;
}

/** Plays Nachtwächter with nothing but the keys and eyes of a player. */
export function createNightWatchmanBot(
  readDetails: () => NightWatchmanDetails,
  { position, strength, random }: BotOptions,
): Autopilot {
  const weakness = weaknesses[strength];
  const { cover } = readDetails();
  const wayFinder = new WayFinder(nightWatchman, listObstacles(cover));
  let plan: Plan | undefined;
  let runsUntil = 0;
  let isDaring = false;

  /** Makes up its mind once, whenever he does something new. */
  function considerEvent(event: WatchEvent, step: number): Plan {
    if (plan?.event === event) return plan;
    const wasAwake = plan?.event.state !== "ASLEEP";
    const reaction = weakness.reaction + drawInteger(random, -2, 3);
    if (event.state === "ASLEEP" && event.unrest === 0 && wasAwake) {
      runsUntil =
        random() < weakness.haste
          ? step + reaction + drawInteger(random, shortestRun, longestRun)
          : 0;
    }
    if (event.state === "WATCHING" && plan?.event.state !== "WATCHING") {
      isDaring = random() < weakness.courage;
    }
    return {
      event,
      stopsAt: event.step + reaction,
      isGreedy:
        event.state === "STIRRING"
          ? random() < weakness.greed
          : (plan?.isGreedy ?? false),
    };
  }

  function mayMove(me: Pawn, { event, stopsAt, isGreedy }: Plan, step: number) {
    // Until it notices, it goes on with what it did before.
    const isNoticed = step >= stopsAt;
    switch (event.state) {
      case "ASLEEP":
        return isNoticed;
      case "STIRRING":
        return isGreedy || !isNoticed;
      case "WATCHING": {
        if (isGreedy && !isNoticed) return true;
        return isDaring && isDark(me, step, cover);
      }
    }
  }

  /** Whether the light is far enough away, or something is in its way. */
  function isDark(
    me: Place,
    step: number,
    cover: NightWatchmanDetails["cover"],
  ) {
    const { watch } = readDetails();
    const beam = findBeam(watch, step);
    if (beam === undefined) return false;
    return [-respect, 0, respect].every(
      (offset) => !isLit(me, beam + offset, cover),
    );
  }

  return (pawns, step) => {
    const me = pawns[position];
    const { watch, thieves, dropped } = readDetails();
    if (!me || isFleeing(thieves[position], me, step)) return idle;
    plan = considerEvent(watchAt(watch, step), step);
    const isTorchOn = plan.event.state === "WATCHING";
    const isSafe = !isTorchOn || isDark(me, step, cover);
    const shove = findShove(me, pawns, position, (rival) => {
      const beam = findBeam(watch, step);
      return isTorchOn && isSafe && isLit(rival, beam, cover);
    });
    if (shove && random() < weakness.aggression) return shove;
    if (!mayMove(me, plan, step)) return idle;
    const goal = chooseGoal(me, thieves[position]?.hasLoot ?? false, dropped);
    const way = wayFinder.directionTo(goal, me);
    if (!way) return { ...idle, x: Math.sign(goal.x - me.x) };
    const isQuiet = plan.event.state === "ASLEEP" && plan.event.unrest === 0;
    return { ...toKeys(way, random), jump: isQuiet && step < runsUntil };
  };

  function chooseGoal(
    me: Pawn,
    hasLoot: boolean,
    dropped: readonly Place[],
  ): Place {
    const { startX, box } = nightWatchman;
    if (hasLoot) return { x: startX, z: me.z };
    const cash = { x: box.x - box.halfWidth - 0.7, z: box.z };
    const [closest] = [cash, ...dropped].toSorted(
      (one, other) =>
        wayFinder.distanceTo(one, me) - wayFinder.distanceTo(other, me),
    );
    return closest ?? cash;
  }
}

/** The arrow keys only know eight directions. */
function toKeys({ x, z }: Place, random: Random): Input {
  const press = (share: number) => {
    // Close to two of them, both are right, so it zigzags.
    if (Math.abs(share) > 0.75) return Math.sign(share);
    return Math.abs(share) > 0.25 + 0.2 * random() ? Math.sign(share) : 0;
  };
  return { ...idle, x: press(x), z: press(z) };
}

/** Turns towards a rival in reach and shoves, all with one press of the keys. */
function findShove(
  me: Pawn,
  pawns: readonly Pawn[],
  position: number,
  isWorthIt: (rival: Pawn) => boolean,
): Input | undefined {
  if (me.shoveCoolDownSteps > 0 || me.staggerSteps > 0) return undefined;
  for (const [other, rival] of pawns.entries()) {
    if (other === position) continue;
    const [x, z] = [rival.x - me.x, rival.z - me.z];
    const distance = Math.hypot(x, z);
    if (distance === 0 || distance > shoveRange || !isWorthIt(rival)) continue;
    return {
      x: Math.round(x / distance),
      z: Math.round(z / distance),
      jump: false,
      shove: true,
    };
  }
  return undefined;
}
