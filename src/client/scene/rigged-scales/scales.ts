import { type Bone, MathUtils } from "three";
import {
  distort,
  type Fault,
  findWeight,
  isFilling,
  countHeld,
  readPointer,
  riggedScales as rules,
  type ScalesRound,
} from "../../../shared/minigames/rigged-scales.ts";
import type { Pawn } from "../../../shared/movement.ts";
import { angleOf } from "../../minigames/rigged-scales/flat-picture.ts";
import { cel, flat } from "../ink/paint.ts";
import { palette } from "../ink/palette.ts";
import { addDecal, addPart, type Thing } from "../ink/parts.ts";
import { hidePiece, type Pieces } from "../minigame/pieces.ts";
import {
  createBall,
  createBlock,
  createBox,
  createCutout,
  createCylinder,
  createDisc,
  createRing,
  type FlatPoint,
} from "../shapes/geometries.ts";
import {
  beamY,
  dialRadius,
  dialY,
  plateRadius,
  plateY,
  scaleX,
  scaleZ,
} from "./measures.ts";
import { findLampPlace } from "./shop.ts";

/** One dot for every 100 grams that something lies. */
const mostDots = 4;
const hangY = dialY - dialRadius - 0.18;
const faceZ = scaleZ + 0.17;
/** How long it takes until everybody sees the truth, in seconds. */
const truthSeconds = 0.55;

/** Everything about one scale that moves, except what lies on it. */
class Scale {
  readonly #plate: Bone;
  readonly #pointer: Bone;
  readonly #goal: Bone;
  readonly #star: Bone;
  readonly #lamps: readonly Bone[];
  readonly #stone: Bone;
  readonly #balloon: Bone;
  readonly #gum: Bone;
  readonly #dots: readonly Bone[];
  readonly #x: number;
  /** Since when the truth is out, in seconds. */
  #truth = 0;
  #shown = 0;

  constructor(pieces: Pieces, x: number) {
    this.#x = x + scaleX;
    this.#plate = pieces.add(buildPlate);
    this.#pointer = pieces.add(buildPointer);
    this.#goal = pieces.add(buildGoal);
    this.#star = pieces.add(buildStar);
    this.#lamps = Array.from({ length: rules.roundCount }, () =>
      pieces.add((lamp) => {
        addPart(lamp, createDisc(0.056, 14), flat(palette.acid));
      }),
    );
    this.#stone = pieces.add(buildStone);
    this.#balloon = pieces.add(buildBalloon);
    this.#gum = pieces.add(buildGum);
    this.#dots = Array.from({ length: mostDots }, () =>
      pieces.add((dot) => {
        addPart(dot, createDisc(0.055, 12), flat(palette.bone));
      }),
    );
  }

  /** How far the plate has tipped over, from 0 to 1. */
  tilt = 0;

  show(
    pawn: Pawn,
    round: ScalesRound,
    result: { isOver: boolean; isWinner: boolean; points: number },
    time: number,
    seconds: number,
    isCalm: boolean,
  ): void {
    const { isOver, isWinner, points } = result;
    this.#truth = isOver ? this.#truth + seconds : 0;
    const truth = MathUtils.smoothstep(this.#truth, 0.15, truthSeconds);
    const weight = findWeight(pawn, round);
    const hasCollapsed = weight === undefined;
    this.tilt = hasCollapsed ? Math.min(1, this.tilt + seconds * 5) : 0;

    const real = weight ?? rules.fullDial;
    const lie = hasCollapsed ? rules.fullDial : readPointer(pawn, round);
    const reading = lie + (real - lie) * truth;
    // A real pointer never jumps, it only hurries.
    const pace = round.fault.kind === "GUM" && !isOver ? 26 : 16;
    this.#shown += (reading - this.#shown) * (1 - Math.exp(-pace * seconds));
    if (countHeld(pawn) === 0 && !isOver) {
      const rest = distort(0, round.fault);
      if (this.#shown > rest + 1)
        this.#shown = Math.max(rest, this.#shown * 0.8);
    }
    const isBusy = isFilling(pawn);
    const tremble = isBusy && !isCalm ? 0.012 * Math.sin(time * 52) : 0;
    const x = this.#x;
    this.#pointer.position.set(x, dialY, faceZ + 0.02);
    this.#pointer.rotation.z = turnTo(this.#shown) + tremble;
    this.#goal.position.set(x, dialY, faceZ);
    this.#goal.rotation.z = turnTo(round.target);

    this.#plate.position.set(x, hangY, scaleZ);
    const swing = isBusy && !isCalm ? 0.025 * Math.sin(time * 19 + x) : 0;
    this.#plate.rotation.z = this.tilt * 0.75 + swing;

    this.#showFault(round.fault, truth, time, isCalm);
    this.#lamps.forEach((lamp, index) => {
      if (index >= points) return hidePiece(lamp);
      const [besides, above] = findLampPlace(index);
      lamp.position.set(x + besides, dialY + above, faceZ);
      lamp.scale.setScalar(1);
    });
    if (!isOver || !isWinner) return hidePiece(this.#star);
    const pop = MathUtils.smoothstep(this.#truth, truthSeconds, 0.75);
    this.#star.position.set(x, dialY, scaleZ - 0.16);
    this.#star.scale.setScalar(
      pop * (isCalm ? 1 : 1 + 0.05 * Math.sin(time * 9)),
    );
    this.#star.rotation.z = isCalm ? 0 : time * 0.7;
  }

  #showFault(fault: Fault, truth: number, time: number, isCalm: boolean): void {
    const x = this.#x;
    const isStone = fault.kind === "STONE" && truth < 1;
    const isBalloon = fault.kind === "BALLOON" && truth < 1;
    const sway = isCalm ? 0 : 0.04 * Math.sin(time * 2.1 + x);
    // Afterwards, the stone drops off and the balloon flies away.
    const stoneY = plateY - 0.42 - truth * truth * 0.4;
    const balloonY = 1.86 + truth * truth * 3;
    if (isStone) this.#stone.position.set(x, stoneY, scaleZ + 0.05);
    this.#stone.scale.setScalar(isStone ? 1 : 0);
    if (isBalloon) {
      this.#balloon.position.set(x - 0.56 + sway, balloonY, scaleZ + 0.1);
    }
    this.#balloon.scale.setScalar(isBalloon ? 1 : 0);
    const isStuck = fault.kind === "GUM" && truth < 0.5;
    this.#gum.position.set(x, dialY, faceZ + 0.035);
    this.#gum.scale.setScalar(isStuck ? 1 : 0);

    const count = isStone || isBalloon ? fault.grams / 100 : 0;
    this.#dots.forEach((dot, index) => {
      if (index >= count) return hidePiece(dot);
      const across = (index % 2) * 0.17 - 0.085;
      const row = Math.floor(index / 2);
      const down = count > 2 ? 0.085 - row * 0.17 : 0;
      const [baseX, baseY, z] = isStone
        ? [x, stoneY, scaleZ + 0.05 + 0.27]
        : [x - 0.56 + sway, balloonY, scaleZ + 0.1 + 0.29];
      dot.position.set(baseX + across, baseY + down, z);
      dot.scale.setScalar(1);
    });
  }
}

