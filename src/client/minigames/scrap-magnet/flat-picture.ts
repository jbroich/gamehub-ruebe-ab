import {
  type ScrapKind,
  scrapMagnet as rules,
  type Scrapyard,
} from "../../../shared/minigames/scrap-magnet.ts";
import {
  drawFlatPawn,
  flatAcid as acid,
  flatBone as bone,
  type FlatPicture,
  flatInk as ink,
  type Projection,
  writeFlat,
} from "../frame/flat-picture.ts";
import {
  findShownStep,
  listLoot,
  listScrap,
  showMagnet,
} from "./shown-magnet.ts";

const pixelsPerMeter = 70;
const margin = 0.6;
const pressWidth = 1.3;
const { halfWidth, halfDepth } = rules.yard;
const width = 2 * (halfWidth + pressWidth) * pixelsPerMeter;
const height = (2 * halfDepth + 2.6) * pixelsPerMeter;

const paper: Projection = {
  pixelsPerMeter,
  toX: (x) => (x + halfWidth + pressWidth) * pixelsPerMeter,
  toY: (z, up = 0) =>
    height -
    margin * pixelsPerMeter +
    (z - halfDepth - 0.6 * up) * pixelsPerMeter,
};

/** Schrottmagnet from above, with a press at both ends. */
export function createFlatScrapMagnet(yard: Scrapyard): FlatPicture {
  return {
    width,
    height,
    draw(canvas, moment) {
      const { own, pawns, seenStep } = moment;
      canvas.fillStyle = "#8d6f55";
      canvas.fillRect(0, 0, width, height);
      drawPresses(canvas, yard.stateAt(seenStep).pressed);
      const magnet = showMagnet(yard, moment, own);
      drawCircle(
        canvas,
        magnet.x,
        magnet.z,
        yard.magnetRadius,
        magnet.danger > 0 ? "#e5341ccc" : "#0005",
        magnet.danger > 0 ? acid : bone,
      );
      for (const { x, z, kind, age } of listScrap(yard, moment)) {
        if (age >= 0) drawScrap(canvas, x, z, kind);
      }
      pawns.forEach((pawn, position) => {
        if (yard.isOperator(position)) return;
        drawFlatPawn(canvas, paper, moment, position, 0);
        const step = findShownStep(position, own, moment);
        const load = yard.stateAt(step).loads[position] ?? [];
        load.forEach((kind, index) => {
          drawScrap(canvas, pawn.x + (index - 1) * 0.4, pawn.z - pawn.y, kind);
        });
      });
      for (const { x, z, kind } of listLoot(yard, magnet)) {
        drawScrap(canvas, magnet.x + x, magnet.z + z - magnet.y * 0.6, kind);
      }
      const top = magnet.z - 0.6 * magnet.y;
      canvas.lineWidth = 6;
      canvas.strokeStyle = ink;
      canvas.beginPath();
      canvas.moveTo(paper.toX(magnet.x), 0);
      canvas.lineTo(paper.toX(magnet.x), paper.toY(top));
      canvas.stroke();
      drawCircle(canvas, magnet.x, top, 0.62, "#5a6a70", ink);
      const isOwn = own >= 0 && yard.isOperator(own);
      writeFlat(canvas, isOwn ? "Dein Magnet" : "Magnet", {
        x: paper.toX(magnet.x),
        y: paper.toY(top) + 9,
        size: 26,
        color: isOwn ? acid : bone,
      });
    },
  };
}

function drawPresses(canvas: CanvasRenderingContext2D, pressed: number): void {
  const length = paper.toX(-rules.pressX - 0.3);
  const top = paper.toY(-rules.pressHalfDepth);
  const depth = 2 * rules.pressHalfDepth * pixelsPerMeter;
  const share = Math.min(1, pressed / rules.target);
  for (const left of [0, width - length]) {
    canvas.fillStyle = "#c9402a";
    canvas.fillRect(left, top, length, depth);
    canvas.fillStyle = acid;
    canvas.fillRect(left, top + depth * (1 - share), length, depth * share);
    canvas.lineWidth = 6;
    canvas.strokeStyle = ink;
    canvas.strokeRect(left, top, length, depth);
    writeFlat(canvas, String(Math.min(pressed, rules.target)), {
      x: left + length / 2,
      y: top + depth / 2,
      size: 34,
      color: bone,
    });
  }
}

function drawScrap(
  canvas: CanvasRenderingContext2D,
  x: number,
  z: number,
  kind: ScrapKind,
): void {
  const [left, top] = [paper.toX(x), paper.toY(z)];
  canvas.lineWidth = 4;
  canvas.strokeStyle = ink;
  canvas.fillStyle = kind === "CAN" ? "#2c93b8" : "#b9c6c9";
  canvas.beginPath();
  if (kind === "PIPE") canvas.rect(left - 22, top - 6, 44, 12);
  else if (kind === "CAN") canvas.rect(left - 11, top - 15, 22, 30);
  else canvas.arc(left, top, 16, 0, 2 * Math.PI);
  canvas.fill();
  canvas.stroke();
  if (kind === "CAN" || kind === "PIPE") return;
  canvas.beginPath();
  canvas.arc(left, top, 6, 0, 2 * Math.PI);
  canvas.stroke();
}

function drawCircle(
  canvas: CanvasRenderingContext2D,
  x: number,
  z: number,
  radius: number,
  color: string,
  edge: string,
): void {
  canvas.beginPath();
  const size = radius * pixelsPerMeter;
  canvas.arc(paper.toX(x), paper.toY(z), size, 0, 2 * Math.PI);
  canvas.fillStyle = color;
  canvas.fill();
  canvas.lineWidth = 6;
  canvas.strokeStyle = edge;
  canvas.stroke();
}
