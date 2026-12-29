import { type Bone, type Group, MathUtils, Vector3 } from "three";
import {
  departureSteps,
  findInsect,
  type Insect,
  type InsectKind,
  isCleaning,
} from "../../../shared/minigames/cake-guests.ts";
import { cel, flat, type Paint } from "../ink/paint.ts";
import { palette } from "../ink/palette.ts";
import { addPart, addRod } from "../ink/parts.ts";
import { hidePiece, type Pieces } from "../minigame/pieces.ts";
import {
  createBall,
  createCone,
  createCutout,
  createCylinder,
  type FlatPoint,
} from "../shapes/geometries.ts";

/** More of a kind than that never fly around at the same time. */
const counts: Readonly<Record<InsectKind, number>> = {
  FLY: 26,
  BLUEBOTTLE: 4,
  WASP: 6,
};

interface Body {
  readonly body: Bone;
  readonly wings: readonly [left: Bone, right: Bone];
  readonly hands: Bone;
}

const { sin, PI } = Math;

/** Everything with wings that wants a piece of the cake. */
export class InsectShow {
  readonly #bodies: ReadonlyMap<InsectKind, readonly Body[]>;

  constructor(pieces: Pieces) {
    const breed = (kind: InsectKind) =>
      Array.from({ length: counts[kind] }, () => createBody(pieces, kind));
    this.#bodies = new Map([
      ["FLY", breed("FLY")],
      ["BLUEBOTTLE", breed("BLUEBOTTLE")],
      ["WASP", breed("WASP")],
    ]);
  }

  /**
   * @param step In which everybody sees them.
   * @param fearOf From 0 to 1, how close a shadow is.
   */
  show(
    insects: readonly Insect[],
    step: number,
    fearOf: (insect: Insect) => number,
  ): void {
    for (const [kind, bodies] of this.#bodies) {
      const visible = insects.filter(
        (insect) => insect.kind === kind && findInsect(insect, step),
      );
      bodies.forEach((body, index) => {
        // The same one keeps its body, or it would twitch whenever one leaves.
        const insect = visible.find(({ id }) => id % bodies.length === index);
        if (insect) pose(body, insect, step, fearOf(insect));
        else hidePiece(body.body);
      });
    }
  }
}

function pose(
  { body, wings, hands }: Body,
  insect: Insect,
  step: number,
  fear: number,
): void {
  const place = findInsect(insect, step);
  if (!place) return hidePiece(body);
  const { id, kind, landsAt, leavesAt = Infinity } = insect;
  const isWasp = kind === "WASP";
  const { x, y, z, isFlying } = place;
  body.scale.setScalar(1);
  const seconds = step / 30;
  if (isFlying) {
    const next = findInsect(insect, step + 0.6) ?? place;
    const heading = Math.atan2(next.x - x, next.z - z);
    // A wasp goes in zigzags, and its legs hang down.
    const jitter = isWasp ? 0.09 * sin(step * 1.9 + id) : 0;
    body.position.set(x + jitter, y + 0.16 + 0.05 * sin(step * 0.9 + id), z);
    body.rotation.set(isWasp ? -0.55 : 0.15, heading, 0.25 * sin(step * 0.7));
    wings.forEach((wing, side) => {
      const sign = side === 0 ? -1 : 1;
      // Too fast to follow, so it only has to flicker.
      wing.rotation.set(0, -sign * 0.5, sign * (0.35 + 0.85 * sin(step * 2.6)));
    });
    hands.rotation.x = 0.5;
    return;
  }
  const isBusy = !isWasp && isCleaning(insect, step);
  const turn = id * 2.4 + 0.5 * sin(seconds * 0.8 + id);
  const shiver = fear * 0.05 * sin(step * 2.3);
  const settle = MathUtils.clamp((step - landsAt) / 5, 0, 1);
  body.position.set(x + shiver, 0.02 + 0.08 * (1 - settle), z);
  const isWary = !isBusy && !isWasp;
  body.rotation.set(
    isWasp ? 0.1 * sin(seconds * 9) : isWary ? -0.12 : 0.06,
    isWasp ? turn + 0.7 * sin(seconds * 2.2) : turn,
    0,
  );
  wings.forEach((wing, side) => {
    const sign = side === 0 ? -1 : 1;
    const flutter = isWasp ? 0.12 * sin(step * 1.7) : fear * sin(step * 2.2);
    wing.rotation.set(0, sign * 0.12, sign * (0.12 + 0.3 * flutter));
  });
  // Up in front of the face and down again, as every fly does.
  hands.rotation.x = isBusy ? 0.15 + 0.4 * sin(seconds * 26) : 0;
  hands.position.y = isBusy ? 0.1 : 0;
  if (step > leavesAt + departureSteps) hidePiece(body);
}

