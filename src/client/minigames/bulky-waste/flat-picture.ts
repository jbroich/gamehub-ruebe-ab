import {
  bulkyWaste as rules,
  type Drop,
  type DropKind,
  findFlatSteps,
  findRadius,
  findWindows,
  findYard,
  isJunk,
} from "../../../shared/minigames/bulky-waste.ts";
import {
  drawFlatPawn,
  drawLine,
  flatAcid as acid,
  flatBone as bone,
  type FlatPicture,
  flatInk as ink,
  type Projection,
} from "../frame/flat-picture.ts";
import type { Courtyard } from "./bulky-waste.ts";
import { isVisible, poseDrop, poseLoose, sill } from "./flight.ts";

const width = 960;
const height = 600;
/** Seen from above at an angle, so depth and height look shorter than width. */
const depthScale = 0.8;
const heightScale = 0.55;

/** As wide and as high as they are, in meters, with their colors. */
const shapes: Readonly<
  Record<DropKind, readonly [number, number, string, string]>
> = {
  RADIO: [0.8, 0.5, "#e07a1f", bone],
  GNOME: [0.5, 0.9, "#2f6f9a", "#e5341c"],
  LAMP: [0.6, 0.9, "#f7c62c", "#c48a4a"],
  TOOTH: [0.5, 0.7, "#a8dce8", acid],
  FRIDGE: [1, 1.7, "#cfd8dc", "#8fa3a8"],
  PIANO: [2.2, 1.4, "#2a2030", bone],
  TUB: [2, 0.8, "#e8eef0", "#8fa3a8"],
  DIAPERS: [0.9, 1, "#7aa84a", bone],
  WARDROBE: [3.6, 2.8, "#8a5a2a", "#5e3a1c"],
};

