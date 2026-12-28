import type { Good } from "../../../shared/minigames/stocktaking.ts";
import { flatAcid, flatBone, flatInk } from "../frame/flat-picture.ts";

type Corner = readonly [x: number, y: number];

/** Everything fits into a box of 100 by 100, with the ground at the bottom. */
type Shape =
  | { readonly color: string; readonly corners: readonly Corner[] }
  | {
      readonly color: string;
      readonly center: Corner;
      readonly radius: number | Corner;
    };

const box = (
  color: string,
  left: number,
  top: number,
  width: number,
  height: number,
): Shape => ({
  color,
  corners: [
    [left, top],
    [left + width, top],
    [left + width, top + height],
    [left, top + height],
  ],
});
const disc = (
  color: string,
  x: number,
  y: number,
  radius: number | Corner,
): Shape => ({ color, center: [x, y], radius });
const cutout = (color: string, ...corners: Corner[]): Shape => ({
  color,
  corners,
});

const steel = "#b9c6cc";
const red = "#c9402a";
const green = "#4c8a3a";
const brown = "#a4713a";

/** The same goods as in the scene, known by their shapes as well. */
const drawings: Readonly<Record<Good, readonly Shape[]>> = {
  RADIO: [
    box(steel, 76, 8, 4, 36),
    box("#e07a1f", 8, 40, 84, 56),
    disc(steel, 30, 70, 15),
    disc(steel, 70, 70, 15),
    box(flatAcid, 26, 46, 48, 6),
  ],
  GNOME: [
    box("#2f6f9a", 28, 62, 44, 34),
    disc("#e7a878", 50, 46, 16),
    cutout(flatBone, [32, 48], [68, 48], [60, 70], [50, 80], [40, 70]),
    cutout(red, [30, 40], [70, 40], [54, 2]),
  ],
  FISH: [
    box("#bfeef7", 4, 80, 92, 16),
    cutout("#2f6f84", [68, 56], [96, 34], [90, 56], [96, 80]),
    disc("#3f8fa6", 42, 56, [36, 22]),
    disc(flatBone, 22, 50, 7),
  ],
  BOOT: [
    cutout(green, [22, 16], [54, 16], [54, 58], [84, 66], [84, 88], [22, 88]),
    box("#2a3d18", 18, 88, 70, 8),
    box(flatAcid, 18, 12, 40, 10),
  ],
  TOASTER: [
    box("#d99a4e", 20, 18, 24, 34),
    box("#5a3218", 54, 18, 24, 34),
    box(steel, 8, 46, 84, 42),
    box("#3a3340", 6, 88, 88, 8),
    disc(red, 74, 68, 6),
  ],
  CACTUS: [
    disc(green, 50, 40, [14, 34]),
    box(green, 18, 36, 34, 9),
    box(green, 14, 20, 11, 25),
    box(green, 50, 46, 34, 9),
    box(green, 76, 28, 11, 27),
    box("#cf6a3a", 26, 66, 48, 30),
  ],
  CLOCK: [
    disc(steel, 28, 22, 12),
    disc(steel, 72, 22, 12),
    disc(flatAcid, 50, 58, 36),
    disc(flatBone, 50, 58, 27),
    box(flatInk, 48, 38, 5, 22),
    box(flatInk, 48, 56, 18, 5),
  ],
  BOTTLES: [18, 50, 82].flatMap((x) => [
    box(x === 50 ? "#8a4a1f" : "#3f7a3a", x - 13, 40, 26, 56),
    box(x === 50 ? "#8a4a1f" : "#3f7a3a", x - 5, 16, 10, 24),
    box(flatBone, x - 13, 60, 26, 18),
  ]),
  CANS: [
    [8, 56],
    [54, 56],
    [31, 14],
  ].flatMap(([x = 0, y = 0]) => [
    box(steel, x, y, 38, 40),
    box(red, x, y + 8, 38, 24),
    disc(flatBone, x + 19, y + 20, 7),
  ]),
  JAR: [
    box("#b8d08a", 20, 28, 60, 68),
    disc("#557f28", 36, 64, [7, 22]),
    disc("#557f28", 52, 62, [7, 22]),
    disc("#557f28", 67, 65, [7, 22]),
    box("#a3271f", 22, 12, 56, 16),
  ],
  LAMP: [
    box("#3a3340", 46, 50, 8, 34),
    disc("#8a5aa8", 50, 84, [24, 12]),
    cutout("#f2c43a", [32, 10], [68, 10], [88, 54], [12, 54]),
  ],
  SAFE: [
    box("#4f6070", 12, 20, 76, 74),
    box("#6d8090", 22, 30, 56, 54),
    disc(flatBone, 42, 57, 13),
    box(flatAcid, 64, 46, 6, 22),
  ],
  TEDDY: [
    disc(brown, 32, 16, 10),
    disc(brown, 68, 16, 10),
    disc(brown, 24, 66, 11),
    disc(brown, 76, 66, 11),
    disc(brown, 50, 74, 26),
    disc(brown, 50, 34, 24),
    disc("#dcb47a", 50, 42, 11),
    disc(flatInk, 41, 28, 4),
  ],
  KETTLE: [
    cutout("#3a3340", [28, 34], [28, 8], [72, 8], [72, 34], [62, 34], [62, 18]),
    cutout(red, [30, 52], [4, 30], [2, 40], [28, 74]),
    disc(red, 54, 66, [36, 30]),
    disc(flatBone, 48, 60, 5),
    disc(flatBone, 66, 72, 5),
  ],
};

/** @param x The left upper corner. */
export function drawFlatGood(
  paper: CanvasRenderingContext2D,
  good: Good,
  { x, y, size }: { x: number; y: number; size: number },
): void {
  const scale = size / 100;
  paper.save();
  paper.translate(x, y);
  paper.scale(scale, scale);
  paper.lineWidth = 3.5 / scale;
  paper.lineJoin = "round";
  paper.strokeStyle = flatInk;
  for (const shape of drawings[good]) {
    paper.beginPath();
    if ("corners" in shape) {
      for (const [across, down] of shape.corners) paper.lineTo(across, down);
      paper.closePath();
    } else {
      const { center, radius } = shape;
      const [width, height] =
        typeof radius === "number" ? [radius, radius] : radius;
      paper.ellipse(...center, width, height, 0, 0, 2 * Math.PI);
    }
    paper.fillStyle = shape.color;
    paper.stroke();
    paper.fill();
  }
  paper.restore();
}
