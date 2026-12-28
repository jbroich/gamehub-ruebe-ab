import { type Bone, Vector3 } from "three";
import {
  directionOf,
  dockOf,
  isRunningOut,
  joints,
  type Network,
  pipeBurst,
} from "../../../shared/minigames/pipe-burst.ts";
import { stepsPerSecond } from "../../../shared/movement.ts";
import { cel, flat } from "../ink/paint.ts";
import { palette } from "../ink/palette.ts";
import { addPart, layDown, type Thing } from "../ink/parts.ts";
import { hidePiece, type Pieces } from "../minigame/pieces.ts";
import {
  createBall,
  createBlock,
  createBox,
  createCone,
  createCylinder,
  createRing,
  createSlab,
  createTube,
} from "../shapes/geometries.ts";
import {
  fall,
  findDrain,
  gutter,
  rail,
  slot,
  tank,
  waterColors,
} from "./measures.ts";

const { pipeLength, pipeRadius } = pipeBurst;
/** How fast water runs, wherever that is. In meters per second. */
const flowSpeed = 5.2;
const radius = pipeRadius - 0.03;

/** White arrows on the water, so that nobody needs its color. */
function buildChevron(piece: Thing): void {
  const chevron = createSlab(
    [
      [0, -0.2],
      [0.15, 0.02],
      [0.15, 0.17],
      [0, -0.05],
      [-0.15, 0.17],
      [-0.15, 0.02],
    ],
    0.02,
  );
  layDown(addPart(piece, chevron, flat(waterColors.foam)));
}

/** One of the heavy pipes, with the water in it. */
export class Pipe {
  static readonly #chevronCount = 4;
  static readonly #dropCount = 16;
  /** They dance where the water hits the ground. */
  static readonly #foamCount = 5;
  readonly #pipe: number;
  readonly #body: Bone;
  readonly #water: Bone;
  readonly #puddle: Bone;
  readonly #jet: Bone;
  readonly #chevrons: readonly Bone[];
  readonly #drops: readonly Bone[];

  constructor(pieces: Pieces, pipe: number) {
    this.#pipe = pipe;
    this.#body = pieces.add(buildPipe);
    this.#water = pieces.add((piece) => {
      const strip = createBlock(slot.width - 0.05, 0.03, 1);
      addPart(piece, strip, flat(waterColors.light), [0, 0, 0.5]);
    });
    this.#chevrons = Array.from({ length: Pipe.#chevronCount }, () =>
      pieces.add(buildChevron),
    );
    this.#puddle = pieces.add((piece) => {
      const disc = createCylinder(0.33, 0.33, 0.03, 26);
      addPart(piece, disc, flat(waterColors.light));
    });
    this.#drops = Array.from({ length: Pipe.#dropCount }, (_, drop) =>
      pieces.add((piece) => {
        const isFoam = drop < Pipe.#foamCount || drop % 3 === 0;
        const color = isFoam ? waterColors.foam : waterColors.light;
        addPart(piece, createBall(0.12, 12, 8), cel(color));
      }),
    );
    this.#jet = pieces.add(buildJet);
    const { x = 0, z = 0 } = joints[pipe] ?? {};
    this.#body.position.set(x, 0, z);
    this.#puddle.position.set(x, 0.74, z);
    this.#body.add(this.#water, this.#jet, ...this.#chevrons);
    this.#jet.position.set(0, radius, pipeLength - 0.05);
    this.#water.position.set(0, slot.y + 0.02, 0);
  }

  show({ swings, waters }: Network, step: number, isFed: boolean): void {
    const swing = swings[this.#pipe] ?? 0;
    const water = waters[this.#pipe] ?? 0;
    const direction = directionOf(swing);
    this.#body.rotation.y = Math.atan2(direction.x, direction.z);
    const front = Math.min(1, 2 * water) * (pipeLength + 0.06);
    if (front > 0.02) this.#water.scale.set(1, 1, front);
    else hidePiece(this.#water);
    this.#puddle.scale.setScalar(isFed ? 1 : 0);

    const seconds = step / stepsPerSecond;
    const space = pipeLength / Pipe.#chevronCount;
    this.#chevrons.forEach((chevron, index) => {
      const place = (index * space + seconds * flowSpeed) % pipeLength;
      const isWet = place > 0.45 && place < Math.min(front, pipeLength - 0.2);
      chevron.position.set(0, slot.y + 0.045, place);
      chevron.scale.setScalar(isWet ? 0.92 : 0);
    });
    this.#splash(swing, isRunningOut(water), seconds);
  }

  /** Far out of an open end, but only a bit into a drain. */
  #splash(swing: number, isWet: boolean, seconds: number): void {
    const { x: ahead, z: down } = directionOf(swing);
    const joint = joints[this.#pipe] ?? { x: 0, z: 0 };
    const isDocked = dockOf(swing) !== 0;
    const { reach } = pipeBurst.jet;
    if (!isWet) hidePiece(this.#jet);
    else if (isDocked) this.#jet.scale.set(0.5, 0.8, 0.12);
    else {
      const swell = Math.sin(seconds * 31);
      this.#jet.scale.set(1 + 0.1 * swell, 1 - 0.08 * swell, 1);
    }
    this.#drops.forEach((drop, index) => {
      if (!isWet) return hidePiece(drop);
      const isFoam = index < Pipe.#foamCount;
      const pace = isFoam || isDocked ? 3.1 : 1.8;
      const life = scatter(index, 1) + seconds * pace;
      const share = life % 1;
      // Every time around, a drop takes another way.
      const spread = 2 * scatter(index, 2 + Math.floor(life)) - 1;
      let [along, across, height, size] = [0, 0, 0, 0];
      if (isDocked) {
        along = 0.1 + 0.3 * share;
        across = 0.3 * spread;
        height = 0.3 + 0.5 * share * (1 - share) - 0.3 * share;
        size = 0.75;
      } else if (isFoam) {
        along = reach - 0.35 + 0.6 * scatter(index, 9 + Math.floor(life));
        across = 0.85 * spread * (0.5 + 0.5 * share);
        height = 1.5 * share * (1 - share);
        size = 1.35 - 0.7 * share;
      } else {
        along = share * (reach + 0.2);
        across = spread * (0.1 + 0.8 * share);
        height = 0.3 * (1 - share) + 2.5 * share * (1 - share);
        size = 0.65 + 0.3 * scatter(index, 3);
      }
      along += pipeLength;
      drop.position.set(
        joint.x + ahead * along + down * across,
        0.06 + height,
        joint.z + down * along - ahead * across,
      );
      drop.scale.setScalar(size);
    });
  }
}

