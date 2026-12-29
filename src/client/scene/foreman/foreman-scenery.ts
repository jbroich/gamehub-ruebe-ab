import { type Bone, Group, MathUtils, Vector3 } from "three";
import {
  endX,
  findDropX,
  foreman,
  type Shift,
  shiftSteps,
} from "../../../shared/minigames/foreman.ts";
import {
  hasFallen,
  type Pawn,
  stepsPerSecond,
} from "../../../shared/movement.ts";
import { staggerSeconds } from "../figures/animation.ts";
import { cel } from "../ink/paint.ts";
import { palette } from "../ink/palette.ts";
import { addPart } from "../ink/parts.ts";
import { actionOf, type Performance } from "../figures/follow-pawn.ts";
import type { Shot } from "../minigame/minigame-camera.ts";
import { emphasizeField } from "../minigame/emphasis.ts";
import type {
  BuildScenery,
  Exit,
  Scenery,
  Workshop,
} from "../minigame/minigame-scene.ts";
import { addRails, buildBelt } from "../minigame/moving-belt.ts";
import { hidePiece, Pieces } from "../minigame/pieces.ts";
import { createBlock } from "../shapes/geometries.ts";
import { createRandom } from "../shapes/random.ts";
import { addRail, Cabins } from "./cabins.ts";
import { WallClock } from "./clock.ts";
import { Goods } from "./goods.ts";
import { buildHall } from "./hall.ts";
import {
  beltEndX,
  beltHalfDepth,
  beltStartX,
  container,
  floorY,
} from "./measures.ts";

export const fieldOfView = 36;

/** From the side, so that everybody sees what hangs above whom. */
export function createGameShot(leaderCount: number): Shot {
  // One more cabin needs more room on the right side.
  const more = leaderCount - 1;
  return {
    position: [6.6 - 0.4 * more, 4.5, 11.2 + 2.3 * more],
    target: [2.7 + 0.7 * more, 1.45 + 0.65 * more, 0],
  };
}

/** The explanation covers the left side, so everything else is on the right. */
function createIntroShot(leaderCount: number): Shot {
  const more = leaderCount - 1;
  return {
    position: [6.8 + 0.6 * more, 2.9, 10.6 + 3.2 * more],
    target: [1.75 + 0.9 * more, 2.3 + 0.2 * more, 0],
  };
}

/** So long, somebody flies from the belt into the container. */
const flightSeconds = 0.75;
/** So long, a boss enjoys that somebody is gone. */
const gloatSeconds = 1.4;

/** Schichtleiter: a belt, some cabins above it and a container at its end. */
export function buildForemanScenery(shift: Shift): BuildScenery {
  return (workshop) => createScenery(workshop, shift);
}

