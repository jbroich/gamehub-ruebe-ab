import { type Material, SkinnedMesh } from "three";
import type { InkMaterials } from "../ink/ink-materials.ts";
import type { Figure } from "./figure.ts";

/** What somebody is covered in. */
export interface Coat {
  /** Makes everything on the figure darker or lighter by this color. */
  readonly color: string;
  /** Above 1, it is brighter than the light allows. */
  readonly strength?: number;
  /** Comes on top, for paint that hides what is below it. */
  readonly glow?: string;
}

/**
 * Covers a figure in something and cleans it again. Its face stays as it is:
 * white eyes in a black face are what makes it funny, and nobody has to guess
 * who that is.
 */
export class Coating {
  readonly #materials: InkMaterials;
  readonly #surfaces: readonly {
    readonly mesh: SkinnedMesh;
    readonly clean: Material;
  }[];
  #shown: Coat | undefined;

  constructor(figure: Figure, materials: InkMaterials) {
    this.#materials = materials;
    const surfaces: { mesh: SkinnedMesh; clean: Material }[] = [];
    figure.object.traverse((object) => {
      if (!(object instanceof SkinnedMesh)) return;
      const clean = object.material as Material;
      // Faces are painted on top of the body, and the figure changes them.
      if (!clean.transparent) surfaces.push({ mesh: object, clean });
    });
    this.#surfaces = surfaces;
  }

  /** May be called for every frame. Without a coat, the figure is clean. */
  show(coat: Coat | undefined): void {
    if (coat === this.#shown) return;
    this.#shown = coat;
    for (const { mesh, clean } of this.#surfaces) {
      mesh.material = coat ? this.#materials.tint(clean, coat) : clean;
    }
  }
}