/** From a hole down to the ground, one meter deep and one meter far. */
function buildLeak(piece: Thing): void {
  const strand = createTube(
    [
      new Vector3(0, 0, 0),
      new Vector3(0, -0.11, 0.33),
      new Vector3(0, -0.44, 0.67),
      new Vector3(0, -1, 1),
    ],
    { radius: 0.055, segments: 14, sides: 8 },
  );
  addPart(piece, strand, flat(waterColors.light));
}

/** Looks random, but is the same for every page. From 0 to 1. */
function scatter(index: number, turn: number): number {
  const wild = Math.sin(index * 12.9898 + turn * 78.233) * 43758.5453;
  return wild - Math.floor(wild);
}

/** Four strands that fan out until they hit the ground. */
function buildJet(piece: Thing): void {
  const { reach } = pipeBurst.jet;
  for (const [across, height, thickness, color] of [
    [-0.5, 0.42, 0.1, waterColors.light],
    [0.5, 0.42, 0.1, waterColors.light],
    [0.05, 0.62, 0.15, waterColors.light],
    [-0.14, 0.72, 0.05, waterColors.foam],
    [0.3, 0.6, 0.045, waterColors.foam],
  ] as const) {
    const strand = createTube(
      [
        new Vector3(0.12 * across, 0, 0),
        new Vector3(0.4 * across, height, reach * 0.33),
        new Vector3(0.75 * across, height * 0.8, reach * 0.68),
        new Vector3(across, -radius + 0.04, reach),
      ],
      { radius: thickness, segments: 18, sides: 8 },
    );
    addPart(piece, strand, flat(color));
  }
}

/** Cut open on top. Otherwise nobody would know where the water is. */
function buildPipe(piece: Thing): void {
  const copper = cel("#c8702e");
  const body = createCylinder(radius, radius, pipeLength, 26);
  addPart(piece, body, copper, [0, radius, pipeLength / 2]).rotation.x =
    Math.PI / 2;
  const inside = createBlock(slot.width, 0.05, pipeLength + 0.02);
  addPart(piece, inside, cel("#2c1d1c"), [0, slot.y - 0.02, pipeLength / 2]);
  for (const side of [-1, 1]) {
    const edge = createBox(0.07, 0.09, pipeLength, 0.02);
    addPart(piece, edge, cel("#e08f45"), [
      side * (slot.width / 2 + 0.03),
      slot.y,
      pipeLength / 2,
    ]);
  }
  for (const z of [0.95, 1.9]) {
    const flange = createCylinder(radius + 0.05, radius + 0.05, 0.12, 26);
    addPart(piece, flange, cel(palette.iron), [
      0,
      radius - 0.03,
      z,
    ]).rotation.x = Math.PI / 2;
  }
  const mouth = createCylinder(radius + 0.09, radius + 0.05, 0.2, 26);
  addPart(piece, mouth, cel(palette.acid), [
    0,
    radius,
    pipeLength - 0.12,
  ]).rotation.x = Math.PI / 2;
  // The joint is a pot, into which the water falls.
  addPart(
    piece,
    createCylinder(0.42, 0.48, 0.6, 28),
    cel(palette.iron),
    [0, 0.3, 0],
  );
  const rim = createRing(0.4, 0.07, 8, 28);
  layDown(addPart(piece, rim, cel("#e08f45"), [0, 0.7, 0]));
  const inner = createCylinder(0.38, 0.38, 0.12, 26);
  addPart(piece, inner, cel("#2c1d1c"), [0, 0.64, 0]);
}

