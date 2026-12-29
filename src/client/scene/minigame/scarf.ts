import { type Bone, type Group, MathUtils, Matrix4, Vector3 } from "three";
import type { TeamLook } from "../../minigames/team-looks.ts";
import { figureDesigns, type FigureName } from "../figures/cast.ts";
import type { Figure } from "../figures/figure.ts";
import { placeOn } from "../figures/wear.ts";
import type { Pull } from "../ink/joints.ts";
import { cel } from "../ink/paint.ts";
import { addPart } from "../ink/parts.ts";
import { createBall, createCone } from "../shapes/geometries.ts";
import { hidePiece, type Pieces } from "./pieces.ts";
import { girthAt, type ScarfFit, scarfFits } from "./scarf-fit.ts";
import { createStrip, createWrap } from "./scarf-shapes.ts";

/** An end of a scarf bends in this many places. */
const segmentCount = 4;
const stripeCount = 6;
const thickness = 0.06;
/** Between the body and the middle of the cloth, folds included. */
const room = 0.1;
const fringeLength = 0.13;
const fringeCount = 5;

/** How much the wind of running pulls, compared to the weight of the cloth. */
const windStrength = 0.42;
/** The wind does not start and stop at once. */
const windRate = 9;
const fastestWind = 11;
/** Cloth in the wind turns, or it would look like a stick from the side. */
const mostTwist = 0.9;
/** Nobody moves like that. Whoever does has been put somewhere else. */
const beamedSpeed = 40;

const up = new Vector3(0, 1, 0);

/**
 * Knitted at home, and it tells friend from foe in every game with teams. It
 * goes around the neck twice. One end hangs down below a knot in front, the
 * longer one over the shoulder behind. Both lie on the body and follow the wind.
 */
export class Scarf {
  readonly #wrap: Bone;
  readonly #ends: readonly [End, End];
  readonly #lastPlace = new Vector3();
  readonly #speed = new Vector3();
  readonly #wind = new Vector3();
  readonly #pull = new Vector3();
  readonly #undone = new Matrix4();
  #lastBeat: number | undefined;

