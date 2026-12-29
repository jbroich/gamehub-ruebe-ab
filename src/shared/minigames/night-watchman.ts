// Nachtwächter: a watchman dozes in the market hall, and everybody sneaks past
// him to the cash box and back to the exit. Whoever moves in the light of his
// torch loses what they carry and runs back to where they came from.
//
// How a slow connection stays fair
//
// Everybody sees the watchman a bit in the past. So the light that counts for a
// figure is the one that was on the screen of its player when the key was down,
// and every input says which one that was. Nobody is caught by a light that has
// not reached their screen yet.
//
// What a page can learn: when he stirs, turns around or falls asleep is only
// sent in the step in which it happens. Neither `details` nor any seed say what
// he will do next, or whether he only talks in his sleep.

import {
  bodyRadius,
  createPawn,
  idle,
  movePawns,
  shoveCoolDown,
  stepsPerSecond,
  walkSpeed,
  type Input,
  type MovePawns,
  type Obstacle,
  type Pawn,
} from "../movement.ts";
import { drawFrom, drawInteger, type Random } from "../random.ts";
import type { MinigameRules, MinigameStart } from "./rules.ts";

/** Every number of the rules. Lengths are in meters, times in steps. */
export const nightWatchman = {
  /** The hall, centered at 0. The exit is on the left, the cash on the right. */
  halfWidth: 6.4,
  halfDepth: 3.8,
  startX: -5.7,
  /** Whoever carries something behind this line has it safe. */
  exitX: -4.2,
  duration: 40 * stepsPerSecond,
  /** Compared to running. */
  sneakShare: 0.66,
  /** Faster than this, everybody can hear it. */
  loudSpeed: 3.8,
  /** Slower than this, nobody can see it. */
  stillSpeed: 0.35,
  /** Where he sits. The light comes from here as well. */
  chair: { x: 2.5, z: -0.3, halfWidth: 0.7, halfDepth: 0.7, height: 2 },
  box: { x: 5.8, z: 0, halfWidth: 0.5, halfDepth: 1, height: 1.2 },
  /** From this far away, a hand gets hold of loot. */
  reach: 0.35,
  /** On the floor, somebody has to be closer to it. */
  pickUpReach: 0.75,
  /** So long he sleeps if nobody makes any noise. */
  sleep: { least: 2.6 * stepsPerSecond, most: 5.6 * stepsPerSecond },
  /** After a false alarm, he does not sleep deeply. */
  nap: { least: 0.9 * stepsPerSecond, most: 2.4 * stepsPerSecond },
  /** He grunts and twitches. Long enough to stop for whoever looks at him. */
  stirring: { least: 0.45 * stepsPerSecond, most: 0.8 * stepsPerSecond },
  /** Noise tears him out of his sleep, so whoever runs has less time to stop. */
  startled: { least: 0.1 * stepsPerSecond, most: 0.2 * stepsPerSecond },
  falseAlarmShare: 0.3,
  /** Turning around takes a moment, and only then his torch goes on. */
  turnAround: 0.2 * stepsPerSecond,
  watching: { least: 1.2 * stepsPerSecond, most: 2 * stepsPerSecond },
  /** So long he glares at whoever he caught. */
  glare: 0.7 * stepsPerSecond,
  /** Half of the cone of light, in radians. */
  beamHalfAngle: 0.26,
  /** How far to each side he looks. */
  widestAngle: 0.6,
  /** How fast the light searches the hall, in radians per step. */
  searchSpeed: 0.7 / stepsPerSecond,
  /** He sees from the corner of his eye that somebody moves, and turns there. */
  chaseSpeed: 2.3 / stepsPerSecond,
  /** So often he decides whom to look at. */
  decision: 0.2 * stepsPerSecond,
  /** Moving in the light for this long is enough. */
  exposure: 3,
  /** Whoever is caught freezes with fright first. */
  fright: 12,
  /**
   * Back at the exit, they have to catch their breath, and every time a bit
   * longer. Otherwise, whoever never stops would win: close to the exit, it costs
   * nothing to be caught.
   */
  breather: { first: 1.4 * stepsPerSecond, more: 1.3 * stepsPerSecond },
  /** From 0, fast asleep, to 1, awake. */
  noise: {
    /** With more figures than this, each of them has to be less loud. */
    usualFigures: 3,
    /** Of a single runner, in each step. */
    running: 1.4 / stepsPerSecond,
    shove: 0.3,
    /** Close to him, everything is louder than far away. */
    near: 1.5,
    far: 0.7,
    /** How quickly he forgets it. */
    fading: 0.12 / stepsPerSecond,
    /** What everybody can see: how badly he sleeps. */
    levels: [0.3, 0.65],
  },
} as const;

