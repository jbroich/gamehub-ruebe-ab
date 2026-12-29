// Untergetaucht: a little square full of potatoes that walk around, and every
// player is one of them. Whoever recognizes somebody and hits them gets a point.
// Whoever hits an ordinary potato loses one, and stands there without a mask.
//
// How nobody finds out who is who
//
// The room has more pawns than players. The first ones are the players as
// everybody knows them, one for each position. They only ever appear without
// their mask, and otherwise wait behind the camera, all of them in the same way.
// After them come the bodies of the crowd. Their order says nothing, and neither
// does anything about them: whoever steers one is only in the private details of
// that player. So what a player does to a body has to be the same as what a
// `Stroller` can do, down to the last number: eight directions, one speed, no
// jumps. A blow that hits nobody changes nothing at all.
//
// After a mask has fallen, that body belongs to nobody any longer, and the player
// slips into another one. That body walks on by itself until its player presses
// the first key, so nobody can see it change hands.
//
// What the crowd does and who gets which body are drawn from two different
// generators. So nobody can calculate one from the other.

import {
  createPawn,
  type Input,
  type MovePawns,
  movePawns,
  type Obstacle,
  type Pawn,
  staggerDuration,
  stepsPerSecond,
  walkSpeed,
} from "../movement.ts";
import { createRandom, drawInteger, type Random } from "../random.ts";
import { growField } from "./field-size.ts";
import type { MinigameRules, MinigameStart } from "./rules.ts";
import {
  type Direction,
  type Ground,
  isFree,
  type Look,
  type Place,
  still,
  Stroller,
} from "./stroller.ts";

/** Every number of the rules. Lengths are in meters, times in steps. */
export const undercover = {
  duration: 36 * stepsPerSecond,
  /** At the end, everybody sees who was who all the time. */
  farewell: 1.7 * stepsPerSecond,
  /** Nobody is hit before everybody has found themselves. */
  peace: 2.5 * stepsPerSecond,
  /** How many bodies there are, by the number of figures. */
  crowd: { 2: 13, 3: 16, 4: 18, 5: 21, 6: 24 } as Readonly<
    Record<number, number>
  >,
  /** All of them walk like this, in meters per second. */
  pace: 2.1,
  /** From the middle of one body to the middle of the other. */
  reach: 1.75,
  /** Within this cosine, somebody is in front. They are hit first. */
  ahead: 0.35,
  /** So long, whoever was found stands there without a mask, */
  unmasked: 2 * stepsPerSecond,
  /** and whoever has hit an ordinary potato, together with that one. */
  punished: 2.6 * stepsPerSecond,
  /** Nobody dives in again closer than this. */
  dive: 4,
  /** When the first shutters rattle, and how much later the next ones. */
  firstLook: 4.5 * stepsPerSecond,
  pause: { least: 2.6 * stepsPerSecond, most: 4.8 * stepsPerSecond },
  /** From the first rattling until they are closed again. */
  look: 1.9 * stepsPerSecond,
  /** The room for four. It grows with the figures. */
  halfWidth: 7.2,
  halfDepth: 3.9,
} as const;

/** Somebody without a mask, for all to see. */
export interface Unmasking {
  /** Whom everybody sees there, by the position of the player. */
  readonly position: number;
  /** Which body they have been in. */
  readonly body: number;
  readonly from: number;
  readonly until: number;
}

/** A blow that has hit somebody. */
export interface Blow {
  readonly step: number;
  readonly by: number;
  /** Who was hit. In a body whose player has got a new one by now. */
  readonly body: number;
  /** Missing if it was an ordinary potato. */
  readonly victim?: number;
}

/** For everybody, so nothing in here may say which body belongs to whom. */
export interface UndercoverDetails {
  readonly figureCount: number;
  readonly looks: readonly Look[];
  readonly blows: readonly Blow[];
  /** Only those who have no mask right now. */
  readonly unmasked: readonly Unmasking[];
  readonly scores: readonly number[];
}

