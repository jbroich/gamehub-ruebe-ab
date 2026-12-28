import type { FlatPoint } from "../shapes/geometries.ts";
import { createGroundDrawing, type GroundBrush } from "./ground-brush.ts";
import { paintPuddle } from "./ground-stains.ts";

/** The areas north of the canal. Tones stay calm, so that the pads stand out. */

const fullTurn = Math.PI * 2;

/** Where the cobbles end and the road along the quay begins */
const roadStart = 5.02;

export const marketGround = createGroundDrawing(
  { left: -11.8, back: -7.5, width: 23.7, depth: 14.8 },
  11,
  (brush) => {
    brush.cover("#28434d");
    layCobbles(brush);
    paintLoadingBay(brush);
    const tracks = "#1f3842";
    brush.tracks(
      [
        [-9, 7],
        [-4, 6.2],
        [-0.6, 5],
        [1, 3.4],
        [2.2, 1.9],
        [4.4, 1.3],
        [7.6, 1.7],
        [10.4, 0.6],
        [11.8, -2],
      ],
      1.25,
      0.24,
      tracks,
    );
    brush.tracks(
      [
        [-4.4, 1.2],
        [-6.4, 0.5],
        [-7.7, 0.9],
        [-7.6, 2.2],
        [-5.9, 2.4],
        [-4.2, 1.9],
        [-3.6, 0.2],
        [-4.6, -1.4],
      ],
      0.7,
      0.15,
      tracks,
    );
    brush.stain([4.2, 2.1], [1.3, 0.5], "#25404a");
    brush.stain([-6.6, 1.6], [0.7, 0.4], "#25404a");
    paintPuddle(brush, [-6.6, 2.75], [1.35, 0.62], ["#ef8a24", "#f4d01c"]);
    paintPuddle(brush, [2.9, 2.55], [1.4, 0.6], ["#ef8a24", "#ff7a3a"]);
    paintPuddle(brush, [6.9, 6.1], [1.5, 0.5], ["#7de8ff", "#ff7a3a"]);
    paintPuddle(brush, [-10.4, 6.15], [1.1, 0.45], ["#7de8ff", "#ef8a24"]);
  },
);

function layCobbles(brush: GroundBrush): void {
  const { random } = brush;
  const tones = ["#34525c", "#3f606a", "#4a6e77", "#5a7f86"] as const;
  const [length, height] = [0.66, 0.42];
  for (let row = 0; row < 31; row++) {
    const z = -7.7 + row * height;
    if (z > roadStart - 0.2) break;
    for (let stone = -1; stone < 37; stone++) {
      const x = -11.9 + (stone + (row % 2) / 2) * length;
      // Where many feet and tires went, the stones are paler.
      const wear =
        Math.sin(x * 0.42 + z * 0.55) + Math.sin(x * 0.19 - z * 0.8 + 1.4);
      const tone = wear * 0.8 + 1.5 + random.between(-0.75, 0.75);
      const color = tones[Math.round(Math.min(3, Math.max(0, tone)))];
      if (!color || random.between(0, 1) < 0.02) continue;
      const size = [length - 0.07, height - 0.07] as const;
      brush.slab([x, z], size, color, 0.025);
    }
  }
  layRoad(brush, -11.8, 23.7);
}

/** Runs along the whole quay, whatever the area next to it is. */
function layRoad(brush: GroundBrush, left: number, width: number): void {
  const { random } = brush;
  brush.slab([left, roadStart], [width, 2.4], "#355661", 0);
  brush.slab([left, roadStart], [width, 0.16], "#7f9a96", 0);
  for (let patch = 0; patch < width / 3; patch++) {
    const place = [
      left + random.between(0, width),
      random.between(5.6, 7),
    ] as const;
    const color = random.pick(["#2f4d58", "#3d606b"]);
    brush.slab(place, [random.between(0.8, 2.6), 0.7], color, 0.08);
  }
  for (let mark = 0; mark * 2.65 < width; mark++) {
    const from = left + 0.6 + mark * 2.65;
    brush.slab([from, 5.7], [1.3, 0.14], "#c2bb9e", 0.02);
  }
  for (let crack = 0; crack < width / 3; crack++) {
    const from = [left + random.between(0, width), 5.3] as const;
    brush.crack(from, 1.4, 1.7, 0.035, "#1b2f38");
  }
}

