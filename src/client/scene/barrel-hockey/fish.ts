import type { Object3D } from "three";
import { cel } from "../ink/paint.ts";
import { palette } from "../ink/palette.ts";
import { addDecal, addPart, type Position } from "../ink/parts.ts";
import {
  createDisc,
  createSlab,
  type FlatPoint,
} from "../shapes/geometries.ts";

const outline: readonly FlatPoint[] = [
  [0, 0.42],
  [0.11, 0.3],
  [0.14, 0.1],
  [0.1, -0.12],
  [0.045, -0.26],
  [0.15, -0.44],
  [0, -0.37],
  [-0.15, -0.44],
  [-0.045, -0.26],
  [-0.1, -0.12],
  [-0.14, 0.1],
  [-0.11, 0.3],
];

/** Where one belongs that is not there yet. */
export function addFishMark(board: Object3D, place: Position): void {
  const mark = createSlab(outline, 0.004);
  addDecal(board, mark, cel(palette.ink), place).scale.setScalar(1.35);
}

/** A herring that looks up and does not understand anything anymore. */
export function buildFish(fish: Object3D): void {
  addPart(fish, createSlab(outline, 0.07), cel("#b8ccd2"), [0, 0, -0.035]);
  const back = outline.map(([x, y]): FlatPoint => [x * 0.45 - 0.06, y * 0.86]);
  addDecal(fish, createSlab(back, 0.004), cel("#54849a"), [0, 0, 0.036]);
  for (const side of [-1, 1]) {
    const eye = createDisc(0.032, 10);
    const place = [side * 0.055, 0.27, 0.045] as const;
    addDecal(fish, eye, cel(palette.bone), place);
    const pupil = createDisc(0.014, 8);
    addDecal(fish, pupil, cel(palette.ink), [place[0], place[1], 0.047]);
  }
}
