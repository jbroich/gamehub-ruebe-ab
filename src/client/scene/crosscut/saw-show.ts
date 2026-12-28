import type { Bone } from "three";
import {
  crosscut,
  findTurn,
  type Saw,
  type Side,
} from "../../../shared/minigames/crosscut.ts";
import { stepsPerSecond } from "../../../shared/movement.ts";
import { cel, flat } from "../ink/paint.ts";
import { palette } from "../ink/palette.ts";
import { addPart, type Thing } from "../ink/parts.ts";
import { Debris, puff } from "../minigame/debris.ts";
import { hidePiece, type Pieces } from "../minigame/pieces.ts";
import {
  createBox,
  createCutout,
  createCylinder,
  createSlab,
  type FlatPoint,
} from "../shapes/geometries.ts";
import { bladeReach, handleX, pumpkinRadius, stationOf } from "./measures.ts";

/** Between a handle and the pumpkin, the blade can bend in the middle. */
const segmentLength = 0.3;
const middleLength = 2 * (handleX - 2 * segmentLength) + 0.06;
const bladeHeight = 0.17;
const mostBend = 0.85;
/** How quickly the blade gets where it should be, per second. */
const eagerness = 38;

type Mood = "CALM" | "READY" | "FIGHTING";
const handleColors: Readonly<Record<Mood, string>> = {
  CALM: "#8a5a33",
  READY: palette.acid,
  FIGHTING: "#e8321e",
};
const moods = Object.keys(handleColors) as Mood[];

/** The saw of a team, and everything that flies out of the cut. */
export class SawShow {
  readonly #team: number;
  readonly #middle: Bone;
  /** From the handle inwards, first those on the left. */
  readonly #segments: readonly (readonly [outer: Bone, inner: Bone])[];
  readonly #handles: readonly Readonly<Record<Mood, Bone>>[];
  readonly #trouble: Bone;
  readonly #chips: Debris;
  #blade: number | undefined;
  #way = 0;

  constructor(pieces: Pieces, team: number) {
    this.#team = team;
    this.#middle = pieces.add((piece) => buildBlade(piece, middleLength));
    this.#segments = [0, 1].map(() => [
      pieces.add((piece) => buildBlade(piece, segmentLength + 0.02)),
      pieces.add((piece) => buildBlade(piece, segmentLength + 0.02)),
    ]);
    this.#handles = [0, 1].map(() => {
      const [CALM, READY, FIGHTING] = moods.map((mood) =>
        pieces.add((piece) => buildHandle(piece, handleColors[mood])),
      ) as [Bone, Bone, Bone];
      return { CALM, READY, FIGHTING };
    });
    this.#trouble = pieces.add(buildTrouble);
    this.#chips = new Debris(pieces, {
      shapes: [puff(0.045, "#f6b04c"), puff(0.06, "#ee8230")],
      count: 22,
      life: 0.6,
      gravity: 11,
    });
  }

  /** Where the blade is shown, from -1 to 1. */
  get blade(): number {
    return this.#blade ?? 1;
  }

  /** @param step With fractions, because the saw is known once per step. */
  show(saw: Saw, step: number, seconds: number, isCalm: boolean): void {
    const goal = saw.blade - saw.speed * (1 - (step - Math.floor(step)));
    const before = this.#blade ?? goal;
    const share = 1 - Math.exp(-eagerness * seconds);
    const blade = Math.min(1, Math.max(-1, before + (goal - before) * share));
    this.#blade = blade;

    const x = stationOf(this.#team) + blade * bladeReach;
    const y = crosscut.sawY;
    const isJammed = saw.jamSteps > 0;
    const age = (crosscut.jamSteps - saw.jamSteps) / stepsPerSecond;
    const tremble =
      isJammed && !isCalm ? 0.02 * Math.sin(age * 90) * Math.exp(-age * 3) : 0;
    const isApart = saw.depth >= 1;
    this.#middle.position.set(x, y + tremble, 0);
    const bend = saw.bend * mostBend;
    const lift = Math.sin(bend) * segmentLength;
    this.#segments.forEach(([outer, inner], index) => {
      const side = index === 0 ? -1 : 1;
      const end = x + side * handleX;
      const half = (Math.cos(bend) * segmentLength) / 2;
      outer.position.set(end - side * half, y + lift / 2 + tremble, 0);
      outer.rotation.z = -side * bend;
      inner.position.set(end - side * 3 * half, y + lift / 2 + tremble, 0);
      inner.rotation.z = side * bend;
      this.#showHandle(
        index,
        end,
        findMood(saw, index === 0 ? "LEFT" : "RIGHT"),
      );
    });
    this.#trouble.position.set(stationOf(this.#team), y - 0.05, 1.05);
    const size = isJammed ? Math.min(1, 0.55 + age * 5) : 0;
    this.#trouble.scale.setScalar(size);
    this.#trouble.rotation.z = isCalm ? 0 : 0.06 * Math.sin(age * 24);

    this.#way += isApart ? 0 : Math.abs(blade - before);
    if (this.#way > 0.34) {
      this.#way = 0;
      const side = Math.sign(blade - before) || 1;
      const from = stationOf(this.#team) + side * pumpkinRadius * 0.92;
      const count = saw.swing > 0.35 ? 4 : 2;
      this.#chips.burst([from, y, 0.12], count, [side * 1.1, 1.5, 0.9], 0.8);
    }
    this.#chips.advance(seconds);
  }

  #showHandle(index: number, x: number, shown: Mood): void {
    const handles = this.#handles[index];
    if (!handles) return;
    for (const mood of moods) {
      const handle = handles[mood];
      handle.position.set(x, crosscut.sawY, 0);
      if (mood === shown) handle.scale.setScalar(1);
      else hidePiece(handle);
    }
  }
}

