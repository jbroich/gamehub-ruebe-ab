import type { FigureName } from "../figures/cast.ts";
import { flat } from "../ink/paint.ts";
import { palette } from "../ink/palette.ts";
import { addDecal, layDown, type Thing } from "../ink/parts.ts";
import {
  createCutout,
  createDisc,
  type FlatPoint,
} from "../shapes/geometries.ts";

/**
 * A sign for each of the gang, so that color is not all that tells whose block
 * it is. As large as a disc with a radius of 1, seen from above.
 */
const drawings: Readonly<Record<FigureName, (draw: Pen) => void>> = {
  // An onion that somebody cut in half.
  KNARZ: (draw) => {
    draw.disc(0, 0, 0.72);
    draw.disc(0, 0, 0.5, true);
    draw.disc(0, 0, 0.3);
  },
  // A flame.
  ZUNDER: (draw) =>
    draw.shape([
      [-0.42, -0.62],
      [0.42, -0.62],
      [0.62, -0.1],
      [0.36, 0.28],
      [0.3, -0.08],
      [0.02, 0.78],
      [-0.26, 0.12],
      [-0.4, 0.34],
      [-0.6, -0.12],
    ]),
  // The moustache.
  BARON: (draw) => {
    for (const side of [-1, 1]) {
      draw.shape(
        mirror(side, [
          [0, 0.2],
          [0, -0.12],
          [0.3, -0.32],
          [0.62, -0.26],
          [0.88, 0.02],
          [0.86, 0.36],
          [0.72, 0.4],
          [0.7, 0.12],
          [0.52, 0.02],
          [0.3, 0.26],
        ]),
      );
    }
  },
  // Three leaves of a leek.
  SPLITTER: (draw) => {
    for (const lean of [-0.55, 0, 0.55]) {
      const height = lean === 0 ? 0.8 : 0.58;
      draw.shape([
        [lean * 0.25 - 0.12, -0.7],
        [lean * 0.25 + 0.12, -0.7],
        [lean + 0.17, height - 0.42],
        [lean, height],
        [lean - 0.17, height - 0.42],
      ]);
    }
  },
  // Curls of a perm.
  LOCKE: (draw) => {
    for (const [x, y] of [
      [-0.4, -0.22],
      [0.4, -0.22],
      [0, 0.4],
    ] as const) {
      draw.disc(x, y, 0.36);
      draw.disc(x, y, 0.16, true);
    }
  },
  // Corn, row by row.
  KOLBEN: (draw) => {
    for (const x of [-0.42, 0, 0.42]) {
      for (const y of [-0.42, 0, 0.42]) {
        draw.shape([
          [x - 0.15, y - 0.15],
          [x + 0.15, y - 0.15],
          [x + 0.15, y + 0.15],
          [x - 0.15, y + 0.15],
        ]);
      }
    }
  },
};

interface Pen {
  disc(x: number, y: number, radius: number, isHole?: boolean): void;
  shape(corners: readonly FlatPoint[]): void;
}

function mirror(side: number, corners: readonly FlatPoint[]): FlatPoint[] {
  const mirrored = corners.map(([x, y]): FlatPoint => [x * side, y]);
  // The front of a shape is where its corners run against the clock.
  return side < 0 ? mirrored.toReversed() : mirrored;
}

/** Paints the sign of somebody flat onto something, facing up. */
export function addEmblem(
  thing: Thing,
  name: FigureName,
  color: string,
  { height, radius }: { height: number; radius: number },
): void {
  let layer = 0;
  const lay = (
    geometry: ReturnType<typeof createDisc>,
    paint: string,
    [x, y]: FlatPoint = [0, 0],
    scale = radius,
  ) => {
    layer += 0.0015;
    const part = addDecal(
      thing,
      geometry,
      flat(paint, { isPulledForward: true }),
      [x * radius, height + layer, -y * radius],
    );
    layDown(part).scale.set(scale, scale, 1);
  };
  lay(createDisc(1.16, 20), palette.ink);
  lay(createDisc(1, 20), color);
  drawings[name]({
    disc: (x, y, size, isHole = false) =>
      lay(createDisc(size, 14), isHole ? color : palette.ink, [x, y]),
    shape: (corners) => lay(createCutout(corners), palette.ink),
  });
}
