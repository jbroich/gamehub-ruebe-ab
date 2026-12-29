import { Bone, Group, Matrix4, Skeleton } from "three";
import type { Baker } from "../ink/baker.ts";
import type { InkMaterials } from "../ink/ink-materials.ts";
import { Jointed } from "../ink/joints.ts";
import { addThing, type Part, type Thing } from "../ink/parts.ts";
import type { Tone } from "../ink/tone.ts";

/** One byte per point says which piece it belongs to. */
const mostPieces = 256;

/**
 * Many things that move on their own, such as crates on a belt or splinters in
 * the air. Each of them follows a joint, like the arm of a figure. So all of
 * them together need one draw call, and still each gets its own outline.
 */
export class Pieces {
  /** Belongs into the scene. */
  readonly object = new Group();
  readonly #plan = new Group();
  readonly #joints: Bone[] = [];

  /**
   * @param build Adds the parts. They are relative to the returned joint, and
   * whatever moves the joint afterwards moves the piece.
   */
  add(build: (piece: Thing) => void): Bone {
    const jointed = this.#createJointed();
    build(addThing(jointed));
    this.#plan.add(jointed);
    return this.#joints.at(-1) as Bone;
  }

  /**
   * One thing with several joints, such as an animal and its legs. It gets one
   * outline all around, however its parts move.
   * @param builders One for each joint, relative to it. If one joint belongs to
   * another, add it there before all of them are baked.
   */
  addLinked(builders: readonly ((part: Group) => void)[]): Bone[] {
    const thing = addThing(this.#plan);
    return builders.map((build) => {
      const jointed = this.#createJointed();
      build(jointed);
      thing.add(jointed);
      return this.#joints.at(-1) as Bone;
    });
  }

  /** Something that follows the next joint. */
  #createJointed(): Jointed {
    const number = this.#joints.length;
    if (number >= mostPieces) throw new Error("There are too many pieces");
    const pulls = [[number, 1]] as const;
    this.#joints.push(new Bone());
    return new Jointed(() => pulls);
  }

  /**
   * Has to be called once, after the last piece was added.
   * @param toneOf How far something steps back behind everything else.
   */
  bake(
    baker: Baker,
    materials: InkMaterials,
    toneOf?: (part: Part) => Tone | undefined,
  ): void {
    // All pieces are built around the origin, so no joint has to be undone.
    const nothing = this.#joints.map(() => new Matrix4());
    const skeleton = new Skeleton(this.#joints, nothing);
    const surface = materials.createJointedGroup(
      baker.bake(this.#plan, toneOf && { toneOf }),
      skeleton,
    );
    // Three.js would have to look at every piece to find out how large it is.
    for (const mesh of surface.children) mesh.frustumCulled = false;
    const loose = this.#joints.filter(({ parent }) => !parent);
    this.object.add(surface, ...loose);
  }
}

/** Without any size, a piece is not drawn, but its place is still reserved. */
export function hidePiece(joint: Bone): void {
  joint.scale.setScalar(0);
}
