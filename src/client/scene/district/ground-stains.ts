import type { FlatPoint } from "../shapes/geometries.ts";
import type { GroundBrush } from "./ground-brush.ts";

/** Water that shows the lights of the night, as strokes across the picture. */
export function paintPuddle(
  brush: GroundBrush,
  [x, z]: FlatPoint,
  [across, along]: FlatPoint,
  lights: readonly string[],
): void {
  const { random } = brush;
  const mud = [across + 0.12, along + 0.1] as const;
  brush.stain([x, z], mud, "#1d2f3a");
  brush.stain([x, z], [across * 0.96, along * 0.94], "#1a4257");
  const strokes = 5;
  for (let stroke = 0; stroke < strokes; stroke++) {
    const share = (stroke + 0.5) / strokes;
    const length = across * random.between(0.5, 1.1) * Math.sin(share * 3.1);
    const from = x - length / 2 + random.between(-0.15, 0.15) * across;
    const row = z + (share - 0.5) * along * 1.4;
    brush.slab([from, row], [length, 0.075], random.pick(lights), 0.02);
  }
}

/** Oil floats on whatever is wet, in all the colors that oil has. */
export function paintOil(
  brush: GroundBrush,
  place: FlatPoint,
  [across, along]: FlatPoint,
): void {
  const rings = [
    ["#2a2129", 1],
    ["#3f3a5c", 0.8],
    ["#2f5c68", 0.64],
    ["#6d4a6e", 0.47],
    ["#8a6c3c", 0.3],
    ["#2a2129", 0.17],
  ] as const;
  for (const [color, share] of rings) {
    brush.stain(place, [across * share, along * share], color);
  }
}

/** What drops from the pans and never gets wiped away */
export function paintGrease(
  brush: GroundBrush,
  [x, z]: FlatPoint,
  size: number,
): void {
  brush.stain([x, z], [size, size * 0.62], "#352b41");
  const drops = 4;
  for (let drop = 0; drop < drops; drop++) {
    const angle = brush.random.between(0, 6.28);
    const reach = size * brush.random.between(1.1, 1.6);
    const beside = [
      x + Math.cos(angle) * reach,
      z + Math.sin(angle) * reach * 0.6,
    ] as const;
    brush.disc(beside, size * brush.random.between(0.07, 0.16), "#352b41");
  }
  brush.line(
    [
      [x - size * 0.5, z - size * 0.15],
      [x - size * 0.1, z - size * 0.34],
      [x + size * 0.4, z - size * 0.2],
    ],
    size * 0.09,
    "#7b6a86",
  );
}