/** For the page of a single player. */
export interface UndercoverSecret {
  /** The own body, by its number in the crowd. */
  readonly body: number;
  /** Since when it is. */
  readonly since: number;
  /** As long as no key was pressed, it walks on by itself. */
  readonly isIdle: boolean;
}

export function countBodies(figureCount: number): number {
  return undercover.crowd[figureCount] ?? 4 * figureCount;
}

/** The square, with a well in the middle and a stall on each side. */
export function createGround(figureCount: number): Ground {
  const field = growField(undercover, figureCount);
  const stallX = 0.62 * field.halfWidth;
  const box = (x: number, z: number, halfWidth: number, halfDepth: number) => ({
    x,
    z,
    halfWidth,
    halfDepth,
    height: 1,
  });
  const obstacles: Obstacle[] = [
    box(0, 0.2, 0.85, 0.7),
    box(-stallX, -0.9, 1.15, 0.55),
    box(stallX, -0.9, 1.15, 0.55),
  ];
  const spots = obstacles.flatMap(({ x, z, halfDepth }): Place[] => [
    { x, z: z + halfDepth + 0.85 },
    { x, z: z - halfDepth - 0.85 },
  ]);
  return { ...field, obstacles, spots };
}

/**
 * Where the players are as long as nobody sees them: behind the camera. The same
 * for everybody at any time.
 */
export function createHiddenPawn(position: number): Pawn {
  return createPawn(position * 1.5 - 4, 34);
}

/** The pawn of a body, wherever the players come first. */
export function indexOfBody(body: number, figureCount: number): number {
  return figureCount + body;
}

/** Nobody can tell from this how hard somebody presses. */
const pressed = 0.5;

export function readDirection({ x, z }: Pick<Input, "x" | "z">): Direction {
  return {
    x: Math.abs(x) < pressed ? 0 : Math.sign(x),
    z: Math.abs(z) < pressed ? 0 : Math.sign(z),
  };
}

function isMoving({ x, z }: Direction): boolean {
  return x !== 0 || z !== 0;
}

/** Who cannot move in this step: masks off, or busy with being angry. */
export function findBusyBodies(
  { unmasked, blows }: UndercoverDetails,
  step: number,
): ReadonlySet<number> {
  const busy = new Set<number>();
  for (const { body, until } of unmasked) if (step < until) busy.add(body);
  for (const blow of blows) {
    const isAngry =
      blow.victim === undefined && step < blow.step + undercover.punished;
    if (isAngry) busy.add(blow.body);
  }
  return busy;
}

/**
 * Whom a blow of this body hits. A page asks the same, so that its player sees
 * it before the key goes down.
 */
export function findPrey(
  bodies: readonly Pawn[],
  own: number,
  busy: ReadonlySet<number>,
): number | undefined {
  const body = bodies[own];
  if (!body || busy.has(own)) return undefined;
  const inReach = bodies.flatMap((other, index) => {
    if (index === own || busy.has(index)) return [];
    const [x, z] = [other.x - body.x, other.z - body.z];
    const distance = Math.sqrt(x * x + z * z);
    if (distance > undercover.reach) return [];
    const cosine =
      distance > 0 ? (x * body.facingX + z * body.facingZ) / distance : 1;
    return [{ index, distance, isAhead: cosine >= undercover.ahead }];
  });
  const [best] = inReach.toSorted(
    (one, other) =>
      Number(other.isAhead) - Number(one.isAhead) ||
      one.distance - other.distance,
  );
  return best?.index;
}

/**
 * Moves the crowd by one step. Whatever somebody wants, only the direction
 * counts, so nothing of a player gets into their body.
 */
