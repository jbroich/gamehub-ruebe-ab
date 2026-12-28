import { type Bone, MathUtils } from "three";
import { type Pawn, shoveCoolDown } from "../../../shared/movement.ts";
import { cel, flat } from "../ink/paint.ts";
import { palette } from "../ink/palette.ts";
import { addPart, type Thing } from "../ink/parts.ts";
import { hidePiece, type Pieces } from "../minigame/pieces.ts";
import {
  createCone,
  createCutout,
  createRing,
  type FlatPoint,
} from "../shapes/geometries.ts";

const { clamp } = MathUtils;

/** So long, the teeth are to be seen, in steps. */
const visibleSteps = 11;
/** How wide they open, as an angle. */
const widestGape = 0.85;
/** So far in front of the dog, they snap shut. */
const reach = 1.05;
const jawY = 1.05;
const toothCount = 9;
const starSeconds = 0.32;
const starCount = 5;

/**
 * Nobody has such teeth, but everybody sees them. They belong to the costume,
 * and were bought at a place that sells dentures by the kilo.
 */
export class Bites {
  readonly #jaws: readonly (readonly [upper: Bone, lower: Bone])[];
  readonly #stars: { joint: Bone; age: number; size: number }[];
  #next = 0;

  constructor(pieces: Pieces, dogCount: number) {
    this.#jaws = Array.from({ length: dogCount }, () => [
      pieces.add((jaw) => buildJaw(jaw, -1)),
      pieces.add((jaw) => buildJaw(jaw, 1)),
    ]);
    this.#stars = Array.from({ length: starCount }, () => {
      const joint = pieces.add(buildStar);
      hidePiece(joint);
      return { joint, age: Infinity, size: 1 };
    });
  }

  show(pawns: readonly Pawn[]): void {
    this.#jaws.forEach((jaws, dog) => {
      const pawn = pawns[dog];
      if (!pawn) return;
      const age = shoveCoolDown - pawn.shoveCoolDownSteps;
      const isVisible = pawn.shoveCoolDownSteps > 1 && age < visibleSteps;
      // Open for a moment, then shut, and it stays like that.
      const shut = clamp((age - 0.5) / 2.5, 0, 1) ** 2;
      const gape = widestGape * (1 - shut) + 0.04;
      const growth = clamp((visibleSteps - age) / 3, 0, 1);
      const heading = Math.atan2(pawn.facingX, pawn.facingZ);
      jaws.forEach((jaw, index) => {
        if (!isVisible) return hidePiece(jaw);
        jaw.position.set(
          pawn.x + pawn.facingX * reach,
          pawn.y + jawY,
          pawn.z + pawn.facingZ * reach,
        );
        jaw.rotation.order = "YXZ";
        jaw.rotation.set(index === 0 ? -gape : gape, heading, 0);
        jaw.scale.setScalar(growth);
      });
    });
  }

  /** Something hurt over there. */
  hit(x: number, y: number, z: number, size: number): void {
    const star = this.#stars[this.#next];
    this.#next = (this.#next + 1) % starCount;
    if (!star) return;
    star.age = 0;
    star.size = size;
    star.joint.position.set(x, y, z);
  }

  /** @param tilt How far the camera looks down, so that stars face it. */
  advance(seconds: number, tilt: number): void {
    for (const star of this.#stars) {
      if (star.age === Infinity) continue;
      star.age += seconds;
      const share = star.age / starSeconds;
      if (share >= 1) {
        star.age = Infinity;
        hidePiece(star.joint);
        continue;
      }
      star.joint.rotation.set(-tilt, 0, 0.3 * star.size + share * 0.4);
      const size = Math.min(1, share * 5) * (1 - 0.35 * share);
      star.joint.scale.setScalar(size * star.size);
    }
  }
}

/** Half a ring of gums with teeth on it, hinged at the back. */
function buildJaw(jaw: Thing, direction: -1 | 1): void {
  const gums = cel("#d3455a");
  const teeth = cel("#f6ecd2");
  const radius = 0.4;
  const ring = createRing(radius, 0.085, 8, 22);
  const part = addPart(jaw, ring, gums, [0, -direction * 0.12, 0.1]);
  part.rotation.x = Math.PI / 2;
  for (let tooth = 0; tooth < toothCount; tooth++) {
    const angle = (tooth / (toothCount - 1) - 0.5) * Math.PI * 1.25;
    const isFang = tooth === 2 || tooth === toothCount - 3;
    const cone = createCone(isFang ? 0.095 : 0.075, isFang ? 0.36 : 0.22, 5);
    const color = tooth === 4 ? cel(palette.acid) : teeth;
    const length = isFang ? 0.36 : 0.22;
    const place = [
      Math.sin(angle) * radius,
      -direction * 0.12 + direction * (length / 2 + 0.03),
      0.1 + Math.cos(angle) * radius,
    ] as const;
    const spike = addPart(jaw, cone, color, place);
    if (direction < 0) spike.rotation.x = Math.PI;
  }
}

function buildStar(star: Thing): void {
  for (const [size, color, z] of [
    [1, palette.red, 0],
    [0.66, palette.acid, 0.02],
  ] as const) {
    const corners = Array.from({ length: 18 }, (_, corner): FlatPoint => {
      const angle = (corner / 18) * 2 * Math.PI;
      const uneven = 1 + 0.16 * Math.sin(corner * 2.7);
      const radius = (corner % 2 ? 0.48 : 0.86) * size * uneven;
      return [Math.sin(angle) * radius, Math.cos(angle) * radius];
    });
    const part = addPart(star, createCutout(corners), flat(color), [0, 0, z]);
    part.castShadow = false;
  }
}
