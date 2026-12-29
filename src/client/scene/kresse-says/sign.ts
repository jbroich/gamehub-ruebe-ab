import { type Bone, MathUtils, Vector3 } from "three";
import {
  type Command,
  commands,
  type Word,
  words,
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
const { smoothstep } = MathUtils;

/**
 * What Kresse says, for everybody without ears. It is the same star every time,
 * and every word is on the same red board in the same moment as the arrow. So
 * nobody can tell whether she means it without reading.
 */
export class Sign {
  readonly #star: Bone;
  readonly #words: ReadonlyMap<Word, Bone>;
  readonly #dots: Bone;
  readonly #arrow: Bone;
  readonly #lamps: readonly Bone[];

  constructor(pieces: Pieces) {
    this.#star = pieces.add(buildStar);
    this.#words = new Map(
      words.map((word) => [
        word,
        pieces.add((board) => {
          buildWordBoard(board, `${word}!`, "STOP", 0.8);
        }),
      ]),
    );
    this.#dots = pieces.add(buildDots);
    this.#arrow = pieces.add(buildArrow);
    this.#lamps = [-1, 1].map(() => pieces.add(buildLamp));
    for (const piece of this.#all) hidePiece(piece);
  }

  get #all(): readonly Bone[] {
    return [this.#star, ...this.#words.values(), this.#dots, this.#arrow];
  }

  /** @param age In steps with fractions, since the page began. */
  show(show: Show | undefined, time: number, isCalm: boolean): void {
    const { x, y, z } = signPlace;
    const isUp = show !== undefined && show.resultAge < signSteps;
    this.#lamps.forEach((lamp, index) => {
      const side = index ? 1 : -1;
      lamp.position.set(x + side * 1.28, y - 1.12, z + 0.2);
      const isLit =
        isUp && show.command && (isCalm || (time * 6 + index) % 2 < 1.4);
      lamp.scale.setScalar(isLit ? 1.25 : 0);
    });
    if (!isUp) {
      for (const piece of this.#all) hidePiece(piece);
      return;
    }
    const { word, age, command, commandAge, resultAge } = show;
    // Falls over once it is decided.
    const leaving = smoothstep(resultAge, signSteps - 6, signSteps);
    const coming = smoothstep(age, -1, 3);
    // It jumps at everybody with the command, whatever the word is.
    const jump =
      isCalm || !command ? 0 : Math.exp(-commandAge / 4) * Math.cos(commandAge);
    const size = coming * (1 - leaving) * (1 + 0.3 * jump);
    this.#star.position.set(x, y, z);
    this.#star.scale.setScalar(Math.max(0, size));
    const shake = command && !isCalm ? 0.05 * Math.sin(time * 31) : 0;
    this.#star.rotation.z = shake * Math.exp(-commandAge / 14) + 0.04;

    this.#dots.position.set(x, y, z + 0.32);
    this.#dots.scale.setScalar(command ? 0 : Math.max(0, size));
    for (const [one, board] of this.#words) {
      if (one !== word) {
        hidePiece(board);
        continue;
      }
      board.position.set(x, y + 0.98, z + 0.32);
      board.rotation.z = 0.07;
      board.scale.setScalar(Math.max(0, 0.92 * size));
    }
    if (!command) return hidePiece(this.#arrow);
    this.#arrow.position.set(x, y - 0.16, z + 0.3);
    this.#arrow.rotation.z = angles[command];
    const pop = isCalm ? 0 : 0.3 * Math.exp(-commandAge / 3);
    this.#arrow.scale.setScalar(Math.max(0, size * (1 + pop)));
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