function moveCrowd(
  bodies: readonly Pawn[],
  directions: readonly Direction[],
  busy: ReadonlySet<number>,
  ground: Ground,
): Pawn[] {
  const inputs = bodies.map((_, body): Input => {
    const { x, z } = busy.has(body) ? still : (directions[body] ?? still);
    const share =
      (undercover.pace / walkSpeed) * (x !== 0 && z !== 0 ? Math.SQRT1_2 : 1);
    return { x: x * share, z: z * share, jump: false, shove: false };
  });
  const { halfWidth, halfDepth, obstacles } = ground;
  const arena = { halfWidth, halfDepth, obstacles, edge: "WALL" } as const;
  return movePawns(bodies, inputs, arena).map((pawn, body) => {
    const before = bodies[body];
    // Whoever is busy stands like a post, whoever runs into them.
    return busy.has(body) && before
      ? { ...pawn, x: before.x, z: before.z, velocityX: 0, velocityZ: 0 }
      : pawn;
  });
}

/** Everybody as all pages see them, in front of the crowd. */
function showPlayers(
  { figureCount, unmasked }: UndercoverDetails,
  bodies: readonly Pawn[],
  step: number,
): Pawn[] {
  return Array.from({ length: figureCount }, (_, position) => {
    const found = unmasked.find(
      (one) => one.position === position && step < one.until,
    );
    const body = found && bodies[found.body];
    if (!found || !body) return createHiddenPawn(position);
    const staggerSteps = Math.max(0, staggerDuration - (step - found.from));
    return { ...createPawn(body.x, body.z), staggerSteps };
  });
}

/**
 * How a page moves everybody ahead of the server. It knows the own body, and
 * nobody else's: they go on walking, whoever they are.
 */
export function createUndercoverMove(
  own: () => number,
  readDetails: () => UndercoverDetails,
  readSecret: () => UndercoverSecret | undefined,
): MovePawns {
  const { figureCount } = readDetails();
  const ground = createGround(figureCount);
  return (pawns, inputs, step) => {
    const details = readDetails();
    const secret = readSecret();
    const bodies = pawns.slice(figureCount);
    const directions = bodies.map((pawn, body) => {
      const wish = readDirection(inputs[own()] ?? still);
      const isOwn = secret?.body === body;
      return isOwn && (!secret.isIdle || isMoving(wish))
        ? wish
        : guessDirection(pawn);
    });
    const busy = findBusyBodies(details, step);
    const moved = moveCrowd(bodies, directions, busy, ground);
    return [...showPlayers(details, moved, step), ...moved];
  };
}

/** Most likely, everybody goes on in the same direction. */
function guessDirection({ velocityX, velocityZ }: Pawn): Direction {
  const least = undercover.pace / 3;
  return {
    x: Math.abs(velocityX) < least ? 0 : Math.sign(velocityX),
    z: Math.abs(velocityZ) < least ? 0 : Math.sign(velocityZ),
  };
}

export interface UndercoverRules extends MinigameRules {
  readonly details: UndercoverDetails;
  privateDetailsFor(position: number): UndercoverSecret;
}

/** Only for examples and tests, which want to know who is where. */
export interface UndercoverPlan {
  /** The first body of everybody, by position. */
  readonly bodies?: readonly number[];
  /** Where the crowd begins. */
  readonly places?: readonly Place[];
  /** Who only stands around instead of walking. */
  readonly isQuiet?: boolean;
  readonly looks?: readonly Look[];
}

