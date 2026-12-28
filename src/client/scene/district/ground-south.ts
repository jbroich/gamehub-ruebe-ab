import type { FlatPoint } from "../shapes/geometries.ts";
import { createGroundDrawing, type GroundBrush } from "./ground-brush.ts";
import { paintGrease, paintOil, paintPuddle } from "./ground-stains.ts";

/** The areas south of the canal. Tones stay calm, so that the pads stand out. */

const fullTurn = Math.PI * 2;

export const greenhouseGround = createGroundDrawing(
  { left: -28.3, back: 12.4, width: 17.9, depth: 10.75 },
  13,
  (brush) => {
    brush.cover("#5b5234");
    const grass = ["#4c5b2c", "#55652f", "#475529"];
    for (const [x, z, across, along] of [
      [-27, 13.2, 3, 1.6],
      [-19, 12.6, 9, 1],
      [-28, 18.4, 1.8, 2.6],
      [-20.6, 18.9, 2.4, 0.8],
      [-15.4, 18.9, 3.6, 0.9],
      [-11.2, 21, 1.3, 2.4],
      [-20.6, 22.4, 1.2, 1.4],
      [-11.4, 13.6, 1.4, 1.6],
    ] as const) {
      brush.stain([x, z], [across, along], brush.random.pick(grass));
    }
    paintBed(brush, [-23.3, 12.85], [10.1, 2.6], 4);
    paintBed(brush, [-19.1, 20.15], [6.9, 2.85], 4);
    paintBed(brush, [-28, 19.7], [6.3, 3.2], 5);
    paintPath(brush, [
      [-10.2, 17.8],
      [-11.6, 17.8],
      [-13, 16.6],
      [-17, 16.4],
      [-18.7, 17.8],
      [-20.6, 16.9],
      [-22.6, 16.4],
      [-24.6, 16.3],
      [-24.9, 14],
      [-24.7, 12],
    ]);
    paintPath(brush, [
      [-13.4, 16],
      [-14.2, 14.6],
      [-18, 14.4],
      [-21.8, 14.5],
      [-23, 16],
    ]);
    paintGrassBlades(brush);
    paintPuddle(brush, [-26.6, 17.2], [0.95, 0.6], ["#ef8a24", "#ffe96a"]);
    paintPuddle(brush, [-12.1, 19.4], [0.9, 0.4], ["#ff7a3a", "#7de8ff"]);
  },
);

/** Dark soil with furrows that follow the hand, not the ruler. */
function paintBed(
  brush: GroundBrush,
  [x, z]: FlatPoint,
  [width, depth]: FlatPoint,
  rows: number,
): void {
  brush.slab([x - 0.12, z - 0.1], [width + 0.24, depth + 0.2], "#33291f", 0.1);
  brush.slab([x, z], [width, depth], "#493a2a", 0.08);
  const gap = depth / rows;
  for (let row = 0; row < rows; row++) {
    const middle = z + (row + 0.5) * gap;
    const furrow = Array.from({ length: 9 }, (_, step): FlatPoint => {
      const sway = brush.random.between(-0.07, 0.07);
      return [x + 0.2 + (step / 8) * (width - 0.4), middle + sway];
    });
    brush.line(furrow, gap * 0.42, "#574632");
    const shade = furrow.map(([at, along]): FlatPoint => {
      return [at, along + gap * 0.3];
    });
    brush.line(shade, 0.09, "#2c231b");
    for (let sprout = 0; sprout < width / 0.55; sprout++) {
      const at = x + 0.35 + sprout * 0.55;
      if (brush.random.between(0, 1) < 0.35) continue;
      for (const lean of [-0.1, 0.1]) {
        const leaf: FlatPoint[] = [
          [at, middle + 0.06],
          [at + lean, middle - 0.12],
        ];
        brush.line(leaf, 0.06, "#7a8f3a");
      }
    }
  }
}

function paintPath(brush: GroundBrush, points: readonly FlatPoint[]): void {
  brush.line(points, 2.55, "#4b432b");
  brush.line(points, 2.35, "#7a6d47");
  brush.line(points, 1.3, "#877a51");
  // Boots, always two and two
  for (const [index, [x, z]] of points.entries()) {
    const [toX, toZ] = points[index + 1] ?? [x, z];
    const length = Math.hypot(toX - x, toZ - z);
    const steps = Math.floor(length / 0.55);
    for (let step = 0; step < steps; step++) {
      const share = step / steps;
      const side = step % 2 ? 0.16 : -0.16;
      const across = ((toZ - z) / length) * side;
      const along = ((toX - x) / length) * side;
      brush.disc(
        [x + (toX - x) * share - across, z + (toZ - z) * share + along],
        0.085,
        "#665a3a",
      );
    }
  }
}

