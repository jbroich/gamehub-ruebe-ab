import { Group, MathUtils, type Object3D } from "three";
import { flat } from "../ink/paint.ts";
import { palette } from "../ink/palette.ts";
import { addDecal, layDown } from "../ink/parts.ts";
import type { Workshop } from "../minigame/minigame-scene.ts";
import { createCutout, createDisc, createPanel } from "../shapes/geometries.ts";
import type { Course } from "./course.ts";
import { vaultTop, waterY } from "./measures.ts";
import { findGrates } from "./tunnel.ts";

/** Between these, a shaft gets narrower, or it would cover the whole picture. */
const [widestAhead, gone] = [9, 4.5];
/** From each of these on, the canal is a bit darker. */
const nights = [20, 29, 39, 50];

/** What falls through the grates, and the dark behind it. */
export class Lights {
  readonly objects: readonly Object3D[];
  readonly #shafts: readonly Object3D[];
  readonly #pools: readonly Object3D[];
  readonly #nights: readonly Object3D[];

  constructor({ baker, materials }: Workshop) {
    // Transparent things are sorted by their place, so each is on its own.
    const create = (add: (plan: Group) => void) => {
      const plan = new Group();
      add(plan);
      return materials.createGroup(baker.bake(plan));
    };
    const grates = findGrates(0);
    this.#shafts = grates.map(() =>
      create((plan) => {
        const top = vaultTop - 0.2;
        const shape = createCutout([
          [-0.6, top],
          [0.6, top],
          [1.5, waterY],
          [-1.5, waterY],
        ]);
        addDecal(plan, shape, flat(palette.lampLight, { opacity: 0.1 }));
      }),
    );
    this.#pools = grates.map(() =>
      create((plan) => {
        const light = flat(palette.lampLight, { opacity: 0.16 });
        layDown(addDecal(plan, createDisc(1.5, 36), light)).scale.y = 0.75;
      }),
    );
    this.#nights = nights.map(() =>
      create((plan) => {
        const dark = flat("#07161a", { opacity: 0.38 });
        addDecal(plan, createPanel(44, 26), dark, [0, 3, 0]);
      }),
    );
    this.objects = [...this.#nights, ...this.#shafts, ...this.#pools];
  }

  show(course: Course, distance: number): void {
    findGrates(distance).forEach((ahead, grate) => {
      const [shaft, pool] = [this.#shafts[grate], this.#pools[grate]];
      if (!shaft || !pool) return;
      course.place(shaft, 0, 0, ahead);
      shaft.scale.x = MathUtils.smoothstep(ahead, gone, widestAhead);
      shaft.visible = shaft.scale.x > 0;
      course.place(pool, 0, waterY + 0.025, ahead);
    });
    nights.forEach((ahead, index) => {
      const night = this.#nights[index];
      if (night) course.place(night, 0, 0, ahead);
    });
  }
}