/** Sperrmüll seen from above. */
export function createFlatBulkyWaste(yard: Courtyard): FlatPicture {
  const { figureCount } = yard.details;
  const { halfWidth, halfDepth } = findYard(figureCount);
  const pixelsPerMeter = 440 / (halfWidth + 0.3);
  const paper: Projection = {
    pixelsPerMeter,
    toX: (x) => width / 2 + x * pixelsPerMeter,
    toY: (z, up = 0) =>
      height * 0.54 + (z * depthScale - up * heightScale) * pixelsPerMeter,
  };
  const wallY = paper.toY(-halfDepth - sill.behind);

  function drawYard(canvas: CanvasRenderingContext2D): void {
    canvas.fillStyle = "#1c1826";
    canvas.fillRect(0, 0, width, height);
    canvas.fillStyle = "#8a4634";
    canvas.fillRect(0, 0, width, wallY);
    canvas.fillStyle = "#6f6a80";
    const [left, top] = [paper.toX(-halfWidth), paper.toY(-halfDepth)];
    const wide = 2 * halfWidth * pixelsPerMeter;
    const deep = 2 * halfDepth * depthScale * pixelsPerMeter;
    canvas.fillRect(left, top, wide, deep);
    canvas.strokeStyle = ink;
    canvas.lineWidth = 6;
    canvas.strokeRect(left, top, wide, deep);
    const windowY = paper.toY(-halfDepth - sill.behind, sill.height);
    for (const x of findWindows(figureCount)) {
      canvas.fillStyle = "#f7c62c";
      canvas.fillRect(paper.toX(x) - 34, windowY - 40, 68, 74);
      canvas.strokeRect(paper.toX(x) - 34, windowY - 40, 68, 74);
    }
  }

  /** Round with a star for good things, full of spikes with a cross for junk. */
  function drawMark(
    canvas: CanvasRenderingContext2D,
    drop: Drop,
    share: number,
  ): void {
    const [x, y] = [paper.toX(drop.x), paper.toY(drop.z)];
    const isBad = isJunk(drop.kind);
    const radius =
      (isJunk(drop.kind) ? findRadius(drop.kind, figureCount) : 0.62) *
      pixelsPerMeter;
    canvas.save();
    canvas.translate(x, y);
    canvas.scale(1, depthScale);
    canvas.lineWidth = 5;
    canvas.strokeStyle = isBad ? ink : acid;
    drawBurst(canvas, radius, isBad ? 14 : 40, isBad ? 0.84 : 1);
    canvas.stroke();
    canvas.fillStyle = isBad ? "#120d18d0" : acid;
    drawBurst(canvas, radius * share, isBad ? 14 : 40, isBad ? 0.84 : 1);
    canvas.fill();
    if (isBad) {
      canvas.strokeStyle = bone;
      canvas.lineWidth = 0.16 * radius + 4;
      const arm = radius * 0.42;
      drawLine(canvas, -arm, -arm, arm, arm);
      drawLine(canvas, arm, -arm, -arm, arm);
    } else {
      canvas.fillStyle = ink;
      drawBurst(canvas, radius * 0.6, 5, 0.42);
      canvas.fill();
    }
    canvas.restore();
  }

  function drawThing(
    canvas: CanvasRenderingContext2D,
    kind: DropKind,
    place: { x: number; y: number; z: number; spin: number },
  ): void {
    const [wide, high, color, detail] = shapes[kind];
    const [w, h] = [wide * pixelsPerMeter, high * pixelsPerMeter * 0.62];
    canvas.save();
    canvas.translate(
      paper.toX(place.x),
      paper.toY(place.z, place.y + high * 0.5),
    );
    canvas.rotate(place.spin * 2 * Math.PI);
    canvas.fillStyle = color;
    canvas.fillRect(-w / 2, -h / 2, w, h);
    canvas.fillStyle = detail;
    canvas.fillRect(-w / 2, -h / 2, w, h * 0.3);
    canvas.strokeStyle = ink;
    canvas.lineWidth = 4;
    canvas.strokeRect(-w / 2, -h / 2, w, h);
    canvas.restore();
  }

  return {
    width,
    height,
    draw(canvas, moment) {
      const { step, pawns } = moment;
      const { drops, loose, points } = yard.details;
      drawYard(canvas);
      const visible = drops.filter((drop) => isVisible(drop, step));
      for (const drop of visible) {
        const { share } = poseDrop(drop, step, figureCount);
        if (share < 1) drawMark(canvas, drop, share);
      }
      for (const thing of loose) {
        const { steps } = rules.scatter;
        drawThing(canvas, thing.kind, poseLoose(thing, step - thing.step));
        if (step < thing.step + steps) continue;
        canvas.strokeStyle = acid;
        canvas.lineWidth = 4;
        canvas.beginPath();
        const y = paper.toY(thing.z);
        canvas.ellipse(paper.toX(thing.x), y, 34, 24, 0, 0, 7);
        canvas.stroke();
      }
      const inOrder = [...pawns.keys()].toSorted(
        (one, other) => (pawns[one]?.z ?? 0) - (pawns[other]?.z ?? 0),
      );
      for (const position of inOrder) {
        const pawn = pawns[position];
        if (!pawn) continue;
        const isFlat = findFlatSteps(pawn) > 0;
        canvas.save();
        if (isFlat) {
          // As wide as before, and not much higher than the ground.
          const y = paper.toY(pawn.z);
          canvas.translate(0, y);
          canvas.scale(1, 0.45);
          canvas.translate(0, -y);
        }
        drawFlatPawn(canvas, paper, moment, position, 0);
        canvas.restore();
        if (isFlat) continue;
        // Next to them, or nobody could read their names.
        const x = paper.toX(pawn.x) + 0.78 * pixelsPerMeter;
        const y = paper.toY(pawn.z) + 8;
        drawBasket(canvas, x, y, points[position] ?? 0);
      }
      for (const drop of visible) {
        drawThing(canvas, drop.kind, poseDrop(drop, step, figureCount));
      }
    },
  };
}

/** A star, or nearly a circle if it has many corners of the same length. */
function drawBurst(
  canvas: CanvasRenderingContext2D,
  radius: number,
  corners: number,
  dent: number,
): void {
  canvas.beginPath();
  for (let corner = 0; corner < 2 * corners; corner++) {
    const angle = (Math.PI * corner) / corners - Math.PI / 2;
    const reach = radius * (corner % 2 ? dent : 1);
    canvas.lineTo(Math.cos(angle) * reach, Math.sin(angle) * reach);
  }
  canvas.closePath();
}

function drawBasket(
  canvas: CanvasRenderingContext2D,
  x: number,
  y: number,
  points: number,
): void {
  canvas.strokeStyle = ink;
  canvas.lineWidth = 4;
  for (let thing = 0; thing < Math.min(5, points); thing++) {
    canvas.fillStyle = ["#e07a1f", "#2f6f9a", acid][thing % 3] ?? acid;
    const left = x - 20 + (thing % 3) * 13;
    const top = y - 26 - Math.floor(thing / 3) * 12;
    canvas.fillRect(left, top, 14, 18);
    canvas.strokeRect(left, top, 14, 18);
  }
  canvas.fillStyle = "#c48a4a";
  canvas.fillRect(x - 24, y - 12, 48, 18);
  canvas.strokeRect(x - 24, y - 12, 48, 18);
}