function createScenery(workshop: Workshop, shift: Shift): Scenery {
  const { baker, materials, camera, cast } = workshop;
  const { leaderCount } = shift;
  const introShot = createIntroShot(leaderCount);
  const gameShot = createGameShot(leaderCount);
  const toneOf = emphasizeField(baker);
  const hall = new Group();
  buildHall(hall);
  for (let cabin = 0; cabin < leaderCount; cabin++) {
    addRail(hall, findDropX(cabin));
  }
  const place = { halfWidth: beltHalfDepth, from: beltEndX, to: beltStartX };
  const rails = new Group();
  // Belts are built along z, but this one runs from the right to the left.
  rails.rotation.y = Math.PI / 2;
  addRails(rails, place, floorY);
  hall.add(rails);
  const belt = buildBelt(workshop, place);
  belt.object.rotation.y = Math.PI / 2;

  const pieces = new Pieces();
  const clock = new WallClock(hall, pieces);
  const goods = new Goods(pieces);
  const cabins = new Cabins(pieces, leaderCount);
  const scraps = new Scraps(pieces);
  pieces.bake(baker, materials);

  /** Since when each of the crew has been out, by the position of the pawn. */
  const secondsOut = cast.map(() => 0);
  let secondsSinceExit = Infinity;

  return {
    objects: [
      materials.createGroup(baker.bake(hall, { toneOf })),
      belt.object,
      pieces.object,
    ],
    framing: { center: new Vector3(0, 0.5, 0), extent: 11.5, lineScale: 1.1 },

    turnToCamera: 0.55,

    shotFor({ phase, winners, pawns }) {
      if (phase === "EXPLAINING") return { ...introShot, pace: 3 };
      if (phase !== "RANKING") return { ...gameShot, pace: 2.6 };
      return { ...findVictoryShot(winners, pawns, leaderCount), pace: 2.4 };
    },

    performFor(position, { phase, pawns, step }) {
      const pawn = pawns[position];
      if (!pawn) return undefined;
      if (position < leaderCount) {
        // Nobody walks in a cabin, it moves by itself.
        const action = actionOf({ ...pawn, y: 0, velocityZ: 0 });
        const isGloating = secondsSinceExit < gloatSeconds;
        const isBusy = action === "SHOVE" || phase === "RANKING";
        return { action: isGloating && !isBusy ? "CHEER" : action };
      }
      const hasLanded = (secondsOut[position] ?? 0) > flightSeconds;
      if (hasFallen(pawn)) return hasLanded ? { action: "SULK" } : undefined;
      return lieDown(pawn, shift.tripStepsAt(step));
    },

    advance({ phase, pawns, step }, seconds) {
      const distance = shift.distanceAt(step);
      belt.move(distance);
      clock.show(Math.min(step, shift.stopsAt) / shiftSteps);
      goods.show(shift.thingsAt(step), distance, step);
      const isRunning = phase !== "RANKING" && phase !== "EXPLAINING";
      cabins.show(pawns, shift, step, isRunning);
      scraps.advance(seconds);
      secondsSinceExit += seconds;
      pawns.forEach((pawn, position) => {
        if (!hasFallen(pawn)) secondsOut[position] = 0;
      });
    },

    // A cabin takes its own floor along.
    groundBelow: (pawn, { step }) =>
      pawn.x > foreman.halfWidth ? pawn.y : findGround(shift, pawn, step),

    takeOut({ figure, position, pawn, seconds }: Exit) {
      if (seconds === 0) secondsSinceExit = 0;
      secondsOut[position] = seconds;
      const share = Math.min(1, seconds / flightSeconds);
      const goal = findWastePlace(position);
      // Up to the waist in what was thrown away before.
      const height = container.filling - 0.55;
      figure.position.set(
        MathUtils.lerp(endX, goal.x, share),
        // Up a bit, and down a lot.
        1.9 * share + (height - 1.9) * share ** 2,
        MathUtils.lerp(pawn.z, goal.z, share),
      );
      figure.object.visible = true;
      if (share === 1) figure.heading = 0.35;
      // Whoever opens the page later only sees that somebody is in there.
      const hasLanded = share === 1 && seconds < 2 * flightSeconds;
      if (!hasLanded || scraps.hasFlownFor(position)) return;
      scraps.burst(position, goal.x, goal.z);
      camera.shake(0.08);
    },
  };
}

/** Whoever ran into something bounces off, and then the belt takes them along. */
function lieDown(pawn: Pawn, tripSteps: number): Performance | undefined {
  const { staggerSteps, shovedBy } = pawn;
  if (staggerSteps === 0 || shovedBy !== undefined) return undefined;
  const seconds = Math.max(0, tripSteps - staggerSteps) / stepsPerSecond;
  return seconds < staggerSeconds
    ? { action: "STAGGER", seconds }
    : { action: "DUCK" };
}

