import { type Bone, type Group, MathUtils } from "three";
import {
  bodyRadius,
  hasFallen,
  type Pawn,
  shoveReach,
} from "../../../shared/movement.ts";
import type { FigureName } from "../figures/cast.ts";
import type { Figure } from "../figures/figure.ts";
import type { Baker } from "../ink/baker.ts";
import type { InkMaterials } from "../ink/ink-materials.ts";
import { flat } from "../ink/paint.ts";
import { palette } from "../ink/palette.ts";
import { addPart, layDown, type Thing } from "../ink/parts.ts";
import { createCutout, type FlatPoint } from "../shapes/geometries.ts";
import { hidePiece, Pieces } from "./pieces.ts";
import { armLength } from "./sizes.ts";

/** How far a shove gets, from the middle of the body. */
const reach = bodyRadius + shoveReach;
/** How deep somebody can be touched before it looks like going through. */
const depth = 0.12;
/** Whoever hits nothing must not end up in a crate or beyond an edge. */
const longestMiss = 0.2;
const longestLunge = 0.9;
/** In seconds: there, and back again. */
const lunge = { out: 0.05, until: 0.16, back: 0.2 };
const whoosh = { height: 0.8, grow: 0.09, seconds: 0.2, halfAngle: 0.8 };

interface Lunge {
  readonly x: number;
  readonly z: number;
  readonly meters: number;
  /** Whether it hit somebody, who then has to be looked at. */
  readonly isHit: boolean;
  age: number;
}

interface Stroke {
  readonly joint: Bone;
  age: number;
}

/**
 * Makes every shove something to look at. Whoever shoves jumps ahead until they
 * touch somebody. If there is nobody, a stroke in the air shows how far it
 * reached. The star of a hit is an answer like all others, see `Answers`.
 */
export class Blows {
  readonly #cast: readonly FigureName[];
  readonly #pieces = new Pieces();
  readonly #strokes: readonly Stroke[];
  readonly #lunges: (Lunge | undefined)[] = [];
  #before: readonly Pawn[] = [];

  constructor(
    { baker, materials }: { baker: Baker; materials: InkMaterials },
    cast: readonly FigureName[],
  ) {
    this.#cast = cast;
    this.#strokes = cast.map((): Stroke => {
      const joint = this.#pieces.add(buildStroke);
      hidePiece(joint);
      return { joint, age: Infinity };
    });
    this.#pieces.bake(baker, materials);
  }

  /** Belongs into the scene. */
  get object(): Group {
    return this.#pieces.object;
  }

  /** Has to see the pawns of every frame. */
  follow(pawns: readonly Pawn[], seconds: number): void {
    for (const one of [...this.#lunges, ...this.#strokes]) {
      if (one) one.age += seconds;
    }
    pawns.forEach((pawn, position) => {
      const before = this.#before[position];
      if (!before) return;
      if (pawn.shoveReachSteps && !before.shoveReachSteps) {
        this.#miss(pawn, position);
      }
      const isNudged = pawn.nudgedBy !== undefined && !before.stopSteps;
      const isShoved = pawn.staggerSteps > before.staggerSteps;
      if (isNudged || isShoved) this.#hit(pawns, position);
    });
    this.#before = pawns;
    this.#strokes.forEach((stroke, position) =>
      this.#moveStroke(stroke, pawns[position]),
    );
  }

  /** Moves a figure ahead that is shoving. Its pawn stays where it is. */
  lean(position: number, figure: Figure): void {
    const one = this.#lunges[position];
    if (!one) return;
    const { x, z, meters, isHit, age } = one;
    if (age > lunge.until + lunge.back) {
      this.#lunges[position] = undefined;
      return;
    }
    const share =
      MathUtils.smoothstep(age, 0, lunge.out) -
      MathUtils.smoothstep(age, lunge.until, lunge.until + lunge.back);
    figure.position.x += x * meters * share;
    figure.position.z += z * meters * share;
    if (isHit) figure.heading = Math.atan2(x, z);
  }

  /** Nobody is hit yet. If that changes, the stroke is gone again. */
  #miss(pawn: Pawn, position: number): void {
    this.#lunges[position] = {
      x: pawn.facingX,
      z: pawn.facingZ,
      meters: Math.min(longestMiss, this.#findGap(position, reach)),
      isHit: false,
      age: 0,
    };
    const stroke = this.#strokes[position];
    if (!stroke) return;
    stroke.age = 0;
    stroke.joint.rotation.y = Math.atan2(pawn.facingX, pawn.facingZ);
  }

  #hit(pawns: readonly Pawn[], position: number): void {
    const victim = pawns[position];
    const by = victim?.nudgedBy ?? victim?.shovedBy;
    const pawn = by === undefined ? undefined : pawns[by];
    if (!victim || !pawn || by === undefined) return;
    const x = victim.x - pawn.x;
    const z = victim.z - pawn.z;
    const distance = Math.hypot(x, z) || 1;
    const [wayX, wayZ] = [x / distance, z / distance];
    this.#lunges[by] = {
      x: wayX,
      z: wayZ,
      meters: this.#findGap(by, distance - bodyRadius),
      isHit: true,
      age: 0,
    };
    const stroke = this.#strokes[by];
    if (stroke) stroke.age = Infinity;
  }

  /** So much is missing until the hands touch something that far away. */
  #findGap(position: number, meters: number): number {
    const name = this.#cast[position];
    if (!name) return 0;
    const gap = meters + depth - armLength[name];
    return MathUtils.clamp(gap, 0, longestLunge);
  }

  #moveStroke({ joint, age }: Stroke, pawn: Pawn | undefined): void {
    if (!pawn || hasFallen(pawn) || age > whoosh.seconds) {
      return hidePiece(joint);
    }
    joint.position.set(pawn.x, pawn.y + whoosh.height, pawn.z);
    joint.scale.setScalar(0.62 + 0.38 * Math.min(1, age / whoosh.grow));
  }
}

/** A crescent in front of whoever shoves, as far away as the shove reaches. */
function buildStroke(piece: Thing): void {
  const layers = [
    [0.2, palette.ink],
    [0.11, palette.bone],
  ] as const;
  layers.forEach(([thickness, color], layer) => {
    const geometry = createCutout(listCrescentCorners(thickness, layer * 0.05));
    const part = layDown(addPart(piece, geometry, flat(color)));
    part.position.y = layer * 0.02;
    part.castShadow = false;
  });
}

function listCrescentCorners(thickness: number, inset: number): FlatPoint[] {
  const { halfAngle } = whoosh;
  const steps = 10;
  const edge = (radiusAt: (share: number) => number) =>
    Array.from({ length: steps + 1 }, (_, step): FlatPoint => {
      const share = (2 * step) / steps - 1;
      const angle = share * (halfAngle - inset);
      const radius = radiusAt(share);
      // Laid down, y points away from whoever it belongs to.
      return [Math.sin(angle) * radius, -Math.cos(angle) * radius];
    });
  const outer = edge(() => reach - inset);
  const inner = edge(
    (share) => reach - inset - thickness * (1 - share * share),
  );
  return [...outer, ...inner.toReversed().slice(1, -1)];
}