/** 0 is a deep sleep. The higher, the less noise he will still stand. */
export type Unrest = 0 | 1 | 2;

/** What the watchman does from a step on, until the next entry. */
export type WatchEvent =
  | { step: number; state: "ASLEEP"; unrest: Unrest }
  /** Maybe he wakes up, maybe he goes on sleeping. Nobody can tell. */
  | { step: number; state: "STIRRING" }
  | {
      step: number;
      state: "WATCHING";
      /** When his torch goes on. */
      litFrom: number;
      /** Where he looks in this step: 0 is towards the exit, then clockwise. */
      angle: number;
      /** How fast his torch turns, in radians per step. */
      turning: number;
    };

export interface Thief {
  /** What is safe already. */
  bags: number;
  hasLoot: boolean;
  /** How many times he got them. */
  catches: number;
  /** Since when somebody runs back who was caught. */
  caughtAt?: number;
  /** Until when they catch their breath at the exit. */
  restsUntil?: number;
}

export type NightNews =
  | { step: number; kind: "CAUGHT"; position: number; hadLoot: boolean }
  | { step: number; kind: "SAFE"; position: number };

export interface Place {
  x: number;
  z: number;
}

export interface NightWatchmanDetails {
  /** Who waits in which lane at the exit, counted from the back. */
  lanes: readonly number[];
  /** What somebody can hide behind. Stays the same for the whole round. */
  cover: readonly Obstacle[];
  /** Only the latest ones, and never anything that is still to come. */
  watch: readonly WatchEvent[];
  thieves: readonly Thief[];
  /** Loot that somebody lost. Belongs to whoever gets there first. */
  dropped: readonly Place[];
  news: readonly NightNews[];
}

/** Longer than any page is behind. */
const rememberedEvents = 8;
const rememberedNews = 6;

/**
 * Crates and where they stand. Between two of them, somebody fits through, and
 * so does everybody between a crate and the wall.
 */
const crate = { halfWidth: 0.6, halfDepth: 0.6, height: 0.85 } as const;
const arrangements: readonly (readonly Place[])[] = [
  [
    { x: -2.7, z: -1.6 },
    { x: -1.1, z: 1.5 },
    { x: 0.9, z: -1.7 },
  ],
  [
    { x: -2.9, z: 0.2 },
    { x: -0.8, z: -1.7 },
    { x: 0.4, z: 1.7 },
  ],
  [
    { x: -2.3, z: 1.7 },
    { x: -0.9, z: -0.5 },
    { x: 0.9, z: 1.7 },
  ],
];

/** Everything that stops a figure. */
export function listObstacles(cover: readonly Obstacle[]): Obstacle[] {
  return [...cover, nightWatchman.chair, nightWatchman.box];
}

export function watchAt(
  watch: readonly WatchEvent[],
  step: number,
): WatchEvent {
  const event = watch.findLast((one) => one.step <= step) ?? watch[0];
  if (!event) throw new Error("The watchman always does something");
  return event;
}

