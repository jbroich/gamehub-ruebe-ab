// Stapelwahn: everybody rides crates that swing on a hook and drops them on top
// of their own tower. The wind from the port shakes all of them, and once the
// building is over, it blows for real. Whoever has the most
// crates standing after that wins.

import {
  idle,
  round,
  stepsPerSecond,
  type Input,
  type Pawn,
} from "../movement.ts";
import { createRandom, drawFrom, drawInteger, type Random } from "../random.ts";
import { moveFrom, type Seat } from "./balance.ts";
import {
  addCrate,
  breakOff,
  crateSizes,
  emptyTower,
  findBreak,
  settle,
  shapeOf,
  sumHeights,
  type CrateKind,
  type Tower,
} from "./crate-tower.ts";
import type { MinigameRules, MinigameStart } from "./rules.ts";
import { cosineOf, sineOfTurns } from "./trigonometry.ts";

/** Every number of the rules. Lengths are in meters, times mostly in steps. */
export const crateCraze = {
  /** Until then, crates arrive. Whatever is in the air still counts. */
  buildSteps: 28 * stepsPerSecond,
  /** Then the storm has its say. */
  stormSteps: 5 * stepsPerSecond,
  /** From one tower to the next one. */
  siteDistance: 2.6,
  /** Every second tower stands further back, so that no two crates collide. */
  siteDepth: 0.75,

  /** Between the top of a tower and the crate above it. */
  gap: 0.7,
  /** How far it swings to both sides, at the ground and per meter above it. */
  reach: 0.85,
  reachPerMeter: 0.06,
  largestReach: 1.2,
  /** It calms down, but never completely. */
  calmReach: 0.36,
  /** After so many steps, half of what can calm down has done so. */
  calmingSteps: 55,
  swingSteps: 54,
  /** By how much the strongest gust before the storm moves the crates. */
  drift: 0.25,
  /** In meters per second. */
  hookSpeed: 7,

  /** From a landing until the next crate can be dropped. */
  waitSteps: 24,
  /** The same for whoever has to find their feet first. */
  recoverySteps: 42,
  /** The end of both, in which the figure jumps onto the next crate. */
  hopSteps: 11,

  /** So many of each kind come before the mix starts over. */
  mix: { FLAT: 2, USUAL: 2, TALL: 2 },
  /** Nobody begins with a tall one. */
  firstCrates: 2,

  /** Strong enough to notice, and once more before the storm. */
  gusts: [
    { from: 7, to: 9, strength: 0.55 },
    { from: 14, to: 16, strength: 0.75 },
    { from: 21, to: 23, strength: 0.95 },
  ],
  gustSteps: 2.4 * stepsPerSecond,
  /** The storm, in seconds after the building is over. */
  surges: [
    { at: 0.5, seconds: 1.8, strength: 1 },
    { at: 1.8, seconds: 2.4, strength: 1.4 },
  ],
  /** So much earlier, everybody learns that a gust is coming. */
  noticeSteps: 1.6 * stepsPerSecond,
} as const;

const gravity = 30;
/** The step in which everybody gets measured. */
export const lastStep = crateCraze.buildSteps + crateCraze.stormSteps;
/** For so long, a page waits for the news of its own drop. */
export const dropLock = 26;
/** In meters per second. Whoever falls with a tower ends up on what is left. */
const strollSpeed = 5;

export interface Gust {
  readonly startsAt: number;
  readonly steps: number;
  readonly strength: number;
}

/**
 * What pages have to know. Everything about the towers follows from when the
 * crates were dropped, with the same code on both sides.
 */
export interface CrateCrazeDetails {
  readonly figureCount: number;
  /** In which steps everybody let go, in the order of the pawns. */
  readonly drops: readonly (readonly number[])[];
  /** The crates that everybody gets one after another, as far as needed. */
  readonly kinds: readonly CrateKind[];
  /** The ones that were announced. */
  readonly gusts: readonly Gust[];
}

/** What fell off a tower, as it was at that moment. */
export interface Collapse {
  readonly step: number;
  /** Where the tower broke, by the number of the lowest crate that is gone. */
  readonly joint: number;
  /** To the right if it is 1, to the left if it is -1. */
  readonly side: number;
  readonly pieces: readonly { readonly kind: CrateKind; readonly seat: Seat }[];
}