/** Everybody has a place of their own among the garbage. */
function findWastePlace(position: number): { x: number; z: number } {
  const places = [
    { x: -5.7, z: 1.9 },
    { x: -6.2, z: -0.3 },
    { x: -7.6, z: 1.7 },
    { x: -7.9, z: -0.8 },
    { x: -5.6, z: -2.1 },
    { x: -7, z: -2.5 },
  ];
  return places[position % places.length] ?? { x: -6, z: 0 };
}

/** The ranking covers the left side, so the winners stand on the right. */
function findVictoryShot(
  winners: readonly number[],
  pawns: readonly Pawn[],
  leaderCount: number,
): Shot {
  const [first = 0] = winners;
  if (first < leaderCount) {
    const middle = (findDropX(0) + findDropX(leaderCount - 1)) / 2;
    const { cabinHeight } = foreman;
    return {
      position: [middle - 0.4, cabinHeight + 0.9, 6.4 + 1.4 * leaderCount],
      target: [middle - 1.5, cabinHeight + 0.35, 0],
    };
  }
  const standing = pawns.filter(
    (pawn, position) => winners.includes(position) && !hasFallen(pawn),
  );
  const middle =
    standing.reduce((sum, { x }) => sum + x, 0) / Math.max(1, standing.length);
  return {
    // From the side, or those who stand side by side would hide each other.
    position: [middle + 4.6, 3.3, 8.6],
    target: [middle - 1.5, 1.35, 0],
  };
}

/** Where the marker of a pawn lies: on the belt, or on whatever is below it. */
function findGround(shift: Shift, { x, y, z }: Pawn, step: number): number {
  let ground = 0;
  for (const thing of shift.thingsAt(step)) {
    const isAbove =
      thing.y === 0 &&
      Math.abs(x - thing.x) <= thing.halfWidth &&
      Math.abs(z - thing.z) <= thing.halfDepth &&
      thing.height <= y + 0.01;
    if (isAbove) ground = Math.max(ground, thing.height);
  }
  return ground;
}

const scrapCount = 40;
const scrapsPerBurst = 12;
const gravity = 12;

/** Whatever flies up when somebody lands in the garbage. */
class Scraps {
  readonly #scraps: { joint: Bone; from: Vector3; speed: Vector3 }[];
  readonly #landed = new Set<number>();
  readonly #random = createRandom(404);
  readonly #ages: number[] = Array.from({ length: scrapCount }, () => Infinity);
  #next = 0;

  constructor(pieces: Pieces) {
    const colors = [palette.plank, palette.palePlank, palette.sand];
    this.#scraps = Array.from({ length: scrapCount }, (_, index) => ({
      joint: pieces.add((scrap) => {
        const paint = cel(colors[index % colors.length] ?? palette.plank);
        addPart(scrap, createBlock(0.34, 0.05, 0.16), paint);
      }),
      from: new Vector3(),
      speed: new Vector3(),
    }));
  }

  /** Everybody only lands once. */
  hasFlownFor(position: number): boolean {
    return this.#landed.has(position);
  }

  burst(position: number, x: number, z: number): void {
    this.#landed.add(position);
    const { between } = this.#random;
    for (let count = 0; count < scrapsPerBurst; count++) {
      const scrap = this.#scraps[this.#next];
      this.#ages[this.#next] = 0;
      this.#next = (this.#next + 1) % scrapCount;
      scrap?.from.set(x, container.filling + 0.2, z);
      scrap?.speed.set(between(-2, 2), between(3, 6), between(-1.6, 2));
    }
  }

  advance(seconds: number): void {
    this.#scraps.forEach(({ joint, from, speed }, index) => {
      const age = (this.#ages[index] ?? Infinity) + seconds;
      this.#ages[index] = age;
      if (age > 1.4) return hidePiece(joint);
      joint.position
        .copy(from)
        .addScaledVector(speed, age)
        .setY(from.y + speed.y * age - (gravity * age ** 2) / 2);
      joint.rotation.set(age * 7 + index, age * 4, age * 6);
      joint.scale.setScalar(1);
    });
  }
}
