// Glatteis: everybody pushes blocks of ice onto a plate of ice, all at the same
// time. Blocks shove each other away. Whoever is closest to the fish in the middle
// gets points, then the ice is cleared, and the last one of these games counts
// twice.
//
// A push is the only thing players do. Everything that slides follows from it, so
// every page calculates the same blocks as the server.
//
// The ice never fills up: there are few blocks in each game, and only the middle of
// the plate is thick enough for them. Whatever comes to rest further outside
// breaks through. So it is worth it to shove somebody out of the ring.

import {
  createPawn,
  idle,
  round,
  shoveCoolDown,
  stepsPerSecond,
  type Input,
  type MovePawns,
  type Pawn,
} from "../movement.ts";
import { createRandom, drawFrom, drawInteger } from "../random.ts";
import { EventLog } from "./event-log.ts";
import { findGrowth } from "./field-size.ts";
import {
  collideThings,
  findSlideSpeed,
  isResting,
  moveThing,
  type LooseThing,
  type Material,
} from "./loose-things.ts";
import type { MinigameRules, MinigameStart } from "./rules.ts";
import { Timeline } from "./timeline.ts";

const ice: Material = {
  radius: 0.36,
  gravity: 16,
  // Blocks take off fast and stop hard. With less, they would float to the middle.
  friction: 5.6,
  bounce: 0,
  skid: 1,
};

/** Every number of the rules. Lengths are in meters, times in steps. */
export const blackIce = {
  /**
   * Of the plate, with up to four figures. Whatever slides over its edge ends up
   * in the water.
   */
  plateRadius: 3.3,
  /** Up to here, the ice carries a block. */
  firmRadius: 2.15,
  /** So long, a block lies on thin ice before it breaks. */
  creaking: 0.5 * stepsPerSecond,
  /** So far behind the edge of the plate, everybody stands. */
  homeDistance: 1,
  /** Between a figure and the block in front of it. */
  blockDistance: 0.98,
  block: ice,
  /**
   * Everybody is equally far from their neighbors, all around the plate. By this
   * angle, the first place is next to the one farthest from the camera, so that
   * nobody stands right in front of it.
   */
  firstAngles: { 2: 90, 3: 0, 4: 45, 5: 0, 6: 30 },
  /** How far the face turns in one step, in radians. */
  turn: 0.02,
  /**
   * With every new block, everybody looks so far next to the middle, in radians.
   * Otherwise, whoever always pushes straight on in the same way would be better
   * than everybody who looks at the ice.
   */
  slip: { least: 0.14, most: 0.32 },
  /** Cosine of the largest angle between aiming and looking at the middle. */
  widestAim: 0.7,
  /** From no strength at all to all of it. Then it gets less again. */
  windUp: 1.1 * stepsPerSecond,
  shortestReach: 0.9,
  longestReach: 7.4,
  /** So far, whoever gathers strength leans back. */
  longestPull: 0.3,
  /** After each of them, there are points, and the ice is cleared. */
  gameCount: 3,
  /** Everybody gets so many blocks in each game, one after the other. */
  turnsPerGame: 2,
  /** Whoever has not pushed by then has wasted the block. */
  longestTurn: 4 * stepsPerSecond,
  /** Once everybody has pushed, the next blocks do not take long. */
  breather: 0.6 * stepsPerSecond,
  /** How much of a push the other block gets. */
  liveliness: 1,
  /** For the three closest, and for everybody else nothing. */
  points: [3, 2, 1],
  /** Blocks have so much time to come to rest after the last push. */
  longestSlide: 2 * stepsPerSecond,
  /** To see who gets how many points, */
  counting: 1.3 * stepsPerSecond,
  /** and until everything has slid into the water. */
  clearing: 1 * stepsPerSecond,
} as const;

/** Deeper than this, nobody sees a block anymore. */
const sunkY = -2.5;

/** A block that somebody pushed, and how. */
export interface Push {
  readonly step: number;
  /** Whose block it is. */
  readonly position: number;
  readonly x: number;
  readonly z: number;
  readonly velocityX: number;
  readonly velocityZ: number;
}

/** Everybody may push one block between these two steps. */
export interface Turn {
  readonly begins: number;
  /** Comes closer once everybody has pushed. */
  readonly ends: number;
}

