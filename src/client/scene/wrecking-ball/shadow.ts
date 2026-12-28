import { type Bone } from "three";
import {
  type Ball,
  findPlaceInLane,
  laneHalfWidth,
  type Lane,
} from "../../../shared/minigames/wrecking-ball.ts";
import { flat } from "../ink/paint.ts";
import { palette } from "../ink/palette.ts";
import { addDecal, layDown } from "../ink/parts.ts";
import { hidePiece, type Pieces } from "../minigame/pieces.ts";
import { createCutout, createPanel } from "../shapes/geometries.ts";
import { strokeDistance } from "./measures.ts";

interface Stroke {
  readonly joint: Bone;
  readonly x: number;
  readonly z: number;
}

/** How quickly a shadow runs across the roof, in meters per step. */
const pace = 1.3;
const borderCount = 2;
/** Everything that moves in one drawing has a limit. */
const mostStrokes = 230;

/**
 * Where the ball comes through, drawn as in every comic: with strokes. They are
 * fixed to the roof, and those that lie in the shadow show up. So the shadow
 * ends exactly where the roof does.
 */
export class Shadow {
  readonly #strokes: readonly Stroke[];
  readonly #borders: readonly Bone[];
  readonly #halfWidth: number;
  readonly #halfDepth: number;

  constructor(
    pieces: Pieces,
    { halfWidth, halfDepth }: { halfWidth: number; halfDepth: number },
  ) {
    this.#halfWidth = halfWidth;
    this.#halfDepth = halfDepth;
    const [wide, deep] = [2 * halfWidth - 0.4, 2 * halfDepth - 0.3];
    // On a larger roof, they are a bit further apart, but not more of them.
    const distance = Math.max(
      strokeDistance,
      Math.sqrt((wide * deep) / mostStrokes),
    );
    const columns = Math.floor(wide / distance);
    const rows = Math.floor(deep / distance);
    const strokes: Stroke[] = [];
    for (let row = 0; row < rows; row++) {
      for (let column = 0; column < columns; column++) {
        const joint = pieces.add((piece) => {
          const ink = flat("#2a141a", { isPulledForward: true });
          const long = distance * 0.74;
          const shape = createCutout([
            [-long / 2 - 0.12, -long / 2],
            [-long / 2 + 0.12, -long / 2],
            [long / 2 + 0.12, long / 2],
            [long / 2 - 0.12, long / 2],
          ]);
          layDown(addDecal(piece, shape, ink));
        });
        const x = (column - (columns - 1) / 2) * distance;
        const z = (row - (rows - 1) / 2) * distance;
        joint.position.set(x, 0.05, z);
        strokes.push({ joint, x, z });
      }
    }
    this.#strokes = strokes;
    this.#borders = Array.from({ length: borderCount }, () =>
      pieces.add((piece) => {
        const paint = flat(palette.acid, { isPulledForward: true });
        layDown(addDecal(piece, createPanel(1, 0.09), paint));
      }),
    );
  }

  /** @param clearStep Since when the shadow is there. */
  show(ball: Ball, step: number, clearStep: number): void {
    const shadow = ball.findShadow(step);
    if (!shadow || ball.details.isOver) {
      for (const { joint } of this.#strokes) hidePiece(joint);
      for (const border of this.#borders) hidePiece(border);
      return;
    }
    const { lane } = shadow;
    // It comes from where the ball will come from.
    const front = ball.turnX - this.#halfWidth + (step - clearStep) * pace;
    const isFlying = step >= shadow.swing.from;
    const passed = isFlying
      ? findPlaceInLane(ball.placeAt(step), lane).along
      : -Infinity;
    for (const stroke of this.#strokes) {
      const { along, aside } = findPlaceInLane(stroke, lane);
      const missing = laneHalfWidth - Math.abs(aside);
      const isDark = missing > 0 && along < front && along > passed - 0.8;
      // Thinner at its edges, so that it looks like a shadow and not like a mat.
      stroke.joint.scale.setScalar(isDark ? Math.min(1, 0.55 + missing) : 0);
    }
    this.#borders.forEach((border, index) => {
      const aside = (index === 0 ? -1 : 1) * laneHalfWidth;
      this.#placeBorder(border, lane, aside, Math.max(0, passed), front);
    });
  }

  /** A line as long as the roof is below it. */
  #placeBorder(
    border: Bone,
    { from, to }: Lane,
    aside: number,
    start: number,
    end: number,
  ): void {
    const length = Math.hypot(to.x - from.x, to.z - from.z);
    const way = { x: (to.x - from.x) / length, z: (to.z - from.z) / length };
    const corner = { x: from.x + way.z * aside, z: from.z - way.x * aside };
    const [limitX, limitZ] = [this.#halfWidth - 0.1, this.#halfDepth - 0.1];
    const cut = (value: number, slope: number, limit: number) => {
      if (Math.abs(slope) < 0.001) {
        return Math.abs(value) < limit ? [-Infinity, Infinity] : [1, 0];
      }
      const ends = [(-limit - value) / slope, (limit - value) / slope];
      return [Math.min(...ends), Math.max(...ends)];
    };
    const [fromX = 0, toX = 0] = cut(corner.x, way.x, limitX);
    const [fromZ = 0, toZ = 0] = cut(corner.z, way.z, limitZ);
    const first = Math.max(fromX, fromZ, start);
    const last = Math.min(toX, toZ, end);
    if (last <= first) return hidePiece(border);
    const middle = (first + last) / 2;
    border.position.set(
      corner.x + way.x * middle,
      0.055,
      corner.z + way.z * middle,
    );
    border.rotation.y = -Math.atan2(way.z, way.x);
    border.scale.set(last - first, 1, 1);
  }
}
