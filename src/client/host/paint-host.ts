import {
  faceStretch,
  type HostFace,
  paintHostFace,
} from "../scene/host/host-face.ts";
import type { FlatPoint } from "../scene/shapes/geometries.ts";
import { createRandom } from "../scene/shapes/random.ts";

const ink = "#120d18";
const leafColors = ["#8fc22f", "#a8d43c", "#6fa324", "#c0de55"];

/** Paints Kresse for whoever has no scene, with the same face as in the scene. */
export function paintHost(
  paper: CanvasRenderingContext2D,
  face: HostFace,
  size: number,
): void {
  paper.reset();
  paper.scale(size, size);
  paper.lineJoin = "round";
  paintHair(paper);
  const fill = (corners: readonly FlatPoint[], color: string, line = 0.022) => {
    paper.beginPath();
    for (const corner of corners) paper.lineTo(...corner);
    paper.closePath();
    paper.fillStyle = color;
    paper.fill();
    paper.lineWidth = line;
    paper.strokeStyle = ink;
    paper.stroke();
  };
  fill(
    [
      [0.1, 0.36],
      [0.9, 0.36],
      [0.84, 1.05],
      [0.16, 1.05],
    ],
    "#a9bdb6",
  );
  // The light comes from the left, as everywhere in the game.
  paper.fillStyle = "#120d1826";
  paper.fillRect(0.72, 0.37, 0.12, 0.7);
  fill(
    [
      [0.05, 0.31],
      [0.7, 0.3],
      [0.69, 0.41],
      [0.05, 0.42],
    ],
    "#8ea59f",
  );
  fill(
    [
      [0.75, 0.34],
      [0.95, 0.4],
      [0.92, 0.5],
      [0.73, 0.43],
    ],
    "#8ea59f",
  );

  const drawing = paintHostFace(face);
  const height = 0.53;
  const width = height * faceStretch;
  paper.save();
  paper.translate(0.49 - width / 2, 0.43);
  paper.scale(width / drawing.width, height / drawing.height);
  drawing.draw(paper);
  paper.restore();

  // The megaphone
  fill(
    [
      [0.75, 0.72],
      [0.85, 0.7],
      [0.86, 0.82],
      [0.76, 0.83],
    ],
    "#efe4c8",
  );
  fill(
    [
      [0.84, 0.7],
      [0.97, 0.57],
      [0.985, 0.94],
      [0.86, 0.83],
    ],
    "#e5341c",
  );
}

function paintHair(paper: CanvasRenderingContext2D): void {
  const random = createRandom(77);
  const stems = Array.from({ length: 34 }, (_, index) => {
    const across = (index / 33) * 2 - 1;
    const wave = Math.exp(-(((across + 0.25) / 0.6) ** 2));
    return {
      foot: 0.5 + across * 0.36,
      tip: 0.5 + across * 0.42 + random.between(-0.05, 0.05),
      top: 0.26 - wave * 0.17 + random.between(-0.02, 0.07),
      color: random.pick(leafColors),
      turn: random.between(-0.5, 0.5),
    };
  });
  for (const { foot, tip, top } of stems) {
    for (const [color, width] of [
      [ink, 0.022],
      ["#c3cf84", 0.009],
    ] as const) {
      paper.beginPath();
      paper.moveTo(foot, 0.36);
      paper.quadraticCurveTo(foot, 0.22, tip, top);
      paper.lineWidth = width;
      paper.strokeStyle = color;
      paper.stroke();
    }
  }
  paper.lineWidth = 0.013;
  paper.strokeStyle = ink;
  for (const { tip, top, color, turn } of stems) {
    for (const side of [-1, 1]) {
      paper.beginPath();
      paper.ellipse(
        tip + side * 0.03,
        top,
        0.038,
        0.021,
        turn - side * 0.5,
        0,
        7,
      );
      paper.fillStyle = color;
      paper.fill();
      paper.stroke();
    }
  }
}
