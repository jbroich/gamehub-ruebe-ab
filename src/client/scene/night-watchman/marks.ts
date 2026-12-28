import { type Bone, MathUtils, Vector3 } from "three";
import {
  isLoud,
  type NightNews,
  type Unrest,
} from "../../../shared/minigames/night-watchman.ts";
import { type Pawn, stepsPerSecond } from "../../../shared/movement.ts";
import { flat } from "../ink/paint.ts";
import { palette } from "../ink/palette.ts";
import { addDecal, addPart, layDown, type Thing } from "../ink/parts.ts";
import { hidePiece, type Pieces } from "../minigame/pieces.ts";
import {
  createCutout,
  createRing,
  type FlatPoint,
} from "../shapes/geometries.ts";
import { snoreSeconds, type Watchman } from "./watchman.ts";

const letterCount = 3;
/** From his head up to where a letter is gone, in seconds. */
const riseSeconds = snoreSeconds * 1.15;
const alarmSeconds = 0.9;
const ringsPerFigure = 2;
const ringSeconds = 0.42;

const head = new Vector3();

/**
 * What cannot be heard in a picture: snoring, a start out of sleep, a shout and
 * loud steps.
 */
export class Marks {
  readonly #letters: readonly Bone[];
  readonly #start: Bone;
  readonly #alarm: Bone;
  readonly #rings: readonly (readonly Bone[])[];
  readonly #loudSeconds: number[];

  constructor(pieces: Pieces, figureCount: number) {
    this.#letters = Array.from({ length: letterCount }, () =>
      pieces.add(buildLetter),
    );
    this.#start = pieces.add(buildStart);
    this.#alarm = pieces.add(buildAlarm);
    this.#rings = Array.from({ length: figureCount }, () =>
      Array.from({ length: ringsPerFigure }, () => pieces.add(buildRing)),
    );
    this.#loudSeconds = this.#rings.map(() => 0);
  }

  /**
   * @param unrest How badly he sleeps. With every level, he loses a letter.
   */
  showSleep(
    watchman: Watchman,
    unrest: Unrest | undefined,
    time: number,
    isCalm: boolean,
  ): void {
    watchman.findHead(head);
    const isAsleep = watchman.mood === "ASLEEP" && unrest !== undefined;
    this.#letters.forEach((letter, index) => {
      if (!isAsleep || index >= letterCount - unrest) return hidePiece(letter);
      const moving = isCalm ? 0.4 : time / riseSeconds;
      const share = (moving + index / letterCount) % 1;
      const shiver = isCalm ? 0 : unrest * 0.05 * Math.sin(time * 41 + index);
      letter.position.set(
        head.x + 0.5 + share * 0.75 + 0.14 * Math.sin(share * 9) + shiver,
        head.y + 0.45 + share * 1.35,
        head.z + 0.5,
      );
      letter.rotation.z = -0.2 + 0.25 * Math.sin(share * 7);
      const fade = 1 - MathUtils.smoothstep(share, 0.86, 1);
      letter.scale.setScalar((0.3 + share * 0.55) * fade);
    });
    const isDazed = watchman.mood === "DAZED";
    if (!isDazed) return hidePiece(this.#start);
    this.#start.position.set(head.x, head.y + 0.95, head.z + 0.2);
    const pop = MathUtils.smoothstep(watchman.secondsInMood, 0, 0.08);
    const tremble = isCalm ? 0 : 0.06 * Math.sin(time * 47);
    this.#start.scale.setScalar(pop * (1 + tremble));
    this.#start.rotation.z = tremble;
  }

  /** Above whoever he has just seen. */
  showAlarm(
    news: readonly NightNews[],
    pawns: readonly Pawn[],
    seenStep: number,
  ): void {
    const latest = news.findLast(
      ({ kind, step }) => kind === "CAUGHT" && step <= seenStep,
    );
    const age = latest ? (seenStep - latest.step) / stepsPerSecond : Infinity;
    const pawn = pawns[latest?.position ?? -1];
    if (!pawn || age > alarmSeconds) return hidePiece(this.#alarm);
    this.#alarm.position.set(pawn.x, pawn.y + 2.45, pawn.z + 0.2);
    const pop = 1 + 0.5 * Math.exp(-age * 12);
    const left =
      1 - MathUtils.smoothstep(age, alarmSeconds - 0.1, alarmSeconds);
    this.#alarm.scale.setScalar(pop * left);
    this.#alarm.rotation.z = 0.1 * Math.sin(age * 38) * Math.exp(-age * 4);
  }

  /** Rings around everybody who can be heard. */
  showSteps(pawns: readonly Pawn[], seconds: number): void {
    this.#rings.forEach((rings, position) => {
      const pawn = pawns[position];
      const isHeard = pawn !== undefined && pawn.y === 0 && isLoud(pawn);
      const before = this.#loudSeconds[position] ?? 0;
      this.#loudSeconds[position] = isHeard ? before + seconds : 0;
      rings.forEach((ring, index) => {
        const age = before - (index * ringSeconds) / ringsPerFigure;
        if (!isHeard || age < 0) return hidePiece(ring);
        const share = (age % ringSeconds) / ringSeconds;
        ring.position.set(pawn.x, 0.03, pawn.z);
        ring.scale.setScalar(0.55 + 0.75 * share);
        ring.scale.y = share < 0.85 ? 1 : 0;
      });
    });
  }
}

