import {
  benchPlaces,
  type Canal,
  smugglerBoat,
  type Stroke,
} from "../../../shared/minigames/smuggler-boat.ts";
import type { Pawn } from "../../../shared/movement.ts";
import {
  drawFlatPawn,
  drawLine,
  flatAcid,
  flatBone,
  flatInk,
  type FlatPicture,
  type Projection,
} from "../frame/flat-picture.ts";
import { findRing, poseOar } from "./oars.ts";

const pixelsPerMeter = 62;
const depthScale = 0.78;
const visibleWay = 18;
/** So much of it lies behind the own boat. */
const behind = 5.5;
const margin = 1;

const width = visibleWay * pixelsPerMeter;
const height = toY(smugglerBoat.halfDepth + margin);

function toY(z: number, above = 0): number {
  const ground = (z + smugglerBoat.halfDepth + margin) * depthScale;
  return (ground - above * 0.7) * pixelsPerMeter;
}

const paints = ["#d8b25a", "#5d5478"] as const;

/** Schmugglerboot seen from above. */
export function createFlatSmugglerBoat(canal: Canal): FlatPicture {
  return {
    width,
    height,
    draw(paper, moment) {
      const { pawns, own, step } = moment;
      const { crews } = canal.details;
      const boats = crews.map(([lead = -1]) => pawns[lead]);
      const team = crews.findIndex((crew) => crew.includes(own));
      const first = Math.max(...pawns.map(({ x }) => x));
      const left = (boats[team]?.x ?? first - 2) - behind;
      const sheet: Projection = {
        pixelsPerMeter,
        toX: (x) => (x - left) * pixelsPerMeter,
        toY,
      };
      drawWater(paper, sheet, left);
      drawGate(paper, sheet, canal.readGate(pawns));
      boats.forEach((boat, number) => {
        if (!boat) return;
        const { strokes } = canal.readBoat(pawns, number);
        const isOwn = team === number || team < 0;
        const ownStroke = strokes[crews[number]?.indexOf(own) ?? 0];
        if (isOwn) drawRing(paper, sheet, boat, step, ownStroke);
        drawBoat(paper, sheet, boat, paints[number] ?? flatBone);
        drawOars(paper, sheet, boat, strokes, step);
      });
      for (const position of pawns.keys()) {
        drawFlatPawn(paper, sheet, moment, position, 0);
      }
    },
  };
}

function drawWater(
  paper: CanvasRenderingContext2D,
  { toX }: Projection,
  left: number,
): void {
  const { halfDepth, length } = smugglerBoat;
  paper.fillStyle = "#566e6e";
  paper.fillRect(0, 0, width, height);
  paper.fillStyle = "#1c4a61";
  const [back, front] = [toY(-halfDepth), toY(halfDepth)];
  paper.fillRect(0, back, width, front - back);
  paper.strokeStyle = "#3a7f98";
  paper.lineWidth = 4;
  for (let x = Math.ceil(left); x < left + visibleWay; x++) {
    const y = toY(((x * 37) % 97) / 10 - 4.8);
    drawLine(paper, toX(x), y, toX(x + 0.7), y);
  }
  paper.strokeStyle = flatAcid;
  paper.lineWidth = 12;
  drawLine(paper, toX(length), back, toX(length), front);
}

/** Closes around the boat, and when it is there, it is time to pull. */
function drawRing(
  paper: CanvasRenderingContext2D,
  { toX }: Projection,
  { x, z }: Pawn,
  step: number,
  stroke: Stroke | undefined,
): void {
  const draw = (scale: number, color: string, lineWidth: number) => {
    paper.strokeStyle = color;
    paper.lineWidth = lineWidth;
    paper.beginPath();
    const [long, wide] = [2.3 * scale, 1.28 * scale * depthScale];
    const place = [toX(x), toY(z)] as const;
    const size = [long * pixelsPerMeter, wide * pixelsPerMeter] as const;
    paper.ellipse(...place, ...size, 0, 0, 2 * Math.PI);
    paper.stroke();
  };
  const isNew = stroke !== undefined && step - stroke.step < 9;
  const answers = { GOOD: "#8fe04a", FAIR: "#f0a02c", POOR: "#e4482e" };
  draw(1, isNew ? answers[stroke.quality] : flatBone, isNew ? 14 : 5);
  const left = findRing(step, stroke);
  if (left !== undefined) draw(1 + 0.95 * left, flatAcid, 11);
}

/** Both leaves turn away from the boats while it opens. */
function drawGate(
  paper: CanvasRenderingContext2D,
  { toX }: Projection,
  share: number,
): void {
  const { halfDepth, gate } = smugglerBoat;
  const angle = (share * Math.PI) / 2;
  paper.strokeStyle = share < 1 ? "#cf9450" : "#8a6238";
  paper.lineWidth = 14;
  for (const side of [-1, 1]) {
    const x = gate.x + halfDepth * Math.sin(angle);
    const z = side * halfDepth * (1 - Math.cos(angle));
    drawLine(paper, toX(gate.x), toY(side * halfDepth), toX(x), toY(z));
  }
}

/** Lets `draw` work as if the boat looked to the right. */
function drawTurned(
  paper: CanvasRenderingContext2D,
  { toX }: Projection,
  { x, z, facingX, facingZ }: Pawn,
  draw: () => void,
): void {
  paper.save();
  paper.translate(toX(x), toY(z));
  paper.scale(1, depthScale);
  paper.rotate(Math.atan2(facingZ, facingX));
  draw();
  paper.restore();
}

function drawBoat(
  paper: CanvasRenderingContext2D,
  sheet: Projection,
  boat: Pawn,
  color: string,
): void {
  drawTurned(paper, sheet, boat, () => {
    paper.beginPath();
    const [long, wide] = [1.85 * pixelsPerMeter, 0.75 * pixelsPerMeter];
    paper.moveTo(long, 0);
    paper.quadraticCurveTo(long * 0.4, wide * 1.4, -long, wide * 0.6);
    paper.lineTo(-long, -wide * 0.6);
    paper.quadraticCurveTo(long * 0.4, -wide * 1.4, long, 0);
    paper.fillStyle = color;
    paper.fill();
    paper.lineWidth = 5;
    paper.strokeStyle = flatInk;
    paper.stroke();
  });
}

function drawOars(
  paper: CanvasRenderingContext2D,
  sheet: Projection,
  boat: Pawn,
  strokes: readonly (Stroke | undefined)[],
  step: number,
): void {
  drawTurned(paper, sheet, boat, () => {
    strokes.forEach((stroke, bench) => {
      const { oar, depth } = poseOar(stroke, step);
      const side = bench % 2 === 0 ? 1 : -1;
      const from = ((benchPlaces[bench] ?? 0) - 0.13) * pixelsPerMeter;
      const edge = side * 0.6 * pixelsPerMeter;
      const reach = 1.5 * pixelsPerMeter;
      paper.lineWidth = depth > 0 ? 14 : 8;
      paper.strokeStyle = depth > 0 ? flatBone : "#c48a4a";
      drawLine(
        paper,
        from,
        edge,
        from - Math.sin(oar * 0.9) * reach,
        edge + side * Math.cos(oar * 0.9) * reach,
      );
    });
  });
}
