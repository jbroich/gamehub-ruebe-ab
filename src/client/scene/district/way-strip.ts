import type { Object3D } from "three";
import { district as pads, type Pad } from "../../../shared/map.ts";
import { cel, type Paint } from "../ink/paint.ts";
import { addDecal, addGroup, addThing, layDown } from "../ink/parts.ts";
import { createDisc, createPanel } from "../shapes/geometries.ts";
import { emphasis, rankAs } from "./emphasis.ts";

/** Wide enough to frame a pad, narrow enough for the top of a container. */
const halfWidth = 1.02;
const edgeWidth = 0.13;
/** Above whatever is painted or spilled on the ground, below light and pads */
const layers = { edge: 0.018, surface: 0.023 };

/**
 * A clean strip below the pads, so that the whole way is one line, even for
 * somebody who sees it from far away. Bridges and planks show the way themselves.
 */
export function buildWayStrip(district: Object3D): void {
  const { strip } = emphasis;
  const ground = rankAs(addThing(district), "STRIP");
  const edge = cel(strip.edge);
  const surface = cel(strip.color);
  for (const from of pads) {
    if (isOnGround(from)) {
      layDisc(ground, from, halfWidth + edgeWidth, layers.edge, edge);
      layDisc(ground, from, halfWidth, layers.surface, surface);
    }
    for (const { to } of from.next) {
      const next = pads[to];
      if (!next || !isOnGround(from) || Math.abs(from.y - next.y) > 0.05) {
        continue;
      }
      layPiece(ground, from, next, halfWidth + edgeWidth, layers.edge, edge);
      layPiece(ground, from, next, halfWidth, layers.surface, surface);
    }
  }
}

/** Bridges are bent, so nothing flat fits onto them. */
function isOnGround({ area, y, kind }: Pad): boolean {
  if (kind === "START") return false;
  return area !== "CANAL" || y < 0.05;
}

function layDisc(
  ground: Object3D,
  { x, y, z }: Pad,
  radius: number,
  height: number,
  paint: Paint,
): void {
  layDown(addDecal(ground, createDisc(radius, 28), paint, [x, y + height, z]));
}

function layPiece(
  ground: Object3D,
  from: Pad,
  to: Pad,
  reach: number,
  height: number,
  paint: Paint,
): void {
  const middle = [
    (from.x + to.x) / 2,
    from.y + height,
    (from.z + to.z) / 2,
  ] as const;
  const piece = addGroup(ground, middle);
  piece.rotation.y = Math.atan2(from.z - to.z, to.x - from.x);
  const length = Math.hypot(to.x - from.x, to.z - from.z);
  layDown(addDecal(piece, createPanel(length, reach * 2), paint));
}