/** One tower and whoever builds it. Lengths are relative to its foot. */
export interface Site {
  readonly tower: Tower;
  readonly phase:
    /** Stands on the tower until the next crate comes, */
    | "WAITING"
    /** swings on it above the tower, */
    | "HANGING"
    /** falls with it, */
    | "FALLING"
    /** or has nothing to do anymore but to hope. */
    | "DONE";
  /** The step in which the phase began. */
  readonly since: number;
  /** When the crate begins to swing. */
  readonly swingsFrom: number;
  /** Which crate is next, on the hook or in the air. */
  readonly number: number;
  /** How high the bottom of a crate on the hook is. */
  readonly hookY: number;
  /** How far the crate swings at first. */
  readonly reach: number;
  /** The feet of the figure, and how fast it falls. */
  readonly x: number;
  readonly y: number;
  readonly speed: number;
  /** The latest one. */
  readonly collapse?: Collapse;
}

function createSite(): Site {
  const hookY = crateCraze.gap;
  return {
    tower: emptyTower,
    phase: "WAITING",
    since: 0,
    swingsFrom: crateCraze.waitSteps,
    number: 0,
    hookY,
    reach: findReach(hookY),
    x: 0,
    y: 0,
    speed: 0,
  };
}

function findReach(hookY: number): number {
  const { reach, reachPerMeter, largestReach, gap } = crateCraze;
  const climbed = (hookY - gap) * reachPerMeter;
  return round(Math.min(largestReach, reach + climbed));
}

/** How hard the wind blows to the right, from 0 to about 1.5. */
export function windAt(gusts: readonly Gust[], step: number): number {
  let wind = 0;
  for (const { startsAt, steps, strength } of gusts) {
    const share = (step - startsAt) / steps;
    if (share <= 0 || share >= 1) continue;
    const swell = 4 * share * (1 - share);
    wind += strength * swell * swell;
  }
  return round(wind);
}

/** Where the middle of a crate on the hook is. Also before it begins to swing. */
export function findHookX(site: Site, step: number, wind: number): number {
  const { calmReach, calmingSteps, swingSteps, drift } = crateCraze;
  const steps = Math.max(0, step - site.swingsFrom);
  const calmed = calmingSteps / (calmingSteps + steps);
  const reach = calmReach + (site.reach - calmReach) * calmed;
  const side = site.number % 2 === 0 ? 1 : -1;
  const swing = sineOfTurns(steps / swingSteps + 0.25);
  return round(side * reach * swing + drift * wind);
}

/**
 * The towers of everybody at any step. Server and pages simulate them with the
 * same numbers, so the times of all drops are enough to know everything else.
 */
export class Yard {
  readonly figureCount: number;
  kinds: readonly CrateKind[] = [];
  gusts: readonly Gust[] = [];
  readonly #timelines: Timeline[];

  constructor(figureCount: number) {
    this.figureCount = figureCount;
    this.#timelines = Array.from(
      { length: figureCount },
      () => new Timeline(this),
    );
  }

  /** Copies, or nobody would notice that something was added. */
  get drops(): readonly (readonly number[])[] {
    return this.#timelines.map(({ drops }) => [...drops]);
  }

  siteAt(position: number, step: number): Site {
    return this.#timelineOf(position).at(step);
  }

  /** What a page learns from the server. */
  learn({ kinds, gusts, drops }: CrateCrazeDetails): void {
    this.kinds = kinds;
    this.gusts = gusts;
    drops.forEach((steps, position) => {
      const timeline = this.#timelineOf(position);
      for (const step of steps.slice(timeline.drops.length)) {
        timeline.drop(step);
      }
    });
  }

  drop(position: number, step: number): void {
    this.#timelineOf(position).drop(step);
  }

  #timelineOf(position: number): Timeline {
    const timeline = this.#timelines[position];
    if (!timeline) throw new Error(`Nobody builds at ${position}`);
    return timeline;
  }
}

/** Nobody looks further back than this, so it does not have to be remembered. */
const rememberedSteps = 120;

/** One tower from the first step on. */
class Timeline {
  readonly drops: number[] = [];
  readonly #yard: Yard;
  /** The site after every step since `#firstStep`. */
  #sites: Site[] = [createSite()];
  #firstStep = 0;

  constructor(yard: Yard) {
    this.#yard = yard;
  }