/** Where the torch points in this step. Undefined while it is off. */
export function findBeam(
  watch: readonly WatchEvent[],
  step: number,
): number | undefined {
  const event = watchAt(watch, step);
  if (event.state !== "WATCHING" || step < event.litFrom) return undefined;
  const turned = step - Math.max(event.step, event.litFrom);
  return withinSight(event.angle + event.turning * turned);
}

function withinSight(angle: number): number {
  const { widestAngle } = nightWatchman;
  return Math.min(widestAngle, Math.max(-widestAngle, angle));
}

/** Whether light from the torch gets to this place. */
export function isLit(
  { x, z }: Place,
  beam: number | undefined,
  cover: readonly Obstacle[],
): boolean {
  if (beam === undefined) return false;
  const angle = findAngle({ x, z });
  if (Math.abs(angle - beam) > nightWatchman.beamHalfAngle) return false;
  return isInSight({ x, z }, cover);
}

/** Whether he could see somebody at this place who moves. */
function isInSight({ x, z }: Place, cover: readonly Obstacle[]): boolean {
  const { chair } = nightWatchman;
  // Nobody has eyes in the back of their head.
  if (x >= chair.x) return false;
  return !cover.some((obstacle) => isBetween(obstacle, chair, { x, z }));
}

/** In which direction something is, seen by the watchman. */
export function findAngle({ x, z }: Place): number {
  const { chair } = nightWatchman;
  return Math.atan2(z - chair.z, chair.x - x);
}

/** Whether a straight line runs through a box. */
function isBetween(
  { x, z, halfWidth, halfDepth }: Obstacle,
  from: Place,
  to: Place,
): boolean {
  let [enter, leave] = [0, 1];
  for (const [start, way, middle, half] of [
    [from.x, to.x - from.x, x, halfWidth],
    [from.z, to.z - from.z, z, halfDepth],
  ] as const) {
    if (way === 0) {
      if (Math.abs(start - middle) > half) return false;
      continue;
    }
    const first = (middle - half - start) / way;
    const second = (middle + half - start) / way;
    enter = Math.max(enter, Math.min(first, second));
    leave = Math.min(leave, Math.max(first, second));
  }
  return enter < leave;
}

export function isMoving(pawn: Pawn): boolean {
  const { velocityX, velocityZ, shoveCoolDownSteps } = pawn;
  // Whoever shoves gives themselves away, even without taking a step.
  const isShoving = shoveCoolDownSteps > shoveCoolDown - 6;
  return (
    isShoving || velocityX ** 2 + velocityZ ** 2 > nightWatchman.stillSpeed ** 2
  );
}

export function isLoud({ velocityX, velocityZ }: Pawn): boolean {
  return velocityX ** 2 + velocityZ ** 2 > nightWatchman.loudSpeed ** 2;
}

/** Whoever was caught runs back to the exit, and nobody can stop them. */
export function isFleeing(
  thief: Thief | undefined,
  pawn: Pawn,
  step: number,
): boolean {
  return (
    thief?.caughtAt !== undefined &&
    step > thief.caughtAt &&
    pawn.x > nightWatchman.startX
  );
}

/** How everybody gets through the hall. Pages run it as well. */
export function createNightWalk(
  readDetails: () => Pick<NightWatchmanDetails, "cover" | "thieves">,
): MovePawns {
  return (pawns, inputs, step) => {
    const { cover, thieves } = readDetails();
    const { halfWidth, halfDepth } = nightWatchman;
    const obstacles = listObstacles(cover);
    const arena = { halfWidth, halfDepth, edge: "WALL", obstacles } as const;
    const sneaking = [...pawns.keys()].filter(
      (position) =>
        !isFleeing(thieves[position], pawns[position] as Pawn, step),
    );
    const walked = movePawns(
      sneaking.map((position) => pawns[position] as Pawn),
      sneaking.map((position) => {
        const input = inputs[position];
        const isResting = step <= (thieves[position]?.restsUntil ?? 0);
        if (!input || isResting) return idle;
        const seenPawns = input.seenPawns;
        return {
          ...sneak(input),
          ...(seenPawns && {
            seenPawns: sneaking.map((other) => seenPawns[other] as Pawn),
          }),
        };
      }),
      arena,
      sneaking,
    );
    return pawns.map((pawn, position) => {
      const place = sneaking.indexOf(position);
      if (place >= 0) return walked[place] as Pawn;
      // Runs through everybody else, because a panic must not get stuck.
      const [fled] = movePawns([pawn], [flee(pawn, cover)], arena);
      return fled as Pawn;
    });
  };
}

