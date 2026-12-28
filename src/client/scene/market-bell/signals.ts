import { type Bone, MathUtils } from "three";
import type { Signal } from "../../../shared/minigames/market-bell.ts";
import { cel, flat } from "../ink/paint.ts";
import { palette } from "../ink/palette.ts";
import { addDecal, addPart, type Thing } from "../ink/parts.ts";
import { hidePiece, type Pieces } from "../minigame/pieces.ts";
import {
  createBall,
  createBlock,
  createCutout,
  createCylinder,
  createRing,
  type FlatPoint,
} from "../shapes/geometries.ts";
import { addWord } from "./lettering.ts";
import { beamY, fakeX, frameZ } from "./measures.ts";

/** How long a noise is to be seen. The bell keeps ringing for a while. */
export const signalSeconds: Readonly<Record<Signal, number>> = {
  BELL: 1.3,
  PAN: 0.6,
  HORN: 0.6,
};

interface Instrument {
  /** Turns around the point from which it hangs. */
  readonly joint: Bone;
  /** What makes the noise visible: a shape and a word that nothing else has. */
  readonly noise: Bone;
  readonly noiseSize: number;
}

const hangY = beamY - 0.12;

/**
 * The bell and what only sounds similar. They differ in place, shape, movement,
 * noise and word, so nobody has to tell them apart by color.
 */
export class Instruments {
  readonly #instruments: Readonly<Record<Signal, Instrument>>;

  constructor(pieces: Pieces) {
    const hang = (x: number, build: (piece: Thing) => void): Bone => {
      const joint = pieces.add(build);
      joint.position.set(x, hangY, frameZ);
      return joint;
    };
    const paint = (
      [x, y, z]: readonly [number, number, number],
      build: (piece: Thing) => void,
    ): Bone => {
      const joint = pieces.add(build);
      joint.position.set(x, y, z);
      hidePiece(joint);
      return joint;
    };
    this.#instruments = {
      BELL: {
        joint: hang(0, buildBell),
        noise: paint([0, beamY - 1.1, frameZ - 0.55], buildBellNoise),
        noiseSize: 1,
      },
      PAN: {
        joint: hang(-fakeX, buildPan),
        noise: paint([-fakeX, beamY - 1.04, frameZ - 0.4], buildPanNoise),
        noiseSize: 1,
      },
      HORN: {
        joint: hang(fakeX, buildHorn),
        noise: paint([fakeX, beamY - 1, frameZ - 0.4], buildHornNoise),
        noiseSize: 1,
      },
    };
  }

  /**
   * @param signal What sounds, and for how long already.
   * @param time For everything that only moves for the atmosphere.
   */
  show(
    signal: { kind: Signal; seconds: number } | undefined,
    time: number,
    isCalm: boolean,
  ): void {
    for (const kind of ["BELL", "PAN", "HORN"] as const) {
      const { joint, noise, noiseSize } = this.#instruments[kind];
      const seconds = signal?.kind === kind ? signal.seconds : undefined;
      const breeze = isCalm
        ? 0
        : 0.03 * Math.sin(time * 1.3 + joint.position.x);
      if (seconds === undefined || seconds >= signalSeconds[kind]) {
        joint.rotation.z = breeze;
        joint.scale.setScalar(1);
        hidePiece(noise);
        continue;
      }
      const left = 1 - seconds / signalSeconds[kind];
      if (kind === "HORN") {
        // Somebody squeezes it, nothing swings.
        const squeeze = 0.16 * Math.abs(Math.sin(seconds * 16)) * left;
        joint.scale.set(1 + squeeze, 1 - squeeze * 0.4, 1 + squeeze);
        joint.rotation.z = breeze;
      } else {
        const reach = kind === "BELL" ? 0.55 : 0.34;
        const pace = kind === "BELL" ? 11 : 21;
        joint.rotation.z = reach * Math.sqrt(left) * Math.cos(seconds * pace);
      }
      // There at once, because every moment counts, and gone with a snap.
      const pop = 1 + 0.16 * Math.exp(-seconds * 9) * Math.cos(seconds * 26);
      const size = pop * MathUtils.smoothstep(left, 0, 0.16);
      noise.scale.set(noiseSize * size, noiseSize * size, 1);
      noise.rotation.z = isCalm ? 0 : 0.03 * Math.sin(seconds * 31);
    }
  }
}

