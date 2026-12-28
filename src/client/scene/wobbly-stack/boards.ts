import { Bone, type Group, Matrix4, Skeleton } from "three";
import {
  layerCount,
  stackSizes,
} from "../../../shared/minigames/barrel-stack.ts";
import {
  sagAt,
  type BoardView,
} from "../../minigames/wobbly-stack/stack-view.ts";
import { Jointed, type Pull } from "../ink/joints.ts";
import { cel } from "../ink/paint.ts";
import { palette } from "../ink/palette.ts";
import { addPart, addThing } from "../ink/parts.ts";
import type { Workshop } from "../minigame/minigame-scene.ts";
import { hidePiece } from "../minigame/pieces.ts";
import { createPlank } from "../shapes/geometries.ts";
import { boardDepth } from "./measures.ts";

/** Along every board, so that it bends without a kink. */
const jointCount = 9;
const { halfWidth, height } = stackSizes.board;
const jointDistance = (2 * halfWidth) / (jointCount - 1);
const placeOfJoint = (joint: number) => joint * jointDistance - halfWidth;

/** Boards that sag where nothing carries them. All of them are one draw call. */
export class Boards {
  readonly object: Group;
  readonly #joints: readonly Bone[];

  constructor({ baker, materials }: Workshop) {
    const joints = Array.from(
      { length: layerCount * jointCount },
      () => new Bone(),
    );
    const plan = addThing(new Jointed(() => []));
    for (let layer = 0; layer < layerCount; layer++) {
      const first = layer * jointCount;
      const board = new Jointed(({ x }): Pull[] => {
        const place = Math.min(
          jointCount - 1.001,
          Math.max(0, (x + halfWidth) / jointDistance),
        );
        const left = Math.floor(place);
        const share = place - left;
        return [
          [first + left, 1 - share],
          [first + left + 1, share],
        ];
      });
      const thing = addThing(board);
      for (let slat = 0; slat < 3; slat++) {
        const width = boardDepth / 3;
        const plank = createPlank(2 * halfWidth, height, width * 0.94, 24);
        const color = slat % 2 ? palette.palePlank : palette.plank;
        addPart(thing, plank, cel(color), [0, height / 2, (slat - 1) * width]);
      }
      plan.add(board);
    }
    // Points are relative to the middle of the board, joints are not.
    const inverses = joints.map((_, index) =>
      new Matrix4().makeTranslation(-placeOfJoint(index % jointCount), 0, 0),
    );
    const surface = materials.createJointedGroup(
      baker.bake(plan),
      new Skeleton(joints, inverses),
    );
    for (const mesh of surface.children) mesh.frustumCulled = false;
    surface.add(...joints);
    this.object = surface;
    this.#joints = joints;
  }

  /** Every other board is hidden, because it falls down as a piece. */
  show(boards: readonly BoardView[]): void {
    for (const [index, joint] of this.#joints.entries()) {
      const board = boards[Math.floor(index / jointCount)];
      if (!board) {
        hidePiece(joint);
        continue;
      }
      const { x, y, angle } = board.seat;
      const place = placeOfJoint(index % jointCount);
      const step = 0.01;
      const slope =
        (sagAt(board, place + step) - sagAt(board, place - step)) / (2 * step);
      joint.position.set(
        x + place * Math.cos(angle),
        y - place * Math.sin(angle) - sagAt(board, place),
        0,
      );
      joint.rotation.z = -angle - Math.atan(slope);
      joint.scale.setScalar(1);
    }
  }
}
