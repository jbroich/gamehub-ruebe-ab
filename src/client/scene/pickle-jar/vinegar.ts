import { type Bone, type Object3D } from "three";
import { isLying } from "../../../shared/minigames/pickle-jar.ts";
import type { Pawn } from "../../../shared/movement.ts";
import { cel, flat } from "../ink/paint.ts";
import { palette } from "../ink/palette.ts";
import {
  addDecal,
  addPart,
  addThing,
  layDown,
  type Thing,
} from "../ink/parts.ts";
import { Debris, puff } from "../minigame/debris.ts";
import { hidePiece, type Pieces } from "../minigame/pieces.ts";
import {
  createBall,
  createCapsule,
  createCloth,
  createCutout,
  createCylinder,
  createDisc,
  createRing,
  type FlatPoint,
} from "../shapes/geometries.ts";
import { createRandom } from "../shapes/random.ts";
import { bottomY } from "./measures.ts";

export const colors = {
  surface: "#b3a02a",
  deep: "#6e6418",
  body: "#9a8a22",
  light: "#d9c94e",
  foam: "#f0e6ae",
} as const;

const strokeCount = 26;
const decorCount = 22;
const splashRingCount = 8;
const ringSeconds = 0.7;
/** How far a ring gets, compared to its size. */
const largestRing = 1.3;

/** What is below the surface, seen through the glass and from above. */
export function buildVinegar(plan: Object3D, radius: number): void {
  const ground = createDisc(radius, 48);
  layDown(addPart(plan, ground, cel(colors.deep), [0, bottomY, 0]));
  const back = createCloth(
    [
      [radius, bottomY],
      [radius, -0.02],
    ],
    Math.PI * 0.42,
  );
  addPart(plan, back, cel(colors.deep)).castShadow = false;
  // Whatever has always been at the bottom, and always will be.
  const { between } = createRandom(5);
  for (let gherkin = 0; gherkin < 7; gherkin++) {
    const angle = gherkin * 2.4;
    const reach = radius * (0.25 + 0.09 * gherkin);
    const thing = addThing(plan, [
      Math.cos(angle) * reach,
      -1.75,
      Math.sin(angle) * reach,
    ]);
    thing.rotation.set(Math.PI / 2, 0, between(0, 3));
    const body = createCapsule(0.4, 1.2, 14);
    addPart(thing, body, cel("#4c6a20")).castShadow = false;
  }
  const front = createCloth(
    [
      [radius + 0.02, bottomY],
      [radius + 0.02, 0],
    ],
    Math.PI * 0.42,
  );
  const wall = addPart(plan, front, cel(colors.body));
  wall.rotation.y = Math.PI;
  wall.castShadow = false;
  addSpices(plan, radius);
  const surface = createDisc(radius, 64);
  const murky = cel(colors.surface, { opacity: 0.8 });
  layDown(addDecal(plan, surface, murky));
  // The line all around, which something transparent does not have.
  const edge = createRing(radius, 0.035, 4, 72);
  const ink = flat(palette.ink, { isPulledForward: true });
  layDown(addDecal(plan, edge, ink));
}

/** Mustard seeds, rings of onion and dill, pressed against the glass. */
function addSpices(plan: Object3D, radius: number): void {
  const { between, pick } = createRandom(19);
  const at = (angle: number, y: number, thing: Thing) => {
    const reach = radius + 0.05;
    thing.position.set(Math.sin(angle) * reach, y, Math.cos(angle) * reach);
    thing.rotation.y = angle;
    return thing;
  };
  for (let seed = 0; seed < 44; seed++) {
    const thing = at(between(-1.2, 1.2), between(-1.7, -0.2), addThing(plan));
    const paint = flat(pick(["#e8c43a", "#e8c43a", "#7a3b1e"]));
    addDecal(thing, createDisc(between(0.05, 0.09), 9), paint);
  }
  for (let ring = 0; ring < 5; ring++) {
    const angle = -1 + ring * 0.5 + between(-0.12, 0.12);
    const thing = at(angle, between(-1.2, -0.6), addThing(plan));
    const size = between(0.24, 0.36);
    addDecal(thing, createRing(size, 0.045, 5), flat(palette.bone));
    addDecal(thing, createRing(size * 0.6, 0.03, 5), flat(palette.bone));
  }
  for (let dill = 0; dill < 6; dill++) {
    const angle = -0.85 + dill * 0.36 + between(-0.1, 0.1);
    const thing = at(angle, between(-1.5, -0.9), addThing(plan));
    thing.rotation.z = between(-0.7, 0.7);
    addDill(thing);
  }
}

