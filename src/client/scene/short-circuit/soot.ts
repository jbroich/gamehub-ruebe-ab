import { type Material, SkinnedMesh } from "three";
import type { Figure } from "../figures/figure.ts";
import type { InkMaterials } from "../ink/ink-materials.ts";

export type Skin = "CLEAN" | "GLARING" | "BURNT";

/** Changes what a figure is covered in. Its face always stays readable. */
export class Soot {
  readonly #surfaces: {
    readonly mesh: SkinnedMesh;
    readonly skins: Readonly<Record<Skin, Material>>;
  }[] = [];

  constructor(figure: Figure, materials: InkMaterials) {
    figure.object.traverse((object) => {
      if (!(object instanceof SkinnedMesh)) return;
      const clean = object.material as Material;
      // Faces are painted on top of the body. White eyes in a black face are
      // what makes it funny, and the figure changes its faces itself.
      if (clean.transparent) return;
      this.#surfaces.push({
        mesh: object as SkinnedMesh,
        skins: {
          CLEAN: clean,
          GLARING: materials.tint(clean, "#fff7c2", 5),
          BURNT: materials.tint(clean, "#3b3036"),
        },
      });
    });
  }

  show(skin: Skin): void {
    for (const { mesh, skins } of this.#surfaces) mesh.material = skins[skin];
  }
}
