import { Group, Mesh } from "three";
import type { TeamLook } from "../../minigames/team-looks.ts";
import type { InkMaterials } from "../ink/ink-materials.ts";
import { flat } from "../ink/paint.ts";
import { palette } from "../ink/palette.ts";
import { addDecal, layDown, type Thing } from "../ink/parts.ts";
import { createCutout, createRing } from "../shapes/geometries.ts";
import type { Workshop } from "./minigame-scene.ts";

/** Everything on the ground around the feet of a figure. In meters. */
const teamRadius = 0.52;
const ownRadius = 0.6;
/** In a team, both rings have to be visible. */
const ownRadiusInTeam = 0.79;
/** How much of the own ring is visible behind something else. */
const hiddenOpacity = 0.55;

/**
 * A ring on the ground around the own figure. It stays down there during a jump,
 * so it also shows where that ends. If somebody stands in front of it, it
 * shimmers through, because in a crowd that happens all the time.
 */
export function buildMarker(
  { baker, materials }: Workshop,
  color: string,
  isInTeam: boolean,
): Group {
  const radius = isInTeam ? ownRadiusInTeam : ownRadius;
  const plan = new Group();
  addRing(plan, radius, 0.15, palette.ink, 0.012);
  addRing(plan, radius, 0.115, palette.bone, 0.018);
  addRing(plan, radius, 0.085, color, 0.024);
  const marker = materials.createGroup(baker.bake(plan));
  // Only the uppermost one, because the others are always behind it.
  const uppermost = new Group();
  addRing(uppermost, radius, 0.085, color, 0.024);
  marker.add(
    createGhost(materials.createGroup(baker.bake(uppermost)), materials),
  );
  return marker;
}

/** Is only to be seen where something is in front of it. */
function createGhost(ghost: Group, materials: InkMaterials): Group {
  for (const part of ghost.children) {
    if (!(part instanceof Mesh)) continue;
    part.material = materials.seeThrough(part.material, hiddenOpacity);
    // After everything it may be hidden by.
    part.renderOrder = 2;
  }
  return ghost;
}

/** Of a team: one ring is plain, the other one consists of dashes. */
export function buildTeamRing(
  ring: Thing,
  { main, stripe }: TeamLook,
  team: number,
): void {
  addRing(ring, teamRadius, 0.115, palette.ink, 0.006);
  if (team === 0) {
    addRing(ring, teamRadius, 0.08, main, 0.009);
    addRing(ring, teamRadius + 0.055, 0.025, stripe, 0.011);
    return;
  }
  const dashes = 9;
  for (let dash = 0; dash < dashes; dash++) {
    const cutout = createCutout(
      cutArc((2 * Math.PI * dash) / dashes, Math.PI / dashes),
    );
    const paint = flat(stripe, { isPulledForward: true });
    layDown(addDecal(ring, cutout, paint, [0, 0.011, 0]));
  }
}

function addRing(
  plan: Group,
  radius: number,
  thickness: number,
  color: string,
  height: number,
): void {
  const paint = flat(color, { isPulledForward: true });
  const ring = addDecal(plan, createRing(radius, thickness, 6, 36), paint);
  // Flat like paint, so that it never covers a boot.
  layDown(ring).scale.z = 0.03;
  ring.position.y = height;
}

/** A piece of a ring, from one angle on. */
function cutArc(from: number, length: number) {
  const corners = 6;
  const along = (radius: number, corner: number) => {
    const angle = from + (length * corner) / corners;
    return [Math.cos(angle) * radius, Math.sin(angle) * radius] as const;
  };
  const list = Array.from({ length: corners + 1 }, (_, corner) => corner);
  return [
    ...list.map((corner) => along(teamRadius + 0.085, corner)),
    ...list.toReversed().map((corner) => along(teamRadius - 0.085, corner)),
  ];
}
