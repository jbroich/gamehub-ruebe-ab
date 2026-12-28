// Kartoffelkanone: the smaller team stands on a wall and shoots potatoes, the
// larger one runs from cover to cover to knock stones out of that wall. Whoever
// is hit flies all the way back, covered in mash. Otherwise, running straight on
// would be better than any cover.
//
// Who is hit is decided with the potatoes and the pawns of the same step. A page
// shows its own pawn ahead of the server, so it needs to know a potato before it
// is in the air: every shot is known as soon as the fuse burns, and until then
// nobody can be hit by it.

import {
  bodyRadius,
  createPawn,
  idle,
  movePawns,
  round,
  stepsPerSecond,
  type Arena,
  type Input,
  type MovePawns,
  type Obstacle,
  type Pawn,
} from "../movement.ts";
import { createRandom, drawFrom, drawInteger } from "../random.ts";
import { EventLog, type GameEvent } from "./event-log.ts";
import {
  moveThing,
  throwAt,
  type LooseThing,
  type Material,
} from "./loose-things.ts";
import type { MinigameRules, MinigameStart } from "./rules.ts";
import { countSmallerTeam } from "./teams.ts";
import { Timeline } from "./timeline.ts";

const potato: Material = {
  radius: 0.32,
  gravity: 11,
  friction: 2,
  bounce: 0.35,
  skid: 0.92,
};

/** Every number of the rules. Lengths are in meters, times in steps. */
export const potatoCannon = {
  /** The yard reaches from here to the wall, */
  left: -7.1,
  wallX: 5.7,
  /** and so far to both sides. */
  halfDepth: 3.2,
  startX: -6.4,
  wallHeight: 1.5,
  /** Behind the edge of the wall, a cannon turns around this point. */
  pivotX: 6.6,
  /** Where they stand, depending on how many there are. */
  cannons: [[0], [-1.6, 1.6]],
  /** From the point around which it turns to its mouth, and to who aims it. */
  barrelLength: 1.15,
  gunnerDistance: 0.95,
  muzzleHeight: 2.05,
  potato,
  potatoSpeed: 17,
  /** Down to where the bodies are, or whoever is close would be safe. */
  potatoRise: -3,
  /** After that, a potato is only a potato. */
  potatoLife: 2.2 * stepsPerSecond,
  /** In radians per second, and how fast it gets there. */
  fastestAim: 1.5,
  aimAcceleration: 4.5,
  /** Sine of the largest angle to the side. */
  widestAim: 0.86,
  /** So far, a shot kicks the barrel aside, in radians. */
  kick: { least: 0.12, most: 0.3 },
  /** Everybody can see that it burns. */
  fuse: 9,
  /** From one shot to the next one, with one cannon and with two. */
  reload: [24, 34],
  /** Crates on top of each other. Every hit costs the uppermost. */
  cover: { halfWidth: 0.42, halfDepth: 0.62 },
  coverHeights: [0, 0.75, 1.5],
  /** From left to right. They are what everybody hides behind. */
  columns: [-3.9, -0.4, 3],
  lanes: [-2.35, -0.78, 0.78, 2.35],
  /** In so many lanes of a column, there is cover. */
  coversPerColumn: 2,
  /** So long, somebody flies back to the start, and so long, they are dazed. */
  flight: 30,
  daze: 24,
  /**
   * From one jump to the next one. With less, whoever hops all the way to the
   * wall would never have to look at a potato.
   */
  jumpRest: 60,
  /** So many stones have to go before the wall falls. */
  stones: 9,
  gameSteps: 32 * stepsPerSecond,
} as const;

/** How high somebody is for a potato. */
const bodyHeight = 1.3;
/** Pages show for so long where something was hit. */
const rememberedImpacts = 1.5 * stepsPerSecond;

/** Somebody has lit the fuse. The potato leaves the barrel a bit later. */
export interface Shot extends GameEvent {
  readonly position: number;
  readonly directionX: number;
  readonly directionZ: number;
}

/** Somebody was hit. The shot is known by who fired it, and when. */
export interface Hit extends GameEvent {
  readonly position: number;
  readonly potato: string;
}

/** Somebody has knocked a stone out of the wall. */
export interface Knock extends GameEvent {
  readonly position: number;
  readonly z: number;
}

export interface PotatoCannonDetails {
  readonly seed: number;
  readonly figureCount: number;
  readonly shots: readonly Shot[];
  readonly hits: readonly Hit[];
  readonly knocks: readonly Knock[];
}

