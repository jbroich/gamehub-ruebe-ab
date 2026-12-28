import {
  findBeam,
  isLoud,
  nightWatchman as rules,
  type NightWatchmanDetails,
  type Place,
  watchAt,
} from "../../../shared/minigames/night-watchman.ts";
import {
  drawFlatPawn,
  drawLine,
  flatAcid as acid,
  flatBone as bone,
  type FlatMoment,
  type FlatPicture,
  flatInk as ink,
  type Projection,
  writeFlat,
} from "../frame/flat-picture.ts";
import { traceLight } from "./light.ts";

const pixelsPerMeter = 78;
const { halfWidth, halfDepth, chair, box, exitX } = rules;
const top = 90;
const width = 2 * halfWidth * pixelsPerMeter;
const height = 2 * halfDepth * pixelsPerMeter + top + 20;

const paper: Projection = {
  pixelsPerMeter,
  toX: (x) => (x + halfWidth) * pixelsPerMeter,
  toY: (z, up = 0) => top + (z + halfDepth - up * 0.6) * pixelsPerMeter,
};
const room = { left: -halfWidth, back: -halfDepth, front: halfDepth };

/** Nachtwächter seen from above. The light is as hard as in the scene. */
export function createFlatNightWatchman(
  readDetails: () => NightWatchmanDetails,
): FlatPicture {
  return {
    width,
    height,
    draw(canvas, moment) {
      const { cover, watch, thieves, dropped } = readDetails();
      const { pawns, seenStep, phase } = moment;
      drawFloor(canvas);
      const beam = phase === "RANKING" ? undefined : findBeam(watch, seenStep);
      if (beam !== undefined) {
        drawLight(canvas, traceLight(beam, cover, room));
      }
      for (const { x, z, halfWidth, halfDepth } of cover) {
        const [left, back] = [
          paper.toX(x - halfWidth),
          paper.toY(z - halfDepth),
        ];
        canvas.fillStyle = "#cf9450";
        canvas.strokeStyle = ink;
        canvas.lineWidth = 5;
        const size = [
          2 * halfWidth * pixelsPerMeter,
          2 * halfDepth * pixelsPerMeter,
        ] as const;
        canvas.fillRect(left, back, ...size);
        canvas.strokeRect(left, back, ...size);
        drawLine(canvas, left, back, left + size[0], back + size[1]);
      }
      drawCashBox(canvas);
      drawWatchman(canvas, readDetails(), seenStep);
      for (const place of dropped) drawSack(canvas, place);
      pawns.forEach((pawn, position) => {
        if (isLoud(pawn) && phase === "PLAYING")
          drawNoise(canvas, moment, pawn);
        drawFlatPawn(canvas, paper, moment, position, 0);
        if (!thieves[position]?.hasLoot) return;
        drawSack(canvas, { x: pawn.x + 0.42, z: pawn.z + 0.3 });
      });
    },
  };
}

function drawFloor(canvas: CanvasRenderingContext2D): void {
  canvas.fillStyle = "#1d3746";
  canvas.fillRect(0, 0, width, height);
  canvas.fillStyle = "#33566a";
  canvas.fillRect(0, top, width, height - top);
  canvas.fillStyle = "#8a6a4a";
  canvas.fillRect(0, top, paper.toX(exitX), height - top);
  canvas.strokeStyle = acid;
  canvas.lineWidth = 8;
  canvas.setLineDash([22, 16]);
  drawLine(canvas, paper.toX(exitX), top, paper.toX(exitX), height);
  canvas.setLineDash([]);
  const x = paper.toX(-halfWidth + 0.8);
  writeFlat(canvas, "RAUS", { x, y: top - 22, size: 40, color: acid });
}

function drawLight(
  canvas: CanvasRenderingContext2D,
  ends: readonly Place[],
): void {
  canvas.beginPath();
  canvas.moveTo(paper.toX(chair.x), paper.toY(chair.z));
  for (const { x, z } of ends) canvas.lineTo(paper.toX(x), paper.toY(z));
  canvas.closePath();
  canvas.fillStyle = "#ffe96ab0";
  canvas.fill();
}

function drawCashBox(canvas: CanvasRenderingContext2D): void {
  const [left, back] = [
    paper.toX(box.x - box.halfWidth),
    paper.toY(box.z - box.halfDepth),
  ];
  canvas.fillStyle = "#c9402a";
  canvas.strokeStyle = ink;
  canvas.lineWidth = 6;
  const size = [
    2 * box.halfWidth * pixelsPerMeter,
    2 * box.halfDepth * pixelsPerMeter,
  ] as const;
  canvas.fillRect(left, back, ...size);
  canvas.strokeRect(left, back, ...size);
  const x = paper.toX(box.x);
  writeFlat(canvas, "KASSE", { x, y: top - 22, size: 34, color: bone });
}

function drawWatchman(
  canvas: CanvasRenderingContext2D,
  { watch }: NightWatchmanDetails,
  seenStep: number,
): void {
  const event = watchAt(watch, seenStep);
  const [x, y] = [paper.toX(chair.x), paper.toY(chair.z)];
  canvas.beginPath();
  canvas.arc(x, y, chair.halfWidth * pixelsPerMeter, 0, 2 * Math.PI);
  canvas.fillStyle = "#2f4468";
  canvas.fill();
  canvas.lineWidth = 6;
  canvas.strokeStyle = ink;
  canvas.stroke();
  canvas.beginPath();
  canvas.arc(x, y, 0.42 * pixelsPerMeter, 0, 2 * Math.PI);
  canvas.fillStyle = "#c8ad7c";
  canvas.fill();
  canvas.stroke();
  const texts = {
    ASLEEP: "ZZZ".slice(event.state === "ASLEEP" ? event.unrest : 0),
    STIRRING: "?",
    WATCHING: "!",
  };
  const isAsleep = event.state === "ASLEEP";
  writeFlat(canvas, texts[event.state], {
    x,
    y: y + (isAsleep ? 12 : 24),
    size: isAsleep ? 44 : 76,
    color: isAsleep ? bone : acid,
  });
}

function drawSack(canvas: CanvasRenderingContext2D, { x, z }: Place): void {
  canvas.beginPath();
  canvas.arc(paper.toX(x), paper.toY(z), 18, 0, 2 * Math.PI);
  canvas.fillStyle = "#e2d3a4";
  canvas.fill();
  canvas.lineWidth = 4;
  canvas.strokeStyle = ink;
  canvas.stroke();
}

function drawNoise(
  canvas: CanvasRenderingContext2D,
  { step }: FlatMoment,
  { x, z }: Place,
): void {
  canvas.beginPath();
  const radius = 44 + ((step * 5) % 34);
  canvas.arc(paper.toX(x), paper.toY(z), radius, 0, 2 * Math.PI);
  canvas.lineWidth = 4;
  canvas.strokeStyle = bone;
  canvas.stroke();
}