function buildBell(bell: Thing): void {
  const brass = cel("#e2a62c");
  const light = cel("#f3c94e");
  const iron = cel(palette.iron);
  addPart(bell, createBlock(0.5, 0.16, 0.24), cel("#6b4529"), [0, -0.05, 0]);
  addPart(bell, createCylinder(0.07, 0.07, 0.2, 10), iron, [0, -0.2, 0]);
  addPart(bell, createCylinder(0.15, 0.31, 0.16, 28), brass, [0, -0.36, 0]);
  addPart(bell, createCylinder(0.31, 0.37, 0.4, 28), light, [0, -0.64, 0]);
  addPart(bell, createCylinder(0.37, 0.56, 0.3, 28), brass, [0, -0.99, 0]);
  addPart(bell, createCylinder(0.6, 0.62, 0.1, 28), light, [0, -1.18, 0]);
  const band = createCylinder(0.375, 0.38, 0.06, 28);
  addPart(bell, band, cel("#a8711a"), [0, -0.8, 0]);
  addPart(bell, createCylinder(0.04, 0.04, 0.3, 8), iron, [0, -1.25, 0]);
  addPart(bell, createBall(0.14, 16, 10), iron, [0, -1.42, 0]);
}

function buildPan(pan: Thing): void {
  const iron = cel("#4a4354");
  const steel = cel(palette.steel);
  addPart(pan, createRing(0.07, 0.022, 6, 14), steel, [0, -0.05, 0]);
  addPart(pan, createBlock(0.11, 0.52, 0.05), iron, [0, -0.36, 0]);
  const body = createCylinder(0.42, 0.36, 0.12, 28);
  addPart(pan, body, iron, [0, -0.98, 0]).rotation.x = Math.PI / 2;
  const inside = createCylinder(0.35, 0.35, 0.02, 28);
  const middle = addPart(pan, inside, cel("#6d6478"), [0, -0.98, 0.065]);
  middle.rotation.x = Math.PI / 2;
  // Too many hits have left their marks.
  for (const [x, y] of [
    [-0.12, -0.9],
    [0.14, -1.06],
    [0.02, -1.14],
  ] as const) {
    const dent: FlatPoint[] = [
      [-0.07, 0],
      [0, 0.03],
      [0.07, 0],
      [0, -0.02],
    ];
    addDecal(pan, createCutout(dent), flat("#3a3340"), [x, y, 0.08]);
  }
}

function buildHorn(horn: Thing): void {
  const brass = cel("#d9a43a");
  addPart(
    horn,
    createCylinder(0.02, 0.02, 0.5, 8),
    cel(palette.iron),
    [0, -0.22, 0],
  );
  const place = (
    radii: readonly [number, number],
    length: number,
    x: number,
  ) => {
    const cylinder = createCylinder(radii[0], radii[1], length, 24);
    addPart(horn, cylinder, brass, [x, -0.72, 0]).rotation.z = Math.PI / 2;
  };
  // The funnel points to the middle, the ball away from it.
  place([0.34, 0.1], 0.34, -0.32);
  place([0.1, 0.07], 0.3, 0);
  place([0.38, 0.36], 0.06, -0.51);
  const rubber = createBall(0.24, 18, 12);
  addPart(horn, rubber, cel(palette.red), [0.36, -0.72, 0]).scale.x = 1.15;
}