export interface Potato extends LooseThing {
  /** Stays the same as long as it exists. */
  readonly id: string;
  /** Since it left the barrel. */
  readonly age: number;
}

export interface Impact extends GameEvent {
  /** Which potato it was. */
  readonly id: string;
  readonly x: number;
  readonly y: number;
  readonly z: number;
  /** By the position in the list of covers. Missing if it was a figure. */
  readonly cover?: number;
}

export interface Cover {
  readonly column: number;
  readonly x: number;
  readonly z: number;
}

/** What flies around, and what is left of the cover. */
export interface YardState {
  readonly potatoes: readonly Potato[];
  /** How many crates lie on top of each other, in the order of the covers. */
  readonly crates: readonly number[];
  readonly impacts: readonly Impact[];
}

/** The yard, the wall and everything between them. */
export class Yard {
  readonly gunnerCount: number;
  readonly figureCount: number;
  readonly covers: readonly Cover[];
  readonly #seed: number;
  readonly #shots: EventLog<Shot>;
  readonly #hits: EventLog<Hit>;
  readonly #knocks: EventLog<Knock>;
  readonly #states: Timeline<YardState>;
  #own: number | undefined;

  constructor({ seed, figureCount, ...news }: PotatoCannonDetails) {
    this.figureCount = figureCount;
    this.gunnerCount = countSmallerTeam(figureCount);
    this.#seed = seed;
    this.covers = placeCovers(seed);
    const crates = this.covers.map(() => 2);
    this.#states = new Timeline<YardState>(
      { potatoes: [], crates, impacts: [] },
      (state, step) => this.#advance(state, step),
    );
    const isSame = (guess: Shot | Knock, known: Shot | Knock) =>
      guess.position === known.position && guess.step === known.step;
    const onChange = (step: number) => this.#states.changeFrom(step);
    this.#shots = new EventLog<Shot>({ isSame, onChange });
    this.#knocks = new EventLog<Knock>({ isSame, onChange });
    this.#hits = new EventLog<Hit>({
      isSame: (guess, known) =>
        guess.position === known.position && guess.potato === known.potato,
      onChange,
    });
    this.learn(news);
  }

  /** What the server says. Only adds something to what it said before. */
  learn({
    shots,
    hits,
    knocks,
  }: Pick<PotatoCannonDetails, "shots" | "hits" | "knocks">): void {
    this.#shots.learn(shots);
    this.#hits.learn(hits);
    this.#knocks.learn(knocks);
  }

  /** A page can only be sure about its own figure, or about nobody with -1. */
  guessOnlyFor(own: number): void {
    this.#own = own;
  }

  /** Only for the server, for which nothing is a guess. */
  confirm(): void {
    for (const log of [this.#shots, this.#hits, this.#knocks]) log.confirm();
  }

  get news(): Pick<PotatoCannonDetails, "shots" | "hits" | "knocks"> {
    return {
      shots: this.#shots.known,
      hits: this.#hits.known,
      knocks: this.#knocks.known,
    };
  }

  isGunner(position: number): boolean {
    return position < this.gunnerCount;
  }

  /** Some numbers in the rules depend on how many cannons there are. */
  #pick<Item>([one, two]: readonly [Item, Item]): Item {
    return this.gunnerCount === 1 ? one : two;
  }

  get reload(): number {
    return this.#pick(potatoCannon.reload);
  }

  /** The stones that were knocked out until this step, the first one first. */
  knocksUntil(step: number): readonly Knock[] {
    return this.#knocks.all.filter((knock) => knock.step <= step);
  }

  shotsUntil(step: number): readonly Shot[] {
    return this.#shots.all.filter((shot) => shot.step <= step);
  }

  /** When somebody was hit for the last time. */
  findLatestHit(position: number, step: number): Hit | undefined {
    return this.#hits.all.findLast(
      (hit) => hit.position === position && hit.step <= step,
    );
  }

  /** When the wall falls, if it does. */
  get collapsesAt(): number | undefined {
    return this.#knocks.all[potatoCannon.stones - 1]?.step;
  }

  stateAt(step: number): YardState {
    return this.#states.at(step);
  }

  /** What is in the way of whoever runs. */
  obstaclesAt(step: number): Obstacle[] {
    const { crates } = this.stateAt(step);
    return this.covers.flatMap(({ x, z }, index) => {
      const height = heightOf(crates[index]);
      return height > 0 ? [{ ...potatoCannon.cover, x, z, height }] : [];
    });
  }

  /** Where the barrel of a shot was, and how a potato leaves it. */
  launch({ step, position, directionX, directionZ }: Shot): Potato {
    const { barrelLength, muzzleHeight, potatoSpeed, potatoRise } =
      potatoCannon;
    const pivot = this.pivotOf(position);
    return {
      id: `${position}-${step}`,
      age: 0,
      x: round(pivot.x + directionX * barrelLength),
      y: round(muzzleHeight - potatoCannon.potato.radius),
      z: round(pivot.z + directionZ * barrelLength),
      velocityX: round(directionX * potatoSpeed),
      velocityY: potatoRise,
      velocityZ: round(directionZ * potatoSpeed),
    };
  }

  pivotOf(position: number): { x: number; z: number } {
    const places = this.#pick<readonly number[]>(potatoCannon.cannons);
    return { x: potatoCannon.pivotX, z: places[position] ?? 0 };
  }

  createPawns(): Pawn[] {
    const { startX, halfDepth } = potatoCannon;
    const runnerCount = this.figureCount - this.gunnerCount;
    return Array.from({ length: this.figureCount }, (_, position) => {
      if (this.isGunner(position)) {
        const pawn = { ...createPawn(0, 0), facingX: -1, facingZ: 0 };
        return this.#standBehind(pawn, position, potatoCannon.wallHeight);
      }
      const place = position - this.gunnerCount + 0.5;
      const z = (place / runnerCount - 0.5) * 2 * (halfDepth - 0.4);
      return { ...createPawn(startX, z), facingX: 1, facingZ: 0 };
    });
  }

  /** Lets the ones aim and shoot, and the others run. */
  readonly move: MovePawns = (pawns, inputs, step) => {
    for (const log of [this.#shots, this.#hits, this.#knocks]) log.forget(step);
    const isOver = this.collapsesAt !== undefined;
    const arena: Arena = {
      center: {
        x: (potatoCannon.left + potatoCannon.wallX) / 2,
        z: 0,
      },
      halfWidth: (potatoCannon.wallX - potatoCannon.left) / 2,
      halfDepth: potatoCannon.halfDepth,
      edge: "WALL",
      obstacles: this.obstaclesAt(step),
    };
    const isRunning = (pawn: Pawn, position: number) =>
      !this.isGunner(position) && pawn.staggerSteps === 0;
    // Whoever flies or stands on the wall is in nobody's way.
    const present = pawns.map((pawn, position) =>
      isRunning(pawn, position) ? pawn : { ...pawn, y: -1 },
    );
    const walked = movePawns(
      present,
      inputs.map((input, position) => ({
        ...input,
        jump: input.jump && pawns[position]?.jumpRestSteps === undefined,
        // There is somebody else to shove.
        shove: false,
      })),
      arena,
    ).map((pawn, position) => restFromJump(pawn, pawns[position]));
    return pawns.map((pawn, position) => {
      if (this.isGunner(position)) {
        return this.#aim(pawn, inputs[position] ?? idle, position, step);
      }
      const moved = walked[position];
      if (!moved || !isRunning(pawn, position)) return flyBack(pawn);
      return isOver ? moved : this.#judge(moved, position, step);
    });
  };

  /** Only what is certain. Everything about others is up to the server. */
  #mayDecideFor(position: number): boolean {
    return position === (this.#own ?? position);
  }

  #aim(pawn: Pawn, input: Input, position: number, step: number): Pawn {
    const { collapsesAt } = this;
    if (collapsesAt !== undefined) {
      const seconds = Math.max(0, step - collapsesAt) / stepsPerSecond;
      const y = potatoCannon.wallHeight - 7 * seconds * seconds;
      return { ...pawn, y: round(Math.max(0, y)), velocityZ: 0 };
    }
    const { reload } = this;
    const coolDown = Math.max(0, pawn.shoveCoolDownSteps - 1);
    // While the fuse burns, nobody touches the barrel.
    const { fuse } = potatoCannon;
    const isBurning = pawn.shoveCoolDownSteps > reload - fuse;
    const isKicking = pawn.shoveCoolDownSteps === reload - fuse;
    const turned = isBurning
      ? { ...pawn, velocityZ: 0 }
      : isKicking
        ? this.#kick(pawn, position, step)
        : turnBarrel(pawn, input.z);
    const isFiring = coolDown === 0 && (input.jump || input.shove);
    if (isFiring && this.#mayDecideFor(position)) {
      this.#shots.guess({
        step,
        position,
        directionX: turned.facingX,
        directionZ: turned.facingZ,
      });
    }
    const placed = this.#standBehind(turned, position, pawn.y);
    return { ...placed, shoveCoolDownSteps: isFiring ? reload : coolDown };
  }

  /**
   * Every shot kicks the barrel to one side, or whoever never aims would only have
   * to hold the key.
   */
  #kick(pawn: Pawn, position: number, step: number): Pawn {
    const random = createRandom(this.#seed + 31 * step + position);
    // The first numbers of similar seeds are similar, too.
    random();
    const { least, most } = potatoCannon.kick;
    const angle = least + (most - least) * random();
    const side = random() < 0.5 ? angle : -angle;
    return swivel(pawn, side) ?? swivel(pawn, -side) ?? pawn;
  }

  #standBehind(pawn: Pawn, position: number, y: number): Pawn {
    const { x, z } = this.pivotOf(position);
    const { gunnerDistance } = potatoCannon;
    return {
      ...pawn,
      x: round(x - pawn.facingX * gunnerDistance),
      y,
      z: round(z - pawn.facingZ * gunnerDistance),
    };
  }

  /** Whether somebody has reached the wall, or a potato has reached them. */
  #judge(pawn: Pawn, position: number, step: number): Pawn {
    const { wallX } = potatoCannon;
    if (pawn.x >= wallX - bodyRadius) {
      if (this.#mayDecideFor(position)) {
        this.#knocks.guess({ step, position, z: pawn.z });
      }
      // Whoever brings the wall down wants to see it.
      if (this.#knocks.all.length >= potatoCannon.stones) return pawn;
      return throwBack(pawn);
    }
    const hit = this.stateAt(step).potatoes.find((flying) =>
      isTouching(flying, pawn),
    );
    if (!hit) return pawn;
    if (this.#mayDecideFor(position)) {
      this.#hits.guess({ step, position, potato: hit.id });
    }
    return throwBack(pawn);
  }

  #advance(before: YardState, step: number): YardState {
    const { potatoLife, left, fuse } = potatoCannon;
    const fired = this.#shots.all.filter((shot) => shot.step + fuse === step);
    const isQuiet = before.potatoes.length === 0 && before.impacts.length === 0;
    if (isQuiet && fired.length === 0) return before;
    const crates = [...before.crates];
    const impacts = before.impacts.filter(
      (impact) => step - impact.step < rememberedImpacts,
    );
    const hits = this.#hits.all.filter((hit) => hit.step === step);
    const potatoes: Potato[] = [];
    for (const flying of before.potatoes) {
      const moved = {
        ...moveThing(flying, potatoCannon.potato),
        age: flying.age + 1,
      };
      const { id, x, y, z } = moved;
      if (hits.some(({ potato }) => potato === id)) {
        impacts.push({ step, id, x, y, z });
        continue;
      }
      const cover = this.covers.findIndex((one, index) =>
        isInside(moved, one, heightOf(crates[index])),
      );
      if (cover >= 0) {
        crates[cover] = (crates[cover] ?? 0) - 1;
        impacts.push({ step, id, x, y, z, cover });
        continue;
      }
      if (moved.age < potatoLife && x > left - 1) potatoes.push(moved);
    }
    for (const shot of fired) potatoes.push(this.launch(shot));
    return { potatoes, crates, impacts };
  }
}

