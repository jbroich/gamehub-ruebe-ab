import { Vector3 } from "three";
import { cel, flat } from "../ink/paint.ts";
import { addDecal, addPart, type Position, type Thing } from "../ink/parts.ts";
import { createBall, createTube } from "../shapes/geometries.ts";

/** Sits upright and looks at whoever comes along. */
export function addRat(
  piece: Thing,
  [x, y, z]: Position,
  size: number,
  turn: number,
): void {
  const fur = cel("#6f5f6d");
  const pink = cel("#d98a86");
  const [across, ahead] = [Math.cos(turn), Math.sin(turn)];
  /** `right`, `up` and `front` as the rat sees it. */
  const at = (right: number, up: number, front: number): Position => [
    x + (right * across + front * ahead) * size,
    y + up * size,
    z + (front * across - right * ahead) * size,
  ];
  const ball = (radius: number) => createBall(radius * size, 12, 9);
  addPart(piece, ball(0.17), fur, at(0, 0.15, 0)).scale.y = 1.15;
  addPart(piece, ball(0.12), fur, at(0, 0.38, 0.06));
  addPart(piece, ball(0.065), cel("#8a7886"), at(0, 0.35, 0.18));
  addPart(piece, ball(0.03), pink, at(0, 0.36, 0.25));
  for (const side of [-1, 1]) {
    addPart(piece, ball(0.065), pink, at(side * 0.1, 0.49, 0.03));
    const eye = flat("#ff5a2a", { isPulledForward: true });
    addDecal(piece, ball(0.028), eye, at(side * 0.055, 0.41, 0.17));
  }
  const tail = [
    at(0.05, 0.05, -0.12),
    at(0.25, 0.04, -0.22),
    at(0.32, 0.12, -0.1),
  ].map((place) => new Vector3(...place));
  const tube = createTube(tail, {
    radius: 0.022 * size,
    segments: 8,
    sides: 5,
  });
  addPart(piece, tube, pink);
}
