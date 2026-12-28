import type { FlatPoint } from "../shapes/geometries.ts";
import { createGroundDrawing } from "./ground-brush.ts";

/** Pictures that repeat, for everything the pads do not lie on. */

export const streetTile = createGroundDrawing(
  { left: 0, back: 0, width: 8, depth: 8 },
  23,
  (brush) => {
    brush.cover("#1f343d");
    const [length, height] = [0.8, 0.5];
    for (let row = 0; row < 16; row++) {
      for (let stone = 0; stone < 10; stone++) {
        const x = (stone + (row % 2) / 2) * length;
        const color = brush.random.pick(["#2d464f", "#314c55", "#36525b"]);
        // What leaves the picture on the right comes back on the left.
        for (const from of [x, x - 8]) {
          const place = [from + 0.04, row * height + 0.04] as const;
          brush.slab(place, [length - 0.08, height - 0.08], color, 0);
        }
      }
    }
  },
);

export const ballastTile = createGroundDrawing(
  { left: 0, back: 0, width: 8, depth: 4 },
  29,
  (brush) => {
    const { random } = brush;
    brush.cover("#393b42");
    for (let stone = 0; stone < 420; stone++) {
      const size = random.between(0.1, 0.24);
      const place = [
        random.between(0.1, 7.6),
        random.between(0.1, 3.7),
      ] as const;
      const color = random.pick(["#4a4c52", "#55565a", "#2b2c34", "#4d463f"]);
      brush.slab(place, [size, size * 0.8], color, 0.04);
    }
  },
);

export const waterTile = createGroundDrawing(
  { left: 0, back: 0, width: 12, depth: 8 },
  31,
  (brush) => {
    const { random } = brush;
    brush.cover("#1b4860");
    for (let wave = 0; wave < 34; wave++) {
      const [x, z] = [random.between(0.3, 9.6), random.between(0.3, 7.7)];
      const length = random.between(0.7, 2);
      const color = random.pick(["#245b74", "#153a50", "#2d6880", "#b0662a"]);
      const crest: FlatPoint[] = [
        [x, z],
        [x + length / 2, z - 0.08],
        [x + length, z],
      ];
      brush.line(crest, random.between(0.07, 0.15), color);
    }
  },
);
