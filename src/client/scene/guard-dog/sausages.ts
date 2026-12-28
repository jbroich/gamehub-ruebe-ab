import { type Bone, MathUtils, Matrix4, Vector3 } from "three";
import {
  guardDog,
  type LooseSausage,
  type Yard,
} from "../../../shared/minigames/guard-dog.ts";
import type { Pawn } from "../../../shared/movement.ts";
import type { FigureName } from "../figures/cast.ts";
import type { Figure } from "../figures/figure.ts";
import { neckOf, placeOn } from "../figures/wear.ts";
import { cel } from "../ink/paint.ts";
import { addPart, type Thing } from "../ink/parts.ts";
import { hidePiece, type Pieces } from "../minigame/pieces.ts";
import { createBall, createTube } from "../shapes/geometries.ts";
import { crownRadius, crownY } from "./measures.ts";

const { clamp, lerp } = MathUtils;

/** From tip to tip. As large as an arm, because the evening is about them. */
const sausageLength = 0.74;
const sausageRadius = 0.165;
/** The string between two of them. */
const knot = 0.03;
const colors = ["#dd5a34", "#c8472b", "#e9764a"];
/** How far below the crown of its tree a sausage hangs. */
const stringLength = 0.16;
const gravity = 14;
const goldenAngle = 2.4;
/** Nobody has ever made a larger mess. */
const mostLoose = 24;
/** So long, what a dog has brought back flies to its tree. */
const returnSeconds = 0.4;
/** Behind whoever runs, the string never touches the ground quite like this. */
const trailY = 0.18;
/** So many of them fit next to each other in a barrow. */
const rowLength = 4;

interface Trail {
  readonly name: FigureName;
  readonly joints: readonly Bone[];
  /**
   * Where each of them begins and ends: from the chest over the shoulder, and
   * from there down the back to the last one.
   */
  readonly points: readonly Vector3[];
  isLying: boolean;
}

interface LooseView {
  readonly joint: Bone;
  sausage: LooseSausage | undefined;
}

