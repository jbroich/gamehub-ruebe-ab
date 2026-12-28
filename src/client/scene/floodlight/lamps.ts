import { type Bone, Quaternion, Vector3 } from "three";
import {
  countGuards,
  countLights,
  floodlight,
  guardPlace,
  readBeams,
} from "../../../shared/minigames/floodlight.ts";
import type { Pawn } from "../../../shared/movement.ts";
import { cel, flat } from "../ink/paint.ts";
import { palette } from "../ink/palette.ts";
import { addDecal, addPart, layDown, type Thing } from "../ink/parts.ts";
import { hidePiece, type Pieces } from "../minigame/pieces.ts";
import {
  createCutout,
  createCylinder,
  createDisc,
  createRing,
} from "../shapes/geometries.ts";

const { radius } = floodlight.light;
const lampY = guardPlace.y + 1.05;
const lampZ = guardPlace.z + 0.35;
/** For three and for four of them, next to the guards. */
const lampPlaces = [
  [-4.2, -1.4, 1.4],
  [-4.8, -1.6, 1.6, 4.8],
] as const;
const up = new Vector3(0, 1, 0);
const across = new Vector3(radius * 0.97, 0, 0);
const ahead = new Vector3(0, 0, 1);

interface Lamp {
  readonly place: Vector3;
  readonly head: Bone;
  readonly pool: Bone;
  readonly haze: Bone;
  /** Around the one that a guard steers right now, and around all others. */
  readonly rings: { readonly active: Bone; readonly parked: Bone };
}

/** The floodlights on the wall, and what they do to the yard. */
export class Lamps {
  readonly #lamps: readonly Lamp[];
  readonly #guardCount: number;
  readonly #way = new Vector3();
  readonly #turn = new Quaternion();

  constructor(pieces: Pieces, figureCount: number) {
    this.#guardCount = countGuards(figureCount);
    const count = countLights(figureCount);
    this.#lamps = Array.from({ length: count }, (_, light) => {
      return {
        place: new Vector3(
          lampPlaces[count === 3 ? 0 : 1][light],
          lampY,
          lampZ,
        ),
        head: pieces.add(buildHead),
        pool: pieces.add(buildPool),
        haze: pieces.add(buildHaze),
        rings: {
          active: pieces.add((ring) => buildRing(ring, palette.acid, 0.07)),
          parked: pieces.add((ring) => buildRing(ring, "#8d9bb0", 0.035)),
        },
      };
    });
    for (const { place, haze } of this.#lamps) {
      haze.matrixAutoUpdate = false;
      const post = pieces.add(buildPost);
      post.position.set(place.x, guardPlace.y, place.z - 0.12);
    }
  }

  show(pawns: readonly Pawn[]): void {
    const own = this.#lamps.length / this.#guardCount;
    this.#lamps.forEach((lamp, light) => {
      const pawn = pawns[Math.floor(light / own)];
      if (!pawn) return;
      const { spots, active } = readBeams(pawn);
      const spot = spots[light % own];
      if (!spot) return;
      const { place, head, pool, haze, rings } = lamp;
      pool.position.set(spot.x, 0, spot.z);
      const way = this.#way.set(spot.x, 0, spot.z).sub(place);
      const length = way.length();
      way.divideScalar(-length);
      // Cones and lamps are built with their tip on top.
      this.#turn.setFromUnitVectors(up, way);
      head.position.copy(place);
      head.quaternion.copy(this.#turn);
      // A flat sheet from the lamp to both edges of the light. A real cone would
      // dip into the ground.
      haze.matrix.makeBasis(across, way.multiplyScalar(length), ahead);
      haze.matrix.setPosition(place);
      haze.matrixWorldNeedsUpdate = true;
      const isActive = light % own === active;
      const [shown, hidden] = isActive
        ? [rings.active, rings.parked]
        : [rings.parked, rings.active];
      shown.position.set(spot.x, 0, spot.z);
      shown.scale.setScalar(1);
      hidePiece(hidden);
    });
  }
}

function buildHead(head: Thing): void {
  const shade = createCylinder(0.13, 0.36, 0.46, 18);
  addPart(head, shade, cel(palette.iron), [0, -0.12, 0]);
  const glass = createCylinder(0.3, 0.3, 0.04, 18);
  addPart(head, glass, flat("#fff3bf"), [0, -0.36, 0]);
}

function buildPost(post: Thing): void {
  addPart(
    post,
    createCylinder(0.05, 0.07, 1.1, 10),
    cel("#5a5563"),
    [0, 0.5, 0],
  );
}

function buildPool(pool: Thing): void {
  const disc = createDisc(radius, 48);
  const light = flat("#ffe98a", { opacity: 0.72 });
  layDown(addDecal(pool, disc, light, [0, 0.016, 0]));
}

function buildRing(ring: Thing, color: string, width: number): void {
  const edge = createRing(radius, width, 6, 48);
  layDown(addDecal(ring, edge, flat(color), [0, 0.02, 0]));
}

/** One long and two wide, with the tip at the origin. */
function buildHaze(haze: Thing): void {
  const sheet = createCutout([
    [0, 0],
    [-1, -1],
    [1, -1],
  ]);
  addDecal(haze, sheet, flat("#ffe98a", { opacity: 0.16 }));
}