export interface BlackIceDetails {
  readonly seed: number;
  readonly figureCount: number;
  /** So far, and the next one as soon as it is known when it begins. */
  readonly turns: readonly Turn[];
  /** In which steps the points of each game are counted. */
  readonly counts: readonly number[];
  readonly pushes: readonly Push[];
}

export interface IceBlock extends LooseThing {
  /** Stays the same as long as the block exists. */
  readonly id: number;
  readonly owner: number;
  /** Until it has reached the plate for the first time, it lies on its slide. */
  readonly isFresh: boolean;
  /** For how many steps it has been lying on thin ice. */
  readonly creaks: number;
}

/** Where somebody stands, and where the middle is from there. */
type Aim = Pick<Pawn, "facingX" | "facingZ">;

interface Home extends Aim {
  readonly x: number;
  readonly z: number;
}

/** Some numbers depend on how many figures there are. */
function findFor(
  numbers: Readonly<Record<number, number>>,
  figureCount: number,
): number {
  const number = numbers[figureCount];
  if (number === undefined) throw new RangeError(`No ice for ${figureCount}`);
  return number;
}

/** Five and six of them need more ice between them. */
function findPlateRadius(figureCount: number): number {
  return round(blackIce.plateRadius * findGrowth(figureCount).radius);
}

/**
 * All around the plate. In a row, blocks from the middle of it would push each
 * other on, and whoever stands at the side would lose.
 */
function findHomes(seed: number, figureCount: number): Home[] {
  const { homeDistance, firstAngles } = blackIce;
  const distance = findPlateRadius(figureCount) + homeDistance;
  const first = findFor(firstAngles, figureCount);
  const random = createRandom(seed);
  let places = Array.from({ length: figureCount }, (_, place) => place);
  // Not every neighbor is equally annoying, so the seed decides who gets which.
  return Array.from({ length: figureCount }, () => {
    const place = drawFrom(random, places);
    places = places.filter((other) => other !== place);
    const angle = first + (place * 360) / figureCount;
    const turn = (angle * Math.PI) / 180;
    // Rounded, because not every browser knows the last digits of a sine.
    const facingX = round(-Math.sin(turn));
    const facingZ = round(Math.cos(turn));
    return {
      x: round(-facingX * distance),
      z: round(-facingZ * distance),
      facingX,
      facingZ,
    };
  });
}

/** How far a block gets after somebody has gathered strength for so long. */
export function findReach(windUpSteps: number): number {
  return (
    blackIce.shortestReach +
    (blackIce.longestReach - blackIce.shortestReach) * findStrength(windUpSteps)
  );
}

/** From 0 to 1 and back, over and over. */
function findStrength(windUpSteps: number): number {
  const turns = (windUpSteps / blackIce.windUp) % 2;
  return turns <= 1 ? turns : 2 - turns;
}

/** Whatever key is pressed, there is only one thing to do with a block. */
function isPulling({ jump, shove }: Input): boolean {
  return jump || shove;
}

export function findDistance({ x, z }: { x: number; z: number }): number {
  return Math.sqrt(x * x + z * z);
}

