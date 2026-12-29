import { type Bone, MathUtils, Vector3 } from "three";
import {
  type Command,
  commands,
} from "../../../shared/minigames/kresse-says.ts";
import type { Show } from "../../minigames/kresse-says/show.ts";
import { signSteps } from "../../minigames/kresse-says/show.ts";
import { cel, flat } from "../ink/paint.ts";
import { palette } from "../ink/palette.ts";
import { addDecal, addPart, addRod, type Thing } from "../ink/parts.ts";
import { hidePiece, type Pieces } from "../minigame/pieces.ts";
import { buildWordBoard } from "../minigame/word-board.ts";
import {
  createBall,
  createCutout,
  createCylinder,
  createRing,
  createSlab,
  type FlatPoint,
} from "../shapes/geometries.ts";
import { signPlace, signReach } from "./measures.ts";

/** Where each command points, as an angle in the picture. */
const angles: Readonly<Record<Command, number>> = {
  RIGHT: 0,
  JUMP: Math.PI / 2,
  LEFT: Math.PI,
  DUCK: -Math.PI / 2,
};
const plainColor = "#b4c1bf";
const { smoothstep, lerp } = MathUtils;

/**
 * What Kresse says, for everybody without ears. With "Zack!", it is a star with
 * hard tips that jumps at everybody, with a red board on it and lamps. Without,
 * it is a round, pale plate that somebody holds up without any interest. So
 * nobody has to tell colors apart, or to read.
 */
export class Sign {
  readonly #star: Bone;
  readonly #plate: Bone;
  readonly #zack: Bone;
  readonly #dots: Bone;
  readonly #arrow: Bone;
  readonly #lamps: readonly Bone[];

  constructor(pieces: Pieces) {
    this.#star = pieces.add(buildStar);
    this.#plate = pieces.add(buildPlate);
    this.#zack = pieces.add((board) => {
      buildWordBoard(board, "ZACK!", "STOP", 0.8);
    });
    this.#dots = pieces.add(buildDots);
    this.#arrow = pieces.add(buildArrow);
    this.#lamps = [-1, 1].map(() => pieces.add(buildLamp));
    for (const piece of [this.#star, this.#plate, this.#zack, this.#dots]) {
      hidePiece(piece);
    }
    hidePiece(this.#arrow);
  }

  /** @param age In steps with fractions, since the page began. */
  show(show: Show | undefined, time: number, isCalm: boolean): void {
    const { x, y, z } = signPlace;
    const all = [this.#star, this.#plate, this.#zack, this.#dots, this.#arrow];
    const isUp = show !== undefined && show.resultAge < signSteps;
    this.#lamps.forEach((lamp, index) => {
      const side = index ? 1 : -1;
      lamp.position.set(x + side * 1.28, y - 1.12, z + 0.2);
      const isLit =
        isUp && show.hasZack && (isCalm || (time * 6 + index) % 2 < 1.4);
      lamp.scale.setScalar(isLit ? 1.25 : 0);
    });
    if (!isUp) {
      for (const piece of all) hidePiece(piece);
      return;
    }
    const { hasZack, age, command, commandAge, resultAge } = show;
    // Falls over once it is decided.
    const leaving = smoothstep(resultAge, signSteps - 6, signSteps);
    const coming = smoothstep(age, -1, 3);
    const jump = isCalm ? 0 : Math.exp(-age / 4) * Math.cos(age * 0.9);
    const size = coming * (1 - leaving) * (1 + (hasZack ? 0.35 : 0.06) * jump);
    const [board, other] = hasZack
      ? [this.#star, this.#plate]
      : [this.#plate, this.#star];
    hidePiece(other);
    board.position.set(x, y, z);
    board.scale.setScalar(Math.max(0, size));
    const shake = hasZack && !isCalm ? 0.05 * Math.sin(time * 31) : 0;
    board.rotation.z = shake * Math.exp(-age / 14) + (hasZack ? 0.04 : -0.05);

    const flip = command ? smoothstep(commandAge, -0.5, 2.5) : 0;
    const word = hasZack ? this.#zack : this.#dots;
    hidePiece(hasZack ? this.#dots : this.#zack);
    // The word makes room for the arrow, and stays, so that nobody forgets it.
    word.position.set(x, y + (hasZack ? lerp(0, 0.98, flip) : 0), z + 0.32);
    word.rotation.z = hasZack ? 0.07 : 0;
    const wordSize = hasZack ? lerp(1.18, 0.86, flip) : 1 - flip;
    word.scale.setScalar(Math.max(0, wordSize * size));
    if (!command) return hidePiece(this.#arrow);
    this.#arrow.position.set(x, y - (hasZack ? 0.16 : 0), z + 0.3);
    this.#arrow.rotation.z = angles[command];
    const pop = isCalm ? 0 : 0.3 * Math.exp(-commandAge / 3);
    this.#arrow.scale.setScalar(Math.max(0, flip * size * (1 + pop)));
  }
}

/** For whoever builds or tests it: every command has its own direction. */
export const signAngles = commands.map((command) => angles[command]);

function createStar(tips: number, outer: number, inner: number): FlatPoint[] {
  return Array.from({ length: tips * 2 }, (_, corner) => {
    const angle = (corner / tips) * Math.PI + 0.11;
    // Every other tip is shorter, or it would look like a cogwheel.
    const tip = corner % 4 === 0 ? outer : outer * 0.86;
    const reach = corner % 2 ? inner : tip;
    return [Math.cos(angle) * reach, Math.sin(angle) * reach * 0.94] as const;
  });
}

function buildStar(star: Thing): void {
  const back = createSlab(createStar(13, signReach, 0.98), 0.08);
  addPart(star, back, flat(palette.red), [0, 0, 0]).castShadow = false;
  const front = createCutout(createStar(13, signReach * 0.86, 0.86));
  addDecal(star, front, flat(palette.acid), [0, 0, 0.1]);
}

function buildPlate(plate: Thing): void {
  const disc = createCylinder(1.06, 1.06, 0.08, 40);
  addPart(plate, disc, cel(plainColor)).rotation.x = Math.PI / 2;
  const rim = createRing(1.02, 0.05, 8, 40);
  addPart(plate, rim, cel(palette.slate), [0, 0, 0.05]);
}

function buildDots(dots: Thing): void {
  for (const side of [-1, 0, 1]) {
    const dot = createCylinder(0.13, 0.13, 0.05, 18);
    const part = addPart(dots, dot, flat(palette.ink), [side * 0.42, 0, -0.16]);
    part.rotation.x = Math.PI / 2;
  }
}

/** Points to the right, everything else is a matter of turning it. */
function buildArrow(arrow: Thing): void {
  const shape = (more: number): FlatPoint[] => [
    [0.78 + more * 1.6, 0],
    [0.06 - more, 0.62 + more * 1.5],
    [0.06 - more, 0.27 + more],
    [-0.72 - more, 0.27 + more],
    [-0.72 - more, -0.27 - more],
    [0.06 - more, -0.27 - more],
    [0.06 - more, -0.62 - more * 1.5],
  ];
  const back = createCutout(shape(0.06));
  addDecal(arrow, back, flat(palette.bone), [0, 0, -0.012]);
  const front = createSlab(shape(0), 0.05);
  addPart(arrow, front, flat(palette.ink)).castShadow = false;
}

function buildLamp(lamp: Thing): void {
  const glass = createBall(0.17, 14, 10);
  addPart(lamp, glass, flat(palette.fire)).castShadow = false;
  const from = new Vector3(0, -0.12, 0);
  addRod(lamp, from, new Vector3(0, -0.3, 0), 0.09, cel(palette.iron));
}
