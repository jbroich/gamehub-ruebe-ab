import { type SkinnedMesh, Sphere, Vector3 } from "three";
import type { Baker } from "../ink/baker.ts";
import type { InkMaterials } from "../ink/ink-materials.ts";
import { baron } from "./baron.ts";
import { buildFigure } from "./build-figure.ts";
import type { FigureDesign } from "./design.ts";
import { type Expression, expressions } from "./face-brush.ts";
import { Figure } from "./figure.ts";
import { knarz } from "./knarz.ts";
import { kolben } from "./kolben.ts";
import { locke } from "./locke.ts";
import { splitter } from "./splitter.ts";
import { zunder } from "./zunder.ts";

export type FigureName =
  "KNARZ" | "ZUNDER" | "BARON" | "SPLITTER" | "LOCKE" | "KOLBEN";

export const figureNames = [
  "KNARZ",
  "ZUNDER",
  "BARON",
  "SPLITTER",
  "LOCKE",
  "KOLBEN",
] as const satisfies readonly FigureName[];

export const figureDesigns: Record<FigureName, FigureDesign> = {
  KNARZ: knarz,
  ZUNDER: zunder,
  BARON: baron,
  SPLITTER: splitter,
  LOCKE: locke,
  KOLBEN: kolben,
};

/** Large enough for every pose, with stretched arms and flying leaves. */
const reach = new Sphere(new Vector3(0, 1.4, 0), 3.4);

/**
 * Creates a member of the gang that is ready for the stage. Its `object` still
 * has to be added to a scene. `materials` frees everything in the end.
 * @param scale Compared to the size on the board. Being part of the design, it
 * also makes the steps shorter, so that no foot slides.
 * @param isOutstanding Whether it gets a light rim, so that everybody finds it.
 */
export function createFigure(
  name: FigureName,
  baker: Baker,
  materials: InkMaterials,
  scale = 1,
  isOutstanding = false,
): Figure {
  const original = figureDesigns[name];
  const design = { ...original, size: original.size * scale };
  const batches = baker.bake(buildFigure(design), { isOutstanding });
  const calmFace = batches.find(({ isDecal }) => isDecal);
  if (!calmFace) throw new Error(`${name} has no face`);
  // All faces are painted now, because a game must not stop for that later.
  const faces = new Map(
    expressions.map((expression) => {
      const paint =
        expression === "CALM"
          ? calmFace.paint
          : { ...calmFace.paint, drawing: design.face.paint(expression) };
      return [expression, materials.materialFor({ ...calmFace, paint })];
    }),
  );
  const showExpression = (expression: Expression): void => {
    const material = faces.get(expression);
    if (face && material) face.material = material;
  };
  const figure = new Figure(design, showExpression);
  const surface = materials.createJointedGroup(batches, figure.rig.skeleton);
  const meshes = surface.children as SkinnedMesh[];
  const face = meshes[batches.indexOf(calmFace)];
  // Three.js would look at every single point to find out how large it is.
  for (const mesh of meshes) mesh.boundingSphere = reach.clone();
  figure.object.add(surface);
  return figure;
}