export function heightOf(crates = 0): number {
  return potatoCannon.coverHeights[Math.max(0, crates) as 0 | 1 | 2] ?? 0;
}

function placeCovers(seed: number): Cover[] {
  const random = createRandom(seed);
  const { columns, lanes, coversPerColumn } = potatoCannon;
  return columns.flatMap((x, column) => {
    let free: readonly number[] = lanes;
    return Array.from({ length: coversPerColumn }, () => {
      const z = drawFrom(random, free);
      free = free.filter((lane) => lane !== z);
      return { column, x, z };
    });
  });
}

/** Up and down of the screen turn the barrel, faster the longer it takes. */
function turnBarrel(pawn: Pawn, wish: number): Pawn {
  const { fastestAim, aimAcceleration } = potatoCannon;
  const isTurningOn = wish !== 0 && wish * pawn.velocityZ >= 0;
  const speed = isTurningOn
    ? Math.min(
        fastestAim,
        Math.abs(pawn.velocityZ) + aimAcceleration / stepsPerSecond,
      )
    : 0;
  const velocityZ = Math.sign(wish) * speed;
  if (velocityZ === 0) return { ...pawn, velocityZ: 0 };
  const turned = swivel(pawn, velocityZ / stepsPerSecond);
  return turned
    ? { ...turned, velocityZ: round(velocityZ) }
    : { ...pawn, velocityZ: 0 };
}