/** Worn yellow stripes: whoever parks here gets unloaded, too. */
function paintLoadingBay(brush: GroundBrush): void {
  const { context } = brush;
  const paint = "#a9923a";
  context.save();
  context.beginPath();
  context.rect(-8.2, -1.5, 9.4, 1.35);
  context.clip();
  for (let stripe = 0; stripe < 13; stripe++) {
    const x = -8.8 + stripe * 0.85;
    brush.area(
      [
        [x, -0.1],
        [x + 0.3, -0.1],
        [x + 1.4, -1.6],
        [x + 1.1, -1.6],
      ],
      paint,
    );
  }
  context.restore();
  context.lineWidth = 0.14;
  context.strokeStyle = paint;
  context.strokeRect(-8.2, -1.5, 9.4, 1.35);
  // Paint wears off stone by stone.
  for (let chip = 0; chip < 60; chip++) {
    const place = [
      brush.random.between(-8.4, 1.2),
      brush.random.between(-1.6, 0),
    ] as const;
    brush.slab(place, [brush.random.between(0.1, 0.4), 0.09], "#3f606a", 0.03);
  }
}

export const coldStoreGround = createGroundDrawing(
  { left: -27.3, back: -7.5, width: 15.6, depth: 14.8 },
  7,
  (brush) => {
    brush.cover("#52727f");
    paintIce(brush);
    paintFrost(brush);
    layRoad(brush, -27.3, 15.6);
    // The ice reaches across the edge of the road.
    brush.stain([-22.4, 5.4], [2.3, 0.75], "#7193a0");
    brush.stain([-15.6, 5.3], [1.8, 0.6], "#7193a0");
    paintPuddle(brush, [-19.2, 6.35], [1.3, 0.4], ["#7de8ff", "#d8f4fb"]);
  },
);

function paintIce(brush: GroundBrush): void {
  const { random } = brush;
  const rim = "#a5c3cb";
  const sheets = [
    { place: [-18.9, 1.6], size: [7.6, 4.9] },
    { place: [-24.6, 1.4], size: [3, 3.6] },
  ] as const;
  for (const { place, size } of sheets) {
    const [across, along] = size;
    brush.stain(place, [across + 0.22, along + 0.2], "#44636f");
    brush.stain(place, size, "#6d8f9c");
    brush.stain(place, [across * 0.72, along * 0.66], "#7a9ca8");
  }
  // Somebody heavy fell here. Three times.
  const blows = [
    [-19.4, 2.5],
    [-15.3, 3],
    [-23.2, 2.3],
  ] as const;
  for (const blow of blows) {
    const arms = 9;
    const ends = Array.from({ length: arms }, (_, arm) => {
      const direction = ((arm + random.between(0, 0.6)) / arms) * fullTurn;
      const length = random.between(1.6, 3.9);
      const [x, z] = blow;
      brush.crack([x, z + 0.05], direction, length, 0.09, rim);
      brush.crack(blow, direction, length, 0.05, "#2e4c5a");
      const reach = random.between(0.7, 0.95);
      return [
        x + Math.cos(direction) * reach,
        z + Math.sin(direction) * reach * 0.8,
      ] as const;
    });
    const [first] = ends;
    if (first) brush.line([...ends, first], 0.045, "#2e4c5a");
  }
  // Traces of sliding feet
  for (let slide = 0; slide < 9; slide++) {
    const x = random.between(-25, -13);
    const z = random.between(-1.5, 4);
    const bend = random.between(-0.6, 0.6);
    const track: FlatPoint[] = [
      [x, z],
      [x + 1.1, z + bend],
      [x + 2.4, z + bend * 0.5],
    ];
    brush.line(track, 0.05, rim);
  }
}

function paintFrost(brush: GroundBrush): void {
  const { random } = brush;
  const frost = "#a9c6cd";
  // It creeps out from under the doors.
  const tongues: FlatPoint[] = [[-27.3, -7.5]];
  for (let x = -27.3; x < -11.7; x += 0.42) {
    const isDoor = Math.abs(((x + 27.1) % 3.7) - 1.8) < 1.1;
    const reach = random.between(0.1, 0.9) + (isDoor ? 0.8 : 0);
    tongues.push([x, -3.4 + reach], [x + 0.21, -3.3]);
  }
  tongues.push([-11.7, -7.5]);
  brush.area(tongues, frost);
  const flowers = [
    [-25.8, 3.3, 0.8],
    [-13.2, -1, 0.9],
    [-17.1, 2, 0.75],
    [-21.8, -0.9, 0.9],
    [-26, -1.6, 0.6],
    [-14, 6.4, 0.45],
    [-20.6, 6.5, 0.4],
  ] as const;
  for (const [x, z, size] of flowers) {
    for (let arm = 0; arm < 6; arm++) {
      const angle = (arm / 6) * fullTurn + x;
      const at = (reach: number, turn = 0): FlatPoint => [
        x + Math.cos(angle + turn) * size * reach,
        z + Math.sin(angle + turn) * size * reach,
      ];
      brush.line([[x, z], at(1)], 0.07, frost);
      brush.line([at(0.85, 0.35), at(0.55), at(0.85, -0.35)], 0.05, frost);
    }
  }
}