/** Angles of a canvas run clockwise, those of the scene do not. */
function turnTo(grams: number): number {
  return -angleOf(grams);
}

/** The scales of everybody. */
export class Scales {
  readonly #scales: readonly Scale[];
  readonly #ropes: readonly Bone[];

  constructor(
    pieces: Pieces,
    places: readonly {
      readonly x: number;
      readonly rope: { readonly x: number; readonly z: number };
    }[],
  ) {
    this.#scales = places.map(({ x }) => new Scale(pieces, x));
    this.#ropes = places.map(({ rope: { x, z } }) => {
      const rope = pieces.add(buildRope);
      rope.position.set(x, beamY + 0.5, z);
      return rope;
    });
  }

  tiltOf(position: number): number {
    return this.#scales[position]?.tilt ?? 0;
  }

  show(position: number, ...options: Parameters<Scale["show"]>): void {
    this.#scales[position]?.show(...options);
    const [pawn, , , , seconds] = options;
    const rope = this.#ropes[position];
    if (!rope) return;
    const isBusy = isFilling(pawn);
    const goal = beamY + (isBusy ? 0.05 : 0.5);
    rope.position.y += (goal - rope.position.y) * (1 - Math.exp(-18 * seconds));
  }
}

/** Comes down from the valve of the chute. */
function buildRope(rope: Thing): void {
  const hemp = cel("#d9b36c");
  const length = beamY - 0.55;
  const line = createCylinder(0.035, 0.035, length + 1, 8);
  addPart(rope, line, hemp, [0, (1 - length) / 2, 0]);
  const handle = createCylinder(0.075, 0.06, 0.2, 12);
  addPart(rope, handle, cel(palette.red), [0, -length, 0]);
}

