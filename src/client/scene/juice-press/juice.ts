import type { Bone, Object3D } from "three";
import {
  countPlates,
  countPresses,
  findHalfWidth,
  findPressX,
  findWayToHole,
  juicePress,
  readPress,
  type Spot,
} from "../../../shared/minigames/juice-press.ts";
import type { Pawn } from "../../../shared/movement.ts";
import type { Moment } from "../../minigames/moment.ts";
import type { FigureName } from "../figures/cast.ts";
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
  createBox,
  createCylinder,
  createDisc,
  createPanel,
  createRing,
} from "../shapes/geometries.ts";
import { findOpening, plateThickness } from "./measures.ts";

/** What everybody tastes like. Nobody here has any blood. */
const juiceColors: Readonly<Record<FigureName, string>> = {
  KNARZ: "#e0a04a",
  ZUNDER: "#ff7a3a",
  BARON: "#a35cc4",
  SPLITTER: "#a8cf5e",
  LOCKE: "#efe6cc",
  KOLBEN: "#f5c62e",
};
const juiceColor = "#f2741a";
const tank = { radius: 0.62, height: 2.7, floor: 0.35 } as const;

export function findTankX(figureCount: number): number {
  const presses = countPresses(figureCount);
  return findHalfWidth(figureCount) * presses + 1.05;
}

/** With two operators, one of them stands in front of it. */
function findTankZ(figureCount: number): number {
  return countPresses(figureCount) > 1 ? -1.5 : 0.2;
}

/** The glass that everybody looks at, without what is in it. */
export function buildTank(hall: Object3D, figureCount: number): void {
  const glass = addThing(hall, [
    findTankX(figureCount),
    0,
    findTankZ(figureCount),
  ]);
  const { radius, height, floor } = tank;
  const iron = cel(palette.iron);
  const foot = createCylinder(radius + 0.12, radius + 0.2, floor, 28);
  addPart(glass, foot, iron, [0, floor / 2, 0]);
  const lid = createCylinder(radius + 0.1, radius + 0.1, 0.16, 28);
  addPart(glass, lid, iron, [0, floor + height + 0.08, 0]);
  const finish = createRing(radius + 0.05, 0.035, 8, 32);
  const line = addPart(glass, finish, cel("#e8321e"), [
    0,
    floor + height - 0.12,
    0,
  ]);
  line.rotation.x = Math.PI / 2;
  const pane = createCylinder(radius, radius, height, 28);
  const paint = flat("#dff0f0", { opacity: 0.1 });
  addDecal(glass, pane, paint, [0, floor + height / 2, 0]);
}

/** What falls through a hole, and whether somebody already stands in it. */
interface Light {
  readonly pool: Bone;
  readonly empty: Bone;
  readonly taken: Bone;
}

function buildPool(pool: Thing): void {
  const disc = createDisc(juicePress.lightRadius, 40);
  layDown(addDecal(pool, disc, flat("#ffe9a0"), [0, 0.014, 0]));
}

function buildRing(ring: Thing, color: string): void {
  const edge = createRing(juicePress.lightRadius, 0.055, 6, 40);
  layDown(addDecal(ring, edge, flat(color), [0, 0.022, 0]));
}

/** Holes on the floor, juice in the glass, and what flies through the air. */
export class Juice {
  readonly #lights: readonly (readonly Light[])[];
  readonly #dangers: readonly Bone[];
  readonly #level: Bone;
  readonly #left: readonly (readonly Bone[])[];
  readonly #splashes: readonly Debris[];
  readonly #puddles: readonly Bone[];
  readonly #figureCount: number;
  #shown = 0;

