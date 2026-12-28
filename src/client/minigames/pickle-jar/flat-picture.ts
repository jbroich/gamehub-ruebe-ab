import {
  findLevel,
  isLying,
  type Jar,
  type Slice,
} from "../../../shared/minigames/pickle-jar.ts";
import {
  drawFlatPawn,
  drawLine,
  flatBone as bone,
  type FlatPicture,
  flatInk as ink,
  type Projection,
} from "../frame/flat-picture.ts";

const width = 960;
const height = 600;
/** Seen from above at an angle, so depth and height look shorter than width. */
const depthScale = 0.8;
const heightScale = 0.6;
const seeds = 7;

/** Gurkenglas seen from above. */
export function createFlatPickleJar(jar: Jar): FlatPicture {
  const pixelsPerMeter = 250 / jar.radius;
  const paper: Projection = {
    pixelsPerMeter,
    toX: (x) => width / 2 + x * pixelsPerMeter,
    toY: (z, up = 0) =>
      height * 0.5 + (z * depthScale - up * heightScale) * pixelsPerMeter,
  };

  const fillRound = (
    canvas: CanvasRenderingContext2D,
    { x, z }: { x: number; z: number },
    radius: number,
    color: string,
    up = 0,
  ) => {
    const reach = radius * pixelsPerMeter;
    canvas.beginPath();
    canvas.ellipse(
      paper.toX(x),
      paper.toY(z, up),
      reach,
      reach * depthScale,
      0,
      0,
      2 * Math.PI,
    );
    canvas.fillStyle = color;
    canvas.fill();
  };

  const drawSlice = (
    canvas: CanvasRenderingContext2D,
    slice: Slice,
    step: number,
  ) => {
    const { radius, height: up, soak, softness, isUnder, isGone } = slice;
    if (isGone) return;
    if (isUnder) return fillRound(canvas, slice, radius, "#6d6a1c");
    const shake = softness > 0 ? 0.05 * Math.sin(step * 2.4) : 0;
    const place = { x: slice.x + shake, z: slice.z };
    fillRound(canvas, place, radius + 0.12, "#2f5a24", up - 0.3);
    canvas.lineWidth = 5;
    canvas.strokeStyle = ink;
    canvas.stroke();
    fillRound(canvas, place, radius + 0.12, "#3f7a2c", up);
    canvas.stroke();
    const flesh = softness > 0 ? "#a8923c" : soak > 0.6 ? "#a9b54c" : "#cfe08a";
    fillRound(canvas, place, radius - 0.08, flesh, up);
    for (let seed = 0; seed < seeds; seed++) {
      const angle = (2 * Math.PI * seed) / seeds;
      const reach = radius * 0.55;
      const at = {
        x: place.x + Math.cos(angle) * reach,
        z: place.z + Math.sin(angle) * reach,
      };
      fillRound(canvas, at, 0.09, bone, up);
    }
  };

  return {
    width,
    height,
    draw(canvas, moment) {
      const { step, pawns } = moment;
      canvas.fillStyle = "#2a2036";
      canvas.fillRect(0, 0, width, height);
      fillRound(canvas, { x: 0, z: 0 }, jar.radius + 0.25, bone);
      fillRound(canvas, { x: 0, z: 0 }, jar.radius + 0.1, "#8f8420");
      canvas.strokeStyle = "#b9ab3c";
      canvas.lineWidth = 4;
      for (let wave = 0; wave < 16; wave++) {
        const angle = wave * 2.4 + step / 400;
        const reach = jar.radius * (0.2 + 0.7 * ((wave * 0.37) % 1));
        const x = paper.toX(Math.cos(angle) * reach);
        const y = paper.toY(Math.sin(angle) * reach);
        drawLine(canvas, x - 16, y, x + 16, y);
      }
      drawGauge(canvas, findLevel(step));
      const slices = jar.slicesAt(step);
      for (const slice of slices) drawSlice(canvas, slice, step);
      const inOrder = [...pawns.keys()].toSorted(
        (one, other) => (pawns[one]?.z ?? 0) - (pawns[other]?.z ?? 0),
      );
      for (const position of inOrder) {
        const pawn = pawns[position];
        if (!pawn) continue;
        // Rings around whoever paddles, because their color says nothing.
        if (isLying(pawn)) {
          const beat = 0.12 * Math.sin(step / 4 + position);
          fillRound(canvas, pawn, 0.8 + beat, "#d8cf86");
          fillRound(canvas, pawn, 0.68 + beat, "#8f8420");
        }
        drawFlatPawn(canvas, paper, moment, position, 0);
      }
    },
  };
}

/** How full the jar is, at its side. */
function drawGauge(canvas: CanvasRenderingContext2D, level: number): void {
  const [left, top, wide, high] = [800, 150, 34, 320];
  canvas.fillStyle = ink;
  canvas.fillRect(left - 5, top - 5, wide + 10, high + 10);
  canvas.fillStyle = bone;
  canvas.fillRect(left, top, wide, high);
  canvas.fillStyle = "#a89a26";
  canvas.fillRect(left, top + high * (1 - level), wide, high * level);
}
