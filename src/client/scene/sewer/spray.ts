import { type Bone, Vector3 } from "three";
import { cel, flat } from "../ink/paint.ts";
import { palette } from "../ink/palette.ts";
import { addDecal, addPart } from "../ink/parts.ts";
import { hidePiece, type Pieces } from "../minigame/pieces.ts";
import { createBall, createCutout } from "../shapes/geometries.ts";
import { createRandom } from "../shapes/random.ts";
import { waterY } from "./measures.ts";

const dropCount = 90;
const starCount = 6;
const gravity = 15;
const starSeconds = 0.32;

interface Drop {
  readonly joint: Bone;
  readonly from: Vector3;
  readonly speed: Vector3;
  age: number;
}

interface Star {
  readonly joint: Bone;
  age: number;
}

/** Whatever splashes, and a flash wherever somebody hits something. */
export class Spray {
  readonly #drops: readonly Drop[];
  readonly #stars: readonly Star[];
  #nextDrop = 0;
  #nextStar = 0;
  /** The same ride always splashes the same way. */
  readonly #random = createRandom(815);

  constructor(pieces: Pieces) {
    const slime = [cel("#8fc02f"), cel("#4f8a3a"), cel("#c5dc6a")];
    this.#drops = Array.from({ length: dropCount }, (_, index) => ({
      joint: pieces.add((drop) => {
        const size = 0.05 + 0.03 * (index % 3);
        const paint = slime[index % slime.length] ?? cel("#8fc02f");
        addPart(drop, createBall(size, 8, 6), paint);
      }),
      from: new Vector3(),
      speed: new Vector3(),
      age: Infinity,
    }));
    this.#stars = Array.from({ length: starCount }, () => ({
      joint: pieces.add((star) => {
        const shape = (size: number) => createCutout(createStar(size));
        addDecal(star, shape(0.75), flat(palette.ink), [0, 0, 0]);
        addDecal(star, shape(0.61), flat(palette.acid), [0, 0, 0.02]);
        addDecal(star, shape(0.32), flat(palette.bone), [0, 0, 0.04]);
      }),
      age: Infinity,
    }));
  }

  /** @param strength About how many meters it splashes. */
  splash(x: number, z: number, count: number, strength: number): void {
    const { between } = this.#random;
    for (let index = 0; index < count; index++) {
      const drop = this.#drops[this.#nextDrop];
      this.#nextDrop = (this.#nextDrop + 1) % dropCount;
      if (!drop) return;
      const angle = between(0, 2 * Math.PI);
      const pace = Math.sqrt(strength) * between(0.6, 1.7);
      drop.from.set(x + between(-0.3, 0.3), waterY, z + between(-0.3, 0.3));
      drop.speed.set(
        Math.cos(angle) * pace,
        Math.sqrt(strength) * between(2.4, 4.6),
        Math.sin(angle) * pace + 1.5,
      );
      drop.age = 0;
    }
  }

  flash(x: number, y: number, z: number): void {
    const star = this.#stars[this.#nextStar];
    this.#nextStar = (this.#nextStar + 1) % starCount;
    if (!star) return;
    star.age = 0;
    star.joint.position.set(x, y, z);
    star.joint.rotation.z = this.#random.between(-0.4, 0.4);
  }

  advance(seconds: number): void {
    for (const drop of this.#drops) {
      drop.age += seconds;
      const { joint, from, speed, age } = drop;
      const y = from.y + speed.y * age - (gravity * age ** 2) / 2;
      if (age > 2 || y < waterY - 0.1) {
        drop.age = Infinity;
        hidePiece(joint);
        continue;
      }
      joint.position.set(from.x + speed.x * age, y, from.z + speed.z * age);
      joint.scale.setScalar(1);
    }
    for (const star of this.#stars) {
      star.age += seconds;
      const share = star.age / starSeconds;
      // Large at once, and gone as quickly.
      star.joint.scale.setScalar(share < 1 ? 1.1 - 0.5 * share ** 2 : 0);
    }
  }
}

function createStar(size: number) {
  const spikes = 9;
  return Array.from({ length: spikes * 2 }, (_, corner) => {
    const angle = (corner / (spikes * 2)) * 2 * Math.PI;
    const reach = corner % 2 ? 0.58 : corner % 4 ? 1 : 0.86;
    return [
      Math.cos(angle) * size * reach,
      Math.sin(angle) * size * reach,
    ] as const;
  });
}