  constructor(pieces: Pieces, cast: readonly FigureName[]) {
    this.#figureCount = cast.length;
    const presses = countPresses(cast.length);
    const { holes, halfDepth } = juicePress;
    const halfWidth = findHalfWidth(cast.length);
    this.#dangers = Array.from({ length: presses }, () =>
      pieces.add((danger) => {
        const panel = createPanel(2 * halfWidth, 2 * halfDepth);
        const paint = flat("#e8321e", { opacity: 0.5 });
        layDown(addDecal(danger, panel, paint, [0, 0.01, 0]));
      }),
    );
    this.#lights = Array.from({ length: presses }, () =>
      Array.from({ length: holes.most }, () => ({
        pool: pieces.add(buildPool),
        empty: pieces.add((ring) => buildRing(ring, palette.acid)),
        taken: pieces.add((ring) => buildRing(ring, "#4fae3d")),
      })),
    );
    this.#level = pieces.add((level) => {
      const juice = createCylinder(
        tank.radius - 0.05,
        tank.radius - 0.05,
        1,
        28,
      );
      addPart(level, juice, flat(juiceColor), [0, 0.5, 0]);
    });
    this.#left = Array.from({ length: presses }, () =>
      Array.from({ length: countPlates(cast.length) }, () =>
        pieces.add((plate) => {
          const slab = createBox(0.95, 0.09, 0.62, 0.015);
          addPart(plate, slab, cel("#97a7ae"));
        }),
      ),
    );
    this.#splashes = cast.map(
      (name) =>
        new Debris(pieces, {
          shapes: [
            puff(0.19, juiceColors[name]),
            puff(0.1, juiceColors[name]),
            puff(0.13, juiceColors[name]),
          ],
          count: 15,
          life: 0.8,
          gravity: 12,
        }),
    );
    this.#puddles = cast.map((name) =>
      pieces.add((puddle) => {
        for (const [x, z, radius] of [
          [0, 0, 0.75],
          [0.6, 0.2, 0.32],
          [-0.55, -0.18, 0.38],
          [-0.2, 0.42, 0.28],
        ] as const) {
          const disc = createDisc(radius, 24);
          const paint = flat(juiceColors[name]);
          layDown(addDecal(puddle, disc, paint, [x, 0.008, z]));
        }
      }),
    );
  }

  /** A fountain in the color of whoever it is. */
  splash(position: number, { x, z }: Spot): void {
    const from = [x, plateThickness * 0.5, z] as const;
    this.#splashes[position]?.burst(from, 15, [0, 5.6, 0.8], 2.8);
  }

  /**
   * @param holes Of every press.
   * @param stains How fresh the puddle of everybody is, from 1 to 0, and where.
   */
  show(
    { pawns, step }: Moment,
    holes: readonly (readonly Spot[])[],
    juice: number,
    goal: number,
    stains: readonly (Spot & { readonly share: number })[],
    seconds: number,
  ): void {
    const runners = pawns.slice(countPresses(this.#figureCount));
    this.#lights.forEach((lights, press) => {
      const state = readPress(pawns[press] as Pawn);
      const opening = findOpening(state, step);
      const danger = this.#dangers[press];
      if (danger) {
        // Red wherever it hurts, from the first hiss until it is down.
        danger.position.set(findPressX(press, this.#figureCount), 0, 0);
        danger.scale.setScalar(state.phase === "FALLING" ? 1 : 0);
      }
      lights.forEach((light, index) => {
        const hole = holes[press]?.[index];
        const parts = [light.pool, light.empty, light.taken];
        if (!hole) return parts.forEach(hidePiece);
        for (const part of parts) {
          part.position.set(hole.x, 0, hole.z);
          part.scale.setScalar(opening);
        }
        const isTaken = runners.some(
          (pawn) => findWayToHole(pawn, [hole]) <= juicePress.safeRadius,
        );
        hidePiece(isTaken ? light.empty : light.taken);
      });
    });
    const share = Math.min(1, juice / goal);
    this.#shown += (share - this.#shown) * Math.min(1, seconds * 6);
    const { floor, height } = tank;
    this.#level.position.set(
      findTankX(this.#figureCount),
      floor,
      findTankZ(this.#figureCount),
    );
    this.#level.scale.set(1, Math.max(0.001, this.#shown * (height - 0.12)), 1);
    this.#left.forEach((plates, press) => {
      const { plate } = readPress(pawns[press] as Pawn);
      // The one that hangs in the machine is not on the pile anymore.
      const left = plates.length - plate - 1;
      // Outside, behind whoever operates this press.
      const side = press === 0 ? -1 : 1;
      const isBehindTank = side > 0;
      const away = findHalfWidth(this.#figureCount) + (isBehindTank ? 2.4 : 1);
      const x = findPressX(press, this.#figureCount) + side * away;
      plates.forEach((slab, index) => {
        if (index >= left) return hidePiece(slab);
        slab.position.set(x, index * 0.13, -1.3);
        slab.rotation.y = ((index * 5) % 7) * 0.03 - 0.09;
        slab.scale.setScalar(1);
      });
    });
    this.#puddles.forEach((puddle, position) => {
      const stain = stains[position];
      if (!stain || stain.share <= 0) return hidePiece(puddle);
      puddle.position.set(stain.x, 0, stain.z);
      puddle.scale.setScalar(0.4 + 0.75 * Math.min(1, stain.share * 1.6));
    });
    for (const splash of this.#splashes) splash.advance(seconds);
  }
}
