import { type Bone, Quaternion, Vector3 } from "three";
import {
  countGuards,
  createFloodlightPawns,
  findBeams,
  floodlight,
  guardY,
} from "../../../shared/minigames/floodlight.ts";
import type { Pawn } from "../../../shared/movement.ts";
import { cel, flat } from "../ink/paint.ts";
import { palette } from "../ink/palette.ts";
import { addDecal, addPart, layDown, type Thing } from "../ink/parts.ts";
import type { Pieces } from "../minigame/pieces.ts";
import {
  createCutout,
  createCylinder,
  createDisc,
  createRing,
} from "../shapes/geometries.ts";

const { radius } = floodlight.light;
const lampY = guardY + 1.05;
const up = new Vector3(0, 1, 0);
const across = new Vector3(radius * 0.97, 0, 0);
const ahead = new Vector3(0, 0, 1);

interface Lamp {
  readonly place: Vector3;
  readonly head: Bone;
  readonly pool: Bone;
  readonly haze: Bone;
}

/** The floodlights on the wall, one for every guard. */
export class Lamps {
  readonly #lamps: readonly Lamp[];
  readonly #way = new Vector3();
  readonly #turn = new Quaternion();

  constructor(pieces: Pieces, figureCount: number) {
    const guards = createFloodlightPawns(figureCount).slice(
      0,
      countGuards(figureCount),
    );
    this.#lamps = guards.map(({ x, z }) => ({
      // Next to whoever steers it.
      place: new Vector3(x - 1.15, lampY, z + 0.35),
      head: pieces.add(buildHead),
      pool: pieces.add(buildPool),
      haze: pieces.add(buildHaze),
    }));
    for (const { place, haze } of this.#lamps) {
      haze.matrixAutoUpdate = false;
      const post = pieces.add(buildPost);
      post.position.set(place.x, guardY, place.z - 0.12);
    }
  }

  show(pawns: readonly Pawn[]): void {
    findBeams(pawns).forEach((beam, light) => {
      const lamp = this.#lamps[light];
      if (!lamp) return;
      const { place, head, pool, haze } = lamp;
      pool.position.set(beam.x, 0, beam.z);
      const way = this.#way.set(beam.x, 0, beam.z).sub(place);
      const length = way.length();
      way.divideScalar(-length);
      // Lamps are built with their tip on top.
      this.#turn.setFromUnitVectors(up, way);
      head.position.copy(place);
      head.quaternion.copy(this.#turn);
      // A flat sheet from the lamp to both edges of the light. A real cone would
      // dip into the ground.
      haze.matrix.makeBasis(across, way.multiplyScalar(length), ahead);
      haze.matrix.setPosition(place);
      haze.matrixWorldNeedsUpdate = true;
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

/** Exactly where somebody is seen, no more and no less. */
function buildPool(pool: Thing): void {
  const disc = createDisc(radius, 48);
  const light = flat("#ffe98a", { opacity: 0.72 });
  layDown(addDecal(pool, disc, light, [0, 0.016, 0]));
  const edge = createRing(radius, 0.06, 6, 48);
  layDown(addDecal(pool, edge, flat(palette.acid), [0, 0.02, 0]));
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
