import type { Bone, Object3D } from "three";
import {
  createCranePawns,
  cranePull,
  teamOf,
  type Timing,
  type Verdict,
} from "../../../shared/minigames/crane-pull.ts";
import { type Pawn, stepsPerSecond } from "../../../shared/movement.ts";
import { findTiming } from "../../minigames/crane-pull/timings.ts";
import type { FigureName } from "../figures/cast.ts";
import { cel, flat } from "../ink/paint.ts";
import { palette } from "../ink/palette.ts";
import { addDecal, addPart, addThing, type Thing } from "../ink/parts.ts";
import { hidePiece, type Pieces } from "../minigame/pieces.ts";
import {
  createBall,
  createCutout,
  createCylinder,
  createRing,
  type FlatPoint,
} from "../shapes/geometries.ts";
import { ropePlaces } from "../minigame/rope-places.ts";
import { beamY } from "./measures.ts";

const knotDistance = 0.95;
const knotCount = Math.floor((beamY - 0.3) / knotDistance) + 1;
/** How far a pull moves the rope for a moment, even if it lifts nothing. */
const tug = 0.55;
const signSeconds = 0.55;

/** Everybody has a rope of their own, which comes down from the crane. */
export function buildRopes(quay: Object3D, cast: readonly FigureName[]): void {
  createCranePawns(cast.length).forEach(({ x, z }, position) => {
    const name = cast[position];
    if (!name) return;
    const [ropeX, ropeZ] = [x + ropePlaces[name].x, z + ropePlaces[name].z];
    const rope = addThing(quay, [ropeX, 0, ropeZ]);
    const line = createCylinder(0.045, 0.045, beamY, 8);
    addPart(rope, line, cel("#d9b36c"), [0, beamY / 2 + 0.05, 0]);
    // What is left over lies around on the ground.
    for (let turn = 0; turn < 3; turn++) {
      const coil = createRing(0.24 - turn * 0.05, 0.045, 6, 18);
      const part = addPart(rope, coil, cel("#c49a55"), [
        0.05 * turn,
        0.05 + turn * 0.07,
        0.12,
      ]);
      part.rotation.x = Math.PI / 2;
    }
    const pulley = addThing(quay, [ropeX, beamY + 0.05, ropeZ - 0.06]);
    const wheel = createCylinder(0.19, 0.19, 0.12, 20);
    addPart(pulley, wheel, cel(palette.iron)).rotation.x = Math.PI / 2;
  });
}

/** Knots that show how the ropes move, and signs above whoever pulled. */
export class RopeMarks {
  readonly #figureCount: number;
  readonly #cast: readonly FigureName[];
  readonly #knots: readonly (readonly Bone[])[];
  readonly #signs: Readonly<Record<"HIT" | "SLIPPED", readonly Bone[]>>;

  constructor(pieces: Pieces, cast: readonly FigureName[]) {
    this.#cast = cast;
    this.#figureCount = cast.length;
    this.#knots = cast.map(() =>
      Array.from({ length: knotCount }, () =>
        pieces.add((knot) => {
          const ball = createBall(0.085, 10, 8);
          addPart(knot, ball, cel(palette.red)).scale.y = 0.8;
        }),
      ),
    );
    this.#signs = {
      HIT: cast.map(() => pieces.add(buildHitSign)),
      SLIPPED: cast.map(() => pieces.add(buildSlipSign)),
    };
  }

  show(
    pawns: readonly Pawn[],
    travelOf: (team: number) => number,
    verdicts: readonly Verdict[],
    seenStep: number,
  ): void {
    pawns.forEach((pawn, position) => {
      const name = this.#cast[position];
      if (!name) return;
      const team = teamOf(position, this.#figureCount);
      const pull = findPull(pawn);
      // Down with a jerk, and back up as the hands reach for more.
      const jerk = tug * Math.sin(Math.min(1, pull * 1.6) * Math.PI);
      const travel = travelOf(team) * 1.4 + jerk;
      this.#knots[position]?.forEach((knot, index) => {
        const y = (index + 1) * knotDistance - (travel % knotDistance);
        const place = ropePlaces[name];
        knot.position.set(pawn.x + place.x, y, pawn.z + place.z);
      });
      this.#showSigns(pawn, position, verdicts, seenStep);
    });
  }

  #showSigns(
    { x, z }: Pawn,
    position: number,
    verdicts: readonly Verdict[],
    seenStep: number,
  ): void {
    const { timing, age = 0 } = findTiming(verdicts, position, seenStep) ?? {};
    const seconds = age / stepsPerSecond;
    const shown = seconds < signSeconds ? signFor(timing) : undefined;
    for (const kind of ["HIT", "SLIPPED"] as const) {
      const sign = this.#signs[kind][position];
      if (!sign) continue;
      if (kind !== shown) {
        hidePiece(sign);
        continue;
      }
      const share = seconds / signSeconds;
      const exactness =
        typeof timing === "number"
          ? 1.15 - (0.55 * Math.abs(timing)) / cranePull.tolerance
          : 1;
      sign.position.set(x - 0.5, 2.2 + share * 0.35, z + 0.4);
      sign.rotation.z = kind === "HIT" ? -0.12 : 0.15 * Math.sin(seconds * 40);
      const pop =
        Math.min(1, share * 9) * (share > 0.85 ? (1 - share) / 0.15 : 1);
      sign.scale.setScalar(exactness * pop);
    }
  }
}

/** From 0, when a pull begins, to 1, when it is over. */
export function findPull({ shoveCoolDownSteps }: Pawn): number {
  const { pullSteps } = cranePull;
  return shoveCoolDownSteps > 1 ? 1 - shoveCoolDownSteps / pullSteps : 1;
}

function signFor(timing: Timing | undefined): "HIT" | "SLIPPED" | undefined {
  if (typeof timing === "number") return "HIT";
  return timing === "SLIPPED" ? "SLIPPED" : undefined;
}

function starOf(points: number, outer: number, inner: number): FlatPoint[] {
  return Array.from({ length: points * 2 }, (_, corner) => {
    const angle = (corner / points) * Math.PI + 0.3;
    const reach = corner % 2 ? inner : corner % 4 ? outer * 0.8 : outer;
    return [Math.cos(angle) * reach, Math.sin(angle) * reach] as const;
  });
}

/** The larger, the closer it was. */
function buildHitSign(sign: Thing): void {
  addPart(sign, createCutout(starOf(9, 0.42, 0.25)), flat(palette.acid));
  const check = createCutout([
    [-0.2, 0.02],
    [-0.12, 0.1],
    [-0.05, 0.02],
    [0.13, 0.19],
    [0.2, 0.11],
    [-0.05, -0.15],
  ]);
  addDecal(sign, check, flat(palette.ink), [0, 0, 0.014]);
}

function buildSlipSign(sign: Thing): void {
  addPart(sign, createCutout(starOf(7, 0.42, 0.3)), flat(palette.red));
  for (const turn of [-1, 1]) {
    const bar = createCutout([
      [-0.2, -0.045],
      [0.2, -0.045],
      [0.2, 0.045],
      [-0.2, 0.045],
    ]);
    const paint = flat(palette.bone);
    const part = addDecal(sign, bar, paint, [0, 0, 0.014]);
    part.rotation.z = (turn * Math.PI) / 4;
  }
}