function addDill(thing: Thing): void {
  const green = flat("#4f7a26");
  addDecal(thing, createLeaf(0.035, 1), green);
  for (let twig = 0; twig < 5; twig++) {
    for (const side of [-1, 1]) {
      const leaf = createLeaf(0.03, 0.42 - twig * 0.05);
      const decal = addDecal(thing, leaf, green, [0, -0.3 + twig * 0.17, 0]);
      decal.rotation.z = side * 0.9;
      decal.translateY(0.18);
    }
  }
}

function createLeaf(width: number, length: number) {
  return createCutout([
    [0, -length / 2],
    [width, 0],
    [0, length / 2],
    [-width, 0],
  ]);
}

interface Floating {
  readonly joint: Bone;
  readonly angle: number;
  readonly reach: number;
  readonly beat: number;
}

/** Strokes on the surface, and whatever small things swim on it. */
export class Surface {
  readonly #strokes: readonly Floating[];
  readonly #decor: readonly Floating[];
  readonly #collars: readonly Bone[];
  readonly #rings: { joint: Bone; age: number; size: number }[];
  readonly #drops: Debris;
  readonly #radius: number;
  #nextRing = 0;

  constructor(pieces: Pieces, radius: number, figureCount: number) {
    const { between, pick } = createRandom(31);
    this.#radius = radius;
    const createFloating = (
      build: (piece: Thing) => void,
      farthest: number,
    ): Floating => ({
      joint: pieces.add(build),
      angle: between(0, 2 * Math.PI),
      reach: farthest * Math.sqrt(between(0.04, 1)),
      beat: between(0, 6),
    });
    this.#strokes = Array.from({ length: strokeCount }, () => {
      const length = between(0.5, 1.3);
      const color = pick([colors.light, colors.light, "#8b7c1e"]);
      return createFloating((piece) => {
        const paint = flat(color, { isPulledForward: true });
        const shape: FlatPoint[] = [
          [-length / 2, 0],
          [0, 0.045],
          [length / 2, 0],
          [0, -0.03],
        ];
        layDown(addDecal(piece, createCutout(shape), paint));
      }, radius - 0.8);
    });
    this.#decor = Array.from({ length: decorCount }, (_, index) =>
      createFloating((piece) => buildDecor(piece, index), radius - 0.4),
    );
    this.#collars = Array.from({ length: figureCount }, () =>
      pieces.add((piece) => {
        const paint = flat(colors.foam, { isPulledForward: true });
        for (const [size, thickness] of [
          [0.56, 0.05],
          [0.74, 0.03],
        ] as const) {
          const ring = createRing(size, thickness, 4);
          layDown(addDecal(piece, ring, paint)).scale.z = 0.1;
        }
      }),
    );
    this.#rings = Array.from({ length: splashRingCount }, () => ({
      joint: pieces.add((piece) => {
        const paint = flat(colors.foam, { isPulledForward: true });
        const ring = createRing(1, 0.06, 4, 28);
        layDown(addDecal(piece, ring, paint)).scale.z = 0.1;
      }),
      age: Infinity,
      size: 1,
    }));
    this.#drops = new Debris(pieces, {
      shapes: [
        puff(0.1, colors.light),
        puff(0.07, colors.foam),
        puff(0.13, colors.surface),
      ],
      count: 60,
      life: 1.1,
      gravity: 15,
    });
  }

  splash(x: number, z: number, size: number): void {
    const ring = this.#rings[this.#nextRing];
    this.#nextRing = (this.#nextRing + 1) % splashRingCount;
    if (ring) {
      // Never beyond the glass, not even at its largest.
      const room = this.#radius - size * largestRing;
      const inward = Math.min(1, room / Math.max(0.01, Math.hypot(x, z)));
      ring.joint.position.set(x * inward, 0.03, z * inward);
      ring.age = 0;
      ring.size = size;
    }
    const count = Math.round(12 * size);
    this.#drops.burst([x, 0.1, z], count, [0, 4.2 * size, 0], 2.6 * size);
  }

  advance(
    pawns: readonly Pawn[],
    time: number,
    seconds: number,
    isCalm: boolean,
  ): void {
    const beat = isCalm ? 0 : time;
    const float = ({ joint, angle, reach, beat: own }: Floating, y: number) => {
      const turned = angle - beat * 0.11 * (1.4 - reach / 8);
      joint.position.set(
        Math.cos(turned) * reach,
        y + 0.02 * Math.sin(beat * 2 + own),
        -Math.sin(turned) * reach,
      );
      return turned;
    };
    for (const stroke of this.#strokes) {
      float(stroke, 0.02);
      const wave = 0.6 + 0.4 * Math.sin(beat * 1.2 + stroke.beat);
      stroke.joint.position.y = 0.012;
      stroke.joint.scale.set(wave, 1, 1);
    }
    for (const decor of this.#decor) {
      decor.joint.rotation.y = float(decor, 0.02) + decor.beat;
    }
    pawns.forEach((pawn, position) => {
      const collar = this.#collars[position];
      if (!collar) return;
      if (!isLying(pawn)) return hidePiece(collar);
      collar.position.set(pawn.x, 0.02, pawn.z);
      const pulse = 0.08 * Math.sin(beat * 7 + position * 2);
      collar.scale.setScalar(1 + pulse);
    });
    for (const ring of this.#rings) {
      ring.age += seconds;
      const share = ring.age / ringSeconds;
      if (share >= 1) hidePiece(ring.joint);
      else
        ring.joint.scale.setScalar(
          ring.size * (0.4 + (largestRing - 0.4) * share ** 0.6),
        );
    }
    this.#drops.advance(seconds);
  }
}