function paintGrassBlades(brush: GroundBrush): void {
  brush.scatter(150, ([x, z]) => {
    const isEdge = z < 13.4 || z > 18.6 || x < -26 || x > -12;
    if (!isEdge) return;
    for (const lean of [-0.12, 0, 0.12]) {
      const blade: FlatPoint[] = [
        [x, z],
        [x + lean, z - 0.26],
      ];
      brush.line(blade, 0.045, "#7c8d42");
    }
  });
}

const tile = 0.98;

export const foodAlleyGround = createGroundDrawing(
  { left: -10.5, back: 12.4, width: 21.2, depth: 10.75 },
  17,
  (brush) => {
    const { random } = brush;
    brush.cover("#2f2640");
    for (let row = -1; row < 24; row++) {
      for (let column = -1; column < 23; column++) {
        const x = -10.5 + (column + (row % 2 ? 0.5 : 0)) * tile;
        const z = 12.4 + row * tile * 0.5;
        const isMissing = random.between(0, 1) < 0.035;
        const tones = row % 2 ? darkTiles : paleTiles;
        const color = isMissing ? "#443a3c" : random.pick(tones);
        const half = tile / 2 - 0.035;
        brush.area(
          [
            [x, z - half],
            [x + half, z],
            [x, z + half],
            [x - half, z],
          ],
          color,
        );
        if (row % 4 === 0 && column % 2 === 0) {
          brush.disc([x, z], 0.13, "#8a6d4a");
        }
      }
    }
    for (const z of [12.5, 22.25]) paintFrieze(brush, z);
    paintMosaic(brush, [1.2, 20.55]);
    for (const [x, z, size] of [
      [-8.4, 16, 0.8],
      [-3.4, 15.9, 0.6],
      [6.3, 15.9, 0.9],
      [-3.6, 19.9, 0.7],
      [-7.2, 21.5, 0.8],
      [5.9, 21.6, 0.75],
      [9.4, 19.8, 0.7],
      [-9.6, 19.4, 0.6],
      [-0.6, 15.5, 0.5],
    ] as const) {
      paintGrease(brush, [x, z], size);
    }
    paintPuddle(brush, [-5.6, 15.95], [1.25, 0.36], ["#7de8ff", "#ff7a3a"]);
    paintPuddle(brush, [3.9, 15.85], [1.1, 0.36], ["#ff5a2a", "#ffd23a"]);
    paintPuddle(brush, [8.6, 16], [1.1, 0.34], ["#a8e04a", "#ffd23a"]);
    paintPuddle(brush, [-3.7, 21.6], [1.2, 0.42], ["#ff7a3a", "#ffe96a"]);
    paintPuddle(brush, [9.5, 21.4], [0.9, 0.5], ["#a8e04a", "#ffe96a"]);
  },
);

const darkTiles = ["#46395a", "#4a3d5e", "#413553"] as const;
const paleTiles = ["#5d4c70", "#574668", "#625175"] as const;

/** A band of teeth along the edge */
function paintFrieze(brush: GroundBrush, z: number): void {
  brush.slab([-10.5, z], [21.2, 0.62], "#2f2640", 0);
  brush.slab([-10.5, z + 0.06], [21.2, 0.08], "#8a6d4a", 0);
  for (let tooth = 0; tooth < 36; tooth++) {
    const x = -10.5 + tooth * 0.6;
    const color = tooth % 2 ? "#74505a" : "#8a6d4a";
    brush.area(
      [
        [x + 0.05, z + 0.56],
        [x + 0.3, z + 0.2],
        [x + 0.55, z + 0.56],
      ],
      color,
    );
  }
}

