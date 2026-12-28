import { findDistance, type Place } from "../../shared/minigames/circle.ts";
import {
  type Ball,
  findPlaceInLane,
  type Lane,
  laneHalfWidth,
  type Packet,
  type Swing,
} from "../../shared/minigames/wrecking-ball.ts";
import {
  bodyRadius,
  hasFallen,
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
  /** So much time it leaves itself to get out of the shadow, on average. */
  readonly reserve: number;
  /** By so much, that differs from swing to swing. Below 0, it gets hit. */
  readonly spread: number;
  /** How likely it shoves in every step in which that puts somebody in danger. */
  readonly malice: number;
  /** How likely it shoves whoever is closer to the packet. */
  readonly greed: number;
  /** So many steps after a shadow has appeared, it notices. */
  readonly reaction: number;
}

const weaknesses: Record<BotStrength, Weaknesses> = {
  WEAK: { reserve: 5, spread: 14, malice: 0.015, greed: 0.003, reaction: 22 },
  AVERAGE: {
    reserve: 5.5,
    spread: 8,
    malice: 0.03,
    greed: 0.006,
    reaction: 12,
  },
  STRONG: { reserve: 5, spread: 4, malice: 0.06, greed: 0.012, reaction: 7 },
};

/** A bit less than a shove reaches, because nobody estimates that perfectly. */
const shoveRange = 1.7;
/** Somebody who is shoved ends up about so far away, */
const slideLength = 1.7;
/** and is helpless for so many steps, plus the way out. */
const helplessSteps = 21;
const tolerance = 0.14;

interface Plan {
  readonly swing: number;
  /** So many steps before the ball arrives, it runs. */
  readonly nerve: number;
  readonly noticesAt: number;
}