/** The key to jump is the one to run. Nobody jumps in here by choice. */
function sneak(input: Input): Input {
  const length = Math.sqrt(input.x ** 2 + input.z ** 2);
  const share = input.jump ? 1 : nightWatchman.sneakShare;
  const scale = share / Math.max(1, length);
  return {
    ...input,
    x: input.x * scale,
    z: input.z * scale,
    jump: false,
  };
}

/** Straight to the exit, and over everything that is in the way. */
function flee(pawn: Pawn, cover: readonly Obstacle[]): Input {
  const { chair } = nightWatchman;
  const run = { x: -1, z: 0, jump: false, shove: false };
  // The watchman is too high to jump over him, so he is passed at the side.
  const isBehindChair =
    pawn.x > chair.x - chair.halfWidth &&
    Math.abs(pawn.z - chair.z) < chair.halfDepth + bodyRadius + 0.1;
  if (isBehindChair) return { ...run, x: 0, z: pawn.z < chair.z ? -1 : 1 };
  const crate = cover.find(({ x, z, halfWidth, halfDepth }) => {
    const gap = pawn.x - x - halfWidth;
    const isAhead = gap > -halfWidth && gap < 1.4;
    return isAhead && Math.abs(pawn.z - z) < halfDepth + bodyRadius;
  });
  if (!crate) return run;
  // Over its middle, because nobody gets a foothold on its edge.
  const aside = Math.min(0.7, Math.max(-0.7, 2 * (crate.z - pawn.z)));
  return { ...run, z: aside, jump: pawn.y < crate.height };
}