/** An onion, sliced. The pride of the street, laid by somebody in tears. */
function paintMosaic(brush: GroundBrush, place: FlatPoint): void {
  const [x, z] = place;
  const rings = [
    ["#2a2138", 1.72],
    ["#8d6538", 1.62],
    ["#b08a52", 1.42],
    ["#7c5a5e", 1.3],
    ["#a58a72", 1.1],
    ["#7c5a5e", 0.86],
    ["#a58a72", 0.68],
    ["#7c5a5e", 0.44],
    ["#b08a52", 0.26],
  ] as const;
  for (const [color, radius] of rings) brush.disc(place, radius, color);
  // The joints between its stones
  for (let joint = 0; joint < 20; joint++) {
    const angle = (joint / 20) * fullTurn;
    const at = (radius: number): FlatPoint => [
      x + Math.cos(angle) * radius,
      z + Math.sin(angle) * radius,
    ];
    brush.line([at(joint % 2 ? 0.86 : 0.44), at(1.62)], 0.035, "#2a2138");
  }
}

export const scrapyardGround = createGroundDrawing(
  { left: 10.6, back: 12.4, width: 18.3, depth: 10.75 },
  19,
  (brush) => {
    const { random } = brush;
    brush.cover("#64503e");
    for (const [x, z, across, along, color] of [
      [14, 13.4, 4.4, 1.7, "#4a3a2f"],
      [21, 13.2, 5, 1.6, "#4a3a2f"],
      [24.6, 19.8, 4, 2.2, "#574434"],
      [15.6, 20.8, 4.6, 1.9, "#574434"],
      [18.6, 17, 6.4, 1.5, "#725c46"],
      [27.4, 15.2, 1.8, 2, "#574434"],
      [21, 22, 3, 0.9, "#725c46"],
    ] as const) {
      brush.stain([x, z], [across, along], color);
    }
    paintRuts(brush, [
      [10.6, 19.4],
      [13, 19],
      [16, 18.2],
      [19, 19.3],
      [22, 19.2],
      [25, 17.4],
      [28.9, 17.6],
    ]);
    paintRuts(brush, [
      [19.6, 15],
      [18.2, 16.8],
      [18.4, 19],
      [20.6, 21],
      [23.8, 21.6],
      [28.9, 20.8],
    ]);
    paintRuts(brush, [
      [14.4, 15],
      [12.6, 17],
      [12.4, 20],
      [13.6, 23.2],
    ]);
    paintPlate(brush, [22.9, 20.3], [2.7, 1.5]);
    paintPlate(brush, [11.3, 20.6], [2.2, 1.6]);
    paintPlate(brush, [15.9, 13.9], [2, 1.2]);
    for (const [x, z, across, along] of [
      [16.1, 21.6, 1.7, 0.85],
      [26.9, 19.9, 1.2, 0.8],
      [20.2, 15.7, 1.2, 0.5],
      [24.2, 14.4, 0.9, 0.5],
    ] as const) {
      paintOil(brush, [x, z], [across, along]);
    }
    paintPuddle(brush, [19.7, 20.4], [1.3, 0.6], ["#ef8a24", "#7de8ff"]);
    paintPuddle(brush, [13.1, 18.4], [1, 0.45], ["#ef8a24", "#f4d01c"]);
    brush.scatter(260, (place) => {
      const color = random.pick(["#3d3029", "#83705a", "#7a4a30", "#52606a"]);
      const size = random.between(0.05, 0.15);
      brush.slab(place, [size, size * 0.8], color, 0.03);
    });
  },
);

function paintRuts(brush: GroundBrush, points: readonly FlatPoint[]): void {
  const beside = (offset: number) =>
    points.map(([x, z]): FlatPoint => [x, z + offset]);
  for (const side of [-0.55, 0.55]) {
    brush.line(beside(side + 0.05), 0.5, "#7d6750");
    brush.line(beside(side), 0.4, "#46372c");
  }
  brush.tracks(points, 1.1, 0.24, "#33271f");
}

/** Lies where the ground gave way the last time */
function paintPlate(
  brush: GroundBrush,
  [x, z]: FlatPoint,
  [width, depth]: FlatPoint,
): void {
  brush.slab([x - 0.08, z - 0.06], [width + 0.16, depth + 0.16], "#2a211d", 0);
  brush.slab([x, z], [width, depth], "#55626a", 0.04);
  for (let rib = 0; rib < width / 0.3 - 1; rib++) {
    const at = x + 0.2 + rib * 0.3;
    const mark: FlatPoint[] = [
      [at, z + 0.3],
      [at + 0.14, z + depth - 0.3],
    ];
    brush.line(mark, 0.05, "#425058");
  }
  for (const across of [0.14, width - 0.14]) {
    for (const along of [0.14, depth - 0.14]) {
      brush.disc([x + across, z + along], 0.07, "#232a30");
    }
  }
}