export function createUndercoverRules(
  { figureCount, random }: MinigameStart,
  plan: UndercoverPlan = {},
): UndercoverRules {
  const bodyCount = countBodies(figureCount);
  const ground = createGround(figureCount);
  // Whatever everybody can watch never comes from the same generator as this.
  const secretRandom = fork(random);
  const crowdRandom = fork(random);
  const lookRandom = fork(random);
  const everybody = Array.from({ length: figureCount }, (_, at) => at);
  let bodies = placeCrowd(bodyCount, crowdRandom, ground, plan.places);
  // One generator for each, so nobody walks differently because of a neighbor
  // that somebody has slipped into.
  const minds = bodies.map(() => fork(crowdRandom));
  const strollers = minds.map((mind) => new Stroller(mind, ground));
  const secrets: UndercoverSecret[] = drawBodies(
    secretRandom,
    bodyCount,
    figureCount,
    plan.bodies,
  ).map((body) => ({ body, since: 0, isIdle: true }));
  /** Whether the key was down, because every blow needs a new press. */
  const isKeyDown = everybody.map(() => false);
  let looks: readonly Look[] = [];
  let nextLook: number = undercover.firstLook;
  let blows: readonly Blow[] = [];
  let unmasked: readonly Unmasking[] = [];
  let scores: readonly number[] = everybody.map(() => 0);
  let isOver = false;

  const readAll = (): UndercoverDetails => ({
    figureCount,
    looks,
    blows,
    unmasked,
    scores,
  });
  const isUnmasked = (position: number) =>
    unmasked.some((one) => one.position === position);

  function advanceLooks(step: number): void {
    if (plan.looks) {
      const next = plan.looks[looks.length];
      if (next?.from === step) looks = [...looks, next];
      return;
    }
    const until = step + undercover.look;
    if (step < nextLook || until > undercover.duration - 30) return;
    looks = [...looks, { from: step, until }];
    const { least, most } = undercover.pause;
    nextLook = until + drawInteger(lookRandom, least, most);
  }

  /** What every body does, whoever decides about it. */
  function readDirections(inputs: readonly Input[], step: number): Direction[] {
    const look = looks.at(-1);
    const directions = strollers.map((stroller, body) =>
      plan.isQuiet ? still : stroller.steer(bodies, body, step, look),
    );
    for (const position of everybody) {
      const secret = secrets[position];
      if (!secret || isUnmasked(position)) continue;
      const wish = readDirection(inputs[position] ?? still);
      if (secret.isIdle && isMoving(wish)) {
        secrets[position] = { ...secret, isIdle: false };
      }
      if (!secrets[position]?.isIdle) directions[secret.body] = wish;
    }
    return directions;
  }

  function hasStruck(position: number, input: Input | undefined): boolean {
    let isNew = false;
    for (const { jump, shove } of input
      ? [...(input.missed ?? []), input]
      : []) {
      const isDown = jump || shove;
      isNew ||= isDown && !isKeyDown[position];
      isKeyDown[position] = isDown;
    }
    return isNew;
  }

  /** Decides about all of them at once, so that nobody comes first. */
  function strike(strikers: readonly number[], step: number): void {
    const busy = findBusyBodies(readAll(), step);
    const news = strikers.flatMap((by): Blow[] => {
      const secret = secrets[by];
      const body = secret && findPrey(bodies, secret.body, busy);
      if (body === undefined) return [];
      const victim = secrets.findIndex((one) => one.body === body);
      return [{ step, by, body, ...(victim >= 0 && { victim }) }];
    });
    if (news.length === 0) return;
    blows = [...blows, ...news];
    scores = scores.map((score, position) =>
      news
        .filter(({ by }) => by === position)
        .reduce(
          (sum, { victim }) => sum + (victim === undefined ? -1 : 1),
          score,
        ),
    );
    for (const { by, victim } of news) {
      const isPunished = victim === undefined;
      const length = isPunished ? undercover.punished : undercover.unmasked;
      unmask(isPunished ? by : victim, step, step + length);
    }
  }

  function unmask(position: number, from: number, until: number): void {
    const { body } = secrets[position] ?? {};
    if (body === undefined) return;
    const others = unmasked.filter((one) => one.position !== position);
    const known = unmasked.find((one) => one.position === position);
    const longer = Math.max(until, known?.until ?? 0);
    unmasked = [...others, { position, body, from, until: longer }];
  }

  /** Whoever has been seen for long enough is somebody else from now on. */
  function dive(step: number): void {
    const done = unmasked.filter(({ until }) => until <= step);
    if (done.length === 0) return;
    unmasked = unmasked.filter(({ until }) => until > step);
    for (const { position, body } of done) {
      const from = bodies[body];
      const busy = findBusyBodies(readAll(), step);
      const isTaken = (one: number) =>
        busy.has(one) || secrets.some((secret) => secret.body === one);
      const free = bodies.flatMap((other, index) => {
        if (isTaken(index) || !from) return [];
        const far = Math.abs(other.x - from.x) + Math.abs(other.z - from.z);
        return [{ index, isFar: far >= undercover.dive }];
      });
      const far = free.filter(({ isFar }) => isFar);
      const choice = far.length > 0 ? far : free;
      const next = choice[drawInteger(secretRandom, 0, choice.length - 1)];
      if (!next) continue;
      secrets[position] = { body: next.index, since: step, isIdle: true };
      const mind = minds[body];
      if (mind) strollers[body] = new Stroller(mind, ground, step);
    }
  }

  return {
    pawns: [...everybody.map(createHiddenPawn), ...bodies],
    get details() {
      return readAll();
    },
    privateDetailsFor(position) {
      return secrets[position] ?? { body: -1, since: 0, isIdle: true };
    },
    step(_, inputs, step) {
      const isRunning = step < undercover.duration;
      if (isRunning) {
        dive(step);
        advanceLooks(step);
      }
      const directions = isRunning ? readDirections(inputs, step) : [];
      const busy = findBusyBodies(readAll(), step);
      bodies = moveCrowd(bodies, directions, busy, ground);
      const strikers = everybody.filter(
        (position) =>
          hasStruck(position, inputs[position]) && !isUnmasked(position),
      );
      if (isRunning && step >= undercover.peace) strike(strikers, step);
      if (step === undercover.duration) {
        const until = step + 100 * stepsPerSecond;
        for (const position of everybody) unmask(position, step, until);
      }
      isOver = step >= undercover.duration + undercover.farewell;
      return [...showPlayers(readAll(), bodies, step), ...bodies];
    },
    get isOver() {
      return isOver;
    },
    rank() {
      return [...new Set(scores)]
        .toSorted((one, other) => other - one)
        .map((score) =>
          everybody.filter((position) => scores[position] === score),
        );
    },
  };
}

