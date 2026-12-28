import type { Bone, Group, Object3D } from "three";
import {
  bowLength,
  smugglerBoat,
} from "../../../shared/minigames/smuggler-boat.ts";
import { createHazardStripes } from "../district/props.ts";
import { cel, flat } from "../ink/paint.ts";
import { palette } from "../ink/palette.ts";
import { addDecal, addPart, addThing } from "../ink/parts.ts";
import type { Pieces } from "../minigame/pieces.ts";
import {
  createBall,
  createBox,
  createCutout,
  createCylinder,
  createPanel,
} from "../shapes/geometries.ts";

const { halfDepth, lock, wake } = smugglerBoat;
const pierDepth = 0.7;
const leafLength = halfDepth - pierDepth / 2;
/** Not quite along the wall, so that everybody still sees it. */
const widestAngle = 1.45;

/** The two piers of the lock. The gate between them belongs to `Lock`. */
export function buildPiers(canal: Object3D): void {
  for (const side of [-1, 1]) {
    const z = side * (halfDepth + 0.15);
    const pier = addThing(canal, [lock.x, 0, z]);
    const height = side < 0 ? 2.1 : 1.15;
    const stone = createBox(1.5, height, pierDepth, 0.05);
    addPart(pier, stone, cel("#7d8f8a"), [0, height / 2, 0]);
    const top = createBox(1.7, 0.18, pierDepth + 0.2, 0.04);
    addPart(pier, top, cel("#93a39a"), [0, height, 0]);
  }
}

/** A gate with two leaves, and a light that says whether it is worth it. */
export class Lock {
  readonly #leaves: readonly Bone[];
  readonly #lights: readonly Bone[];

  constructor(pieces: Pieces) {
    this.#leaves = [-1, 1].map((side) =>
      pieces.add((leaf) => buildLeaf(leaf, side)),
    );
    this.#leaves.forEach((leaf, index) => {
      leaf.position.set(lock.x, 0, (index === 0 ? -1 : 1) * leafLength);
    });
    const lightAt = (color: string, x: number) => {
      const light = pieces.add((piece) => {
        addPart(piece, createBall(0.2, 16, 12), flat(color));
      });
      light.position.set(lock.x + x, 2.5, -halfDepth - 0.15);
      return light;
    };
    this.#lights = [lightAt("#ff4a2a", -0.3), lightAt("#7fd13b", 0.3)];
  }

  /** @param share How far it is open, from 0 to 1. */
  show(share: number, beat: number): void {
    // Heavy at first, and then it swings by itself.
    const angle = widestAngle * share * share * (3 - 2 * share);
    const isMoving = share > 0 && share < 1;
    const shudder = isMoving ? 0.012 * Math.sin(beat * 40) : 0;
    this.#leaves.forEach((leaf, index) => {
      leaf.rotation.y = (index === 0 ? 1 : -1) * (angle + shudder);
    });
    const isRed = share < 1 && (share === 0 || Math.sin(beat * 18) > 0);
    this.#lights[0]?.scale.setScalar(isRed ? 1 : 0.45);
    this.#lights[1]?.scale.setScalar(share < 1 ? 0.45 : 1);
  }
}

const stripes = createHazardStripes(leafLength - 0.3, 0.24, 12);

/** From its hinge to the middle of the canal, made of planks. */
function buildLeaf(leaf: Group, side: number): void {
  const count = 7;
  const width = leafLength / count;
  for (let plank = 0; plank < count; plank++) {
    const board = createBox(0.16, 0.8, width - 0.03, 0.02);
    const color = plank % 2 ? palette.plank : palette.darkPlank;
    const z = -side * (plank + 0.5) * width;
    addPart(leaf, board, cel(color), [0, 0.36, z]);
  }
  const middle = (-side * leafLength) / 2;
  const beam = createBox(0.34, 0.16, leafLength - 0.04, 0.03);
  addPart(leaf, beam, cel(palette.oldWood), [0, 0.82, middle]);
  for (const face of [-1, 1]) {
    const board = createPanel(leafLength - 0.3, 0.24);
    const paint = cel("#ffffff", { drawing: stripes });
    const sign = addDecal(leaf, board, paint, [face * 0.09, 0.5, middle]);
    sign.rotation.y = (face * Math.PI) / 2;
  }
  const post = createCylinder(0.14, 0.14, 1.15, 12);
  addPart(leaf, post, cel(palette.iron), [0, 0.5, 0]);
}

const waveDistance = 1.5;
const waveCount = Math.floor(wake.to / waveDistance);

/** The water that comes along behind a boat, exactly where it helps. */
export class Trail {
  readonly #waves: readonly Bone[];

  constructor(pieces: Pieces) {
    this.#waves = Array.from({ length: waveCount }, () =>
      pieces.add(buildWave),
    );
  }

  /** @param strength From 0 to 1, how much there is of it. */
  show(x: number, z: number, strength: number, beat: number): void {
    // The waves come along, but not quite as fast as the boat.
    const shift = (beat * 1.1) % 1;
    this.#waves.forEach((wave, index) => {
      const place = index + shift;
      const share = place / waveCount;
      const width = Math.min(1, place * 1.4) * (1 - share * 0.25);
      const size = strength * width;
      const behind = bowLength + 0.2 + place * waveDistance;
      wave.position.set(x - behind, 0.012, z);
      wave.scale.set(size * (1 - share * 0.55), 1, size);
    });
  }
}

/** An arrow of foam that points to where the water goes. */
function buildWave(wave: Group): void {
  const foam = flat("#6fa9b8", { isPulledForward: true });
  const reach = wake.halfWidth * 0.94;
  for (const side of [-1, 1]) {
    const points = [
      [0.42, 0],
      [0.18, 0],
      [-0.52, side * reach],
      [-0.4, side * reach],
    ] as const;
    // Lying down, the second number is what is away from the camera.
    const outline = side > 0 ? points : points.toReversed();
    const arm = createCutout(outline.map(([x, y]) => [x, y]));
    addDecal(wave, arm, foam).rotation.x = -Math.PI / 2;
  }
}