/** The plate, the blocks on it, and everybody around it. */
export class IceRink {
  readonly figureCount: number;
  readonly plateRadius: number;
  readonly #seed: number;
  readonly #homes: readonly Home[];
  /** Whose pushes count at once. Undefined on the server, where all of them do. */
  #own: number | undefined;
  #turns: readonly Turn[] = [];
  #counts: readonly number[] = [];
  readonly #pushes = new EventLog<Push>({
    isSame: (guess, known) =>
      guess.position === known.position &&
      this.findTurn(guess.step) === this.findTurn(known.step),
    onChange: (step) => this.#blocks.changeFrom(step),
  });
  readonly #blocks = new Timeline<readonly IceBlock[]>([], (blocks, step) =>
    this.#moveBlocks(blocks, step),
  );

  constructor({ seed, figureCount, ...news }: BlackIceDetails) {
    this.figureCount = figureCount;
    this.plateRadius = findPlateRadius(figureCount);
    this.#seed = seed;
    this.#homes = findHomes(seed, figureCount);
    this.learn(news);
  }

  get turns(): readonly Turn[] {
    return this.#turns;
  }

  get counts(): readonly number[] {
    return this.#counts;
  }

  get pushes(): readonly Push[] {
    return this.#pushes.known;
  }

  createPawns(): Pawn[] {
    return this.#homes.map(({ x, z, facingX, facingZ }) => ({
      ...createPawn(x, z),
      facingX,
      facingZ,
    }));
  }

  /** What the server says. */
  learn({
    turns,
    counts,
    pushes,
  }: Pick<BlackIceDetails, "turns" | "counts" | "pushes">): void {
    this.#turns = turns;
    for (const step of counts.slice(this.#counts.length)) {
      this.#blocks.changeFrom(step);
    }
    this.#counts = counts;
    this.#pushes.learn(pushes);
  }

  /** A page can only be sure about its own figure, or about nobody with -1. */
  guessOnlyFor(own: number): void {
    this.#own = own;
  }

  isOnPlate(x: number, z: number): boolean {
    return findDistance({ x, z }) <= this.plateRadius;
  }

  /** Which turn it is, or was a moment ago. Before the first one, it is 0. */
  findTurn(step: number): number {
    return Math.max(
      0,
      this.#turns.findLastIndex(({ begins }) => begins <= step),
    );
  }

  /** Whether the points of a game are in, and the next one has not begun yet. */
  isCounted(step: number): boolean {
    const games = this.#counts.filter((count) => count <= step).length;
    return games > this.findGame(step);
  }

  /** Which of the games it is, beginning with 0. */
  findGame(step: number): number {
    return Math.floor(this.findTurn(step) / blackIce.turnsPerGame);
  }

  /** Whether somebody still has a block to push in this step. */
  hasBlock(position: number, step: number): boolean {
    const turn = this.#turns[this.findTurn(step)];
    if (!turn || step >= turn.ends) return false;
    return !this.#pushes.all.some(
      (push) => push.position === position && push.step > turn.begins,
    );
  }

  /** When the last game was cleared, or undefined as long as none was. */
  findClearing(step: number): number | undefined {
    const { gameCount, counting } = blackIce;
    return this.#counts
      .slice(0, gameCount - 1)
      .map((count) => count + counting)
      .findLast((clearing) => clearing <= step);
  }

  /**
   * Who has how many points from a game, by position. Before its end, it says who
   * would have them if it was over right now.
   */
  pointsAt(step: number): number[] {
    const isLast = this.findGame(step) === blackIce.gameCount - 1;
    const points = findPoints(this.blocksAt(step), this.figureCount);
    return points.map((count) => (isLast ? 2 * count : count));
  }

  /** The points of all games that were counted until this step. */
  scoreAt(step: number): number[] {
    const games = this.#counts
      .filter((count) => count <= step)
      .map((count) => this.pointsAt(count));
    return Array.from({ length: this.figureCount }, (_, position) =>
      games.reduce((sum, points) => sum + (points[position] ?? 0), 0),
    );
  }

  /** The last push of somebody, as far as anybody here knows. */
  findLatestPush(position: number): Push | undefined {
    return this.#pushes.all.findLast((push) => push.position === position);
  }

  /** Who has pushed a block, when and how. */
  findPush(blockId: number): Push | undefined {
    return this.#pushes.all.findLast(
      (push) => this.findBlockId(push) === blockId,
    );
  }

  findBlockId({ step, position }: Push): number {
    return position + this.findTurn(step) * this.figureCount;
  }

  /** Everything on the plate, and what is sinking next to it. */
  blocksAt(step: number): readonly IceBlock[] {
    return this.#blocks.at(step);
  }

  /** The block in front of somebody, as if it was pushed right now. */
  preparePush(pawn: Pawn, position: number, step: number): Push {
    const reach = findReach(pawn.windUpSteps ?? 0);
    const speed = findSlideSpeed(reach, blackIce.block);
    return {
      step,
      position,
      x: round(pawn.x + pawn.facingX * blackIce.blockDistance),
      z: round(pawn.z + pawn.facingZ * blackIce.blockDistance),
      velocityX: round(pawn.facingX * speed),
      velocityZ: round(pawn.facingZ * speed),
    };
  }

  /** How everything would lie after a push, if nobody else pushed. */
  predict(push: Push, steps: number): readonly IceBlock[] {
    let blocks = this.blocksAt(push.step - 1);
    for (let step = push.step; step <= push.step + steps; step++) {
      blocks = this.#moveBlocks(blocks, step, [push]);
      if (step > push.step && this.isQuiet(blocks)) break;
    }
    return blocks;
  }

  /** Lets everybody aim, gather strength and push. */
  readonly move: MovePawns = (pawns, inputs, step) => {
    this.#pushes.forget(step);
    const turn = this.findTurn(step);
    const isLastCall = this.#turns[turn]?.ends === step + 1;
    const freshTurn = this.#findFreshTurn(step);
    return pawns.map((pawn, position) => {
      const input = inputs[position];
      const home = this.#homes[position];
      if (!input || !home) return pawn;
      const aim =
        freshTurn === undefined
          ? turnFace(pawn, input, home)
          : this.#slip(home, position, freshTurn);
      const isKeyDown = isPulling(input);
      const { windUpSteps: before, ...rest } = pawn;
      const hasBlock = this.hasBlock(position, step);
      const canPull = hasBlock && pawn.shoveCoolDownSteps === 0;
      const windUpSteps =
        canPull && isKeyDown && !isLastCall ? (before ?? 0) + 1 : undefined;
      const isPushing =
        hasBlock && before !== undefined && windUpSteps === undefined;
      if (isPushing && position === (this.#own ?? position)) {
        this.#pushes.guess(
          this.preparePush({ ...pawn, ...aim }, position, step),
        );
      }
      const pull = blackIce.longestPull * findStrength(windUpSteps ?? 0);
      return {
        ...rest,
        ...aim,
        x: round(home.x - aim.facingX * pull),
        z: round(home.z - aim.facingZ * pull),
        shoveCoolDownSteps: isPushing
          ? shoveCoolDown
          : // Whoever still holds the key has to press it again.
            Math.max(
              windUpSteps === undefined && isKeyDown ? 1 : 0,
              pawn.shoveCoolDownSteps - 1,
              0,
            ),
        ...(windUpSteps !== undefined && { windUpSteps }),
      };
    });
  };

  /**
   * The turn that has begun in the step before, because the server does not know
   * about it any earlier. Pages know when a turn ends, and what comes after it.
   */
  #findFreshTurn(step: number): number | undefined {
    const known = this.#turns.findIndex(({ begins }) => begins === step - 1);
    if (known >= 0) return known;
    const count = this.#turns.length;
    const hasAnother = count % blackIce.turnsPerGame > 0;
    const isNext = hasAnother && this.#turns.at(-1)?.ends === step - 1;
    return isNext ? count : undefined;
  }

  /** Where somebody looks when they get a new block. */
  #slip({ facingX, facingZ }: Home, position: number, turn: number): Aim {
    const random = createRandom(this.#seed + 97 * turn + 13 * position);
    // The first numbers of similar seeds are similar, too.
    random();
    const { least, most } = blackIce.slip;
    const angle = least + (most - least) * random();
    return turnBy({ facingX, facingZ }, random() < 0.5 ? angle : -angle);
  }

  /** Only for the server, for which every push is certain. */
  confirm(): void {
    this.#pushes.confirm();
  }

  /** Whether nothing slides, creaks or sinks anymore. */
  isQuiet(blocks: readonly IceBlock[]): boolean {
    return blocks.every(
      (block) => isResting(block) && this.#isOnFirmIce(block),
    );
  }

  #isOnFirmIce(block: { x: number; z: number }): boolean {
    return findDistance(block) <= blackIce.firmRadius;
  }

  #moveBlocks(
    blocks: readonly IceBlock[],
    step: number,
    pushes = this.#pushes.all,
  ): readonly IceBlock[] {
    const { block, liveliness, creaking, counting, gameCount } = blackIce;
    // Everything slides into the water once the points are counted, except after
    // the last game.
    const isClearing = this.#counts
      .slice(0, gameCount - 1)
      .some((count) => count + counting === step);
    if (isClearing) return [];
    const fresh = pushes.filter((push) => push.step === step);
    if (fresh.length === 0 && this.isQuiet(blocks)) return blocks;
    const slid = blocks
      .map((before) => {
        const { isFresh, creaks } = before;
        const hasBroken = creaks > creaking;
        const isGround = (x: number, z: number) =>
          !hasBroken && (isFresh || this.isOnPlate(x, z));
        const moved = moveThing(before, block, isGround);
        const isLying = isResting(moved);
        return {
          ...moved,
          // Whatever gets stuck on its slide falls off it, to make room.
          isFresh: isFresh && !this.isOnPlate(moved.x, moved.z) && !isLying,
          creaks:
            hasBroken || (isLying && !this.#isOnFirmIce(moved))
              ? creaks + 1
              : 0,
        };
      })
      .filter(({ y }) => y > sunkY);
    const begun = fresh.map((push): IceBlock => ({
      id: this.findBlockId(push),
      owner: push.position,
      isFresh: true,
      creaks: 0,
      x: push.x,
      y: 0,
      z: push.z,
      velocityX: push.velocityX,
      velocityY: 0,
      velocityZ: push.velocityZ,
    }));
    return collideThings([...slid, ...begun], block, liveliness);
  }
}