/** Yellow for whoever has to pull next, and red if both do. */
function findMood(saw: Saw, side: Side): Mood {
  if (saw.jamSteps > 0 || saw.bend > 0.25) return "FIGHTING";
  return saw.depth < 1 && findTurn(saw) === side ? "READY" : "CALM";
}

function buildBlade(blade: Thing, length: number): void {
  const teeth = Math.max(3, Math.round(length / 0.1));
  const corners: FlatPoint[] = [
    [length / 2, bladeHeight / 2],
    [-length / 2, bladeHeight / 2],
  ];
  for (let tooth = 0; tooth < teeth; tooth++) {
    const from = -length / 2 + (tooth / teeth) * length;
    corners.push([from, -bladeHeight / 2 + 0.045]);
    corners.push([from + length / teeth / 2, -bladeHeight / 2 - 0.02]);
  }
  corners.push([length / 2, -bladeHeight / 2 + 0.045]);
  addPart(blade, createSlab(corners, 0.03), cel("#c3d0d6"), [0, 0, -0.015]);
}

function buildHandle(handle: Thing, color: string): void {
  addPart(handle, createCylinder(0.045, 0.045, 0.56, 12), cel(color));
  const steel = createBox(0.08, bladeHeight, 0.1, 0.015);
  addPart(handle, steel, cel(palette.iron), [0, 0, 0]);
}

/** Says that nothing works anymore, in the only language everybody speaks. */
function buildTrouble(trouble: Thing): void {
  const star = (radius: number): FlatPoint[] =>
    Array.from({ length: 22 }, (_, index) => {
      const angle = (index / 22) * Math.PI * 2;
      const reach = radius * (index % 2 === 0 ? 1 : 0.68);
      return [Math.cos(angle) * reach * 1.15, Math.sin(angle) * reach];
    });
  const parts = [
    [star(0.62), palette.ink, 0],
    [star(0.55), "#e8321e", 0.01],
  ] as const;
  for (const [corners, color, z] of parts) {
    addPart(trouble, createCutout(corners), flat(color), [0, 0, z]);
  }
  for (const turn of [-1, 1]) {
    const bar = createBox(0.52, 0.12, 0.02, 0.005);
    const part = addPart(trouble, bar, flat("#f4ead2"), [0, 0, 0.03]);
    part.rotation.z = turn * (Math.PI / 4);
  }
  trouble.traverse((part) => {
    part.castShadow = false;
  });
}
