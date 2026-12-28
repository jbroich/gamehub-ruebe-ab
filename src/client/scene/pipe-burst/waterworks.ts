import { type Bone, MathUtils, Vector3 } from "three";
import {
  directionOf,
  pipeBurst,
  type Struggle,
  type Turn,
} from "../../../shared/minigames/pipe-burst.ts";
import { stepsPerSecond, type Pawn } from "../../../shared/movement.ts";
import { cel, flat } from "../ink/paint.ts";
import { palette } from "../ink/palette.ts";
import { addPart, layDown, type Thing } from "../ink/parts.ts";
import { hidePiece, type Pieces } from "../minigame/pieces.ts";
import {
  createBall,
  createBlock,
  createBox,
  createCutout,
  createCylinder,
  createRing,
  createSlab,
  createTube,
  type FlatPoint,
} from "../shapes/geometries.ts";
import {
  type Measures,
  pipeY,
  slot,
  tankLevels,
  waterColors,
} from "./measures.ts";

const { pipeRadius } = pipeBurst;
/** How fast water runs, wherever that is. In meters per second. */
const flowSpeed = 6;

/** White arrows on the water, so that nobody needs its color. */
function buildChevron(piece: Thing): void {
  const chevron = createSlab(
    [
      [0, -0.34],
      [0.24, 0.02],
      [0.24, 0.28],
      [0, -0.08],
      [-0.24, 0.28],
      [-0.24, 0.02],
    ],
    0.02,
  );
  layDown(addPart(piece, chevron, flat(waterColors.foam)));
}

type Strand = readonly [
  across: number,
  height: number,
  thickness: number,
  color: string,
];

/** Several strands that fan out on their way. Points along z, from the origin. */
function buildJet(
  strands: readonly Strand[],
  pathOf: (across: number, height: number) => readonly Vector3[],
): (piece: Thing) => void {
  return (piece) => {
    for (const [across, height, thickness, color] of strands) {
      const strand = createTube(pathOf(across, height), {
        radius: thickness,
        segments: 22,
        sides: 8,
      });
      addPart(piece, strand, flat(color));
    }
  };
}

const wideJet: readonly Strand[] = [
  [-0.75, 0.42, 0.17, waterColors.light],
  [0.75, 0.42, 0.17, waterColors.light],
  [-0.28, 0.66, 0.2, waterColors.light],
  [0.28, 0.66, 0.2, waterColors.light],
  [0, 0.86, 0.07, waterColors.foam],
  [0.5, 0.62, 0.06, waterColors.foam],
  [-0.5, 0.62, 0.06, waterColors.foam],
];

const fallTo = (reach: number) => (across: number, height: number) => [
  new Vector3(0.45 * across, 0, 0),
  new Vector3(0.6 * across, height, reach * 0.33),
  new Vector3(0.85 * across, height * 0.8, reach * 0.68),
  new Vector3(across, -pipeY + 0.04, reach),
];

/** The heavy pipe, and all the water that comes out of it. */
export class Pipe {
  static readonly #chevronCount = 5;
  static readonly #foamCount = 9;
  static readonly #burstCount = 3;
  readonly #measures: Measures;
  readonly #body: Bone;
  readonly #chevrons: readonly Bone[];
  readonly #jet: Bone;
  readonly #load: Bone;
  readonly #foams: readonly Bone[];
  readonly #bursts: readonly Bone[];