function createBody(pieces: Pieces, kind: InsectKind): Body {
  const builds = kind === "WASP" ? wasp : kind === "FLY" ? fly : bluebottle;
  const [body, left, right, hands] = pieces.addLinked([
    builds.body,
    (part) => builds.wing(part, -1),
    (part) => builds.wing(part, 1),
    builds.hands,
  ]) as [Bone, Bone, Bone, Bone];
  body.rotation.order = "YXZ";
  body.add(left, right, hands);
  const [x, y, z] = builds.shoulder;
  left.position.set(-x, y, z);
  right.position.set(x, y, z);
  hidePiece(body);
  return { body, wings: [left, right], hands };
}

interface Builds {
  readonly shoulder: readonly [number, number, number];
  body(part: Group): void;
  wing(part: Group, side: -1 | 1): void;
  hands(part: Group): void;
}

const dark = cel("#2b2433");
const eyes = cel("#d8341f");

function addLegs(
  part: Group,
  paint: Paint,
  list: readonly (readonly [z: number, reach: number, foot: number])[],
  height: number,
  thickness: number,
): void {
  for (const side of [-1, 1]) {
    for (const [z, reach, foot] of list) {
      const hip = new Vector3(side * 0.08, height, z);
      const knee = new Vector3(side * reach * 0.7, height + 0.1, z + foot / 2);
      const toe = new Vector3(side * reach, 0, z + foot);
      addRod(part, hip, knee, thickness, paint);
      addRod(part, knee, toe, thickness * 0.8, paint);
    }
  }
}

function addWing(
  part: Group,
  side: -1 | 1,
  long: number,
  wide: number,
  color: string,
): void {
  const corners: FlatPoint[] = [
    [0, 0.06],
    [wide * 0.55, -long * 0.25],
    [wide, -long * 0.7],
    [wide * 0.75, -long],
    [wide * 0.2, -long * 0.85],
    [-0.02, -long * 0.3],
  ];
  const cut = corners.map(([x, y]): FlatPoint => [side * x, y]);
  const wing = addPart(
    part,
    createCutout(side < 0 ? cut.toReversed() : cut),
    cel(color),
  );
  // Seen from above, y of the drawing is the way to the back.
  wing.rotation.x = PI / 2;
  wing.castShadow = false;
}

/** Small, grey, and always hungry. */
const fly: Builds = {
  shoulder: [0.07, 0.26, 0.06],
  body(part) {
    const rump = addPart(
      part,
      createBall(0.17, 14, 10),
      cel("#4a4356"),
      [0, 0.18, -0.16],
    );
    rump.scale.set(0.95, 0.85, 1.35);
    addPart(part, createBall(0.14, 12, 9), dark, [0, 0.2, 0.08]);
    addPart(part, createBall(0.11, 12, 8), dark, [0, 0.2, 0.24]);
    for (const side of [-1, 1]) {
      addPart(part, createBall(0.085, 10, 7), eyes, [side * 0.085, 0.24, 0.27]);
    }
    addLegs(
      part,
      dark,
      [
        [0.02, 0.28, 0.02],
        [-0.08, 0.27, -0.16],
      ],
      0.14,
      0.022,
    );
  },
  wing: (part, side) => addWing(part, side, 0.48, 0.22, "#c9dcdc"),
  hands(part) {
    addLegs(part, dark, [[0.14, 0.12, 0.2]], 0.13, 0.022);
  },
};

