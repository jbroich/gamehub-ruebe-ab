import {
  bulkyWaste,
  type BulkyWasteDetails,
  type Drop,
  findFlatSteps,
  findRadius,
  findYard,
  isInOnePiece,
  isJunk,
  worth,
} from "../../shared/minigames/bulky-waste.ts";
import { findDistance, type Place } from "../../shared/minigames/circle.ts";
import {
  bodyRadius,
  idle,
  type Input,
  type Pawn,
  stepsPerSecond,
  walkSpeed,
} from "../../shared/movement.ts";
import type { Autopilot } from "../room.ts";
import type { BotOptions, BotStrength } from "./minigame.ts";

/** What makes a bot human. Times are in steps. */
interface Weaknesses {
  /** So long after something was thrown, it notices the shadow, on average. */
  readonly reaction: number;
  /** So much time it leaves itself to get away from junk, */
  readonly reserve: number;
  /** and by so much, that is wrong. Below 0, it gets hit. */
  readonly spread: number;
  /** How likely it does not see that something is junk, until it is late. */
  readonly blindness: number;
  /** By up to so many meters, it misjudges what is worth the way. */
  readonly whim: number;
  /** How likely it wants to shove in every step in which that is worth it. */
  readonly malice: number;
}

const weaknesses: Record<BotStrength, Weaknesses> = {
  WEAK: {
    reaction: 32,
    reserve: 1,
    spread: 16,
    blindness: 0.24,
    whim: 7,
    malice: 0.02,
  },
  AVERAGE: {
    reaction: 23,
    reserve: 1,
    spread: 14,
    blindness: 0.15,
    whim: 6,
    malice: 0.05,
  },
  STRONG: {
    reaction: 13,
    reserve: 4,
    spread: 8,
    blindness: 0.05,
    whim: 2,
    malice: 0.1,
  },
};

/** A bit less than a shove reaches, because nobody estimates that perfectly. */
const shoveRange = 1.7;
/** Somebody who is shoved ends up about so far away, */
const slideLength = 1.7;
/** and is helpless for so many steps. */
const helplessSteps = 16;
/** That close is close enough, in meters. */
const tolerance = 0.25;

interface Opinion {
  readonly noticesAt: number;
  /** So many steps before junk lands, it runs. */
  readonly nerve: number;
  /** How much further away it seems to be. */
  readonly doubt: number;
}