  constructor(pieces: Pieces, measures: Measures) {
    this.#measures = measures;
    const { pipeLength, joint, jetReach, tank } = measures;
    this.#body = pieces.add((piece) => buildPipe(piece, pipeLength));
    this.#body.position.set(joint.x, 0, joint.z);
    this.#chevrons = Array.from({ length: Pipe.#chevronCount }, () =>
      pieces.add(buildChevron),
    );
    this.#jet = pieces.add(buildJet(wideJet, fallTo(jetReach)));
    const end = directionOf(1);
    const distance = Math.hypot(
      tank.x - joint.x - pipeLength * end.x,
      tank.z - joint.z - pipeLength * end.z,
    );
    const top = tankLevels.toY - pipeY;
    this.#load = pieces.add(
      buildJet(wideJet, (across, height) => [
        new Vector3(0.5 * across, 0, 0),
        new Vector3(0.6 * across, top * 0.72 + height, distance * 0.3),
        new Vector3(0.6 * across, top * 1.18 + height, distance * 0.7),
        new Vector3(0.45 * across, top - 0.1, distance),
      ]),
    );
    this.#bursts = Array.from({ length: Pipe.#burstCount }, () =>
      pieces.add(buildJet(wideJet, fallTo(3.4))),
    );
    this.#foams = Array.from({ length: Pipe.#foamCount }, () =>
      pieces.add((piece) => {
        addPart(piece, createBall(0.2, 12, 8), cel(waterColors.foam));
      }),
    );
    this.#body.add(...this.#chevrons, this.#jet, this.#load, ...this.#bursts);
    for (const jet of [this.#jet, this.#load]) {
      jet.position.set(0, pipeY, pipeLength - 0.05);
    }
  }

  /** @param pressure From 1, and higher for every load that is worth more. */
  show(swing: number, turn: Turn, pressure: number, step: number): void {
    const { pipeLength } = this.#measures;
    const { x, z } = directionOf(swing);
    this.#body.rotation.y = Math.atan2(x, z);
    const seconds = step / stepsPerSecond;
    const isLoading = turn.state === "GUSHING";
    // The more pressure, the more it shakes.
    const swell = Math.sin(seconds * 31) * (0.05 + 0.04 * pressure);
    const width = 0.8 + 0.22 * pressure;
    if (isLoading) {
      hidePiece(this.#jet);
      this.#load.scale.set(width + swell, 1 + 0.3 * swell, 1);
    } else {
      hidePiece(this.#load);
      this.#jet.scale.set(width + swell, 1 - swell, 1);
    }
    const space = pipeLength / Pipe.#chevronCount;
    this.#chevrons.forEach((chevron, index) => {
      const place = (index * space + seconds * flowSpeed) % pipeLength;
      const isInside = place > 0.75 && place < pipeLength - 0.35;
      chevron.position.set(0, slot.y + 0.05, place);
      chevron.scale.setScalar(isInside ? 1 : 0);
    });
    this.#showBursts(turn);
    this.#showFoam(swing, isLoading, width, seconds);
  }

  /** The side of those who could not hold it does not hold either. */
  #showBursts({ state, age, side }: Turn): void {
    const share = state === "GUSHING" ? age / (0.85 * stepsPerSecond) : 1;
    const strength = share < 1 ? Math.sin(Math.PI * Math.sqrt(share)) : 0;
    const { pipeLength } = this.#measures;
    this.#bursts.forEach((burst, index) => {
      if (strength < 0.03) return hidePiece(burst);
      burst.position.set(0, pipeY, pipeLength * (0.36 + 0.25 * index));
      // Along the pipe, its left side is that of the positive x.
      burst.rotation.y = -(side * Math.PI) / 2;
      burst.scale.set(0.9, strength, strength);
    });
  }

  /** Dances where the water hits the ground, the wall or the tank. */
  #showFoam(
    swing: number,
    isLoading: boolean,
    width: number,
    seconds: number,
  ): void {
    const { joint, pipeLength, jetReach, wallZ, tank } = this.#measures;
    const { x: ahead, z: down } = directionOf(swing);
    const tipZ = joint.z + pipeLength * down;
    const reach = Math.min(jetReach, (tipZ - wallZ - 0.35) / -down);
    this.#foams.forEach((foam, index) => {
      const life = scatter(index, 1) + seconds * 3.1;
      const share = life % 1;
      const spread = 2 * scatter(index, 2 + Math.floor(life)) - 1;
      const hop = 4 * share * (1 - share);
      if (isLoading) {
        foam.position.set(
          Math.sign(swing) * tank.x + spread * 0.9,
          tankLevels.toY + 0.25 + 0.5 * hop,
          tank.z + 1.3 * scatter(index, 5 + Math.floor(life)),
        );
      } else {
        const along = pipeLength + reach - 0.3 * scatter(index, 7);
        const across = spread * width * (0.6 + 0.6 * share);
        foam.position.set(
          joint.x + ahead * along + down * across,
          0.1 + 0.7 * hop,
          joint.z + down * along - ahead * across,
        );
      }
      foam.scale.setScalar(1.4 - 0.8 * share);
    });
  }
}

/** Looks random, but is the same for every page. From 0 to 1. */
function scatter(index: number, turn: number): number {
  const wild = Math.sin(index * 12.9898 + turn * 78.233) * 43758.5453;
  return wild - Math.floor(wild);
}