export function createNightWatchmanRules({
  figureCount,
  random,
}: MinigameStart): MinigameRules & { readonly details: NightWatchmanDetails } {
  const cover = arrangeCover(random);
  const watchman = new Watchman(random);
  let thieves: readonly Thief[] = Array.from({ length: figureCount }, () => ({
    bags: 0,
    hasLoot: false,
    catches: 0,
  }));
  let dropped: readonly Place[] = [];
  let news: readonly NightNews[] = [];
  const lanes = drawLanes(figureCount, random);
  let latest = createNightPawns(lanes);
  let isOver = false;
  /** For how many steps in a row somebody was seen. */
  const exposure = thieves.map(() => 0);
  const walk = createNightWalk(() => ({ cover, thieves }));

  const change = (position: number, changes: Partial<Thief>) => {
    thieves = thieves.map((thief, index) =>
      index === position ? { ...thief, ...changes } : thief,
    );
  };
  const tell = (event: NightNews) => {
    news = [...news, event].slice(-rememberedNews);
  };

  function moveLoot(pawns: readonly Pawn[], step: number): void {
    const candidates = [...pawns.entries()].filter(
      ([position]) => thieves[position]?.caughtAt === undefined,
    );
    for (const [position, pawn] of candidates) {
      const thief = thieves[position];
      if (thief?.hasLoot && pawn.x <= nightWatchman.exitX) {
        change(position, { hasLoot: false, bags: thief.bags + 1 });
        tell({ step, kind: "SAFE", position });
      } else if (thief && !thief.hasLoot && isAtBox(pawn)) {
        change(position, { hasLoot: true });
      }
    }
    for (const loot of dropped) {
      const [closest] = candidates
        .filter(([position]) => !thieves[position]?.hasLoot)
        .map(([position, pawn]) => ({
          position,
          distance: findDistance(pawn, loot),
        }))
        .filter(({ distance }) => distance < nightWatchman.pickUpReach)
        .toSorted((one, other) => one.distance - other.distance);
      if (!closest) continue;
      dropped = dropped.filter((other) => other !== loot);
      change(closest.position, { hasLoot: true });
    }
  }

  function look(
    pawns: readonly Pawn[],
    inputs: readonly Input[],
    step: number,
  ): Pawn[] {
    return pawns.map((pawn, position) => {
      const thief = thieves[position];
      if (thief?.caughtAt !== undefined) {
        if (isFleeing(thief, pawn, step) || step <= thief.caughtAt) return pawn;
        const { first, more } = nightWatchman.breather;
        change(position, {
          caughtAt: undefined,
          restsUntil: step + first + more * (thief.catches - 1),
        });
        return pawn;
      }
      const seenStep = inputs[position]?.seenStep ?? step;
      const beam = findBeam(watchman.events, seenStep);
      const isSeen = isMoving(pawn) && isLit(pawn, beam, cover);
      exposure[position] = isSeen ? (exposure[position] ?? 0) + 1 : 0;
      if (exposure[position] < nightWatchman.exposure) return pawn;
      exposure[position] = 0;
      const hadLoot = thief?.hasLoot ?? false;
      if (hadLoot) dropped = [...dropped, { x: pawn.x, z: pawn.z }];
      const catches = (thief?.catches ?? 0) + 1;
      change(position, { hasLoot: false, catches, caughtAt: step });
      tell({ step, kind: "CAUGHT", position, hadLoot });
      watchman.glareAt(pawn, step);
      return {
        ...pawn,
        velocityX: -1.5,
        velocityZ: 0,
        staggerSteps: nightWatchman.fright,
      };
    });
  }

  return {
    pawns: latest,
    get details(): NightWatchmanDetails {
      const { events: watch } = watchman;
      return { lanes, cover, watch, thieves, dropped, news };
    },
    step(pawns, inputs, step) {
      const walked = walk(pawns, inputs, step);
      if (isOver) return walked;
      const isBusy = (position: number) =>
        isFleeing(thieves[position], walked[position] as Pawn, step);
      watchman.advance(step, {
        noises: listNoises(pawns, walked, isBusy),
        movers: walked.filter(
          (pawn, position) =>
            !isBusy(position) && isMoving(pawn) && isInSight(pawn, cover),
        ),
      });
      latest = look(walked, inputs, step);
      moveLoot(latest, step);
      isOver = step >= nightWatchman.duration;
      return latest;
    },
    get isOver() {
      return isOver;
    },
    rank: () => rankThieves(thieves, latest),
  };
}

/** They are not equal, so luck decides who gets which one. */
function drawLanes(figureCount: number, random: Random): number[] {
  let left = Array.from({ length: figureCount }, (_, lane) => lane);
  return Array.from({ length: figureCount }, () => {
    const drawn = drawFrom(random, left);
    left = left.filter((lane) => lane !== drawn);
    return drawn;
  });
}

/** Side by side at the exit. */
export function createNightPawns(lanes: readonly number[]): Pawn[] {
  const { halfDepth, startX } = nightWatchman;
  const space = (2 * halfDepth) / lanes.length;
  return lanes.map((lane) => ({
    ...createPawn(startX, (lane + 0.5) * space - halfDepth),
    facingX: 1,
    facingZ: 0,
  }));
}

function arrangeCover(random: Random): Obstacle[] {
  const side = random() < 0.5 ? -1 : 1;
  return drawFrom(random, arrangements).map(({ x, z }) => ({
    ...crate,
    x,
    z: side * z,
  }));
}

function isAtBox({ x, z }: Pawn): boolean {
  const { box, reach } = nightWatchman;
  const beyondX = Math.abs(x - box.x) - box.halfWidth - 0.5;
  const beyondZ = Math.abs(z - box.z) - box.halfDepth - 0.5;
  return Math.max(beyondX, beyondZ) < reach;
}

