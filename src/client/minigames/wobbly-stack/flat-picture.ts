import { stackSizes } from "../../../shared/minigames/barrel-stack.ts";
import type { Seat } from "../../../shared/minigames/balance.ts";
import { sideOf, type Course } from "../../../shared/minigames/wobbly-stack.ts";
import { bodyRadius } from "../../../shared/movement.ts";
import {
  drawFlatPawn,
  drawLine,
  flatAcid,
  flatBone,
  flatInk,
  type FlatPicture,
  type Projection,
} from "../frame/flat-picture.ts";
import { arrow, signs, type Sign } from "./signs.ts";
import {
  findArrival,
  findChosen,
  findDownfall,
  findGrip,
  findPull,
  findThreat,
  sagAt,
  secondsSince,
  viewStack,
  type BoardView,
} from "./stack-view.ts";

const width = 960;
const height = 600;
const pixelsPerMeter = 118;
const groundY = 560;

const sheet: Projection = {
  pixelsPerMeter,
  toX: (x) => width / 2 + x * pixelsPerMeter,
  // Everything is seen from the front, so nobody sees how far away it is.
  toY: (_, y = 0) => groundY - y * pixelsPerMeter,
};

/** Wackelstapel from the front. */
export function createFlatWobblyStack(course: Course): FlatPicture {
  return {
    width,
    height,
    draw(paper, moment) {
      const { step, pawns } = moment;
      drawCellar(paper);
      const view = viewStack(course, step);
      const { situation } = view;
      const pull = findPull(situation, pawns, step);
      const turn = pull?.by ?? situation.turn;
      const chosen = pull?.slot ?? findChosen(situation, pawns)?.slot;
      // From far behind, so it only gets larger.
      const arrival = findArrival(situation, step);
      if (arrival < 1) {
        paper.save();
        const size = 0.6 + 0.4 * arrival;
        paper.globalAlpha = arrival;
        paper.translate(width / 2, groundY);
        paper.scale(size, size);
        paper.translate(-width / 2, -groundY);
      }

      for (const board of view.boards) drawBoard(paper, board);
      for (const { slot, seat, verdict, signSize } of view.barrels) {
        const isChosen = slot === chosen;
        // Towards the camera, so it only gets larger.
        const size = pull?.slot === slot ? 1 + 0.25 * pull.share : 1;
        drawBarrel(paper, seat, isChosen ? flatBone : undefined, size);
        if (isChosen) drawRope(paper, turn, seat);
        if (verdict) drawSign(paper, seat, signs[verdict], signSize * size);
      }
      if (view.tray) drawTray(paper, view.tray);
      if (arrival < 1) paper.restore();
      const threat = findThreat(situation, pawns);
      if (threat) drawArrow(paper, threat.seat, threat.side);
      const downfall = findDownfall(situation);
      if (downfall) {
        const seconds = secondsSince(step, situation.since);
        const { barrels, boards, tray } = downfall;
        const { halfWidth } = stackSizes.board;
        for (const { fall } of boards) {
          drawPlank(paper, fall.placeAt(seconds), -halfWidth, halfWidth);
        }
        for (const { fall } of barrels)
          drawBarrel(paper, fall.placeAt(seconds));
        drawTray(paper, tray.placeAt(seconds));
      }
      paper.fillStyle = "#3b3a4a";
      paper.fillRect(0, groundY, width, height);
      const lifted = {
        ...sheet,
        toY: (z: number, y = 0) => sheet.toY(z, y + bodyRadius),
      };
      pawns.forEach((_, position) => {
        drawFlatPawn(paper, lifted, moment, position, 0);
      });
    },
  };
}

function drawCellar(paper: CanvasRenderingContext2D): void {
  paper.fillStyle = "#54262c";
  paper.fillRect(0, 0, width, height);
  paper.strokeStyle = "#451d25";
  paper.lineWidth = 3;
  for (let row = 0; row * 44 < groundY; row++) {
    drawLine(paper, 0, row * 44, width, row * 44);
    for (let x = row % 2 ? 0 : 45; x < width; x += 90) {
      drawLine(paper, x, row * 44, x, (row + 1) * 44);
    }
  }
}

/** Puts the paper to where something is, with the origin at its bottom. */
function drawAt(
  paper: CanvasRenderingContext2D,
  { x, y, angle }: Seat,
  draw: () => void,
): void {
  paper.save();
  paper.translate(sheet.toX(x), sheet.toY(0, y));
  paper.rotate(angle);
  paper.lineWidth = 4;
  paper.strokeStyle = flatInk;
  draw();
  paper.restore();
}