  at(step: number): Site {
    const wanted = Math.max(this.#firstStep, step);
    while (this.#firstStep + this.#sites.length <= wanted) this.#advance();
    const site = this.#sites[wanted - this.#firstStep];
    if (!site) throw new Error(`There is no step ${step}`);
    return site;
  }

  /** The news of it may arrive when that step is already over. */
  drop(step: number): void {
    this.drops.push(step);
    if (step > this.#firstStep) {
      this.#sites.length = Math.min(this.#sites.length, step - this.#firstStep);
      return;
    }
    // That long ago that the page has to think it through once more.
    this.#sites = [createSite()];
    this.#firstStep = 0;
  }

  #advance(): void {
    const step = this.#firstStep + this.#sites.length;
    const before = this.#sites.at(-1);
    if (!before) throw new Error("The timeline is empty");
    const { gusts, kinds } = this.#yard;
    const isDropped = this.drops.includes(step);
    this.#sites.push(advanceSite(before, step, { gusts, kinds, isDropped }));
    if (this.#sites.length > 2 * rememberedSteps) {
      this.#sites = this.#sites.slice(rememberedSteps);
      this.#firstStep += rememberedSteps;
    }
  }
}

interface Circumstances {
  readonly gusts: readonly Gust[];
  readonly kinds: readonly CrateKind[];
  readonly isDropped: boolean;
}

/** Lets one step pass at one tower. */
function advanceSite(
  before: Site,
  step: number,
  { gusts, kinds, isDropped }: Circumstances,
): Site {
  const wind = windAt(gusts, step);
  const kind = kinds[before.number] ?? "FLAT";
  let site: Site = {
    ...before,
    tower: settle(before.tower, wind),
    hookY: approach(
      before.hookY,
      sumHeights(before.tower.crates) + crateCraze.gap,
      crateCraze.hookSpeed / stepsPerSecond,
    ),
  };

  if (site.phase === "WAITING" && step >= site.swingsFrom) {
    const reach = findReach(site.hookY);
    site = { ...site, phase: "HANGING", since: step, reach };
  }
  if (site.phase === "HANGING") {
    if (isDropped) {
      const x = findHookX(site, step, wind);
      const y = round(site.hookY + crateSizes[kind].height);
      site = { ...site, phase: "FALLING", since: step, x, y, speed: 0 };
    } else if (step > crateCraze.buildSteps) {
      site = { ...site, phase: "DONE", since: step };
    }
  }
  if (site.phase === "FALLING") {
    site = fall(site);
    if (hasLanded(site, kind)) site = land(site, kind, step);
  }
  const broken = findBreak(site.tower);
  if (broken) site = collapse(site, broken, step);
  if (site.phase === "WAITING" && step > crateCraze.buildSteps) {
    site = { ...site, phase: "DONE", since: step };
  }
  return site.phase === "FALLING" ? site : moveFigure(site, step, wind);
}

/** Free fall, for a crate just like for a figure. */
export function fall<Body extends { y: number; speed: number }>(
  body: Body,
): Body {
  const speed = round(body.speed - gravity / stepsPerSecond);
  return { ...body, speed, y: round(body.y + speed / stepsPerSecond) };
}

function hasLanded(site: Site, kind: CrateKind): boolean {
  const { top } = shapeOf(site.tower);
  return site.y - crateSizes[kind].height <= findSurfaceY(top, site.x);
}

/** How high the plane of a surface is at `x`. */
function findSurfaceY(top: Seat, x: number): number {
  const along = moveFrom(top, 1, 0);
  return top.y + ((x - top.x) * (along.y - top.y)) / (along.x - top.x);
}

/** The crate becomes a part of the tower, unless it misses it. */
function land(site: Site, kind: CrateKind, step: number): Site {
  const { top, topHalfWidth } = shapeOf(site.tower);
  const offset = site.x - top.x;
  const number = site.number + 1;
  const next = { ...site, phase: "WAITING", since: step, number } as const;
  if (Math.abs(offset) < topHalfWidth + crateSizes[kind].halfWidth) {
    return {
      ...next,
      tower: addCrate(site.tower, kind, offset),
      swingsFrom: step + crateCraze.waitSteps,
    };
  }
  const bottom = site.y - crateSizes[kind].height;
  return {
    ...next,
    swingsFrom: step + crateCraze.recoverySteps,
    collapse: {
      step,
      joint: site.tower.crates.length,
      side: Math.sign(offset),
      pieces: [{ kind, seat: { x: site.x, y: bottom, angle: 0 } }],
    },
  };
}

function collapse(
  site: Site,
  { joint, side }: { joint: number; side: number },
  step: number,
): Site {
  const { crates } = site.tower;
  const { seats } = shapeOf(site.tower);
  const isOnTower = site.phase === "WAITING";
  return {
    ...site,
    tower: breakOff(site.tower, joint, side),
    ...(isOnTower && { swingsFrom: step + crateCraze.recoverySteps }),
    collapse: {
      step,
      joint,
      side,
      pieces: crates.slice(joint).map(({ kind }, index) => ({
        kind,
        seat: seats[joint + index] as Seat,
      })),
    },
  };
}

/** Whoever has no crate below their feet stands on the tower or falls onto it. */
function moveFigure(site: Site, step: number, wind: number): Site {
  const { top } = shapeOf(site.tower);
  const place = (x: number, y: number) =>
    ({ ...site, x: round(x), y: round(y), speed: 0 }) as const;
  if (site.phase === "HANGING") {
    // On top of the crate, however high that one is. See `placePawn`.
    return place(findHookX(site, step, wind), site.hookY);
  }
  const falling = fall(site);
  if (falling.y <= top.y) return place(top.x, top.y);
  const stroll = strollSpeed / stepsPerSecond;
  return { ...falling, x: round(approach(site.x, top.x, stroll)) };
}

/** Goes towards a goal by a distance, but never beyond. */
function approach(value: number, goal: number, distance: number): number {
  const missing = goal - value;
  if (Math.abs(missing) <= distance) return goal;
  return round(value + Math.sign(missing) * distance);
}

/** Where the foot of a tower is. */
export function findFoot(
  position: number,
  figureCount: number,
): { x: number; z: number } {
  const { siteDistance, siteDepth } = crateCraze;
  return {
    x: round((position - (figureCount - 1) / 2) * siteDistance),
    z: position % 2 === 0 ? siteDepth : -siteDepth,
  };
}

/** How high somebody jumps to reach the next crate. */
const hopHeight = 0.5;

/** Where a figure is, following from its tower alone. */
function placePawn(
  pawn: Pawn,
  site: Site,
  { step, wind, kind }: { step: number; wind: number; kind: CrateKind },
): { x: number; y: number; velocityY: number } {
  if (site.phase === "HANGING") {
    return { x: site.x, y: site.y + crateSizes[kind].height, velocityY: 0 };
  }
  const share = 1 - (site.swingsFrom - step) / crateCraze.hopSteps;
  if (site.phase !== "WAITING" || share <= 0) {
    return { x: site.x, y: site.y, velocityY: site.speed };
  }
  const goalX = findHookX(site, step, wind);
  const goalY = site.hookY + crateSizes[kind].height;
  const y =
    site.y + (goalY - site.y) * share + 4 * hopHeight * share * (1 - share);
  return {
    x: site.x + (goalX - site.x) * share,
    y,
    velocityY: (y - pawn.y) * stepsPerSecond,
  };
}

/** Whether the figure hangs on the hook with a crate that it can drop. */
export function canDrop({ phase }: Site, step: number): boolean {
  return phase === "HANGING" && step <= crateCraze.buildSteps;
}

/**
 * Moves one figure by one step. A page knows its own drop before the server has
 * told anything, so until then, the pawn falls on its own.
 */
export function movePawn(
  yard: Yard,
  position: number,
  pawn: Pawn,
  input: Input,
  step: number,
): Pawn {
  const site = yard.siteAt(position, step);
  const wind = windAt(yard.gusts, step);
  const kind = yard.kinds[site.number] ?? "FLAT";
  const foot = findFoot(position, yard.figureCount);
  const isHeld = pawn.shoveCoolDownSteps > 0;
  const isLettingGo = input.jump && !isHeld && canDrop(site, step);
  const isWaitingForNews = site.phase === "HANGING" && pawn.staggerSteps > 0;
  const place = placePawn(pawn, site, { step, wind, kind });
  if (isLettingGo || isWaitingForNews) {
    const from = isLettingGo ? place : { x: pawn.x - foot.x, y: pawn.y };
    const falling = fall({
      y: from.y,
      speed: isLettingGo ? 0 : pawn.velocityY,
    });
    const { top } = shapeOf(site.tower);
    const floor = findSurfaceY(top, from.x) + crateSizes[kind].height;
    place.x = from.x;
    place.y = Math.max(floor, falling.y);
    place.velocityY = falling.y <= floor ? 0 : falling.speed;
  }
  const x = round(foot.x + place.x);
  const isSwinging = canDrop(site, step) && !isLettingGo && !isWaitingForNews;
  return {
    ...pawn,
    x,
    y: round(place.y),
    z: foot.z,
    // Only for the looks: whoever swings leans into it.
    velocityX: isSwinging ? round((x - pawn.x) * stepsPerSecond) : 0,
    velocityY: round(place.velocityY),
    // The same if a page already knows about the drop when it gets there.
    staggerSteps:
      isLettingGo || (site.phase === "FALLING" && site.since === step)
        ? dropLock
        : Math.max(0, pawn.staggerSteps - 1),
    // Every drop needs a new press of the key.
    shoveCoolDownSteps: input.jump ? 1 : 0,
  };
}

/**
 * How high a tower is once it has stopped swaying, in centimeters. Crates that
 * lean lose some of them, and the gaps below them do not count.
 */
export function measureTower({ crates }: Tower): number {
  const { seats } = shapeOf({ ...emptyTower, crates });
  const height = crates.reduce((sum, { kind }, index) => {
    const angle = seats[index]?.angle ?? 0;
    return sum + crateSizes[kind].height * cosineOf(angle);
  }, 0);
  return Math.round(height * 100);
}

/** No tower gets that high, in centimeters. */
const beyondReach = 100_000;

/** Every crate counts. Only with equally many, the higher tower is better. */
export function rateTower(tower: Tower): number {
  return tower.crates.length * beyondReach + measureTower(tower);
}

export function createWaitingPawns(figureCount: number): Pawn[] {
  return Array.from({ length: figureCount }, (_, position) => ({
    ...findFoot(position, figureCount),
    y: 0,
    velocityX: 0,
    velocityY: 0,
    velocityZ: 0,
    facingX: 0,
    facingZ: 1,
    staggerSteps: 0,
    shoveCoolDownSteps: 0,
  }));
}

export function createCrateCrazeRules({
  figureCount,
  random,
}: MinigameStart): MinigameRules & { yard: Yard } {
  const yard = new Yard(figureCount);
  const drawKind = createKinds(createRandom(drawInteger(random, 0, 2 ** 31)));
  const weather = drawWeather(random);
  const positions = Array.from({ length: figureCount }, (_, index) => index);
  let now = 0;
  yard.kinds = [drawKind(), drawKind()];

  return {
    yard,
    pawns: createWaitingPawns(figureCount),
    get details(): CrateCrazeDetails {
      const { drops, kinds, gusts } = yard;
      return { figureCount, drops, kinds, gusts };
    },
    step: (pawns, inputs, step) => {
      now = step;
      const { noticeSteps } = crateCraze;
      const known = weather.filter(
        ({ startsAt }) => startsAt - noticeSteps <= step,
      );
      if (known.length > yard.gusts.length) yard.gusts = known;
      return pawns.map((pawn, position) => {
        const input = inputs[position] ?? idle;
        const moved = movePawn(yard, position, pawn, input, step);
        // Only whoever just let go is locked for that long.
        if (moved.staggerSteps < dropLock) return moved;
        yard.drop(position, step);
        const { number } = yard.siteAt(position, step);
        while (yard.kinds.length < number + 3) {
          yard.kinds = [...yard.kinds, drawKind()];
        }
        return moved;
      });
    },
    get isOver() {
      return now >= lastStep;
    },
    rank() {
      const worths = positions.map((position) =>
        rateTower(yard.siteAt(position, now).tower),
      );
      const best = [...new Set(worths)].toSorted((one, other) => other - one);
      return best.map((worth) =>
        positions.filter((position) => worths[position] === worth),
      );
    },
  };
}

/** Everybody gets the same crates in the same order. */
function createKinds(random: Random): () => CrateKind {
  const { mix, firstCrates } = crateCraze;
  const fullBag = (["FLAT", "USUAL", "TALL"] as const).flatMap((kind) =>
    Array.from({ length: mix[kind] }, () => kind),
  );
  let bag: readonly CrateKind[] = [];
  let count = 0;
  let latest: CrateKind | undefined;
  return () => {
    // Two tall ones in a row would be bad luck and not courage.
    const isTallAllowed = count >= firstCrates && latest !== "TALL";
    const findAllowed = () =>
      bag.filter((kind) => kind !== "TALL" || isTallAllowed);
    if (findAllowed().length === 0) bag = [...bag, ...fullBag];
    const kind = drawFrom(random, findAllowed());
    const taken = bag.indexOf(kind);
    bag = bag.filter((_, index) => index !== taken);
    count++;
    latest = kind;
    return kind;
  };
}

function drawWeather(random: Random): Gust[] {
  const { gusts, gustSteps, surges, buildSteps } = crateCraze;
  return [
    ...gusts.map(({ from, to, strength }) => ({
      startsAt: drawInteger(random, from * stepsPerSecond, to * stepsPerSecond),
      steps: gustSteps,
      strength,
    })),
    ...surges.map(({ at, seconds, strength }) => ({
      startsAt: Math.round(buildSteps + at * stepsPerSecond),
      steps: Math.round(seconds * stepsPerSecond),
      strength,
    })),
  ];
}
