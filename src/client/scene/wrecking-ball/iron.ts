import { type Bone, Vector3 } from "three";
import {
  type Ball,
  findSwing,
  wreckingBall,
} from "../../../shared/minigames/wrecking-ball.ts";
import { cel, flat } from "../ink/paint.ts";
import { palette } from "../ink/palette.ts";
import { addDecal, addPart } from "../ink/parts.ts";
import { hidePiece, type Pieces } from "../minigame/pieces.ts";
import {
  createBall,
  createBlock,
  createCutout,
  createCylinder,
  createPanel,
  createRing,
  type FlatPoint,
} from "../shapes/geometries.ts";
import { pivotY } from "./measures.ts";

const { ballRadius } = wreckingBall;
const linkCount = 22;
const linkLength = 0.62;
const starCount = 4;
const starSeconds = 0.42;

/** The ball on its chain, and what one sees when it hits somebody. */
export class Iron {
  readonly #ball: Bone;
  readonly #links: readonly Bone[];
  readonly #whooshes: readonly Bone[];
  readonly #stars: { joint: Bone; age: number; size: number }[];
  readonly #place = new Vector3();
  readonly #way = new Vector3();
  #nextStar = 0;

  constructor(pieces: Pieces) {
    this.#ball = pieces.add((piece) => {
      const iron = createBall(ballRadius, 34, 24);
      addPart(piece, iron, cel("#4d4a5c"));
      const belt = createCylinder(
        ballRadius + 0.02,
        ballRadius + 0.02,
        0.2,
        34,
      );
      addPart(piece, belt, cel(palette.iron), [0, 0.02, 0]);
      const neck = createCylinder(0.24, 0.34, 0.34, 18);
      addPart(piece, neck, cel(palette.iron), [0, ballRadius + 0.06, 0]);
      const eye = createRing(0.2, 0.07, 8, 18);
      addPart(piece, eye, cel(palette.steel), [0, ballRadius + 0.36, 0]);
      const shine = createBall(0.16, 10, 8);
      const light = addDecal(
        piece,
        shine,
        flat(palette.bone),
        [-0.42, 0.5, 0.66],
      );
      light.scale.set(1.3, 0.8, 0.3);
      // Somebody counts along. Every fifth stroke lies across.
      const chalk = flat(palette.bone, { isPulledForward: true });
      for (let stroke = 0; stroke < 4; stroke++) {
        const mark = createPanel(0.06, 0.34);
        const x = -0.2 + stroke * 0.14;
        const z = Math.sqrt((ballRadius + 0.02) ** 2 - x ** 2 - 0.12);
        const decal = addDecal(piece, mark, chalk, [x, -0.34, z]);
        decal.rotation.set(0.36, x, 0);
      }
      const across = createPanel(0.66, 0.06);
      const line = addDecal(piece, across, chalk, [0.01, -0.34, 0.91]);
      line.rotation.set(0.36, 0, 0.42);
    });
    this.#links = Array.from({ length: linkCount }, (_, index) =>
      pieces.add((piece) => {
        const link = createBlock(0.13, linkLength * 0.86, 0.06);
        const turned = createBlock(0.06, linkLength * 0.86, 0.13);
        const paint = cel(palette.steel);
        addPart(piece, index % 2 ? link : turned, paint);
      }),
    );
    this.#whooshes = [-0.5, 0, 0.5].map((up) =>
      pieces.add((piece) => {
        const shape: FlatPoint[] = [
          [0, up * 1.1 - 0.05],
          [-2.4 + Math.abs(up), up * 1.4],
          [0, up * 1.1 + 0.05],
        ];
        addDecal(piece, createCutout(shape), flat(palette.bone));
      }),
    );
    this.#stars = Array.from({ length: starCount }, () => ({
      joint: pieces.add((piece) => {
        const star = (size: number) => createCutout(createStar(size));
        addDecal(piece, star(1.7), flat(palette.ink));
        addDecal(piece, star(1.52), flat(palette.red), [0, 0, 0.02]);
        addDecal(piece, star(1.12), flat(palette.acid), [0, 0, 0.04]);
        addDecal(piece, star(0.62), flat(palette.bone), [0, 0, 0.06]);
      }),
      age: Infinity,
      size: 1,
    }));
  }

  strike(x: number, y: number, z: number, size: number): void {
    const star = this.#stars[this.#nextStar];
    this.#nextStar = (this.#nextStar + 1) % starCount;
    if (!star) return;
    star.joint.position.set(x, y, z);
    star.joint.rotation.z = x * 1.7;
    star.age = 0;
    star.size = size;
  }

  show(ball: Ball, step: number, seconds: number): void {
    const { x, y, z } = ball.placeAt(step);
    const swing = findSwing(step);
    const middle = step - (swing.from + swing.to) / 2;
    const share = middle / (swing.to - swing.from);
    const direction = swing.number % 2 === 0 ? 1 : -1;
    this.#place.set(x, y, z);
    this.#way.set(x * 0.25, pivotY, z * 0.4).sub(this.#place);
    const length = this.#way.length();
    this.#way.normalize();
    const lean = Math.atan2(-this.#way.x, this.#way.y);
    this.#ball.position.copy(this.#place);
    this.#ball.rotation.set(0, 0, lean);
    this.#links.forEach((link, index) => {
      const along = ballRadius + 0.72 + index * linkLength;
      if (along > length) return hidePiece(link);
      link.position.copy(this.#place).addScaledVector(this.#way, along);
      link.rotation.set(0, 0, lean);
      link.scale.setScalar(1);
    });
    // Only where it is fast.
    const speed = Math.max(0, Math.cos(share * Math.PI) - 0.55) / 0.45;
    for (const whoosh of this.#whooshes) {
      whoosh.position.set(x - direction * ballRadius * 1.08, y, z);
      whoosh.scale.set(direction * speed, speed > 0 ? 1 : 0, 1);
    }
    for (const star of this.#stars) {
      star.age += seconds;
      const progress = star.age / starSeconds;
      // Large at once, and gone as quickly.
      const size = progress < 1 ? star.size * (1.1 - 0.4 * progress ** 2) : 0;
      star.joint.scale.setScalar(size);
    }
  }
}

function createStar(size: number): FlatPoint[] {
  const tips = 11;
  return Array.from({ length: 2 * tips }, (_, corner) => {
    const angle = (corner * Math.PI) / tips;
    const tip = corner % 4 === 0 ? 1 : 0.78;
    const reach = size * (corner % 2 ? 0.55 : tip);
    return [Math.cos(angle) * reach, Math.sin(angle) * reach] as const;
  });
}