  constructor(pieces: Pieces, name: FigureName, look: TeamLook) {
    const fit = scarfFits[name];
    const [front, back] = fit.lengths;
    const joints = pieces.addSupple([
      { joints: 1, build: (part) => buildWraps(part, name, fit, look) },
      endPlan(front, look),
      endPlan(back, look),
    ]);
    const [wrap = [], ...ends] = joints;
    this.#wrap = wrap[0] as Bone;
    this.#ends = [
      new End(name, ends[0] ?? [], fit.knotAt, front),
      new End(name, ends[1] ?? [], fit.backAt, back),
    ];
    this.#wrap.matrixAutoUpdate = false;
  }

  /** @param beat Runs evenly, in seconds. */
  wear(figure: Figure, beat: number): void {
    const seconds = Math.max(0, beat - (this.#lastBeat ?? beat));
    this.#lastBeat = beat;
    this.#feelWind(figure, seconds);
    if (!figure.object.visible) {
      for (const joint of [this.#wrap, ...this.#ends.flatMap((e) => e.joints)])
        vanish(joint);
      return;
    }
    const place = placeOn(figure, "chest", this.#wrap.matrix);
    this.#wrap.matrixWorldNeedsUpdate = true;
    this.#undone.copy(place).invert();
    this.#pull
      .copy(this.#wind)
      .multiplyScalar(-windStrength)
      .sub(up)
      .transformDirection(this.#undone);
    const flutter = Math.min(1, this.#wind.length() / 5);
    this.#ends[0].hang(place, this.#pull, beat, flutter);
    this.#ends[1].hang(place, this.#pull, beat + 0.4, flutter);
  }

  /** Whoever runs feels it, and whoever flies or falls as well. */
  #feelWind(figure: Figure, seconds: number): void {
    const { position, speed } = figure;
    const moved = this.#speed.copy(position).sub(this.#lastPlace);
    this.#lastPlace.copy(position);
    if (!seconds) return;
    moved.divideScalar(seconds);
    if (moved.length() > beamedSpeed) moved.setScalar(0);
    // On a belt, somebody runs without getting anywhere.
    if (Math.hypot(moved.x, moved.z) < speed) {
      const course = figure.object.rotation.y + figure.course;
      moved.x = Math.sin(course) * speed;
      moved.z = Math.cos(course) * speed;
    }
    moved.clampLength(0, fastestWind);
    this.#wind.lerp(moved, 1 - Math.exp(-windRate * seconds));
  }
}

function vanish(joint: Bone): void {
  hidePiece(joint);
  joint.updateMatrix();
  joint.matrixWorldNeedsUpdate = true;
}

/** Finds the middle of the body at this height, and what surrounds it. */
class Trunk {
  readonly #name: FigureName;

  constructor(name: FigureName) {
    this.#name = name;
  }

  /** Pushes a point out until cloth lies on the body instead of inside. */
  pushOut(point: Vector3, room: number): void {
    const { bendAt, depth } = figureDesigns[this.#name].body;
    const [x, z] = bendAt(point.y);
    const [across, forward] = [point.x - x, (point.z - z) / depth];
    const distance = Math.hypot(across, forward) || 0.001;
    const least = girthAt(this.#name, point.y) + room;
    if (distance >= least) return;
    point.x = x + (across / distance) * least;
    point.z = z + (forward / distance) * least * depth;
  }

  /** How much air is between a point and the body, or what is worn on it. */
  gapAt(point: Vector3): number {
    const { bendAt, depth } = figureDesigns[this.#name].body;
    const [x, z] = bendAt(point.y);
    const distance = Math.hypot(point.x - x, (point.z - z) / depth);
    return distance - girthAt(this.#name, point.y);
  }

  /** The point at this height that is as far outside as this. */
  placeAt(target: Vector3, angle: number, height: number, distance: number) {
    const { bendAt, depth } = figureDesigns[this.#name].body;
    const [x, z] = bendAt(height);
    return target.set(
      x + Math.sin(angle) * distance,
      height,
      z + Math.cos(angle) * distance * depth,
    );
  }

  /** Straight away from the body. */
  outsideOf(target: Vector3, point: Vector3): Vector3 {
    const [x, z] = figureDesigns[this.#name].body.bendAt(point.y);
    return target.set(point.x - x, 0, point.z - z).normalize();
  }
}

/** One end of the scarf, a chain of joints that hangs from the wrap. */
class End {
  readonly joints: readonly Bone[];
  readonly #trunk: Trunk;
  readonly #start = new Vector3();
  readonly #segment: number;
  readonly #across = new Vector3();
  readonly #outside = new Vector3();
  readonly #along = new Vector3();
  readonly #point = new Vector3();
  readonly #next = new Vector3();
  readonly #local = new Matrix4();

  constructor(
    name: FigureName,
    joints: readonly Bone[],
    angle: number,
    length: number,
  ) {
    this.joints = joints;
    for (const joint of joints) joint.matrixAutoUpdate = false;
    this.#segment = length / segmentCount;
    this.#trunk = new Trunk(name);
    const { height, radius, flare = 0 } = scarfFits[name];
    const distance = radius + flare + 0.13;
    this.#trunk.placeAt(this.#start, angle, height - 0.06, distance);
    this.#trunk.pushOut(this.#start, room);
  }

  /**
   * @param place Turns coordinates of the design into those of the scene.
   * @param pull Where weight and wind pull the cloth, in the design.
   * @param flutter From 0 for still air to 1.
   */
  hang(place: Matrix4, pull: Vector3, beat: number, flutter: number): void {
    const point = this.#point.copy(this.#start);
    const outside = this.#trunk.outsideOf(this.#outside, point);
    const across = this.#across.crossVectors(up, outside).normalize();
    this.joints.forEach((joint, segment) => {
      const along = this.#along.copy(pull);
      const wave = beat * 15 - segment * 1.3;
      const loose = (segment + 1) / segmentCount;
      along.addScaledVector(outside, flutter * loose * 0.42 * Math.sin(wave));
      along.addScaledVector(
        across,
        flutter * loose * 0.2 * Math.sin(wave * 0.6),
      );
      along.normalize();
      // Cloth that is pulled into the body slides along it instead.
      const next = this.#next;
      for (let attempt = 0; attempt < 3; attempt++) {
        next.copy(point).addScaledVector(along, this.#segment);
        this.#trunk.pushOut(next, room);
        along.copy(next).sub(point);
        if (along.lengthSq() < 1e-6) along.set(0, -1, 0);
        along.normalize();
      }
      const back = along.clone().negate();
      this.#outside.crossVectors(across, back).normalize();
      across.crossVectors(back, this.#outside).normalize();
      // Close to the body, one of its edges would cut into it.
      const freedom = MathUtils.smoothstep(this.#trunk.gapAt(next), room, 0.4);
      const twist = flutter * loose * freedom * mostTwist;
      this.#local
        .makeBasis(across, back, this.#outside)
        .setPosition(point)
        .multiply(twisted.makeRotationY(twist))
        .multiply(shiftUp.makeTranslation(0, segment * this.#segment, 0));
      joint.matrix.multiplyMatrices(place, this.#local);
      joint.matrixWorldNeedsUpdate = true;
      point.addScaledVector(along, this.#segment);
    });
  }
}

const shiftUp = new Matrix4();
const twisted = new Matrix4();

/** Two turns that cross each other, and the knot that holds them. */
function buildWraps(
  part: Group,
  name: FigureName,
  { height, radius, flare = 0, knotAt }: ScarfFit,
  look: TeamLook,
): void {
  const { bendAt, depth } = figureDesigns[name].body;
  const [x, z] = bendAt(height);
  const shared = { depth: Math.min(1, depth + 0.05), thickness: 0.065 };
  const lower = createWrap({
    ...shared,
    ...{ radius: radius + 0.03 + flare, slant: 0.05, highestAt: 2.2, sag: 0.1 },
    ...{ halfHeight: 0.125, shift: 0.4 },
  });
  addPart(part, lower, cel(look.stripe), [x, height - 0.07, z]);
  const upper = createWrap({
    ...shared,
    ...{ radius: radius + 0.01, slant: 0.06, highestAt: -2, sag: 0.05 },
    ...{ halfHeight: 0.115, shift: 2.6 },
  });
  addPart(part, upper, cel(look.main), [x, height + 0.07, z]);
  const knot = createBall(0.15, 12, 9);
  const place = new Trunk(name).placeAt(
    new Vector3(),
    knotAt,
    height - 0.05,
    radius + flare + 0.15,
  );
  const tied = addPart(part, knot, cel(look.main), place.toArray());
  tied.rotation.set(0.15, knotAt, 0.35);
  tied.scale.set(1.05, 0.95, 0.7);
}

/** Striped across like every scarf in a stadium, with fringes at the bottom. */
function endPlan(length: number, look: TeamLook) {
  const segment = length / segmentCount;
  const cloth = length - fringeLength;
  const widthAt = (down: number) => 0.2 + 0.14 * Math.min(1, down / 0.35);
  return {
    joints: segmentCount,
    gripAt: ({ y }: Vector3): readonly Pull[] => {
      const middle = -y / segment - 0.5;
      const upper = Math.min(segmentCount - 1, Math.max(0, Math.floor(middle)));
      const lower = Math.min(segmentCount - 1, upper + 1);
      const share = Math.min(1, Math.max(0, middle - upper));
      return [
        [upper, 1 - share],
        [lower, share],
      ];
    },
    build: (part: Group) => {
      for (let stripe = 0; stripe < stripeCount; stripe++) {
        const color = stripe % 2 ? look.main : look.stripe;
        const strip = createStrip({
          from: (cloth * stripe) / stripeCount,
          to: (cloth * (stripe + 1)) / stripeCount,
          ...{ widthAt, thickness },
        });
        addPart(part, strip, cel(color));
      }
      const width = widthAt(cloth);
      for (let thread = 0; thread < fringeCount; thread++) {
        const across = ((thread + 0.5) / fringeCount - 0.5) * width;
        const fringe = createCone(0.034, fringeLength * 1.15, 5);
        const y = -cloth - fringeLength * 0.42;
        const place = [across, y, 0] as const;
        const paint = cel(thread % 2 ? look.stripe : look.main);
        addPart(part, fringe, paint, place).rotation.x = Math.PI;
      }
    },
  };
}
