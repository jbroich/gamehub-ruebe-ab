import type { Bone } from "three";
import type { InsectKind } from "../../../shared/minigames/cake-guests.ts";
import type { FlySwatterDetails } from "../../../shared/minigames/fly-swatter.ts";
import { cel, flat } from "../ink/paint.ts";
import { palette } from "../ink/palette.ts";
import { addDecal, addPart, layDown, type Thing } from "../ink/parts.ts";
import { hidePiece, type Pieces } from "../minigame/pieces.ts";
import {
  createBall,
  createCutout,
  createPanel,
  type FlatPoint,
} from "../shapes/geometries.ts";
import { createRandom } from "../shapes/random.ts";

/** More than that nobody ever leaves behind, so the oldest ones go. */
const [mostHoles, mostStains] = [24, 40];

/** What is left on the cake: holes in the cream, and what was a fly once. */
export class TraceShow {
  readonly #holes: readonly Bone[];
  readonly #stains: readonly Bone[];
  readonly #fatStains: readonly Bone[];

  constructor(pieces: Pieces) {
    this.#holes = Array.from({ length: mostHoles }, (_, index) =>
      pieces.add((hole) => buildHole(hole, index)),
    );
    this.#stains = Array.from({ length: mostStains }, (_, index) =>
      pieces.add((stain) => buildStain(stain, index, "FLY")),
    );
    this.#fatStains = Array.from({ length: 10 }, (_, index) =>
      pieces.add((stain) => buildStain(stain, index, "BLUEBOTTLE")),
    );
    const all = [...this.#holes, ...this.#stains, ...this.#fatStains];
    for (const joint of all) hidePiece(joint);
  }

  show({ holes, kills }: FlySwatterDetails, step: number): void {
    place(
      this.#holes,
      holes.filter((hole) => hole.step <= step),
    );
    const known = kills.filter((kill) => kill.step <= step);
    const isFat = ({ kind }: { kind: InsectKind }) => kind === "BLUEBOTTLE";
    place(
      this.#stains,
      known.filter((kill) => !isFat(kill)),
    );
    place(this.#fatStains, known.filter(isFat));
  }
}

function place(
  joints: readonly Bone[],
  list: readonly { readonly x: number; readonly z: number }[],
): void {
  // Each of them keeps its joint until it is the oldest one.
  joints.forEach((joint, index) => {
    const round = Math.floor((list.length - 1 - index) / joints.length);
    const trace = list[index + round * joints.length];
    if (round < 0 || !trace) return hidePiece(joint);
    joint.scale.setScalar(1);
    joint.position.set(trace.x, 0, trace.z);
  });
}

function cutBlot(random: ReturnType<typeof createRandom>, size: number) {
  const corners = Array.from({ length: 13 }, (_, corner): FlatPoint => {
    const angle = (corner / 13) * 2 * Math.PI;
    const reach = size * random.between(0.72, 1.12);
    return [Math.cos(angle) * reach, Math.sin(angle) * reach];
  });
  return createCutout(corners);
}

/** Down to the sponge, with everything around it that was there before. */
function buildHole(hole: Thing, index: number): void {
  const random = createRandom(300 + index);
  const lay = (size: number, color: string, height: number) =>
    layDown(addDecal(hole, cutBlot(random, size), flat(color), [0, height, 0]));
  lay(0.84, "#d9b48c", 0.007);
  lay(0.7, "#a9682f", 0.01);
  lay(0.46, "#8a5226", 0.012);
  for (let lump = 0; lump < 8; lump++) {
    const angle = (lump / 8) * 2 * Math.PI + random.between(-0.2, 0.2);
    const size = random.between(0.1, 0.2);
    const reach = random.between(0.74, 0.88);
    const ball = createBall(size, 9, 6);
    addPart(hole, ball, cel("#fff6e2"), [
      Math.cos(angle) * reach,
      0.03,
      Math.sin(angle) * reach,
    ]).scale.y = 0.6;
  }
}

/** Flat, with all of its legs in the wrong direction. */
function buildStain(stain: Thing, index: number, kind: InsectKind): void {
  const random = createRandom(700 + index);
  const isFat = kind === "BLUEBOTTLE";
  const size = isFat ? 0.42 : 0.24;
  const add = (
    geometry: ReturnType<typeof cutBlot>,
    color: string,
    y: number,
  ) => layDown(addDecal(stain, geometry, flat(color), [0, y, 0]));
  add(cutBlot(random, size), isFat ? "#7fae3a" : "#93a03c", 0.014);
  add(cutBlot(random, size * 0.6), isFat ? "#1f86b0" : "#4a4356", 0.017);
  for (let leg = 0; leg < 6; leg++) {
    const angle = random.between(0, 2 * Math.PI);
    const part = add(createPanel(size * 1.1, 0.035), palette.ink, 0.019);
    part.rotation.z = angle;
    part.position.x = Math.cos(angle) * size * 0.7;
    part.position.z = -Math.sin(angle) * size * 0.7;
  }
}