const slabTones = ["#4d6068", "#54686f", "#5a6f76", "#516369"] as const;
const roadPaint = "#a9923a";

export const portGround = createGroundDrawing(
  { left: 10.2, back: -7.5, width: 20.2, depth: 14.8 },
  5,
  (brush) => {
    const { random } = brush;
    brush.cover("#2c3b44");
    const [width, depth] = [2.55, 2.1];
    for (let row = 0; row < 8; row++) {
      for (let slab = 0; slab < 9; slab++) {
        const place = [9.4 + slab * width, -8.6 + row * depth] as const;
        const size = [width - 0.08, depth - 0.08] as const;
        brush.slab(place, size, random.pick(slabTones), 0.02);
      }
    }
    brush.scatter(26, (place) => {
      const direction = random.between(0, fullTurn);
      brush.crack(place, direction, random.between(0.8, 2), 0.035, "#26343c");
    });
    brush.stain([20.6, 1.4], [1.9, 0.8], "#3d4d55");
    brush.stain([15.4, 6], [1.6, 0.5], "#3d4d55");
    brush.stain([25.2, 2.4], [1.3, 0.7], "#3d4d55");
    paintBays(brush);
    layRails(brush);
    paintPuddle(brush, [22.9, 6.25], [1.5, 0.42], ["#ef8a24", "#f4d01c"]);
    paintPuddle(brush, [28.2, 3.9], [1, 0.9], ["#ffe96a", "#ef8a24"]);
  },
);

function paintBays(brush: GroundBrush): void {
  const { context } = brush;
  context.strokeStyle = roadPaint;
  context.lineWidth = 0.13;
  for (const [x, z, width, depth] of [
    [14.6, -3.4, 4.7, 3.4],
    [20, -3.4, 4.7, 3.4],
  ] as const) {
    context.strokeRect(x, z, width, depth);
  }
  // Nobody may stand here, so somebody always does.
  context.save();
  context.beginPath();
  context.rect(21.7, 0.35, 3.2, 1.55);
  context.clip();
  for (let stripe = 0; stripe < 9; stripe++) {
    const x = 20.6 + stripe * 0.6;
    brush.line(
      [
        [x, 2],
        [x + 1.4, 0.2],
      ],
      0.17,
      roadPaint,
    );
  }
  context.restore();
  context.strokeRect(21.7, 0.35, 3.2, 1.55);
  const digits: FlatPoint[][] = [
    [
      [15.2, 0.35],
      [16.1, 0.35],
      [15.5, 1.75],
    ],
    [
      [28.2, 0.8],
      [27.6, 1.1],
      [27.5, 1.9],
      [28.2, 2.2],
      [28.6, 1.8],
      [28.2, 1.4],
      [27.6, 1.6],
    ],
  ];
  context.lineWidth = 0.24;
  context.lineJoin = "miter";
  for (const digit of digits) {
    context.beginPath();
    for (const [x, z] of digit) context.lineTo(x, z);
    context.stroke();
  }
  brush.slab([10.4, 6.5], [20, 0.16], roadPaint, 0.02);
}

/** One pair for the crane, one for the wagons that no longer come. */
function layRails(brush: GroundBrush): void {
  const layRail = (place: FlatPoint, size: FlatPoint, steel: FlatPoint) => {
    brush.slab(place, size, "#26343c", 0);
    const inset = [
      place[0] + (size[0] - steel[0]) / 2,
      place[1] + (size[1] - steel[1]) / 2,
    ] as const;
    brush.slab(inset, steel, "#8397a0", 0);
  };
  for (const x of [13.2, 26.6]) {
    layRail([x - 0.17, -7.5], [0.34, 14], [0.12, 14]);
  }
  for (const z of [2.35, 3.2]) {
    layRail([10.2, z], [20.2, 0.3], [20.2, 0.11]);
  }
}