/** Turns to the left, or to the right if the angle is negative. */
function turnBy({ facingX, facingZ }: Aim, angle: number): Aim {
  // To the left of the face is where z becomes x.
  const turnedX = facingX + facingZ * angle;
  const turnedZ = facingZ - facingX * angle;
  const length = Math.sqrt(turnedX * turnedX + turnedZ * turnedZ);
  return {
    facingX: round(turnedX / length),
    facingZ: round(turnedZ / length),
  };
}

/** Turns the face towards where the player points, seen on the screen. */
function turnFace(
  { facingX, facingZ }: Pawn,
  { x, z }: Input,
  home: Home,
): Aim {
  const side = findTurn(x, z, home) * blackIce.turn;
  if (side === 0) return { facingX, facingZ };
  const aim = turnBy({ facingX, facingZ }, side);
  const isTooFar =
    aim.facingX * home.facingX + aim.facingZ * home.facingZ <
    blackIce.widestAim;
  return isTooFar ? { facingX, facingZ } : aim;
}

/**
 * To which side the face turns, 1 for left and -1 for right. Depends on where
 * somebody stands and not on where they look, or it would turn around halfway.
 */
function findTurn(x: number, z: number, { facingX, facingZ }: Home): number {
  if (Math.abs(facingZ) > steepest) {
    if (x !== 0) return Math.sign(x * facingZ);
  } else if (x !== 0 && z === 0) {
    // Seen from the side, left and right are those of the figure.
    return -Math.sign(x);
  }
  return Math.abs(facingX) > steepest ? -Math.sign(z * facingX) + 0 : 0;
}

