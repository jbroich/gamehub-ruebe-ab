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
import { countCubes, listScrap } from "./shown-yard.ts";

const pixelsPerMeter = 70;
const margin = 0.6;
const pressWidth = 1.3;

/** Schrottmagnet from above, with a press at both ends. */
export function createFlatScrapMagnet(yard: Scrapyard): FlatPicture {
  const { halfWidth, halfDepth, reach, target } = yard.plan;
  const width = 2 * (halfWidth + pressWidth) * pixelsPerMeter;
  const height = (2 * halfDepth + 2.6) * pixelsPerMeter;
  const paper: Projection = {
    pixelsPerMeter,
    toX: (x) => (x + halfWidth + pressWidth) * pixelsPerMeter,
    toY: (z, up = 0) =>
      height + (z - margin - halfDepth - 0.6 * up) * pixelsPerMeter,
  };

  function drawPresses(canvas: CanvasRenderingContext2D, count: number): void {
    const length = paper.toX(-yard.pressX - 0.5);
    const top = paper.toY(-rules.pressHalfDepth);
    const depth = 2 * rules.pressHalfDepth * pixelsPerMeter;
    const filled = depth * (count / target);
    for (const left of [0, width - length]) {
      canvas.fillStyle = "#c9402a";
      canvas.fillRect(left, top, length, depth);
      canvas.fillStyle = acid;
      canvas.fillRect(left, top + depth - filled, length, filled);
      canvas.lineWidth = 6;
      canvas.strokeStyle = ink;
      canvas.strokeRect(left, top, length, depth);
      writeFlat(canvas, "Presse", {
        x: left + length / 2,
        y: top - 18,
        size: 26,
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

  return {
    width,
    height,
    draw(canvas, moment) {
      const { own, pawns, step } = moment;
      canvas.fillStyle = "#8d6f55";
      canvas.fillRect(0, 0, width, height);
      drawPresses(canvas, countCubes(yard, own, moment));
      const { loads, stuck } = yard.stateAt(step);
      const magnet = yard.findMagnet(pawns);
      const { x, z, onSteps, battery, isDrained } = magnet;
      const isOn = onSteps > 0;
      drawCircle(
        canvas,
        x,
        z,
        reach,
        isOn ? "#7de8ff88" : "#0004",
        isOn ? acid : bone,
      );
      // Whatever is pulled moves towards the middle.
      if (isOn) {
        const share = 1 - ((onSteps * 0.09) % 1);
        drawCircle(canvas, x, z, reach * share, "#0000", acid);
      }
      for (const scrap of listScrap(yard, moment)) {
        if (scrap.age >= 0) drawScrap(canvas, scrap.x, scrap.z, scrap.kind);
      }
      pawns.forEach((pawn, position) => {
        if (yard.isOperator(position)) return;
        drawFlatPawn(canvas, paper, moment, position, 0);
        loads[position]?.forEach(({ kind }, index) => {
          const place = pawn.z - pawn.y - 0.9;
          drawScrap(canvas, pawn.x + (index - 1) * 0.4, place, kind);
        });
      });
      const top = z - 0.6 * magnet.y;
      for (const piece of stuck) {
        drawScrap(canvas, x + piece.x, top + 0.5 + piece.z / 2, piece.kind);
      }
      canvas.lineWidth = 6;
      canvas.strokeStyle = ink;
      canvas.beginPath();
      canvas.moveTo(paper.toX(x), 0);
      canvas.lineTo(paper.toX(x), paper.toY(top));
      canvas.stroke();
      drawCircle(canvas, x, top, 0.62, isOn ? "#e5341c" : "#5a6a70", ink);
      const isOwn = own >= 0 && yard.isOperator(own);
      writeFlat(canvas, isOwn ? "Dein Magnet" : "Magnet", {
        x: paper.toX(x),
        y: paper.toY(top) - 8,
        size: 24,
        color: isOwn ? acid : bone,
      });
      writeFlat(canvas, isDrained ? "leer" : `${Math.round(battery * 100)} %`, {
        x: paper.toX(x),
        y: paper.toY(top) + 24,
        size: 24,
        color: isDrained ? "#e5341c" : bone,
      });
    },
  };
}
