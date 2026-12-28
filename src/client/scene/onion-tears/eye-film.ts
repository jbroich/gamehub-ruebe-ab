import { Group, Vector3 } from "three";
import type { Look } from "../../minigames/onion-tears/onion-watch.ts";
import { Body } from "../figures/body.ts";
import { figureDesigns, type FigureName } from "../figures/cast.ts";
import { paintFace } from "../figures/face-brush.ts";
import type { Figure } from "../figures/figure.ts";
import { jointNumbers } from "../figures/joints.ts";
import type { Workshop } from "../minigame/minigame-scene.ts";
import { type EyePlan, type EyeSpot, paintLook } from "./eye-paint.ts";

function bothEyes(
  x: number,
  y: number,
  halfWidth: number,
  halfHeight: number,
  lidColor: string,
): EyePlan {
  const spot = { y, halfWidth, halfHeight };
  return { left: { x: -x, ...spot }, right: { x, ...spot }, lidColor };
}

/** Where the eyes are in `figures/faces/`, as they look when it burns. */
const eyePlans: Readonly<Record<FigureName, EyePlan>> = {
  KNARZ: bothEyes(0.26, 0, 0.18, 0.1, "#b8741f"),
  ZUNDER: bothEyes(0.4, -0.04, 0.27, 0.15, "#a81c10"),
  BARON: bothEyes(0.4, 0.05, 0.27, 0.12, "#5f3378"),
  SPLITTER: {
    left: { x: -0.38, y: -0.14, halfWidth: 0.31, halfHeight: 0.3 },
    right: { x: 0.44, y: -0.12, halfWidth: 0.25, halfHeight: 0.12 },
    lidColor: "#9fbf52",
  },
  LOCKE: bothEyes(0.36, -0.03, 0.22, 0.11, "#cfc6a6"),
  KOLBEN: bothEyes(0.38, -0.04, 0.27, 0.13, "#d49c10"),
};

const looks: readonly Look[] = [1, 2, 3, "SHUT", "WEEPING"];

/** What an onion does to a pair of eyes. Lies on the face, and moves with it. */
export class EyeFilm {
  readonly #films: ReadonlyMap<Look, Group>;
  readonly #eyes: readonly [Vector3, Vector3];
  #figure: Figure | undefined;

  constructor({ baker, materials }: Workshop, name: FigureName) {
    const { body: shape, face } = figureDesigns[name];
    const body = new Body(shape);
    const plan = eyePlans[name];
    this.#films = new Map(
      looks.map((look) => {
        const root = new Group();
        const drawing = paintFace("STRAINED", (brush) =>
          paintLook(brush, plan, look),
        );
        body.addFace(root, drawing, face, face.at);
        const film = materials.createGroup(baker.bake(root));
        for (const mesh of film.children) mesh.renderOrder = -4;
        film.matrixAutoUpdate = false;
        film.visible = false;
        return [look, film];
      }),
    );
    const placeOf = ({ x, y }: EyeSpot) =>
      body.frontAt((x * face.width) / 2, face.at - (y * face.height) / 2, 0.05);
    this.#eyes = [placeOf(plan.left), placeOf(plan.right)];
  }

  /** Has to be called for every frame, with the figure whose eyes these are. */
  show(figure: Figure, look: Look): void {
    this.#attachTo(figure);
    for (const [kind, film] of this.#films) film.visible = kind === look;
  }

  /** Where one of the eyes is, in the scene. */
  placeOf(side: 0 | 1, target: Vector3): Vector3 {
    target.copy(this.#eyes[side]);
    if (!this.#figure) return target;
    const { rig } = this.#figure;
    const rest = rig.skeleton.boneInverses[jointNumbers.chest];
    if (rest) target.applyMatrix4(rest);
    return rig.jointOf("chest").localToWorld(target);
  }

  #attachTo(figure: Figure): void {
    if (this.#figure === figure) return;
    this.#figure = figure;
    const chest = figure.rig.jointOf("chest");
    const rest = figure.rig.skeleton.boneInverses[jointNumbers.chest];
    for (const film of this.#films.values()) {
      if (rest) film.matrix.copy(rest);
      // A hair in front of the face that is painted there anyway.
      film.matrix.elements[14] = (film.matrix.elements[14] ?? 0) + 0.014;
      chest.add(film);
    }
  }
}