/** As fat as a plum, shiny, and worth three of the others. */
const bluebottle: Builds = {
  shoulder: [0.13, 0.5, 0.06],
  body(part) {
    const rump = addPart(
      part,
      createBall(0.33, 22, 14),
      cel("#1f86b0"),
      [0, 0.34, -0.24],
    );
    rump.scale.set(1.08, 0.95, 1.15);
    for (const [z, reach] of [
      [-0.12, 0.35],
      [-0.32, 0.34],
    ] as const) {
      const belt = createCylinder(reach, reach, 0.05, 22);
      const ring = addPart(part, belt, cel("#155d7d"), [0, 0.34, z]);
      ring.rotation.x = PI / 2;
      ring.scale.z = 0.92;
    }
    addPart(part, createBall(0.24, 16, 12), dark, [0, 0.36, 0.14]);
    addPart(part, createBall(0.19, 14, 10), dark, [0, 0.34, 0.38]);
    for (const side of [-1, 1]) {
      const eye = createBall(0.15, 14, 10);
      addPart(part, eye, cel(palette.orange), [side * 0.14, 0.42, 0.43]);
    }
    addPart(part, createCone(0.06, 0.2, 8), dark, [0, 0.16, 0.5]);
    addLegs(
      part,
      dark,
      [
        [0.06, 0.5, 0.04],
        [-0.1, 0.52, -0.2],
      ],
      0.24,
      0.036,
    );
  },
  wing: (part, side) => addWing(part, side, 0.72, 0.34, "#b8e0ea"),
  hands(part) {
    addLegs(part, dark, [[0.26, 0.2, 0.26]], 0.22, 0.036);
  },
};

/** Long and thin, striped, and with a sting that nobody can overlook. */
const wasp: Builds = {
  shoulder: [0.1, 0.42, 0.12],
  body(part) {
    const yellow = cel(palette.acid);
    const black = cel(palette.ink);
    // From the waist to the sting, one ring after the other.
    for (const [index, reach] of [0.12, 0.18, 0.2, 0.17, 0.11].entries()) {
      const ring = addPart(
        part,
        createBall(reach, 16, 10),
        index % 2 ? black : yellow,
        [0, 0.33 - index * 0.012, -0.16 - index * 0.13],
      );
      ring.scale.z = 0.75;
    }
    const sting = createCone(0.05, 0.3, 8);
    addPart(part, sting, black, [0, 0.27, -0.88]).rotation.x = -PI / 2;
    addPart(part, createBall(0.17, 14, 10), black, [0, 0.36, 0.12]);
    const face = createBall(0.16, 14, 10);
    addPart(part, face, yellow, [0, 0.37, 0.34]).scale.z = 0.8;
    for (const side of [-1, 1]) {
      const eye = createBall(0.085, 10, 8);
      addPart(part, eye, black, [side * 0.12, 0.42, 0.39]);
      const root = new Vector3(side * 0.05, 0.48, 0.4);
      const tip = new Vector3(side * 0.18, 0.66, 0.62);
      addRod(part, root, tip, 0.018, black);
    }
    addPart(part, createBall(0.05, 8, 6), flat("#fff6d0"), [0.03, 0.47, 0.43]);
    addLegs(
      part,
      black,
      [
        [0.04, 0.44, 0.02],
        [-0.06, 0.46, -0.24],
      ],
      0.28,
      0.024,
    );
  },
  wing: (part, side) => addWing(part, side, 0.78, 0.17, "#e9c98a"),
  hands(part) {
    addLegs(part, cel(palette.ink), [[0.2, 0.3, 0.24]], 0.26, 0.024);
  },
};