/** From the hands to the closer side, so that it does not hide the sign. */
function drawRope(
  paper: CanvasRenderingContext2D,
  position: number,
  { x, y }: Seat,
): void {
  const grip = findGrip(position);
  const { radius, height: tall } = stackSizes.barrel;
  paper.lineWidth = 5;
  paper.strokeStyle = flatBone;
  drawLine(
    paper,
    sheet.toX(grip.x),
    sheet.toY(0, grip.y),
    sheet.toX(x + sideOf(position) * radius),
    sheet.toY(0, y + tall / 2),
  );
}

function drawBarrel(
  paper: CanvasRenderingContext2D,
  seat: Seat,
  highlight?: string,
  size = 1,
): void {
  const { radius, height: tall } = stackSizes.barrel;
  drawAt(paper, seat, () => {
    paper.scale(size, size);
    const [half, top] = [radius * pixelsPerMeter, tall * pixelsPerMeter];
    paper.fillStyle = "#2c93b8";
    paper.fillRect(-half, -top, 2 * half, top);
    paper.fillStyle = "#1f5a6c";
    for (const share of [0.08, 0.5, 0.92]) {
      paper.fillRect(-half, -top * share - 5, 2 * half, 10);
    }
    if (highlight) {
      paper.lineWidth = 12;
      paper.strokeStyle = highlight;
    }
    paper.strokeRect(-half, -top, 2 * half, top);
  });
}

/** Everything about it is painted, so that no font can make it look different. */
function drawSign(
  paper: CanvasRenderingContext2D,
  seat: Seat,
  { color, plate, marks }: Sign,
  size: number,
): void {
  drawAt(paper, seat, () => {
    paper.translate(0, (-stackSizes.barrel.height / 2) * pixelsPerMeter);
    const scale = 0.25 * pixelsPerMeter * size;
    fillOutline(paper, plate, scale, color);
    paper.stroke();
    for (const mark of marks) fillOutline(paper, mark, scale, flatInk);
  });
}

function drawArrow(
  paper: CanvasRenderingContext2D,
  seat: Seat,
  side: number,
): void {
  drawAt(paper, { ...seat, angle: 0 }, () => {
    paper.rotate(side === 0 ? Math.PI / 2 : side > 0 ? 0.6 : Math.PI - 0.6);
    fillOutline(paper, arrow, 0.24 * pixelsPerMeter, signs.FALLS.color);
    paper.stroke();
  });
}

function fillOutline(
  paper: CanvasRenderingContext2D,
  outline: Sign["plate"],
  scale: number,
  color: string,
): void {
  paper.beginPath();
  for (const [x, y] of outline) paper.lineTo(x * scale, -y * scale);
  paper.closePath();
  paper.fillStyle = color;
  paper.fill();
}

function drawBoard(paper: CanvasRenderingContext2D, board: BoardView): void {
  const { halfWidth, height: thickness } = stackSizes.board;
  drawAt(paper, board.seat, () => {
    const steps = 12;
    const points = Array.from({ length: steps + 1 }, (_, index) => {
      const x = (2 * index * halfWidth) / steps - halfWidth;
      return [x * pixelsPerMeter, sagAt(board, x) * pixelsPerMeter] as const;
    });
    paper.beginPath();
    for (const [x, y] of points) paper.lineTo(x, y);
    for (const [x, y] of points.toReversed()) {
      paper.lineTo(x, y - thickness * pixelsPerMeter);
    }
    paper.closePath();
    paper.fillStyle = "#c48a4a";
    paper.fill();
    paper.stroke();
  });
}

function drawPlank(
  paper: CanvasRenderingContext2D,
  seat: Seat,
  from: number,
  to: number,
): void {
  drawAt(paper, seat, () => {
    const thickness = stackSizes.board.height * pixelsPerMeter;
    const left = from * pixelsPerMeter;
    const length = (to - from) * pixelsPerMeter;
    paper.fillStyle = "#c48a4a";
    paper.fillRect(left, -thickness, length, thickness);
    paper.strokeRect(left, -thickness, length, thickness);
  });
}

function drawTray(paper: CanvasRenderingContext2D, seat: Seat): void {
  const { halfWidth } = stackSizes.tray;
  drawAt(paper, seat, () => {
    for (let egg = -2; egg <= 2; egg++) {
      paper.beginPath();
      paper.ellipse(egg * 26, -16, 11, 15, 0, 0, 2 * Math.PI);
      paper.fillStyle = flatBone;
      paper.fill();
      paper.stroke();
    }
    paper.fillStyle = flatAcid;
    const half = halfWidth * pixelsPerMeter;
    paper.fillRect(-half, -12, 2 * half, 12);
    paper.strokeRect(-half, -12, 2 * half, 12);
  });
}
