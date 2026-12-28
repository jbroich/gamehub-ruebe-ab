import { type Bone, type Object3D } from "three";
import { cel, flat } from "../ink/paint.ts";
import { palette } from "../ink/palette.ts";
import {
  addDecal,
  addGroup,
  addPart,
  addThing,
  layDown,
  type Thing,
} from "../ink/parts.ts";
import { chip, cloud, Debris, puff } from "../minigame/debris.ts";
import { hidePiece, type Pieces } from "../minigame/pieces.ts";
import {
  createBlock,
  createBox,
  createCloth,
  createCutout,
  createCylinder,
  createDisc,
  createRing,
  type FlatPoint,
} from "../shapes/geometries.ts";
import { createRandom } from "../shapes/random.ts";
import type { Spot } from "../../../shared/minigames/frying-pan.ts";

const colors = {
  iron: "#4a4456",
  ring: "#3b3646",
  wall: "#393444",
  ember: "#8f2a1c",
  red: "#d9431c",
  hot: "#ff8a1f",
  core: "#ffd23a",
  cold: "#7de8ff",
} as const;

/** How high the wall of the pan is. More would hide the feet in front. */
export const wallHeight = 0.42;
const blotchCount = 34;
const mostSpots = 3;

/** Everything of the pan that does not move on its own. */
export function buildPan(plan: Object3D, radius: number): void {
  const pan = addThing(plan);
  const floor = createDisc(radius + 0.05, 64);
  layDown(addPart(pan, floor, cel(colors.iron)));
  for (const share of [0.3, 0.58, 0.86]) {
    const ring = createRing(radius * share, 0.03, 4, 60);
    const paint = flat(colors.ring, { isPulledForward: true });
    layDown(addDecal(pan, ring, paint, [0, 0.004, 0])).scale.z = 0.1;
  }
  const wall = createCloth(
    [
      [radius, -0.02],
      [radius + 0.34, wallHeight],
      [radius + 0.5, wallHeight],
      [radius + 0.44, 0.1],
      [radius + 0.1, -0.5],
      [0.1, -0.5],
    ],
    0.0001,
  );
  addPart(pan, wall, cel(colors.wall));
  // To the back, where nobody plays. Whoever holds it has a cramp.
  const handle = addGroup(pan, [0, 0, 0]);
  handle.rotation.y = 0.62;
  const start = radius + 0.4;
  const neck = createBox(1.8, 0.26, 0.62, 0.08);
  addPart(handle, neck, cel(palette.iron), [start + 0.7, 0.3, 0]);
  const grip = createBox(5, 0.42, 0.86, 0.16);
  addPart(handle, grip, cel(palette.red), [start + 4, 0.42, 0]);
  for (const x of [1.9, 3.1]) {
    const bolt = createCylinder(0.13, 0.13, 0.5, 14);
    addPart(handle, bolt, cel(palette.bone), [start + x, 0.42, 0]);
  }
  for (const side of [-1, 1]) {
    const rivet = createCylinder(0.1, 0.1, 0.12, 12);
    const place = [radius + 0.6, wallHeight + 0.02, side * 0.2] as const;
    addPart(handle, rivet, cel(palette.bone), place);
  }
}

/** Heat, cool spots and whatever fat does when it gets too much. */
export class Heat {
  readonly #blotches: readonly { joint: Bone; x: number; z: number }[];
  readonly #ember: Bone;
  readonly #glow: Bone;
  readonly #bubbles: readonly { joint: Bone; beat: number }[];
  readonly #spots: readonly (readonly [Bone, Bone, Bone])[];
  readonly #fat: Debris;
  readonly #smoke: Debris;
  readonly #radius: number;
  #wasGlowing = false;