/** Which keys turn a face to one side, 1 for left and -1 for right. */
export function findAimKeys(home: Home, side: number): Input {
  const isAlongScreen = Math.abs(home.facingZ) > steepest;
  return isAlongScreen
    ? { ...idle, x: side * Math.sign(home.facingZ) }
    : { ...idle, z: -side * Math.sign(home.facingX) };
}

/** Below this, a key would point along the face instead of to its side. */
const steepest = 0.25;

/** How close somebody is, and Infinity for whoever has nothing on the plate. */
export function findBestDistance(
  blocks: readonly IceBlock[],
  position: number,
): number {
  const own = blocks.filter(({ owner, y }) => owner === position && y === 0);
  return Math.min(...own.map((block) => round(findDistance(block))));
}

/** What everybody gets if a game ends like this, by position. */
export function findPoints(
  blocks: readonly IceBlock[],
  figureCount: number,
): number[] {
  const distances = Array.from({ length: figureCount }, (_, position) =>
    findBestDistance(blocks, position),
  );
  return distances.map((distance) => {
    if (distance === Infinity) return 0;
    const place = distances.filter((other) => other < distance).length;
    return blackIce.points[place] ?? 0;
  });
}

/** The block that would win right now. */
export function findLeader(blocks: readonly IceBlock[]): IceBlock | undefined {
  return blocks
    .filter(({ y }) => y === 0)
    .toSorted((one, other) => findDistance(one) - findDistance(other))[0];
}

