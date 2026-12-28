import type { Drawing } from "../ink/paint.ts";
import type { FlatPoint } from "../shapes/geometries.ts";
import { createRandom, type Random } from "../shapes/random.ts";

/** A rectangle of the district, seen from above, in meters. */
export interface Plot {
  readonly left: number;
  readonly back: number;
  readonly width: number;
  readonly depth: number;
}

/** Enough for the closest view of the board, see `View`. */
const pixelsPerMeter = 72;
const fullTurn = Math.PI * 2;

/** Paints on the ground in the coordinates of the district, x and z. */
export class GroundBrush {
  readonly context: CanvasRenderingContext2D;
  readonly plot: Plot;
  readonly random: Random;

  constructor(context: CanvasRenderingContext2D, plot: Plot, random: Random) {
    this.context = context;
    this.plot = plot;
    this.random = random;
  }

  cover(color: string): void {
    const { left, back, width, depth } = this.plot;
    this.context.fillStyle = color;
    this.context.fillRect(left, back, width, depth);
  }

  area(corners: readonly FlatPoint[], color: string): void {
    this.context.beginPath();
    for (const [x, z] of corners) this.context.lineTo(x, z);
    this.context.closePath();
    this.context.fillStyle = color;
    this.context.fill();
  }

  /** A stone or a slab with corners that are a little off. */
  slab(
    [x, z]: FlatPoint,
    [width, depth]: FlatPoint,
    color: string,
    crookedness = 0.03,
  ): void {
    const off = () => this.random.between(-crookedness, crookedness);
    this.area(
      [
        [x + off(), z + off()],
        [x + width + off(), z + off()],
        [x + width + off(), z + depth + off()],
        [x + off(), z + depth + off()],
      ],
      color,
    );
  }

  /** A stain with a soft outline, but a hard edge. */
  stain([x, z]: FlatPoint, [across, along]: FlatPoint, color: string): void {
    const count = 11;
    const corners = Array.from({ length: count }, (_, corner) => {
      const angle = (corner / count) * fullTurn;
      const reach = this.random.between(0.72, 1.08);
      return [
        x + Math.cos(angle) * across * reach,
        z + Math.sin(angle) * along * reach,
      ] as const;
    });
    this.#trace(corners, true);
    this.context.fillStyle = color;
    this.context.fill();
  }

  /** A smooth line through all points. */
  line(points: readonly FlatPoint[], width: number, color: string): void {
    this.#trace(points, false);
    this.context.lineWidth = width;
    this.context.strokeStyle = color;
    this.context.lineCap = this.context.lineJoin = "round";
    this.context.stroke();
  }

  /** Straight pieces, as something breaks. */
  crack(
    [x, z]: FlatPoint,
    direction: number,
    length: number,
    width: number,
    color: string,
  ): FlatPoint {
    const { context, random } = this;
    const pieces = Math.max(3, Math.round(length / 0.45));
    context.beginPath();
    context.moveTo(x, z);
    let [atX, atZ] = [x, z];
    for (let piece = 0; piece < pieces; piece++) {
      const angle = direction + random.between(-0.7, 0.7);
      atX += (Math.cos(angle) * length) / pieces;
      atZ += (Math.sin(angle) * length) / pieces;
      context.lineTo(atX, atZ);
    }
    context.lineWidth = width;
    context.strokeStyle = color;
    context.lineJoin = "miter";
    context.stroke();
    return [atX, atZ];
  }

  /** Two lines beside each other, with the profile of a tire across them. */
  tracks(
    points: readonly FlatPoint[],
    gauge: number,
    width: number,
    color: string,
  ): void {
    for (const side of [-gauge / 2, gauge / 2]) {
      const beside = points.map(([x, z], index): FlatPoint => {
        const [fromX, fromZ] = points[Math.max(0, index - 1)] ?? [x, z];
        const [toX, toZ] = points[Math.min(points.length - 1, index + 1)] ?? [
          x,
          z,
        ];
        const length = Math.hypot(toX - fromX, toZ - fromZ) || 1;
        return [
          x - ((toZ - fromZ) / length) * side,
          z + ((toX - fromX) / length) * side,
        ];
      });
      this.context.setLineDash([0.16, 0.07]);
      this.line(beside, width, color);
      this.context.setLineDash([]);
    }
  }

  disc([x, z]: FlatPoint, radius: number, color: string): void {
    this.context.beginPath();
    this.context.arc(x, z, radius, 0, fullTurn);
    this.context.fillStyle = color;
    this.context.fill();
  }

  /** Runs the task for many random places on the plot. */
  scatter(count: number, task: (place: FlatPoint) => void): void {
    const { left, back, width, depth } = this.plot;
    for (let index = 0; index < count; index++) {
      const x = this.random.between(left, left + width);
      task([x, this.random.between(back, back + depth)]);
    }
  }

  #trace(points: readonly FlatPoint[], isClosed: boolean): void {
    const { context } = this;
    const pointAt = (index: number): FlatPoint =>
      points[(index + points.length) % points.length] ?? [0, 0];
    const middleAfter = (index: number): FlatPoint => {
      const [from, to] = [pointAt(index), pointAt(index + 1)];
      return [(from[0] + to[0]) / 2, (from[1] + to[1]) / 2];
    };
    context.beginPath();
    context.moveTo(...(isClosed ? middleAfter(-1) : pointAt(0)));
    const last = isClosed ? points.length : points.length - 1;
    for (let index = 0; index < last; index++) {
      context.quadraticCurveTo(...pointAt(index), ...middleAfter(index));
    }
    if (!isClosed) context.lineTo(...pointAt(points.length - 1));
  }
}

/** A picture of the ground that knows where it belongs. */
export interface GroundDrawing extends Drawing {
  readonly plot: Plot;
}

export function createGroundDrawing(
  plot: Plot,
  seed: number,
  paint: (brush: GroundBrush) => void,
): GroundDrawing {
  return {
    plot,
    width: Math.round(plot.width * pixelsPerMeter),
    height: Math.round(plot.depth * pixelsPerMeter),
    draw(context) {
      context.save();
      context.scale(pixelsPerMeter, pixelsPerMeter);
      context.translate(-plot.left, -plot.back);
      paint(new GroundBrush(context, plot, createRandom(seed)));
      context.restore();
    },
  };
}