  constructor(pieces: Pieces, radius: number) {
    this.#radius = radius;
    const { between } = createRandom(23);
    this.#ember = pieces.add((piece) => {
      const paint = flat(colors.ember, { isPulledForward: true });
      layDown(addDecal(piece, createDisc(radius, 60), paint));
    });
    this.#blotches = Array.from({ length: blotchCount }, (_, index) => {
      // Like the seeds of a sunflower, so that they cover everything evenly.
      const reach = (radius - 0.5) * Math.sqrt((index + 0.5) / blotchCount);
      const angle = index * 2.39996;
      const size = between(0.8, 1.1);
      const joint = pieces.add((piece) => {
        const outer = flat(colors.red, { isPulledForward: true });
        const inner = flat(colors.hot, { isPulledForward: true });
        const shape = (scale: number) =>
          createCutout(createBlotch(size * scale, index));
        layDown(addDecal(piece, shape(1), outer));
        layDown(addDecal(piece, shape(0.55), inner, [0, 0.004, 0]));
      });
      return { joint, x: Math.cos(angle) * reach, z: Math.sin(angle) * reach };
    });
    this.#glow = pieces.add((piece) => {
      const paint = flat(colors.hot, { isPulledForward: true });
      layDown(addDecal(piece, createDisc(radius, 60), paint));
      const core = flat(colors.core, { isPulledForward: true });
      for (let cell = 0; cell < 24; cell++) {
        const reach = (radius - 0.55) * Math.sqrt((cell + 0.5) / 24);
        const angle = cell * 2.39996 + 1;
        const shape = createCutout(createBlotch(between(0.26, 0.5), cell));
        layDown(
          addDecal(piece, shape, core, [
            Math.cos(angle) * reach,
            0.004,
            Math.sin(angle) * reach,
          ]),
        );
      }
    });
    this.#bubbles = Array.from({ length: 16 }, () => {
      const reach = (radius - 0.5) * Math.sqrt(between(0.02, 1));
      const angle = between(0, 2 * Math.PI);
      const joint = pieces.add((piece) => {
        const paint = flat(palette.lampCore, { isPulledForward: true });
        const ring = createRing(between(0.1, 0.2), 0.03, 4, 14);
        layDown(addDecal(piece, ring, paint)).scale.z = 0.1;
      });
      joint.position.set(
        Math.cos(angle) * reach,
        0.05,
        Math.sin(angle) * reach,
      );
      return { joint, beat: between(0, 6) };
    });
    // One set for every number of figures that fit in.
    this.#spots = Array.from({ length: mostSpots }, () => {
      const [one, two, three] = [1, 2, 3].map((room) =>
        pieces.add((piece) => buildSpot(piece, room)),
      );
      return [one, two, three] as [Bone, Bone, Bone];
    });
    this.#fat = new Debris(pieces, {
      shapes: [
        puff(0.09, "#ffd23a"),
        puff(0.06, "#fff0a8"),
        puff(0.11, "#ff9a1f"),
      ],
      count: 44,
      life: 0.9,
      gravity: 14,
    });
    this.#smoke = new Debris(pieces, {
      shapes: [cloud(0.17, "#d8d0c4"), chip(0.08, 0.08, "#2a1a14")],
      count: 20,
      life: 0.8,
      gravity: -1.6,
      size: [0.6, 1.4],
    });
  }

  /** Where somebody burns their feet. */
  sizzle(x: number, z: number): void {
    this.#smoke.burst([x, 0.2, z], 4, [0, 1.6, 0.3], 1.2);
    this.#fat.burst([x, 0.1, z], 6, [0, 4, 0.3], 2.2);
  }

  show(
    {
      spots,
      heat,
      step,
    }: { spots: readonly Spot[]; heat: number; step: number },
    seconds: number,
    isCalm: boolean,
  ): void {
    const isGlowing = heat >= 1;
    const isEmber = !isGlowing && heat > 0.3;
    this.#ember.position.y = 0.008;
    this.#ember.scale.setScalar(isEmber ? 1 : 0);
    this.#glow.position.y = 0.02;
    this.#glow.scale.setScalar(isGlowing ? 1 : 0);
    this.#blotches.forEach(({ joint, x, z }, index) => {
      // One after the other, and each of them in jumps, as if it was drawn.
      const own = Math.min(1, Math.max(0, heat * 1.7 - (index % 7) * 0.1));
      const size = Math.ceil(own * 6) / 6;
      joint.position.set(x, 0.012 + (index % 5) * 0.0012, z);
      joint.scale.setScalar(isGlowing ? 0 : size);
    });
    for (const { joint, beat } of this.#bubbles) {
      const wave = (step * 0.045 + beat) % 1;
      const isThere = heat > 0.35 && !isCalm;
      joint.scale.setScalar(isThere ? 0.4 + wave : 0);
      if (wave > 0.85) hidePiece(joint);
    }
    this.#spots.forEach((variants, index) => {
      const spot = spots[index];
      variants.forEach((joint, variant) => {
        if (!spot || spot.room !== variant + 1) return hidePiece(joint);
        joint.position.set(spot.x, 0.03, spot.z);
        const pulse = isCalm || isGlowing ? 0 : 0.04 * Math.sin(step * 0.5);
        joint.scale.setScalar(1 + pulse);
      });
    });
    if (isGlowing && !this.#wasGlowing && seconds > 0) {
      for (let splash = 0; splash < 7; splash++) {
        const angle = splash * 2.4 + step;
        const reach = this.#radius * (0.25 + 0.1 * splash);
        const place = [Math.cos(angle) * reach, 0.1, Math.sin(angle) * reach];
        this.#fat.burst(place as [number, number, number], 5, [0, 4.6, 0], 2);
      }
    }
    this.#wasGlowing = isGlowing;
    this.#fat.advance(seconds);
    this.#smoke.advance(seconds);
  }
}