function findDistance(one: Place, other: Place): number {
  return Math.sqrt((one.x - other.x) ** 2 + (one.z - other.z) ** 2);
}

/** What is safe counts most, then who is closest to the next one. */
function rankThieves(
  thieves: readonly Thief[],
  pawns: readonly Pawn[],
): number[][] {
  const scores = thieves.map(({ bags, hasLoot }, position) => {
    const { exitX, box } = nightWatchman;
    const x = pawns[position]?.x ?? exitX;
    const way = Math.min(1, Math.max(0, (x - exitX) / (box.x - exitX)));
    // On the way back, everything is the other way around.
    const progress = hasLoot ? 1 - way / 2 : way / 2;
    return bags + Math.round(progress * 100) / 101;
  });
  return [...new Set(scores)]
    .toSorted((one, other) => other - one)
    .map((score) =>
      [...scores.keys()].filter((position) => scores[position] === score),
    );
}

/** Something he hears, and where it came from. */
interface Noise extends Place {
  strength: number;
}

function listNoises(
  before: readonly Pawn[],
  after: readonly Pawn[],
  isIgnored: (position: number) => boolean,
): Noise[] {
  const { running, shove, near, far, usualFigures } = nightWatchman.noise;
  const crowd = Math.max(1, after.length / usualFigures);
  return after.flatMap((pawn, position) => {
    if (isIgnored(position)) return [];
    const wasHit = pawn.staggerSteps > (before[position]?.staggerSteps ?? 0);
    const strength = (isLoud(pawn) ? running : 0) + (wasHit ? shove : 0);
    if (strength === 0) return [];
    const distance = findDistance(pawn, nightWatchman.chair);
    const closeness = Math.max(0, 1 - distance / (2 * nightWatchman.halfWidth));
    const loudness = far + (near - far) * closeness;
    return [{ x: pawn.x, z: pawn.z, strength: (strength * loudness) / crowd }];
  });
}

/** What reaches the watchman in one step. */
interface Impressions {
  readonly noises: readonly Noise[];
  /** Who moves where he could see it. */
  readonly movers: readonly Place[];
}

/** Sleeps, stirs and wakes up. Only the server knows what he does next. */
class Watchman {
  events: readonly WatchEvent[] = [{ step: 0, state: "ASLEEP", unrest: 0 }];
  readonly #random: Random;
  /** When he does something else, unless he is woken up before. */
  #changesAt: number;
  #isWakingUp = false;
  /** Adds up noise while he sleeps. */
  #unrest = 0;
  /** The last thing he heard. He looks there first. */
  #suspicion: Place | undefined;
  /** When he may look somewhere else. */
  #decidesAt = 0;
  /** Where the light turns to if nobody moves. */
  #goal = 0;

  constructor(random: Random) {
    this.#random = random;
    this.#changesAt = this.#draw(nightWatchman.sleep);
  }

