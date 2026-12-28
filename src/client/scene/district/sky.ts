import type { Drawing } from "../ink/paint.ts";
import type { FlatPoint } from "../shapes/geometries.ts";

/** The usual view of the camera, the picture goes on around it. */
const view = { width: 1280, height: 720 };
/** How much more there is, as shares of the view: to each side, and above */
export const skyReach = { aside: 1, above: 0.5 };
/** Large shapes only, so fewer pixels than on the screen are enough. */
const scale = 0.75;
const silhouette = "#2a1622";

/** Sunset in hard stripes, with clouds, chimneys and cranes in front of it. */
export const sky: Drawing = {
  width: view.width * (1 + 2 * skyReach.aside) * scale,
  height: view.height * (1 + skyReach.above) * scale,
  draw(context) {
    context.save();
    context.scale(scale, scale);
    context.translate(
      view.width * skyReach.aside,
      view.height * skyReach.above,
    );
    paintStripes(context);
    paintStars(context);
    context.fillStyle = "#f9b23a";
    paintDisc(context, [238, 88], 52);
    context.fillStyle = "#fbdc5e";
    paintDisc(context, [238, 88], 40);
    paintClouds(context);
    paintSmoke(context);
    paintSilhouettes(context);
    context.restore();
  },
};

function paintStripes(context: CanvasRenderingContext2D): void {
  const left = -view.width * skyReach.aside;
  const width = view.width * (1 + 2 * skyReach.aside);
  const stripes = [
    ["#2f1830", -0.5],
    ["#44192f", -0.2],
    ["#5a1f2c", -0.06],
    ["#96301f", 0.05],
    ["#d1531f", 0.1],
    ["#ef8a24", 0.15],
    ["#f6a93a", 0.27],
  ] as const;
  for (const [color, top] of stripes) {
    context.fillStyle = color;
    context.beginPath();
    context.moveTo(left, view.height);
    // The edges are drawn by hand, the last pixels have to stay level.
    const steps = 60;
    for (let step = 0; step <= steps; step++) {
      const sway = Math.sin(step * 1.7 + top * 40) * 2.2;
      const isEdge = step === 0 || step === steps;
      context.lineTo(
        left + (step / steps) * width,
        top * view.height + (isEdge || top === -0.5 ? 0 : sway),
      );
    }
    context.lineTo(left + width, view.height);
    context.fill();
  }
}

function paintStars(context: CanvasRenderingContext2D): void {
  context.fillStyle = "#d9b48a";
  for (let star = 0; star < 70; star++) {
    const x = -1240 + ((star * 977) % 3760);
    const y = -350 + ((star * 353) % 330);
    paintDisc(context, [x, y], star % 5 ? 1.8 : 3.2);
  }
}

function paintDisc(
  context: CanvasRenderingContext2D,
  [x, y]: FlatPoint,
  radius: number,
): void {
  context.beginPath();
  context.arc(x, y, radius, 0, 7);
  context.fill();
}

/** Flat below, round above, and lit from where the sun goes down */
function paintClouds(context: CanvasRenderingContext2D): void {
  const clouds = [
    [-1080, 70, 1.4],
    [-700, 20, 1.1],
    [-420, 96, 1.2],
    [-130, 40, 1.3],
    [92, 112, 0.75],
    [470, 34, 1.15],
    [640, 104, 0.8],
    [830, 62, 1],
    [1180, 116, 0.9],
    [1500, 40, 1.3],
    [1900, 90, 1.2],
    [2260, 30, 1.2],
  ] as const;
  for (const [x, y, size] of clouds) {
    const puffs = [
      [-70, -4, 15],
      [-44, -13, 21],
      [-8, -20, 28],
      [34, -12, 22],
      [66, -4, 14],
    ] as const;
    for (const [color, lift, inset] of [
      ["#3b1626", 0, 3.5],
      ["#7a2c2a", 0, 0],
      ["#c8552c", 7, -5],
    ] as const) {
      context.fillStyle = color;
      context.save();
      context.beginPath();
      context.rect(x - 130 * size, y - 70 * size, 260 * size, 70 * size + 3);
      context.clip();
      for (const [across, up, radius] of puffs) {
        const place = [x + across * size, y + (up - lift) * size] as const;
        paintDisc(context, place, Math.max(4, (radius + inset) * size));
      }
      context.restore();
    }
    // Two thin ones drift below.
    context.fillStyle = "#7a2c2a";
    context.fillRect(x - 96 * size, y + 5, 120 * size, 4 * size);
    context.fillRect(x - 8 * size, y + 13, 92 * size, 3.5 * size);
  }
}

/** From the chimneys below, always with the wind */
function paintSmoke(context: CanvasRenderingContext2D): void {
  for (const [x, y, size] of [
    [343, 44, 1],
    [382, 22, 0.8],
    [993, 24, 1.1],
    [-388, 30, 1.2],
    [1708, 30, 1.2],
  ] as const) {
    for (const [color, extra] of [
      ["#3b1626", 3],
      ["#61303a", 0],
    ] as const) {
      context.fillStyle = color;
      for (let puff = 0; puff < 9; puff++) {
        const place = [
          x + puff * 21 * size + Math.sin(puff * 1.9) * 5,
          y - puff * 10 * size + Math.cos(puff * 2.3) * 4,
        ] as const;
        paintDisc(context, place, (6 + puff * 2.4) * size + extra);
      }
    }
  }
}

function paintSilhouettes(context: CanvasRenderingContext2D): void {
  context.fillStyle = silhouette;
  const chimneys = [
    { left: 330, width: 26, height: 106 },
    { left: 372, width: 20, height: 128 },
    { left: 900, width: 60, height: 60 },
    { left: 980, width: 26, height: 126 },
    { left: -400, width: 24, height: 120 },
    { left: -340, width: 60, height: 74 },
    { left: 1696, width: 24, height: 120 },
    { left: 1780, width: 70, height: 66 },
  ];
  for (const chimney of chimneys) {
    const top = 150 - chimney.height;
    context.fillRect(chimney.left, top, chimney.width, 300);
  }
  context.lineWidth = 7;
  context.strokeStyle = silhouette;
  for (const offset of [0, -1900, 900]) {
    const craneLines: [FlatPoint, FlatPoint][] = [
      [
        [1090, 270],
        [1090, 26],
      ],
      [
        [1010, 40],
        [1240, 40],
      ],
      [
        [1090, 12],
        [1020, 40],
      ],
      [
        [1090, 12],
        [1230, 40],
      ],
      [
        [1210, 40],
        [1210, 78],
      ],
    ];
    context.beginPath();
    for (const [[fromX, fromY], [toX, toY]] of craneLines) {
      context.moveTo(fromX + offset, fromY);
      context.lineTo(toX + offset, toY);
    }
    context.stroke();
  }
}