/** Cut open on top. Otherwise nobody would know what is in it. */
function buildPipe(piece: Thing, length: number): void {
  const lay = (
    [from, to]: readonly [number, number],
    size: number,
    color: string,
  ) => {
    const part = createCylinder(size, size, to - from, 34);
    addPart(piece, part, cel(color), [0, pipeY, (from + to) / 2]).rotation.x =
      Math.PI / 2;
  };
  lay([0, length], pipeRadius, "#c8702e");
  const inside = createBlock(slot.width + 0.08, 0.16, length - 0.7);
  addPart(piece, inside, flat(waterColors.light), [
    0,
    slot.y - 0.05,
    length / 2 + 0.3,
  ]);
  for (const side of [-1, 1]) {
    const edge = createBox(0.11, 0.13, length - 0.7, 0.03);
    addPart(piece, edge, cel("#e08f45"), [
      side * (slot.width / 2 + 0.05),
      slot.y - 0.06,
      length / 2 + 0.3,
    ]);
  }
  for (const share of [0.38, 0.68]) {
    const at = share * length;
    lay([at - 0.09, at + 0.09], pipeRadius + 0.06, palette.iron);
  }
  lay([length - 0.3, length], pipeRadius + 0.11, palette.acid);
  // The joint, as thick as a tree.
  const pot = createCylinder(0.78, 0.86, 1.3, 34);
  addPart(piece, pot, cel(palette.iron), [0, 0.68, 0]);
  const rim = createRing(0.72, 0.08, 8, 30);
  layDown(addPart(piece, rim, cel(palette.acid), [0, 1.33, 0]));
  const lid = createCylinder(0.34, 0.4, 0.22, 24);
  addPart(piece, lid, cel(palette.red), [0, 1.44, 0]);
}

/** What one of the tanks has got so far. */
export class TankWater {
  readonly #level: Bone;
  readonly #surface: Bone;
  /** From 0 to 1, as it is shown. Rises as long as the water runs in. */
  #shown: number | undefined;

  constructor(pieces: Pieces, side: -1 | 1, { tank }: Measures) {
    const radius = tank.radius - 0.11;
    this.#level = pieces.add((piece) => {
      const content = createCylinder(radius, radius, 1, 40);
      addPart(piece, content, cel(waterColors.dark), [0, 0.5, 0]);
    });
    this.#surface = pieces.add((piece) => {
      const foam = createCylinder(radius + 0.02, radius + 0.02, 0.1, 40);
      addPart(piece, foam, flat(waterColors.foam));
    });
    this.#level.position.set(side * tank.x, tankLevels.fromY, tank.z);
    this.#surface.position.set(side * tank.x, 0, tank.z);
  }

  show(water: number, seconds: number): void {
    const goal = Math.min(1, water / pipeBurst.fullTank);
    const before = this.#shown ?? goal;
    // Faster if there is more of it, so that every load takes equally long.
    const pace = Math.max(0.16, (goal - before) * 1.8) * seconds;
    this.#shown = goal > before ? Math.min(goal, before + pace) : goal;
    const { fromY, toY } = tankLevels;
    const height = this.#shown * (toY - fromY);
    if (height < 0.02) {
      hidePiece(this.#level);
      hidePiece(this.#surface);
      return;
    }
    this.#level.scale.set(1, height, 1);
    this.#surface.scale.setScalar(1);
    this.#surface.position.y = fromY + height - 0.04;
  }
}

const star: readonly FlatPoint[] = Array.from({ length: 18 }, (_, corner) => {
  const angle = (corner / 18) * 2 * Math.PI;
  const radius = corner % 2 ? 0.42 : 0.85 + 0.2 * (corner % 4 ? 1 : 0);
  return [Math.sin(angle) * radius, Math.cos(angle) * radius] as const;
});
/** For so long after a ram, in steps. Counts down like `ramSteps`. */
const impactSteps = 7;

/** Where somebody has just rammed the pipe. */
export class Impacts {
  readonly #stars: readonly Bone[];

  constructor(pieces: Pieces, count: number) {
    this.#stars = Array.from({ length: count }, () =>
      pieces.add((piece) => {
        const front = createCutout(star);
        addPart(piece, front, flat(palette.acid));
        const core = addPart(piece, createCutout(star), flat("#ffffff"));
        core.scale.setScalar(0.55);
        core.position.z = 0.02;
      }),
    );
  }

  show(position: number, pawn: Pawn, struggle: Struggle, longest: number) {
    const bone = this.#stars[position];
    if (!bone) return;
    const age = longest - struggle.ramSteps;
    if (struggle.ramSteps <= 0 || age > impactSteps) return hidePiece(bone);
    const growth = MathUtils.smoothstep(age, -1, 3);
    bone.position.set(
      pawn.x + pawn.facingX * 0.5,
      1.55,
      pawn.z + pawn.facingZ * 0.4 + 0.45,
    );
    bone.rotation.set(-0.5, 0, position * 0.7);
    const shrink = 1 - age / (impactSteps + 1);
    bone.scale.setScalar(growth * shrink * (0.35 + 0.6 * struggle.ramStrength));
  }
}
