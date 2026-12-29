import {
  type Direction,
  findDirection,
  still,
  Stroller,
} from "../../shared/minigames/stroller.ts";
import {
  countBodies,
  createGround,
  findBusyBodies,
  findPrey,
  undercover,
  type UndercoverDetails,
  type UndercoverSecret,
} from "../../shared/minigames/undercover.ts";
import { idle, type Pawn, stepsPerSecond } from "../../shared/movement.ts";
import type { Autopilot } from "../room.ts";
import type { BotOptions, BotStrength } from "./minigame.ts";
import type { Observation } from "./observation.ts";

/** What makes a bot human. */
interface Weaknesses {
  /** How often it does not notice in time that everybody stands still. */
  carelessness: number;
  /** So sure it wants to be before it strikes. 1 is somebody caught walking. */
  doubt: number;
  /** How often it sees somebody walk who should not, */
  attention: number;
  /** and hits the one next to them instead. */
  clumsiness: number;
  /** So often per second, it strikes just because somebody is close. */
  itch: number;
  /** From being close enough to the blow, in steps. */
  reaction: number;
}

const weaknesses: Record<BotStrength, Weaknesses> = {
  WEAK: {
    carelessness: 0.52,
    doubt: 0.45,
    attention: 0.5,
    clumsiness: 0.25,
    itch: 0.03,
    reaction: 16,
  },
  AVERAGE: {
    carelessness: 0.4,
    doubt: 0.55,
    attention: 0.72,
    clumsiness: 0.08,
    itch: 0.01,
    reaction: 13,
  },
  STRONG: {
    carelessness: 0.24,
    doubt: 0.6,
    attention: 0.95,
    clumsiness: 0.04,
    itch: 0.003,
    reaction: 8,
  },
};

/** After so many steps of rattling, an ordinary potato stands still. */
const calmAfter = 25;
/** Faster than this, somebody walks and is not only pushed around. */
const walking = 1.2;
/** Suspicion fades by this share in every step. */
const forgetting = 0.003;
const pressSteps = 3;

type Observe = () => Observation<UndercoverDetails, UndercoverSecret>;

/**
 * Plays Untergetaucht. Walks like everybody else, remembers who walked while all
 * others stood still or was close when somebody got hit, and goes there. Knows
 * its own body and nothing else that the others do not know as well.
 */
export function createUndercoverBot(
  observe: Observe,
  { strength, random }: BotOptions,
): Autopilot {
  const { figureCount } = observe().details;
  const { carelessness, doubt, attention, clumsiness, itch, reaction } =
    weaknesses[strength];
  const ground = createGround(figureCount);
  const cover = new Stroller(random, ground);
  /** By body. 1 is almost certainly a player, below 0 almost certainly not. */
  const suspicion: number[] = Array.from(
    { length: countBodies(figureCount) },
    () => 0,
  );
  let since = -1;
  let blowCount = 0;
  let lookFrom = -1;
  let stopsAt = Infinity;
  /** Those this bot has caught walking during this look. */
  let caught = new Set<number>();
  let target: number | undefined;
  let strikesAt = Infinity;
  let pressedUntil = 0;

  function watch(
    bodies: readonly Pawn[],
    { looks, blows, unmasked }: UndercoverDetails,
    { body: own }: UndercoverSecret,
    step: number,
  ): void {
    for (const body of suspicion.keys()) {
      suspicion[body] = (suspicion[body] ?? 0) * (1 - forgetting);
    }
    const look = looks.at(-1);
    if (look && look.from !== lookFrom) {
      lookFrom = look.from;
      caught = new Set();
      const isCareless = random() < carelessness;
      stopsAt =
        look.from + (isCareless ? 26 + 16 * random() : 7 + 13 * random());
    }
    if (look && step > look.from + calmAfter && step < look.until) {
      bodies.forEach(({ velocityX, velocityZ }, body) => {
        const isWalking = Math.abs(velocityX) + Math.abs(velocityZ) > walking;
        if (!isWalking || caught.has(body) || body === own) return;
        caught.add(body);
        if (random() < attention) suspicion[body] = 1;
      });
    }
    for (const blow of blows.slice(blowCount)) {
      suspicion[blow.body] = -0.6;
      const place = bodies[blow.body];
      if (blow.victim === undefined || !place) continue;
      // Whoever did it is one of those who stand around there.
      const close = bodies.flatMap((other, body) => {
        const far = Math.hypot(other.x - place.x, other.z - place.z);
        const isClose = far < undercover.reach + 0.2;
        return isClose && body !== own && body !== blow.body ? [body] : [];
      });
      for (const body of close) {
        const share = attention / close.length;
        suspicion[body] = Math.max(suspicion[body] ?? 0, share);
      }
    }
    blowCount = blows.length;
    for (const { body } of unmasked) suspicion[body] = -0.6;
  }

  /** Slowly and like everybody else, or straight to somebody. */
  function walk(
    bodies: readonly Pawn[],
    own: number,
    step: number,
    look: { from: number; until: number } | undefined,
  ): Direction {
    const isLookedAt = look !== undefined && step < look.until + 4;
    if (isLookedAt && step >= stopsAt) return still;
    const [me, other] = [bodies[own], bodies[target ?? -1]];
    if (!me || !other) return cover.steer(bodies, own, step, undefined);
    const side = me.x < other.x ? -1 : 1;
    return findDirection(me, { x: other.x + side * 1.1, z: other.z });
  }

  return (pawns, step) => {
    const { details, privateDetails: secret } = observe();
    const bodies = pawns.slice(figureCount);
    const { body: own } = secret;
    if (secret.since !== since) {
      since = secret.since;
      target = undefined;
      strikesAt = Infinity;
      suspicion[own] = 0;
    }
    watch(bodies, details, secret, step);
    const busy = findBusyBodies(details, step);
    if (busy.has(own)) return idle;
    const { x, z } = walk(bodies, own, step, details.looks.at(-1));
    const now = { ...idle, x, z };
    if (step < undercover.peace + 10) return now;
    if (step < pressedUntil) return { ...now, jump: true };

    if (target !== undefined && (suspicion[target] ?? 0) < doubt / 2) {
      target = undefined;
    }
    const best = suspicion.reduce(
      (one, value, body) => (value > (suspicion[one] ?? 0) ? body : one),
      0,
    );
    if (target === undefined && (suspicion[best] ?? 0) >= doubt) target = best;
    const prey = findPrey(bodies, own, busy);
    if (prey === undefined) strikesAt = Infinity;
    else if (prey === target) {
      strikesAt = Math.min(strikesAt, step + reaction * (0.7 + 0.6 * random()));
    } else if (random() < itch / stepsPerSecond) strikesAt = step;
    else if (strikesAt < Infinity && random() > clumsiness) {
      strikesAt = Infinity;
    }
    if (step < strikesAt) return now;
    strikesAt = Infinity;
    target = undefined;
    pressedUntil = step + pressSteps;
    return { ...now, jump: true };
  };
}