/** Peppercorns, mustard and rings of onion. */
function buildDecor(piece: Thing, index: number): void {
  if (index % 4 === 0) {
    const ring = createRing(0.24, 0.055, 6, 18);
    layDown(addPart(piece, ring, cel(palette.bone)));
  } else if (index % 4 === 1) {
    addPart(piece, createBall(0.1, 9, 7), cel("#5a2f1c"));
  } else {
    for (const [x, z] of [
      [0, 0],
      [0.2, 0.09],
      [0.08, -0.17],
    ] as const) {
      addPart(piece, createBall(0.075, 8, 6), cel("#e8c43a"), [x, 0, z]);
    }
  }
}

/** Runs out of a pipe above the rim, down to wherever the surface is. */
export class Pour {
  readonly #stream: Bone;
  readonly #foam: readonly Bone[];
  readonly #x: number;
  readonly #z: number;

  constructor(pieces: Pieces, x: number, z: number) {
    this.#x = x;
    this.#z = z;
    this.#stream = pieces.add((piece) => {
      const stream = createCylinder(0.2, 0.17, 1, 14);
      addPart(piece, stream, cel(colors.light), [0, 0.5, 0]);
    });
    this.#foam = [0, 1].map(() =>
      pieces.add((piece) => {
        for (const [dx, dz, size] of [
          [-0.26, 0.1, 0.19],
          [0.04, 0.22, 0.23],
          [0.3, 0.06, 0.17],
          [0, -0.12, 0.2],
        ] as const) {
          const ball = createBall(size, 9, 7);
          addPart(piece, ball, cel(colors.foam), [dx, 0, dz]);
        }
      }),
    );
  }

  /** @param top How high the end of the pipe is at the moment. */
  show(top: number, time: number, isOver: boolean): void {
    this.#stream.position.set(this.#x, 0, this.#z);
    this.#stream.scale.set(1, isOver ? 0 : top, 1);
    if (isOver) hidePiece(this.#stream);
    this.#foam.forEach((foam, index) => {
      foam.position.set(this.#x, 0.02, this.#z + 0.1);
      foam.rotation.y = index * 1.4;
      const beat = Math.sin(time * 9 + index * Math.PI);
      if (isOver) hidePiece(foam);
      else foam.scale.setScalar(0.95 + 0.2 * beat);
    });
  }
}