/** Turns the barrel by an angle, unless it does not get that far. */
function swivel(pawn: Pawn, angle: number): Pawn | undefined {
  // The mouth points to the left, so its side is where z grows.
  const turnedX = pawn.facingX + pawn.facingZ * angle;
  const turnedZ = pawn.facingZ - pawn.facingX * angle;
  const length = Math.sqrt(turnedX * turnedX + turnedZ * turnedZ);
  const facingZ = turnedZ / length;
  if (Math.abs(facingZ) > potatoCannon.widestAim) return undefined;
  return {
    ...pawn,
    facingX: round(turnedX / length),
    facingZ: round(facingZ),
  };
}

/** Begins the flight back to the start. */
function throwBack(pawn: Pawn): Pawn {
  const { startX, flight, daze } = potatoCannon;
  const from = { x: pawn.x, y: pawn.y, z: pawn.z };
  const to = { x: startX, y: 0, z: pawn.z };
  return {
    ...pawn,
    ...throwAt(from, to, flight, flightGravity),
    // Eyes on where the trouble comes from.
    facingX: 1,
    facingZ: 0,
    staggerSteps: flight + daze,
    shoveCoolDownSteps: 0,
  };
}

/** The same as for everybody who jumps. */
const flightGravity = 30;

/** Over everything that stands around, and then a moment to come to terms. */
function flyBack(pawn: Pawn): Pawn {
  const staggerSteps = pawn.staggerSteps - 1;
  if (staggerSteps <= potatoCannon.daze) {
    return {
      ...pawn,
      y: 0,
      velocityX: 0,
      velocityY: 0,
      velocityZ: 0,
      staggerSteps,
    };
  }
  const velocityY = pawn.velocityY - flightGravity / stepsPerSecond;
  return {
    ...pawn,
    x: round(pawn.x + pawn.velocityX / stepsPerSecond),
    y: round(Math.max(0, pawn.y + velocityY / stepsPerSecond)),
    velocityY: round(velocityY),
    staggerSteps,
  };
}

