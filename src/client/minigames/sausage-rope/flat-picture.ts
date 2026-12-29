import {
  readSkipping,
  type Row,
} from "../../../shared/minigames/sausage-rope.ts";
import {
  drawFlatPawn,
  flatAcid as acid,
  flatBone as bone,
  type FlatPicture,
  flatInk as ink,
  type Projection,
} from "../frame/flat-picture.ts";
import { chainShape, findHandX, findPlaceOf, sampleChain } from "./chain.ts";

const width = 960;
const height = 600;
/** Seen from above at an angle, so depth and height look shorter than width. */
const depthScale = 0.62;
const heightScale = 0.72;
const colors = ["#c8472b", "#e0843a"] as const;

/** Wurstspringen seen from above. */
export function createFlatSausageRope(row: Row): FlatPicture {
  const { figureCount } = row.details;
  const handX = findHandX(figureCount);
  const pixelsPerMeter = 440 / (handX + 1.6);
  const paper: Projection = {
    pixelsPerMeter,
    toX: (x) => width / 2 + x * pixelsPerMeter,
    toY: (z, up = 0) =>
      height * 0.68 + (z * depthScale - up * heightScale) * pixelsPerMeter,
  };
  const count = Math.round((2 * handX + 3) / 0.62);

  function drawKitchen(canvas: CanvasRenderingContext2D): void {
    canvas.fillStyle = "#234a4c";
    canvas.fillRect(0, 0, width, height);
    const top = paper.toY(-3.2);
    const size = pixelsPerMeter;
    for (let line = 0; line * size * depthScale < height - top; line++) {
      for (let column = -9; column < 9; column++) {
        canvas.fillStyle = (line + column) % 2 ? "#cfd8c4" : "#a9bcae";
        canvas.fillRect(
          width / 2 + column * size,
          top + line * size * depthScale,
          size,
          size * depthScale,
        );
      }
    }
    // Everybody stands on it, and so does the sausage.
    canvas.fillStyle = "#e9dcc0";
    const [left, right] = [paper.toX(-handX + 0.6), paper.toX(handX - 0.6)];
    canvas.fillRect(
      left,
      paper.toY(-0.6),
      right - left,
      size * 1.2 * depthScale,
    );
    canvas.strokeStyle = ink;
    canvas.lineWidth = 4;
    canvas.strokeRect(
      left,
      paper.toY(-0.6),
      right - left,
      size * 1.2 * depthScale,
    );
  }

  function drawCook(canvas: CanvasRenderingContext2D, side: number): void {
    const [x, y] = [paper.toX(side * (handX + 0.95)), paper.toY(0)];
    const size = pixelsPerMeter;
    canvas.strokeStyle = ink;
    canvas.lineWidth = 5;
    for (const [up, radius, color] of [
      [1.2, 0.95, bone],
      [2.9, 0.62, side < 0 ? "#ef8a24" : "#8fbf5a"],
      [3.7, 0.5, "#ffffff"],
    ] as const) {
      canvas.beginPath();
      canvas.arc(x, y - up * heightScale * size, radius * size, 0, 7);
      canvas.fillStyle = color;
      canvas.fill();
      canvas.stroke();
    }
  }

  /** The darker, the closer it is to the ground. */
  function drawShadow(
    canvas: CanvasRenderingContext2D,
    chain: 0 | 1,
    step: number,
  ): void {
    const place = findPlaceOf(row.details, chain, step);
    if (place.bulge < 1) return;
    const points = sampleChain(figureCount, chain, place, 24);
    const near = (1 - place.height) / 2;
    canvas.strokeStyle = `rgba(18, 13, 24, ${0.2 + 0.55 * near})`;
    canvas.lineWidth = pixelsPerMeter * (0.75 - 0.35 * near);
    canvas.lineCap = "round";
    canvas.beginPath();
    for (const { x, z } of points) canvas.lineTo(paper.toX(x), paper.toY(z));
    canvas.stroke();
  }

  function drawChain(
    canvas: CanvasRenderingContext2D,
    chain: 0 | 1,
    step: number,
  ): void {
    const place = findPlaceOf(row.details, chain, step);
    const points = sampleChain(figureCount, chain, place, count);
    canvas.lineCap = "round";
    const thick = 2 * chainShape.radius * pixelsPerMeter;
    for (const [extra, color] of [
      [8, ink],
      [0, colors[chain]],
    ] as const) {
      canvas.strokeStyle = color;
      canvas.lineWidth = thick + extra;
      points.slice(1).forEach((point, index) => {
        const before = points[index];
        if (!before) return;
        const at = (share: number) =>
          [
            paper.toX(before.x + (point.x - before.x) * share),
            paper.toY(
              before.z + (point.z - before.z) * share,
              before.y + (point.y - before.y) * share,
            ),
          ] as const;
        canvas.beginPath();
        canvas.moveTo(...at(0.22));
        canvas.lineTo(...at(0.78));
        canvas.stroke();
      });
    }
  }

  return {
    width,
    height,
    draw(canvas, moment) {
      const { seenStep, pawns } = moment;
      drawKitchen(canvas);
      drawShadow(canvas, 1, seenStep);
      drawShadow(canvas, 0, seenStep);
      const isBehind = (chain: 0 | 1) =>
        findPlaceOf(row.details, chain, seenStep).depth < 0;
      const chains = [1, 0] as const;
      for (const chain of chains.filter(isBehind)) {
        drawChain(canvas, chain, seenStep);
      }
      drawCook(canvas, -1);
      drawCook(canvas, 1);
      for (const [position, pawn] of pawns.entries()) {
        drawFlatPawn(canvas, paper, moment, position, 0);
        const { bumps } = readSkipping(pawn);
        for (let bump = 0; bump < Math.min(5, bumps); bump++) {
          canvas.beginPath();
          const x =
            paper.toX(pawn.x) + (bump - (Math.min(5, bumps) - 1) / 2) * 13;
          const y = paper.toY(pawn.z, pawn.y) + 0.3 * pixelsPerMeter;
          canvas.arc(x, y, 6, 0, 2 * Math.PI);
          canvas.fillStyle = acid;
          canvas.fill();
          canvas.lineWidth = 3;
          canvas.strokeStyle = ink;
          canvas.stroke();
        }
      }
      for (const chain of chains.filter((one) => !isBehind(one))) {
        drawChain(canvas, chain, seenStep);
      }
    },
  };
}