function createStar(
  points: number,
  outer: number,
  inner: number,
  flatness = 1,
): FlatPoint[] {
  return Array.from({ length: points * 2 }, (_, corner) => {
    const angle = (corner / points) * Math.PI + 0.12;
    // Every other tip is shorter, or it would look like a cogwheel.
    const tip = corner % 4 === 0 ? outer : outer * 0.8;
    const reach = corner % 2 ? inner : tip;
    return [
      Math.cos(angle) * reach,
      Math.sin(angle) * reach * flatness,
    ] as const;
  });
}

/** A star that fills the middle of the picture. Nothing else is that large. */
function buildBellNoise(noise: Thing): void {
  addPart(noise, createCutout(createStar(13, 1.95, 1.05)), flat(palette.acid));
  const inner = createCutout(createStar(11, 1.35, 0.8));
  addDecal(noise, inner, flat(palette.lampCore), [0, 0, 0.01]);
  // Above the bell, because the heads of the two are below it.
  const style = { size: 0.62, color: palette.ink, paper: palette.acid };
  const center = [0, 0.92, 0.9] as const;
  const board = createCutout([
    [-1.22, -0.36],
    [1.2, -0.42],
    [1.27, 0.38],
    [-1.18, 0.42],
  ]);
  addPart(noise, board, flat(palette.acid), center);
  addWord(noise, "DONG!", style, [center[0], center[1], center[2] + 0.02]);
}

/** Splinters of a sound: short, hard, pointing away from the pan. */
function buildPanNoise(noise: Thing): void {
  const color = "#9fc4cf";
  for (let ray = 0; ray < 7; ray++) {
    const angle = Math.PI * (0.45 + (ray / 6) * 1.1);
    const [across, along] = [Math.cos(angle), Math.sin(angle)];
    const toPoint = (reach: number, side: number): FlatPoint => [
      across * reach - along * side,
      along * reach + across * side,
    ];
    const wedge = [toPoint(0.5, 0), toPoint(0.86, 0.09), toPoint(0.86, -0.09)];
    addPart(noise, createCutout(wedge), flat(color), [0, 0, 0.2]);
  }
  const board: FlatPoint[] = [
    [-0.66, -0.23],
    [0.64, -0.17],
    [0.6, 0.25],
    [-0.7, 0.19],
  ];
  addPart(noise, createCutout(board), flat(color), [-1.72, -0.1, 0.6]);
  const style = { size: 0.3, color: palette.ink, paper: color };
  addWord(noise, "KLONK", style, [-1.74, -0.09, 0.62]);
}

/** Round waves that come out of the funnel, and never a tip. */
function buildHornNoise(noise: Thing): void {
  const color = "#c79ae0";
  for (const [radius, width] of [
    [0.62, 0.07],
    [0.86, 0.09],
    [1.12, 0.11],
  ] as const) {
    const outer: FlatPoint[] = [];
    const inner: FlatPoint[] = [];
    for (let corner = 0; corner <= 10; corner++) {
      const angle = Math.PI * (0.8 + (corner / 10) * 0.4);
      outer.push([Math.cos(angle) * radius, Math.sin(angle) * radius]);
      const reach = radius - width;
      inner.unshift([Math.cos(angle) * reach, Math.sin(angle) * reach]);
    }
    const arc = createCutout([...outer, ...inner]);
    addPart(noise, arc, flat(color), [0.1, 0.12, 0.2]);
  }
  const board = Array.from({ length: 14 }, (_, corner) => {
    const angle = (corner / 14) * 2 * Math.PI;
    const bump = corner % 2 ? 1 : 0.88;
    return [
      Math.cos(angle) * 0.74 * bump,
      Math.sin(angle) * 0.36 * bump,
    ] as const;
  });
  addPart(noise, createCutout(board), flat(color), [1.76, -0.1, 0.6]);
  const style = { size: 0.3, color: palette.ink, paper: color };
  addWord(noise, "TRÖT", style, [1.76, -0.1, 0.62]);
}
