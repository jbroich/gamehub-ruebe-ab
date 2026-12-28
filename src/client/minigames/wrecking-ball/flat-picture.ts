import {
  type Ball,
  laneHalfWidth,
  type Packet,
  wreckingBall as rules,
} from "../../../shared/minigames/wrecking-ball.ts";
import {
  drawFlatPawn,
  drawLine,
  flatAcid as acid,
  flatBone as bone,
  type FlatPicture,
  flatInk as ink,
  type Projection,
  writeFlat,
} from "../frame/flat-picture.ts";

const width = 960;
const height = 600;
/** Seen from above at an angle, so depth and height look shorter than width. */
const depthScale = 0.8;
const heightScale = 0.55;

/** For so many steps, the packet can be seen falling. */
const fallSteps = 20;

/** How high a packet still is, in meters. */
export function findPacketHeight({ landsAt }: Packet, step: number): number {
  const share = Math.max(0, landsAt - step) / fallSteps;
  return 9 * Math.min(1.5, share) * Math.min(1.5, 0.4 + 0.6 * share);
}

/** Abrissbirne seen from above. */
export function createFlatWreckingBall(ball: Ball): FlatPicture {
  const pixelsPerMeter = 420 / (ball.halfWidth + 0.6);
  const paper: Projection = {
    pixelsPerMeter,
    toX: (x) => width / 2 + x * pixelsPerMeter,
    toY: (z, up = 0) =>
      height * 0.52 + (z * depthScale - up * heightScale) * pixelsPerMeter,
  };
  const [left, right] = [paper.toX(-ball.halfWidth), paper.toX(ball.halfWidth)];
  const [top, bottom] = [paper.toY(-ball.halfDepth), paper.toY(ball.halfDepth)];

  function drawRoof(canvas: CanvasRenderingContext2D): void {
    canvas.fillStyle = "#2a2036";
    canvas.fillRect(0, 0, width, height);
    canvas.fillStyle = "#8f3a22";
    canvas.fillRect(left, bottom, right - left, 60);
    canvas.fillStyle = "#c8583a";
    canvas.fillRect(left, top, right - left, bottom - top);
    canvas.strokeStyle = "#a8452c";
    canvas.lineWidth = 5;
    for (let x = left + 24; x < right; x += 24) {
      drawLine(canvas, x, top, x, bottom);
    }
    canvas.strokeStyle = ink;
    canvas.strokeRect(left, top, right - left, bottom - top);
  }

  function drawShadow(canvas: CanvasRenderingContext2D, step: number): void {
    const shadow = ball.findShadow(step);
    if (!shadow) return;
    const { from, to } = shadow.lane;
    const length = Math.hypot(to.x - from.x, to.z - from.z);
    const across = {
      x: ((to.z - from.z) / length) * laneHalfWidth,
      z: (-(to.x - from.x) / length) * laneHalfWidth,
    };
    canvas.save();
    canvas.beginPath();
    canvas.rect(left, top, right - left, bottom - top);
    canvas.clip();
    canvas.beginPath();
    for (const [place, side] of [
      [from, 1],
      [to, 1],
      [to, -1],
      [from, -1],
    ] as const) {
      canvas.lineTo(
        paper.toX(place.x + side * across.x),
        paper.toY(place.z + side * across.z),
      );
    }
    canvas.closePath();
    canvas.fillStyle = "#120d18a0";
    canvas.fill();
    canvas.strokeStyle = acid;
    canvas.lineWidth = 4;
    canvas.setLineDash([18, 12]);
    canvas.stroke();
    canvas.restore();
  }

  /** Falls down to a cross, so that everybody knows where to be. */
  function drawPacket(
    canvas: CanvasRenderingContext2D,
    packet: Packet,
    step: number,
  ): void {
    if (packet.taken || step >= packet.smashedAt) return;
    const [x, y] = [paper.toX(packet.x), paper.toY(packet.z)];
    canvas.strokeStyle = acid;
    canvas.lineWidth = 8;
    drawLine(canvas, x - 20, y - 14, x + 20, y + 14);
    drawLine(canvas, x + 20, y - 14, x - 20, y + 14);
    const top = paper.toY(packet.z, findPacketHeight(packet, step)) - 40;
    canvas.fillStyle = "#c48a4a";
    canvas.fillRect(x - 18, top, 36, 44);
    canvas.strokeStyle = ink;
    canvas.lineWidth = 4;
    canvas.strokeRect(x - 18, top, 36, 44);
    writeFlat(canvas, "€", { x, y: top + 33, size: 30, color: acid });
  }

  function drawBall(canvas: CanvasRenderingContext2D, step: number): void {
    const { x, y, z } = ball.placeAt(step);
    const [centerX, centerY] = [paper.toX(x), paper.toY(z, y)];
    canvas.strokeStyle = ink;
    canvas.lineWidth = 7;
    drawLine(
      canvas,
      centerX,
      centerY,
      width / 2 + (centerX - width / 2) / 3,
      0,
    );
    canvas.beginPath();
    const radius = rules.ballRadius * pixelsPerMeter;
    canvas.arc(centerX, centerY, radius, 0, 2 * Math.PI);
    canvas.fillStyle = "#4a4654";
    canvas.fill();
    canvas.stroke();
    canvas.beginPath();
    canvas.arc(centerX - radius / 3, centerY - radius / 3, radius / 4, 0, 7);
    canvas.fillStyle = bone;
    canvas.fill();
  }

  return {
    width,
    height,
    draw(canvas, moment) {
      const { step, pawns } = moment;
      drawRoof(canvas);
      drawShadow(canvas, step);
      for (const packet of ball.details.packets) {
        drawPacket(canvas, packet, step);
      }
      const { z } = ball.placeAt(step);
      const inOrder = [...pawns.keys()].toSorted(
        (one, other) => (pawns[one]?.z ?? 0) - (pawns[other]?.z ?? 0),
      );
      const isBehind = (position: number) => (pawns[position]?.z ?? 0) <= z;
      const draw = (position: number) =>
        drawFlatPawn(canvas, paper, moment, position, 0);
      inOrder.filter(isBehind).forEach(draw);
      drawBall(canvas, step);
      inOrder.filter((position) => !isBehind(position)).forEach(draw);
    },
  };
}