/** Hangs from its origin, so that it can swing and tip over. */
function buildPlate(plate: Thing): void {
  const drop = hangY - plateY;
  const brass = cel("#d9a43a");
  const dish = createCylinder(plateRadius, plateRadius * 0.72, 0.1, 30);
  addPart(plate, dish, brass, [0, -drop, 0]);
  const rim = createRing(plateRadius, 0.028, 8, 30);
  const edge = addPart(plate, rim, cel("#f0c65a"), [0, -drop + 0.05, 0]);
  edge.rotation.x = Math.PI / 2;
  const steel = cel(palette.steel);
  for (const angle of [0.35, 2.45, 4.55]) {
    const [x, z] = [Math.cos(angle), Math.sin(angle)];
    const reach = plateRadius - 0.02;
    const length = Math.hypot(drop, reach);
    const chain = createCylinder(0.014, 0.014, length, 5);
    const part = addPart(plate, chain, steel, [
      (x * reach) / 2,
      -drop / 2,
      (z * reach) / 2,
    ]);
    const lean = Math.atan2(reach, drop);
    part.rotation.set(-z * lean, 0, x * lean);
  }
}

/** Points to the right without a turn, like an angle of 0. */
function buildPointer(pointer: Thing): void {
  const hand = createCutout([
    [-0.12, -0.035],
    [0.3, -0.022],
    [0.43, 0],
    [0.3, 0.022],
    [-0.12, 0.035],
  ]);
  addDecal(pointer, hand, flat(palette.ink));
  addPart(pointer, createDisc(0.065, 16), flat(palette.red), [0, 0, 0.012]);
}

/** A green edge to reach, and a red field behind it that costs double. */
function buildGoal(goal: Thing): void {
  const [inner, outer] = [dialRadius * 0.62, dialRadius * 0.98];
  const steps = 9;
  const reach = 0.62;
  const arc = (radius: number, angle: number): FlatPoint => [
    Math.cos(angle) * radius,
    Math.sin(angle) * radius,
  ];
  const angles = Array.from(
    { length: steps + 1 },
    (_, step) => (-reach * step) / steps,
  );
  const field = createCutout([
    ...angles.map((angle) => arc(outer, angle)),
    ...angles.toReversed().map((angle) => arc(inner, angle)),
  ]);
  addDecal(goal, field, flat("#e88a72"));
  const edge = createCutout([
    [dialRadius * 0.5, -0.02],
    [dialRadius * 1.0, -0.026],
    [dialRadius * 1.0, 0.026],
    [dialRadius * 0.5, 0.02],
  ]);
  addDecal(goal, edge, flat("#2f7f3a"), [0, 0, 0.006]);
  const flag = createCutout([
    [dialRadius + 0.02, 0],
    [dialRadius + 0.2, 0.1],
    [dialRadius + 0.2, -0.1],
  ]);
  addPart(goal, flag, flat(palette.leaf), [0, 0, 0.01]);
}

function buildStar(star: Thing): void {
  const points = 14;
  const shape = Array.from({ length: points * 2 }, (_, corner) => {
    const angle = (corner / points) * Math.PI;
    const reach = corner % 2 ? 0.74 : corner % 4 ? 0.9 : 1.04;
    return [Math.cos(angle) * reach, Math.sin(angle) * reach] as const;
  });
  addPart(star, createCutout(shape), flat(palette.acid));
}

function buildStone(stone: Thing): void {
  const rock = createBall(0.27, 7, 5);
  const part = addPart(stone, rock, cel("#6f7a80"));
  part.scale.set(1.12, 0.88, 0.95);
  const line = createCylinder(0.018, 0.018, 0.24, 6);
  addPart(stone, line, cel("#d9b36c"), [0, 0.3, 0]);
}

function buildBalloon(balloon: Thing): void {
  const skin = createBall(0.28, 20, 14);
  addPart(balloon, skin, cel(palette.red)).scale.y = 1.16;
  addPart(
    balloon,
    createBox(0.07, 0.06, 0.07, 0.02),
    cel("#8f1c10"),
    [0, -0.35, 0],
  );
  const line = createCylinder(0.012, 0.012, 0.86, 5);
  const part = addPart(balloon, line, cel(palette.bone), [0.12, -0.76, -0.04]);
  part.rotation.z = 0.28;
}

function buildGum(gum: Thing): void {
  const pink = cel("#ee7fae");
  const blob = addPart(gum, createBall(0.15, 12, 8), pink, [0.02, 0, 0]);
  blob.scale.set(1.2, 0.9, 0.4);
  for (const [x, y, turn, length] of [
    [0.16, 0.1, 0.5, 0.3],
    [-0.17, 0.06, -0.35, 0.28],
    [0.05, -0.17, 1.4, 0.24],
  ] as const) {
    const strand = createBlock(length, 0.05, 0.03);
    addPart(gum, strand, pink, [x, y, 0.01]).rotation.z = turn;
  }
}