function isTouching({ x, y, z }: Potato, pawn: Pawn): boolean {
  const { radius } = potatoCannon.potato;
  const reach = bodyRadius + radius;
  const [wayX, wayZ] = [x - pawn.x, z - pawn.z];
  const isLevel = y < pawn.y + bodyHeight && y + 2 * radius > pawn.y;
  return isLevel && wayX * wayX + wayZ * wayZ < reach * reach;
}

function isInside({ x, y, z }: Potato, cover: Cover, height: number): boolean {
  const { halfWidth, halfDepth } = potatoCannon.cover;
  const { radius } = potatoCannon.potato;
  return (
    y < height &&
    Math.abs(x - cover.x) < halfWidth + radius &&
    Math.abs(z - cover.z) < halfDepth + radius * 0.7
  );
}

/** Whoever has just jumped needs a moment until the next time. */
function restFromJump(pawn: Pawn, before: Pawn | undefined): Pawn {
  const hasJumped = before?.y === 0 && pawn.y > 0;
  const jumpRestSteps = hasJumped
    ? potatoCannon.jumpRest
    : (before?.jumpRestSteps ?? 0) - 1;
  return jumpRestSteps > 0 ? { ...pawn, jumpRestSteps } : pawn;
}

export function createPotatoCannonRules({
  figureCount,
  random,
}: MinigameStart): MinigameRules & {
  readonly details: PotatoCannonDetails;
  readonly yard: Yard;
} {
  const seed = drawInteger(random, 0, 2 ** 31 - 1);
  const nothing = { shots: [], hits: [], knocks: [] };
  const yard = new Yard({ seed, figureCount, ...nothing });
  const everybody = Array.from({ length: figureCount }, (_, index) => index);
  const gunners = everybody.filter((position) => yard.isGunner(position));
  const runners = everybody.filter((position) => !yard.isGunner(position));
  let latest = 0;
  const hasFallen = () => yard.collapsesAt !== undefined;

  return {
    yard,
    pawns: yard.createPawns(),
    get details() {
      return { seed, figureCount, ...yard.news };
    },
    step(pawns, inputs, step) {
      latest = step;
      const moved = yard.move(pawns, inputs, step);
      yard.confirm();
      return moved;
    },
    get isOver() {
      return hasFallen() || latest >= potatoCannon.gameSteps;
    },
    rank: () => (hasFallen() ? [runners, gunners] : [gunners, runners]),
  };
}