/** Plays Abrissbirne with nothing but the keys a player has. */
export function createWreckingBallBot(
  ball: Ball,
  { position, strength, random }: BotOptions,
): Autopilot {
  const weakness = weaknesses[strength];
  let plan: Plan | undefined;
  /** Which of the packets it is after. */
  let goalX: number | undefined;

  function makePlan({ number }: Swing, step: number): Plan {
    const spread = (random() + random() - 1) * weakness.spread;
    plan = {
      swing: number,
      nerve: weakness.reserve + spread,
      noticesAt: step + weakness.reaction * (0.6 + 0.8 * random()),
    };
    return plan;
  }

  /** The side of the shadow with more room behind it, or the closer one. */
  function chooseSide(me: Pawn, lane: Lane): 1 | -1 {
    const { aside } = findPlaceInLane(me, lane);
    const closer = aside < 0 ? -1 : 1;
    const exit = findExit(me, lane, closer);
    const isRoomy =
      Math.abs(exit.z) < ball.halfDepth - bodyRadius &&
      Math.abs(exit.x) < ball.halfWidth - bodyRadius;
    return isRoomy ? closer : (-closer as 1 | -1);
  }

  const isReady = (me: Pawn) =>
    me.shoveCoolDownSteps === 0 && me.staggerSteps === 0;

  /** The packet it can still get, and that nobody else seems to be closer to. */
  function choosePacket(
    me: Pawn,
    pawns: readonly Pawn[],
    { number }: Swing,
    step: number,
  ): Packet | undefined {
    const rate = (packet: Packet) => {
      const way = findDistance(me, packet);
      const rivals = pawns.filter(
        (pawn, index) =>
          index !== position &&
          !hasFallen(pawn) &&
          findDistance(pawn, packet) < way,
      ).length;
      // It rather stays with what it has chosen.
      return way + 2.5 * rivals - (packet.x === goalX ? 1.2 : 0);
    };
    const [best] = ball.details.packets
      .filter(({ swing, taken, smashedAt }) => {
        return swing === number && !taken && step < smashedAt - 8;
      })
      .toSorted((one, other) => rate(one) - rate(other));
    goalX = best?.x;
    return best;
  }

  /** Whoever it can shove in front of the ball right now. */
  function findVictim(
    me: Pawn,
    pawns: readonly Pawn[],
    { swing, lane }: { swing: Swing; lane: Lane },
    step: number,
  ): Pawn | undefined {
    return pawns.find((pawn, index) => {
      const distance = findDistance(me, pawn);
      const isInReach = distance > 0 && distance < shoveRange;
      if (index === position || hasFallen(pawn) || !isInReach) return false;
      const landing = {
        x: pawn.x + ((pawn.x - me.x) / distance) * slideLength,
        z: pawn.z + ((pawn.z - me.z) / distance) * slideLength,
      };
      const { aside, along } = findPlaceInLane(landing, lane);
      const left = findArrivalStep(ball, swing, along) - step;
      return (
        Math.abs(aside) < laneHalfWidth - 0.15 &&
        left > 3 &&
        left < helplessSteps
      );
    });
  }

  function findShove(
    me: Pawn,
    pawns: readonly Pawn[],
    shadow: { swing: Swing; lane: Lane },
    packet: Packet | undefined,
    step: number,
  ): Input | undefined {
    if (!isReady(me)) return undefined;
    const victim = findVictim(me, pawns, shadow, step);
    if (victim && random() < weakness.malice) return shoveAt(me, victim);
    const isLanding = packet && Math.abs(packet.landsAt - step) < 12;
    if (!isLanding || random() > weakness.greed * 3) return undefined;
    const rival = pawns.find(
      (pawn, index) =>
        index !== position &&
        !hasFallen(pawn) &&
        findDistance(pawn, packet) < findDistance(me, packet) &&
        findDistance(pawn, me) < shoveRange,
    );
    return rival && shoveAt(me, rival);
  }

  /** Behind somebody at the edge of the shadow, who should be further in. */
  function findAmbush(
    me: Pawn,
    pawns: readonly Pawn[],
    lane: Lane,
  ): Place | undefined {
    const target = pawns
      .filter((pawn, index) => {
        const { aside } = findPlaceInLane(pawn, lane);
        const isClose = Math.abs(aside) < laneHalfWidth + 1.6;
        return index !== position && !hasFallen(pawn) && isClose;
      })
      .toSorted(
        (one, other) => findDistance(me, one) - findDistance(me, other),
      )[0];
    if (!target) return undefined;
    const { aside } = findPlaceInLane(target, lane);
    return moveAside(target, lane, aside < 0 ? -1.2 : 1.2);
  }

  return (pawns, step) => {
    const me = pawns[position];
    if (!me || hasFallen(me)) return idle;
    const shadow = ball.findShadow(step);
    if (!shadow) return walkTo({ x: 0, z: 0 }, me);
    const { swing, lane } = shadow;
    const current = plan?.swing === swing.number ? plan : makePlan(swing, step);
    if (step < current.noticesAt) return idle;
    const packet = choosePacket(me, pawns, swing, step);
    const { along, aside } = findPlaceInLane(me, lane);
    const left = findArrivalStep(ball, swing, along) - step;
    const push = findShove(me, pawns, shadow, packet, step);
    if (push) return push;
    const side = chooseSide(me, lane);
    const isInside = Math.abs(aside) < laneHalfWidth + 0.1;
    const missing = laneHalfWidth + 0.1 - aside * side;
    const escapeSteps = (missing / walkSpeed) * stepsPerSecond + 2;
    const mustLeave = left > 0 && left < escapeSteps + current.nerve;
    if (isInside && mustLeave) return walkTo(findExit(me, lane, side), me);
    if (packet) return mustLeave ? idle : walkTo(packet, me, 0.35);
    // Nothing left to grab, so somebody else has to go in there.
    const ambush = left > 0 ? findAmbush(me, pawns, lane) : undefined;
    if (!ambush) return isInside ? walkTo(findExit(me, lane, side), me) : idle;
    const isSafe =
      Math.abs(findPlaceInLane(ambush, lane).aside) > laneHalfWidth;
    return isSafe || left > 25 ? walkTo(ambush, me) : idle;
  };
}

function shoveAt(me: Pawn, target: Pawn): Input {
  const distance = Math.max(0.01, findDistance(me, target));
  return {
    x: Math.round((target.x - me.x) / distance),
    z: Math.round((target.z - me.z) / distance),
    jump: false,
    shove: true,
  };
}

/** When the ball reaches a place on its way, by looking ahead. */
function findArrivalStep(ball: Ball, swing: Swing, along: number): number {
  const lane = ball.findLane(swing);
  if (!lane) return Infinity;
  const length = findDistance(lane.from, lane.to);
  // The other way around than in `Ball.placeAt`.
  const share = Math.min(1, Math.max(0, (along - 0.9) / length));
  const progress = Math.acos(1 - 2 * share) / Math.PI;
  return swing.from + progress * (swing.to - swing.from);
}

/** A place further to the side, as seen from the ball. */
function moveAside(place: Place, { from, to }: Lane, aside: number): Place {
  const length = findDistance(from, to);
  return {
    x: place.x + ((to.z - from.z) / length) * aside,
    z: place.z - ((to.x - from.x) / length) * aside,
  };
}

function findExit(me: Pawn, lane: Lane, side: 1 | -1): Place {
  const { aside } = findPlaceInLane(me, lane);
  return moveAside(me, lane, side * (laneHalfWidth + 0.5) - aside);
}

function walkTo(goal: Place, me: Pawn, reach = tolerance): Input {
  const directionTo = (missing: number) =>
    Math.abs(missing) < reach ? 0 : Math.sign(missing);
  return {
    ...idle,
    x: directionTo(goal.x - me.x),
    z: directionTo(goal.z - me.z),
  };
}