/** A generator of its own that still follows from the first one. */
function fork(random: Random): Random {
  return createRandom(drawInteger(random, 0, 2 ** 32 - 1));
}

/** All over the square, and nobody on top of somebody else. */
function placeCrowd(
  count: number,
  random: Random,
  ground: Ground,
  known: readonly Place[] = [],
): Pawn[] {
  const { halfWidth, halfDepth } = ground;
  const places: Place[] = [...known];
  let distance = 1.7;
  while (places.length < count) {
    const place = {
      x: (2 * random() - 1) * (halfWidth - 0.6),
      z: (2 * random() - 1) * (halfDepth - 0.6),
    };
    const isAlone = places.every(
      ({ x, z }) =>
        (x - place.x) * (x - place.x) + (z - place.z) * (z - place.z) >
        distance * distance,
    );
    if (isAlone && isFree(place, ground)) places.push(place);
    // Sooner or later, everybody finds a place.
    else distance = Math.max(1, distance - 0.004);
  }
  return places.slice(0, count).map(({ x, z }, index) => {
    const facingX = index < known.length ? 0 : drawInteger(random, -1, 1);
    return { ...createPawn(x, z), facingX, facingZ: facingX === 0 ? 1 : 0 };
  });
}

function drawBodies(
  random: Random,
  bodyCount: number,
  figureCount: number,
  known?: readonly number[],
): readonly number[] {
  if (known) return known;
  const all = Array.from({ length: bodyCount }, (_, body) => body);
  return Array.from({ length: figureCount }, () => {
    const [body = 0] = all.splice(drawInteger(random, 0, all.length - 1), 1);
    return body;
  });
}