/** Everything that the evening is about, wherever it is at the moment. */
export class Sausages {
  readonly #yard: Yard;
  readonly #hanging: readonly (readonly Bone[])[];
  readonly #piles: readonly (readonly Bone[])[];
  readonly #loose: readonly LooseView[];
  readonly #trails: readonly Trail[];
  readonly #returning: {
    joint: Bone;
    from: Vector3;
    to: Vector3;
    age: number;
  }[];
  readonly #body = new Matrix4();
  readonly #way = new Vector3();
  #time = 0;

  /** @param thieves Who carries them, in the order of their pawns. */
  constructor(pieces: Pieces, yard: Yard, thieves: readonly FigureName[]) {
    this.#yard = yard;
    const { trees, barrows, sausagesPerTree, goal } = yard.plan;
    let count = 0;
    const add = () => {
      const color = colors[count++ % colors.length] ?? "";
      const joint = pieces.add((piece) => buildSausage(piece, color));
      hidePiece(joint);
      return joint;
    };
    const addSome = (length: number) => Array.from({ length }, add);
    this.#hanging = trees.map(() => addSome(sausagesPerTree));
    this.#piles = barrows.map(() => addSome(goal + guardDog.mostLoot));
    this.#loose = addSome(mostLoose).map((joint) => ({
      joint,
      sausage: undefined,
    }));
    this.#trails = thieves.map((name) => ({
      name,
      joints: addSome(guardDog.mostLoot),
      points: Array.from(
        { length: guardDog.mostLoot + 1 },
        () => new Vector3(),
      ),
      isLying: false,
    }));
    this.#returning = addSome(6).map((joint) => ({
      joint,
      from: new Vector3(),
      to: new Vector3(),
      age: Infinity,
    }));
  }

  show(
    pawns: readonly Pawn[],
    step: number,
    seconds: number,
    isCalm: boolean,
  ): void {
    this.#time += seconds;
    this.#showTrees(pawns, isCalm);
    this.#showPiles();
    this.#showLoose(pawns, step);
    this.#showReturning(seconds);
  }

  #showTrees(pawns: readonly Pawn[], isCalm: boolean): void {
    const { trees } = this.#yard.plan;
    this.#hanging.forEach((joints, index) => {
      const tree = trees[index];
      if (!tree) return;
      const count = this.#yard.details.trees[index] ?? 0;
      // Whoever pulls at a tree makes all of it shake.
      const isShaken = pawns.some(
        (pawn, position) =>
          !this.#yard.isDog(position) &&
          (pawn.pullSteps ?? 0) > 0 &&
          this.#yard.findTree(pawn) === index,
      );
      const swing = isCalm ? 0 : isShaken ? 0.3 : 0.05;
      joints.forEach((joint, number) => {
        if (number >= count) return hidePiece(joint);
        // Whatever is left always hangs all around the tree.
        const angle = number * goldenAngle + index;
        const sway =
          swing * Math.sin(this.#time * (isShaken ? 17 : 2.1) + number * 1.7);
        const radius = crownRadius * (number % 2 ? 1 : 0.86);
        joint.position.set(
          tree.x + Math.sin(angle) * radius,
          crownY - stringLength - sausageLength / 2,
          tree.z + Math.cos(angle) * radius,
        );
        joint.rotation.order = "YXZ";
        joint.rotation.set(sway * 0.6, angle, sway);
        joint.scale.setScalar(1);
      });
    });
  }

  #showPiles(): void {
    const { barrows } = this.#yard.plan;
    this.#piles.forEach((joints, index) => {
      const barrow = barrows[index];
      if (!barrow) return;
      const count = this.#yard.details.barrows[index] ?? 0;
      joints.forEach((joint, number) => {
        if (number >= count) return hidePiece(joint);
        // Stacked crosswise, so that everybody sees from afar how much it is.
        const layer = Math.floor(number / rowLength);
        const beside = ((number % rowLength) - (rowLength - 1) / 2) * 0.31;
        const isTurned = layer % 2 === 1;
        const shift = 0.05 * Math.sin(number * 2.3);
        joint.position.set(
          barrow.x + (isTurned ? shift : beside),
          0.66 + layer * 0.25,
          barrow.z + (isTurned ? beside * 0.8 : shift),
        );
        joint.rotation.order = "YXZ";
        const turn = isTurned ? Math.PI / 2 : 0;
        joint.rotation.set(
          Math.PI / 2,
          turn + 0.16 * Math.sin(number * 1.3),
          0,
        );
        joint.scale.setScalar(1);
      });
    });
  }

  #showLoose(pawns: readonly Pawn[], step: number): void {
    const { loose } = this.#yard.details;
    for (const view of this.#loose) {
      const { sausage } = view;
      if (!sausage || loose.some(({ id }) => id === sausage.id)) continue;
      this.#sendBack(sausage, pawns);
      view.sausage = undefined;
      hidePiece(view.joint);
    }
    for (const sausage of loose) {
      const known = this.#loose.find((view) => view.sausage?.id === sausage.id);
      const view = known ?? this.#loose.find((free) => !free.sausage);
      if (!view) continue;
      view.sausage = sausage;
      const age = clamp((step - sausage.step) / guardDog.landingSteps, 0, 1);
      const { joint } = view;
      const { from, x, z, id } = sausage;
      const arc = 4 * age * (1 - age);
      joint.position.set(
        lerp(from.x, x, age),
        0.18 + 0.8 * (1 - age) + 1.1 * arc,
        lerp(from.z, z, age),
      );
      joint.rotation.order = "YXZ";
      const tumble = (1 - age) * 9;
      joint.rotation.set(Math.PI / 2 + tumble, id * 2.4, 0);
      joint.scale.setScalar(1);
    }
  }

  /** Whatever a dog has found flies back to where it belongs. */
  #sendBack(sausage: LooseSausage, pawns: readonly Pawn[]): void {
    const distances = pawns.map(({ x, z }) =>
      Math.hypot(x - sausage.x, z - sausage.z),
    );
    const finder = distances.indexOf(Math.min(...distances));
    const free = this.#returning.find(({ age }) => age === Infinity);
    if (!free || !this.#yard.isDog(finder)) return;
    const { trees } = this.#yard.details;
    const [tree] = this.#yard.plan.trees
      .map((spot, index) => ({ ...spot, count: trees[index] ?? 0 }))
      .toSorted((one, other) => one.count - other.count);
    if (!tree) return;
    free.age = 0;
    free.from.set(sausage.x, 0.2, sausage.z);
    free.to.set(tree.x, crownY - 0.3, tree.z);
  }

  #showReturning(seconds: number): void {
    for (const flight of this.#returning) {
      if (flight.age === Infinity) continue;
      flight.age += seconds;
      const share = flight.age / returnSeconds;
      if (share >= 1) {
        flight.age = Infinity;
        hidePiece(flight.joint);
        continue;
      }
      flight.joint.position.lerpVectors(flight.from, flight.to, share);
      flight.joint.position.y += 4 * share * (1 - share);
      flight.joint.rotation.set(share * 11, share * 3, 0);
      flight.joint.scale.setScalar(1);
    }
  }

  /**
   * Whoever has something wears it over the shoulder, and the more it is, the
   * further it drags behind. Only for the looks, so nobody else has to know
   * where it is.
   */
  dress(figure: Figure, thief: number, pawn: Pawn, seconds: number): void {
    const trail = this.#trails[thief];
    if (!trail) return;
    const { loot = 0 } = pawn;
    const { points, joints, name } = trail;
    this.#findShoulder(figure, name, points[0], points[1]);
    const isFresh = !trail.isLying;
    trail.isLying = loot > 0;
    const length = sausageLength + knot;
    for (let index = 2; index < points.length; index++) {
      const point = points[index] as Vector3;
      const before = points[index - 1] as Vector3;
      if (isFresh) {
        point.set(before.x, before.y - length, before.z);
        if (point.y < trailY) point.set(before.x, trailY, before.z + 0.3);
      }
      point.y = Math.max(trailY, point.y - gravity * seconds * 0.35);
      this.#way.subVectors(point, before);
      if (this.#way.lengthSq() < 0.0001) this.#way.set(0, -1, 0);
      this.#way.setLength(length);
      point.copy(before).add(this.#way);
      if (point.y < trailY) {
        // Along the ground as far as it does not fit in between.
        point.y = trailY;
        const drop = before.y - trailY;
        const reach = Math.sqrt(Math.max(0.01, length ** 2 - drop ** 2));
        const flat = Math.hypot(this.#way.x, this.#way.z) || 1;
        const [wayX, wayZ] =
          flat === 1 && this.#way.x === 0
            ? [-pawn.facingX, -pawn.facingZ]
            : [this.#way.x / flat, this.#way.z / flat];
        point.x = before.x + wayX * reach;
        point.z = before.z + wayZ * reach;
      }
    }
    joints.forEach((joint, index) => {
      if (index >= loot) return hidePiece(joint);
      layAlong(joint, points[index] as Vector3, points[index + 1] as Vector3);
    });
  }

  /** The first one hangs in front of the chest, and the string goes on behind. */
  #findShoulder(
    figure: Figure,
    name: FigureName,
    front: Vector3 | undefined,
    shoulder: Vector3 | undefined,
  ): void {
    if (!front || !shoulder) return;
    const { at, radius, depth } = neckOf(name);
    placeOn(figure, "chest", this.#body);
    shoulder.set(at[0] + radius * 0.7, at[1] + 0.12, at[2]);
    front.set(shoulder.x, at[1] - 0.8, at[2] + radius * depth + 0.25);
    shoulder.applyMatrix4(this.#body);
    front.applyMatrix4(this.#body);
    this.#way.subVectors(front, shoulder).setLength(sausageLength);
    front.copy(shoulder).add(this.#way);
  }
}

const up = new Vector3(0, 1, 0);
const along = new Vector3();

function layAlong(joint: Bone, from: Vector3, to: Vector3): void {
  joint.position.lerpVectors(from, to, 0.5);
  joint.quaternion.setFromUnitVectors(
    up,
    along.subVectors(to, from).normalize(),
  );
  joint.scale.setScalar(1);
}

/** Upright, a bit bent, and tied off at both ends. */
export function buildSausage(sausage: Thing, color: string): void {
  const half = sausageLength / 2;
  const bend = [-0.8, -0.42, 0, 0.42, 0.8].map(
    (at) => new Vector3(0.13 * (1 - at ** 2) - 0.06, at * half, 0),
  );
  const shape = { radius: sausageRadius, segments: 10, sides: 12 };
  const skin = cel(color);
  addPart(sausage, createTube(bend, shape), skin);
  for (const side of [-1, 1]) {
    const end = bend[side < 0 ? 0 : 4] as Vector3;
    const tip = createBall(sausageRadius * 0.99, 12, 8);
    addPart(sausage, tip, skin, end.toArray());
    addPart(sausage, createBall(0.055, 7, 5), cel("#ecd9a8"), [
      end.x,
      end.y + side * 0.18,
      0,
    ]);
  }
}