  /** Has to be called for every step. */
  advance(step: number, { noises, movers }: Impressions): void {
    const { state } = this.#now;
    if (state === "WATCHING") this.#watch(movers, step);
    else if (state === "STIRRING") {
      if (step < this.#changesAt) return;
      if (this.#isWakingUp) this.#wakeUp(step);
      else this.#fallAsleep(step, nightWatchman.nap);
    } else this.#sleep(noises, step);
  }

  /** Whoever was caught gets all of the attention for a moment. */
  glareAt(place: Place, step: number): void {
    const now = this.#now;
    if (now.state !== "WATCHING") return;
    const angle = withinSight(findAngle(place));
    this.#tell({ ...now, step, angle, turning: 0 });
    this.#decidesAt = step + nightWatchman.glare;
    this.#changesAt = Math.max(this.#changesAt, this.#decidesAt);
  }

  get #now(): WatchEvent {
    return watchAt(this.events, Infinity);
  }

  #sleep(noises: readonly Noise[], step: number): void {
    const { fading, levels } = nightWatchman.noise;
    const heard = noises.reduce((sum, { strength }) => sum + strength, 0);
    const [loudest] = noises.toSorted(
      (one, other) => other.strength - one.strength,
    );
    if (loudest) this.#suspicion = { x: loudest.x, z: loudest.z };
    this.#unrest = Math.max(0, this.#unrest + heard - (heard ? 0 : fading));
    const isTooLoud = this.#unrest >= 1;
    if (isTooLoud || step >= this.#changesAt) {
      this.#isWakingUp =
        isTooLoud || this.#random() >= nightWatchman.falseAlarmShare;
      if (!isTooLoud) this.#suspicion = undefined;
      const { startled, stirring } = nightWatchman;
      this.#changesAt = step + this.#draw(isTooLoud ? startled : stirring);
      return this.#tell({ step, state: "STIRRING" });
    }
    const unrest = levels.filter((level) => this.#unrest >= level)
      .length as Unrest;
    const now = this.#now;
    if (now.state === "ASLEEP" && now.unrest !== unrest) {
      this.#tell({ step, state: "ASLEEP", unrest });
    }
  }

  #wakeUp(step: number): void {
    const { widestAngle, turnAround, watching } = nightWatchman;
    const litFrom = step + turnAround;
    const guess = (2 * this.#random() - 1) * widestAngle;
    const angle = this.#suspicion ? findAngle(this.#suspicion) : guess;
    this.#changesAt = litFrom + this.#draw(watching);
    this.#decidesAt = litFrom;
    this.#goal = withinSight(angle);
    this.#tell({
      step,
      state: "WATCHING",
      litFrom,
      angle: this.#goal,
      turning: 0,
    });
  }

  #watch(movers: readonly Place[], step: number): void {
    const now = this.#now;
    if (now.state !== "WATCHING") return;
    if (step >= this.#changesAt) {
      return this.#fallAsleep(step, nightWatchman.sleep);
    }
    if (step < this.#decidesAt) return;
    const { decision, chaseSpeed, searchSpeed } = nightWatchman;
    this.#decidesAt = step + decision;
    const angle = findBeam(this.events, step) ?? now.angle;
    const [closest] = movers
      .map((mover) => withinSight(findAngle(mover)) - angle)
      .toSorted((one, other) => Math.abs(one) - Math.abs(other));
    const isChasing = closest !== undefined;
    if (isChasing) this.#goal = angle + closest;
    else if (Math.abs(this.#goal - angle) < searchSpeed * decision) {
      this.#goal = this.#drawGoal(angle);
    }
    const missing = this.#goal - angle;
    // Slower than possible, if that is enough to be there by the next decision.
    const speed = Math.min(
      isChasing ? chaseSpeed : searchSpeed,
      Math.abs(missing) / decision,
    );
    const turning = Math.sign(missing) * speed;
    if (turning === now.turning) return;
    this.#tell({ ...now, step, angle, turning });
  }

  /** On the side that has more to see. */
  #drawGoal(angle: number): number {
    const { widestAngle } = nightWatchman;
    const side = angle > 0 || (angle === 0 && this.#random() < 0.5) ? -1 : 1;
    const room = widestAngle + Math.abs(angle);
    return angle + side * room * (0.5 + 0.5 * this.#random());
  }

  #fallAsleep(
    step: number,
    length: { readonly least: number; readonly most: number },
  ): void {
    this.#unrest = 0;
    this.#suspicion = undefined;
    this.#changesAt = step + this.#draw(length);
    this.#tell({ step, state: "ASLEEP", unrest: 0 });
  }

  #tell(event: WatchEvent): void {
    this.events = [...this.events, event].slice(-rememberedEvents);
  }

  #draw({ least, most }: { least: number; most: number }): number {
    return drawInteger(this.#random, Math.round(least), Math.round(most));
  }
}

/** Without any obstacle, in seconds. For bots that plan ahead. */
export const sneakSpeed = walkSpeed * nightWatchman.sneakShare;
