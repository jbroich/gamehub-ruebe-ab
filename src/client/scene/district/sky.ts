import type { Drawing } from "../ink/paint.ts";
import type { FlatPoint } from "../shapes/geometries.ts";

const width = 1280;
const height = 720;
const silhouette = "#2a1622";

/** Sunset in hard stripes, with chimneys and a crane in front of the sun. */
export const sky: Drawing = {
  width,
  height,
  draw(context) {
    const stripes = [
      ["#5a1f2c", 0],
      ["#96301f", 0.05],
      ["#d1531f", 0.1],
      ["#ef8a24", 0.15],
    ] as const;
    for (const [color, top] of stripes) {
      context.fillStyle = color;
      context.fillRect(0, top * height, width, height);
    }
    context.fillStyle = "#f7d24a";
    context.beginPath();
    context.arc(238, 74, 38, 0, 7);
    context.fill();

    context.fillStyle = silhouette;
    const chimneys = [
      { left: 330, width: 26, height: 96 },
      { left: 372, width: 20, height: 120 },
      { left: 900, width: 60, height: 60 },
      { left: 980, width: 26, height: 118 },
    ];
    for (const chimney of chimneys) {
      const top = 150 - chimney.height;
      context.fillRect(chimney.left, top, chimney.width, 200);
    }

    const craneLines: [FlatPoint, FlatPoint][] = [
      [
        [1090, 170],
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
    context.lineWidth = 7;
    context.strokeStyle = silhouette;
    context.beginPath();
    for (const [from, to] of craneLines) {
      context.moveTo(...from);
      context.lineTo(...to);
    }
    context.stroke();
  },
};