/** Where the water comes from. Travels along its rail. */
export class Spout {
  readonly #spout: Bone;
  readonly #stream: Bone;
  readonly #pointer: Bone;

  constructor(pieces: Pieces) {
    this.#spout = pieces.add((piece) => {
      const iron = cel(palette.iron);
      addPart(piece, createBox(0.62, 0.34, 0.42, 0.05), cel(palette.red));
      addPart(
        piece,
        createCylinder(0.17, 0.17, 0.72, 20),
        cel("#c8702e"),
        [0, -0.5, 0],
      );
      const mouth = createCylinder(0.2, 0.3, 0.26, 24);
      addPart(piece, mouth, iron, [0, -0.96, 0]);
    });
    this.#stream = pieces.add((piece) => {
      const column = createCylinder(0.17, 0.2, 1, 18);
      addPart(piece, column, flat(waterColors.light), [0, 0.5, 0]);
      const shine = createBlock(0.07, 1, 0.05);
      addPart(piece, shine, flat(waterColors.foam), [-0.04, 0.5, 0.18]);
    });
    this.#pointer = pieces.add((piece) => {
      const paint = cel(palette.acid);
      addPart(piece, createCone(0.36, 0.42, 4), paint).rotation.x = Math.PI;
      addPart(piece, createBox(0.2, 0.34, 0.2, 0.02), paint, [0, 0.36, 0]);
    });
  }

  show(
    place: number,
    pipe: number | undefined,
    next: number | undefined,
    step: number,
    isCalm: boolean,
  ): void {
    const x = xOfPlace(place);
    this.#spout.position.set(x, rail.y - 0.02, rail.z);
    if (pipe === undefined) hidePiece(this.#stream);
    else this.#stream.scale.set(1, fall.fromY - fall.toY + 0.1, 1);
    this.#stream.position.set(x, fall.toY, rail.z);
    if (next === undefined || Math.abs(next - place) < 0.4) {
      hidePiece(this.#pointer);
      return;
    }
    const hop = isCalm ? 0 : Math.abs(Math.sin(step * 0.16)) * 0.22;
    this.#pointer.scale.setScalar(1);
    this.#pointer.position.set(xOfPlace(next), 1.25 + hop, rail.z);
  }
}

function xOfPlace(place: number): number {
  const distance = (joints[1]?.x ?? 0) - (joints[0]?.x ?? 0);
  return (joints[0]?.x ?? 0) + place * distance;
}

/** The water of one team, from the drain into the tank and out of its holes. */
export class Supply {
  static readonly #chevronCount = 9;
  /** One above the other. Only those below the surface leak. */
  static readonly #holes = [0.3, 0.9, 1.5] as const;
  readonly #team: 0 | 1;
  readonly #side: -1 | 1;
  readonly #front: Bone;
  readonly #flank: Bone;
  readonly #pour: Bone;
  readonly #level: Bone;
  readonly #surface: Bone;
  readonly #chevrons: readonly Bone[];
  readonly #leaks: readonly Bone[];
  readonly #splashes: readonly Bone[];
  /** How wide the water in the gutter is, from 0 to 1. */
  #flow = 0;
  #startX = 0;

  constructor(pieces: Pieces, team: 0 | 1) {
    this.#team = team;
    this.#side = team === 0 ? -1 : 1;
    const water = flat(waterColors.light);
    this.#front = pieces.add((piece) => {
      addPart(piece, createBlock(1, 0.02, gutter.width - 0.08), water);
    });
    this.#flank = pieces.add((piece) => {
      const length = gutter.z - gutter.endZ;
      addPart(piece, createBlock(gutter.width - 0.08, 0.02, length), water);
    });
    this.#pour = pieces.add((piece) => {
      addPart(piece, createBlock(0.2, 1, 0.06), water, [0, 0.5, 0]);
    });
    this.#level = pieces.add((piece) => {
      const width = tank.width - 0.12;
      const content = createBlock(width, 1, tank.depth - 0.02);
      addPart(piece, content, cel(waterColors.dark), [0, 0.5, 0]);
    });
    this.#surface = pieces.add((piece) => {
      const width = tank.width - 0.12;
      addPart(
        piece,
        createBlock(width, 0.07, tank.depth),
        flat(waterColors.foam),
      );
    });
    this.#chevrons = Array.from({ length: Supply.#chevronCount }, () =>
      pieces.add(buildChevron),
    );
    this.#leaks = Supply.#holes.map(() => pieces.add(buildLeak));
    this.#splashes = Supply.#holes.map(() =>
      pieces.add((piece) => {
        addPart(piece, createBall(0.11, 10, 8), cel(waterColors.foam));
      }),
    );
  }

  show(network: Network, step: number, elapsed: number): void {
    const { swings, waters, tanks } = network;
    const source = joints.findIndex(
      (_, pipe) =>
        dockOf(swings[pipe] ?? 0) === this.#side &&
        isRunningOut(waters[pipe] ?? 0),
    );
    if (source >= 0) this.#startX = findDrain(source, this.#side).x;
    const share = 1 - Math.exp(-9 * elapsed);
    this.#flow += ((source >= 0 ? 1 : 0) - this.#flow) * share;
    const seconds = step / stepsPerSecond;
    const level = (tanks[this.#team] ?? 0) / 100;
    this.#showGutter(seconds);
    this.#showTank(level, seconds);
  }

  #showGutter(seconds: number): void {
    const side = this.#side;
    const isDry = this.#flow < 0.03;
    const { sideX, z, endZ } = gutter;
    const length = Math.abs(side * sideX - this.#startX);
    this.#front.position.set((side * sideX + this.#startX) / 2, 0.03, z);
    this.#flank.position.set(side * sideX, 0.032, (z + endZ) / 2);
    if (isDry) {
      hidePiece(this.#front);
      hidePiece(this.#flank);
    } else {
      this.#front.scale.set(length, 1, this.#flow);
      this.#flank.scale.set(this.#flow, 1, 1);
    }
    const space = 1.25;
    const whole = length + z - endZ;
    this.#chevrons.forEach((chevron, index) => {
      const place = index * space + ((seconds * flowSpeed) % space);
      if (isDry || place > whole - 0.2 || place < 0.2) {
        return hidePiece(chevron);
      }
      const isInFront = place < length;
      chevron.scale.setScalar(this.#flow * 1.1);
      // They point along z on their own.
      chevron.rotation.y = isInFront ? (side * Math.PI) / 2 : Math.PI;
      chevron.position.set(
        isInFront ? this.#startX + side * place : side * sideX,
        0.05,
        isInFront ? z : z - (place - length),
      );
    });
  }

  #showTank(level: number, seconds: number): void {
    const { fromY, toY, width, depth } = tank;
    const [x, z] = [this.#side * tank.x, tank.z];
    const height = level * (toY - fromY);
    const top = fromY + height;
    this.#level.position.set(x, fromY, z);
    if (height < 0.01) hidePiece(this.#level);
    else this.#level.scale.set(1, height, 1);
    this.#surface.position.set(x, top, z);
    this.#surface.scale.setScalar(height < 0.03 ? 0 : 1);
    const pourX = x - this.#side * (width / 2 - 0.32);
    this.#pour.position.set(pourX, top, z + depth / 2 - 0.09);
    if (this.#flow < 0.05) hidePiece(this.#pour);
    else this.#pour.scale.set(this.#flow, Math.max(0.01, toY - top), 1);

    Supply.#holes.forEach((above, hole) => {
      const [leak, splash] = [this.#leaks[hole], this.#splashes[hole]];
      if (!leak || !splash) return;
      const holeY = fromY + above;
      const pressure = top - holeY;
      if (pressure < 0.02) {
        hidePiece(leak);
        hidePiece(splash);
        return;
      }
      // The higher the water above a hole, the farther it squirts.
      const reach = 0.25 + 0.6 * Math.sqrt(pressure);
      const holeX = x + this.#side * (0.42 - hole * 0.27);
      const holeZ = z + depth / 2 - 0.02;
      leak.position.set(holeX, holeY, holeZ);
      leak.scale.set(1, holeY, reach);
      const hop = (seconds * 3.3 + hole * 0.37) % 1;
      splash.position.set(holeX, 0.06 + hop * (1 - hop), holeZ + reach);
      splash.scale.setScalar(1.25 - 0.7 * hop);
    });
  }
}
