import { CatmullRomCurve3, Vector3 } from "three";
import type { Drawing } from "../ink/paint.ts";
import { palette } from "../ink/palette.ts";
import type { FlatPoint } from "../shapes/geometries.ts";

const strokeSteps = 40;

export const eyeColor = "#f6e9a6";
export const goldTooth = "#ffc21c";
export const throatColor = "#4a0d14";

/** What a face can tell. Every member of the gang does it in their own way. */
export const expressions = [
  "CALM",
  "STRAINED",
  "HIT",
  "TRIUMPHANT",
  "SULKING",
] as const;
export type Expression = (typeof expressions)[number];

/**
 * Paints a face. The middle is at 0, the edges are at -1 and 1, and y points
 * down.
 */
export class FaceBrush {
  readonly #context: CanvasRenderingContext2D;

  /** `size` is the width and height of the picture in pixels. */
  constructor(context: CanvasRenderingContext2D, size: number) {
    this.#context = context;
    context.translate(size / 2, size / 2);
    context.scale(size / 2, size / 2);
  }

  #trace(corners: readonly FlatPoint[]): void {
    this.#context.beginPath();
    for (const corner of corners) this.#context.lineTo(...corner);
    this.#context.closePath();
  }

  /** `outline` is the thickness of an ink line around the area. */
  fill(
    corners: readonly FlatPoint[],
    color: string = palette.ink,
    outline = 0,
  ): void {
    this.#trace(corners);
    this.#context.fillStyle = color;
    this.#context.fill();
    if (!outline) return;
    this.#context.lineWidth = outline;
    this.#context.lineJoin = "round";
    this.#context.strokeStyle = palette.ink;
    this.#context.stroke();
  }

  /** A stroke that is thick in the middle and thin at its ends. */
  stroke(
    points: readonly FlatPoint[],
    thickness = 0.05,
    color: string = palette.ink,
  ): void {
    this.#brush(
      points,
      (progress) => Math.sin(Math.PI * Math.min(1, 0.12 + progress * 0.88)),
      thickness,
      color,
    );
  }

  /** A stroke that keeps its thickness almost to its ends. */
  strokeEvenly(points: readonly FlatPoint[], thickness: number): void {
    this.#brush(
      points,
      (progress) => Math.min(1, 5 * Math.sin(Math.PI * progress)),
      thickness,
      palette.ink,
    );
  }

  #brush(
    points: readonly FlatPoint[],
    pressureAt: (progress: number) => number,
    thickness: number,
    color: string,
  ): void {
    const curve = new CatmullRomCurve3(
      points.map(([x, y]) => new Vector3(x, y, 0)),
    );
    const there: FlatPoint[] = [];
    const back: FlatPoint[] = [];
    for (let step = 0; step <= strokeSteps; step++) {
      const progress = step / strokeSteps;
      const { x, y } = curve.getPoint(progress);
      const along = curve.getTangent(progress);
      const reach = (thickness / 2) * pressureAt(progress);
      there.push([x - along.y * reach, y + along.x * reach]);
      back.unshift([x + along.y * reach, y - along.x * reach]);
    }
    this.fill([...there, ...back], color);
  }

  dot(
    [x, y]: FlatPoint,
    radius: number,
    color: string = palette.ink,
    verticalRadius = radius,
  ): void {
    this.#context.beginPath();
    this.#context.ellipse(x, y, radius, verticalRadius, 0, 0, 7);
    this.#context.fillStyle = color;
    this.#context.fill();
  }

  /** The pupil is cut off by the lids, that makes the look so nasty. */
  eye(
    lids: readonly FlatPoint[],
    outline: number,
    pupil: FlatPoint,
    pupilRadius: number,
  ): void {
    this.fill(lids, eyeColor, outline);
    this.#context.save();
    this.#trace(lids);
    this.#context.clip();
    this.dot(pupil, pupilRadius);
    this.#context.restore();
  }
}

/**
 * Most of the time, everyone looks calm. The other faces only appear for
 * moments, so they get along with a quarter of the memory.
 */
function sizeOf(expression: Expression): number {
  return expression === "CALM" ? 1024 : 512;
}

export function paintFace(
  expression: Expression,
  paint: (brush: FaceBrush) => void,
): Drawing {
  const size = sizeOf(expression);
  return {
    width: size,
    height: size,
    draw: (context) => paint(new FaceBrush(context, size)),
  };
}

/** Both sides of a face, where 1 is the right half of the picture. */
export const bothSides = [-1, 1] as const;