export function createBlackIceRules({
  figureCount,
  random,
}: MinigameStart): MinigameRules & {
  readonly details: BlackIceDetails;
  readonly rink: IceRink;
} {
  const seed = drawInteger(random, 0, 2 ** 31 - 1);
  const umpire = new Umpire(seed, figureCount);
  const { rink } = umpire;
  const everybody = Array.from({ length: figureCount }, (_, index) => index);

  return {
    rink,
    pawns: rink.createPawns(),
    get details() {
      const { turns, counts, pushes } = rink;
      return { seed, figureCount, turns, counts, pushes };
    },
    step(pawns, inputs, step) {
      const moved = rink.move(pawns, inputs, step);
      rink.confirm();
      umpire.watch(step);
      return moved;
    },
    get isOver() {
      return umpire.isOver;
    },
    rank() {
      const score = rink.scoreAt(Infinity);
      // Whoever was closer in the last game wins if the points are the same.
      const blocks = rink.blocksAt(umpire.latest);
      const results = everybody.map((position) => ({
        position,
        points: score[position] ?? 0,
        distance: findBestDistance(blocks, position),
      }));
      const groups = results
        .toSorted(
          (one, other) =>
            other.points - one.points || compare(one.distance, other.distance),
        )
        .reduce<(typeof results)[]>((ranking, result) => {
          const last = ranking.at(-1);
          const isEqual =
            last?.[0]?.points === result.points &&
            last[0].distance === result.distance;
          if (isEqual) last.push(result);
          else ranking.push([result]);
          return ranking;
        }, []);
      return groups.map((group) => group.map(({ position }) => position));
    },
  };
}

/** Infinity minus Infinity would be no number at all. */
function compare(one: number, other: number): number {
  return one === other ? 0 : one - other;
}

/** Decides when the next blocks come, and when a game is over. */
class Umpire {
  readonly rink: IceRink;
  latest = 0;
  isOver = false;

  constructor(seed: number, figureCount: number) {
    const turns = [{ begins: 0, ends: blackIce.longestTurn }];
    const nothing = { counts: [], pushes: [] };
    this.rink = new IceRink({ seed, figureCount, turns, ...nothing });
  }

  /** Has to be called after every step. */
  watch(step: number): void {
    this.latest = step;
    const { rink } = this;
    const { gameCount, turnsPerGame, longestSlide, counting } = blackIce;
    const number = rink.turns.length - 1;
    const turn = rink.turns[number];
    if (!turn || step < turn.begins) return;
    if (step < turn.ends) return this.#hurry(turn, step);
    const isGameOver = (number + 1) % turnsPerGame === 0;
    if (!isGameOver) return this.#beginTurn(turn.ends);
    const isCounted = rink.counts.length * turnsPerGame > number;
    if (!isCounted) {
      const isWaiting = step < turn.ends + longestSlide;
      if (isWaiting && !rink.isQuiet(rink.blocksAt(step))) return;
      return this.#learn({ counts: [...rink.counts, step] });
    }
    const count = rink.counts.at(-1) ?? step;
    if (rink.counts.length === gameCount) {
      this.isOver = step >= count + counting;
    } else this.#beginTurn(count + counting + blackIce.clearing);
  }

  /** Nobody waits for the clock once everybody has pushed. */
  #hurry(turn: Turn, step: number): void {
    const { rink } = this;
    const isWaiting = Array.from({ length: rink.figureCount }).some(
      (_, position) => rink.hasBlock(position, step),
    );
    const isLastOfGame = rink.turns.length % blackIce.turnsPerGame === 0;
    // Pages have to know it before it happens.
    const sooner = step + (isLastOfGame ? 10 : blackIce.breather);
    if (isWaiting || sooner >= turn.ends) return;
    const { begins } = turn;
    this.#learn({
      turns: [...rink.turns.slice(0, -1), { begins, ends: sooner }],
    });
  }

  #beginTurn(begins: number): void {
    const ends = begins + blackIce.longestTurn;
    this.#learn({ turns: [...this.rink.turns, { begins, ends }] });
  }

  #learn(news: Partial<Pick<BlackIceDetails, "turns" | "counts">>): void {
    const { turns, counts, pushes } = this.rink;
    this.rink.learn({ turns, counts, pushes, ...news });
  }
}