function buildLetter(letter: Thing): void {
  const shape: FlatPoint[] = [
    [-0.42, 0.5],
    [0.44, 0.46],
    [0.42, 0.24],
    [-0.06, -0.24],
    [0.46, -0.22],
    [0.44, -0.5],
    [-0.46, -0.46],
    [-0.44, -0.24],
    [0.02, 0.23],
    [-0.4, 0.24],
  ];
  addPart(letter, createCutout(shape), flat(palette.bone));
}

function starOf(points: number, outer: number, inner: number): FlatPoint[] {
  return Array.from({ length: points * 2 }, (_, corner) => {
    const angle = (corner / points) * Math.PI + 0.2;
    // Every other tip is shorter, or it would look like a cogwheel.
    const tip = corner % 4 === 0 ? outer : outer * 0.78;
    const reach = corner % 2 ? inner : tip;
    return [Math.cos(angle) * reach, Math.sin(angle) * reach] as const;
  });
}

/** Something woke him up, but he does not know yet what. */
function buildStart(mark: Thing): void {
  addPart(mark, createCutout(starOf(9, 0.62, 0.36)), flat(palette.orange));
  const hook: FlatPoint[] = [
    [-0.17, 0.12],
    [-0.13, 0.29],
    [0.06, 0.34],
    [0.19, 0.24],
    [0.18, 0.07],
    [0.06, -0.02],
    [0.05, -0.1],
    [-0.07, -0.1],
    [-0.06, 0.04],
    [0.05, 0.13],
    [0.04, 0.2],
    [-0.05, 0.19],
    [-0.07, 0.1],
  ];
  const ink = flat(palette.ink);
  addDecal(mark, createCutout(hook), ink, [0, 0, 0.02]);
  const dot: FlatPoint[] = [
    [-0.07, -0.16],
    [0.06, -0.15],
    [0.06, -0.28],
    [-0.08, -0.28],
  ];
  addDecal(mark, createCutout(dot), ink, [0, 0, 0.02]);
}

function buildAlarm(mark: Thing): void {
  addPart(mark, createCutout(starOf(11, 0.7, 0.44)), flat(palette.red));
  const paint = flat(palette.bone);
  for (const shape of [
    [
      [-0.14, 0.42],
      [0.15, 0.44],
      [0.08, -0.08],
      [-0.07, -0.08],
    ],
    [
      [-0.1, -0.17],
      [0.11, -0.16],
      [0.1, -0.36],
      [-0.1, -0.36],
    ],
  ] satisfies FlatPoint[][]) {
    addDecal(mark, createCutout(shape), paint, [0, 0, 0.02]);
  }
}

function buildRing(ring: Thing): void {
  const paint = flat(palette.bone, { isPulledForward: true });
  const shape = createRing(1, 0.045, 5, 20);
  layDown(addDecal(ring, shape, paint)).scale.z = 0.1;
}