const spotRadii = [0.5, 0.7, 0.86] as const;
/** Whoever has one boot on it is safe, so the picture hardly shows more. */
const boots = 0.2;

/** Cool iron, a bright line around it, and a print for everybody who fits. */
function buildSpot(piece: Thing, room: number): void {
  const radius = (spotRadii[room - 1] ?? 0.5) + boots;
  const lay = (size: number, color: string, y: number) =>
    layDown(
      addDecal(
        piece,
        createDisc(size, 40),
        flat(color, { isPulledForward: true }),
        [0, y, 0],
      ),
    );
  lay(radius + 0.07, palette.ink, 0);
  lay(radius, colors.cold, 0.004);
  lay(radius - 0.12, "#2f4a5c", 0.008);
  const print = flat(colors.cold, { isPulledForward: true });
  const reach = room === 1 ? 0 : radius * 0.42;
  for (let pair = 0; pair < room; pair++) {
    const angle = (2 * Math.PI * pair) / room + (room === 2 ? 0 : -Math.PI / 2);
    for (const side of [-1, 1]) {
      const sole = layDown(
        addDecal(piece, createDisc(0.12, 12), print, [
          Math.cos(angle) * reach + side * 0.12,
          0.012,
          Math.sin(angle) * reach,
        ]),
      );
      sole.scale.set(0.62, 1.35, 1);
    }
  }
}

function createBlotch(size: number, seed: number): FlatPoint[] {
  const { between } = createRandom(300 + seed);
  const corners = 13;
  return Array.from({ length: corners }, (_, corner) => {
    const angle = (corner / corners) * 2 * Math.PI;
    const reach = size * between(0.82, 1.12);
    return [Math.cos(angle) * reach, Math.sin(angle) * reach] as const;
  });
}

/** Gas from below. The more, the later. */
export class Flames {
  readonly #flames: readonly { joint: Bone; angle: number }[];
  readonly #radius: number;

  constructor(pieces: Pieces, radius: number) {
    this.#radius = radius + 0.42;
    const count = 30;
    this.#flames = Array.from({ length: count }, (_, index) => ({
      joint: pieces.add((piece) => {
        const shape = (scale: number) =>
          createCutout(
            [
              [-0.2, 0],
              [-0.24, 0.3],
              [-0.05, 0.62],
              [0.02, 1],
              [0.16, 0.55],
              [0.24, 0.28],
              [0.18, 0],
            ].map(([x = 0, y = 0]) => [x * scale, y * scale] as const),
          );
        addPart(piece, shape(1.15), flat(palette.ink)).castShadow = false;
        addDecal(piece, shape(1), flat("#2c93b8"), [0, 0.03, 0.012]);
        addDecal(piece, shape(0.6), flat(colors.cold), [0, 0.03, 0.024]);
      }),
      angle: (index / count) * 2 * Math.PI,
    }));
  }

  /** They stand on the stove, whatever the pan does. */
  show(heat: number, time: number, isCalm: boolean): void {
    this.#flames.forEach(({ joint, angle }, index) => {
      const beat = isCalm ? 0 : Math.sin(time * 13 + index * 2.1);
      joint.position.set(
        Math.sin(angle) * this.#radius,
        -1.02,
        Math.cos(angle) * this.#radius,
      );
      joint.rotation.z = 0.12 * beat;
      const height = 0.62 + 0.5 * heat + 0.1 * beat;
      joint.scale.set(1, height, 1);
    });
  }
}

/** A frame of bars that carries the pan. */
export function buildBurner(plan: Object3D, radius: number): void {
  const burner = addThing(plan);
  const iron = cel(palette.rubber);
  const ring = createCylinder(radius + 0.7, radius + 0.7, 0.2, 48);
  addPart(burner, ring, cel(palette.iron), [0, -1.2, 0]);
  for (let bar = 0; bar < 8; bar++) {
    const angle = (bar / 8) * 2 * Math.PI;
    const arm = createBlock(1.4, 0.2, 0.2);
    const reach = radius + 0.3;
    const part = addPart(burner, arm, iron, [
      Math.cos(angle) * reach,
      -0.66,
      Math.sin(angle) * reach,
    ]);
    part.rotation.y = -angle;
    const foot = createBlock(0.22, 0.6, 0.22);
    addPart(burner, foot, iron, [
      Math.cos(angle) * (reach + 0.6),
      -0.9,
      Math.sin(angle) * (reach + 0.6),
    ]);
  }
}