/** Plays Sperrmüll with nothing but the keys a player has. */
export function createBulkyWasteBot(
  readDetails: () => BulkyWasteDetails,
  { position, strength, random }: BotOptions,
): Autopilot {
  const weakness = weaknesses[strength];
  /** What it thinks about everything that falls, by its number. */
  const opinions = new Map<number, Opinion>();
  let goalId: number | undefined;

  function judge({ id, thrownAt, landsAt }: Drop): Opinion {
    const known = opinions.get(id);
    if (known) return known;
    const { reaction, reserve, spread, blindness } = weakness;
    const isBlind = random() < blindness;
    const opinion = {
      noticesAt: isBlind
        ? landsAt - 8 * random()
        : thrownAt + reaction * (0.6 + 0.8 * random()),
      nerve: reserve + (random() + random() - 1) * spread,
      doubt: random() * weakness.whim,
    };
    opinions.set(id, opinion);
    return opinion;
  }

  const stepsTo = (from: Place, to: Place) =>
    (findDistance(from, to) / walkSpeed) * stepsPerSecond;

  /** Everything bad that it knows about and that is still in the air. */
  function listDangers(details: BulkyWasteDetails, step: number) {
    return details.drops.flatMap((drop) => {
      const { kind, landsAt } = drop;
      if (!isJunk(kind) || landsAt < step) return [];
      if (judge(drop).noticesAt > step) return [];
      const radius =
        findRadius(kind, details.figureCount) + bulkyWaste.touch + 0.1;
      return [{ drop, radius, left: landsAt - step }];
    });
  }

  type Danger = ReturnType<typeof listDangers>[number];

  /** Away from the middle, or along a wall if there is no room behind. */
  function escapeFrom(me: Pawn, { drop, radius }: Danger): Place {
    const { halfWidth, halfDepth } = findYard(readDetails().figureCount);
    const [mostX, mostZ] = [halfWidth - bodyRadius, halfDepth - bodyRadius];
    const start = Math.atan2(me.x - drop.x, me.z - drop.z);
    const exits = [0, 0.7, -0.7, 1.4, -1.4, 2.1, -2.1].map((turn) => ({
      x: drop.x + Math.sin(start + turn) * (radius + 0.35),
      z: drop.z + Math.cos(start + turn) * (radius + 0.35),
    }));
    const isInside = ({ x, z }: Place) =>
      Math.abs(x) <= mostX && Math.abs(z) <= mostZ;
    return exits.find(isInside) ?? { x: 0, z: 0 };
  }

  /** What it can still get, and preferably what nobody else is closer to. */
  function chooseGoal(
    me: Pawn,
    pawns: readonly Pawn[],
    { drops, loose }: BulkyWasteDetails,
    step: number,
  ) {
    const falling = drops.flatMap((drop) => {
      const { kind, landsAt, taken, id, x, z } = drop;
      if (isJunk(kind) || taken || !isInOnePiece(drop, step)) return [];
      if (judge(drop).noticesAt > step) return [];
      const left = landsAt + bulkyWaste.graceSteps - step;
      const isLate = stepsTo(me, drop) - 6 > left;
      const { doubt } = judge(drop);
      return isLate
        ? []
        : [{ id, x, z, value: worth[kind], at: landsAt, doubt }];
    });
    const lying = loose.map(({ id, x, z, kind, step: from }) => ({
      id,
      x,
      z,
      value: worth[kind],
      at: from + bulkyWaste.scatter.steps,
      // By its number, so that it does not change its mind all the time.
      doubt: ((id * 0.618 + position * 0.37) % 1) * weakness.whim,
    }));
    const rate = (goal: (typeof falling)[number]) => {
      const way = findDistance(me, goal);
      const rivals = pawns.filter(
        (pawn, index) =>
          index !== position &&
          findFlatSteps(pawn) === 0 &&
          findDistance(pawn, goal) < way,
      ).length;
      const wait = Math.max(0, goal.at - step - stepsTo(me, goal));
      return (
        way +
        goal.doubt +
        2 * rivals +
        0.06 * wait -
        1.4 * (goal.value - 1) -
        (goal.id === goalId ? 1 : 0)
      );
    };
    const [best] = [...falling, ...lying].toSorted(
      (one, other) => rate(one) - rate(other),
    );
    goalId = best?.id;
    return best;
  }

  /** Whoever is about to be somewhere better, or could be somewhere worse. */
  function findShove(
    me: Pawn,
    pawns: readonly Pawn[],
    goal: (Place & { at: number }) | undefined,
    dangers: readonly Danger[],
    step: number,
  ): Input | undefined {
    if (me.shoveCoolDownSteps > 0 || me.staggerSteps > 0) return undefined;
    const victim = pawns.find((pawn, index) => {
      const distance = findDistance(me, pawn);
      if (index === position || pawn.firmSteps || findFlatSteps(pawn) > 0) {
        return false;
      }
      if (distance > shoveRange || distance === 0) return false;
      const landing = {
        x: pawn.x + ((pawn.x - me.x) / distance) * slideLength,
        z: pawn.z + ((pawn.z - me.z) / distance) * slideLength,
      };
      const isTrap = dangers.some(
        ({ drop, radius, left }) =>
          left < helplessSteps + 8 &&
          left > 5 &&
          findDistance(drop, landing) < radius,
      );
      const isRival =
        goal !== undefined &&
        goal.at - step < 16 &&
        findDistance(pawn, goal) < findDistance(me, goal) + 0.3 &&
        findDistance(pawn, goal) < 1.6;
      return isTrap || isRival;
    });
    if (!victim || random() > weakness.malice) return undefined;
    const distance = Math.max(0.01, findDistance(me, victim));
    return {
      x: Math.round((victim.x - me.x) / distance),
      z: Math.round((victim.z - me.z) / distance),
      jump: false,
      shove: true,
    };
  }

  return (pawns, step) => {
    const me = pawns[position];
    if (!me || findFlatSteps(me) > 0) return idle;
    const details = readDetails();
    const dangers = listDangers(details, step);
    const goal = chooseGoal(me, pawns, details, step);
    const push = findShove(me, pawns, goal, dangers, step);
    if (push) return push;
    const threat = dangers
      .filter(({ drop, radius, left }) => {
        const missing = radius - findDistance(me, drop);
        const { nerve } = judge(drop);
        return (
          missing > 0 &&
          left < (missing / walkSpeed) * stepsPerSecond + 3 + nerve
        );
      })
      .toSorted((one, other) => one.left - other.left)[0];
    if (threat) return walkTo(escapeFrom(me, threat), me, 0.1);
    if (!goal) return walkTo({ x: 0, z: 0 }, me, 1.4);
    // Whatever comes down on top of it first has to land before.
    const block = dangers.find(
      ({ drop, radius, left }) =>
        findDistance(drop, goal) < radius &&
        findDistance(me, drop) >= radius &&
        left < stepsTo(me, goal) + 6 + judge(drop).nerve,
    );
    if (block) return idle;
    return walkTo(goal, me, tolerance);
  };
}

function walkTo(goal: Place, me: Pawn, reach: number): Input {
  const directionTo = (missing: number) =>
    Math.abs(missing) < reach ? 0 : Math.sign(missing);
  return {
    ...idle,
    x: directionTo(goal.x - me.x),
    z: directionTo(goal.z - me.z),
  };
}
