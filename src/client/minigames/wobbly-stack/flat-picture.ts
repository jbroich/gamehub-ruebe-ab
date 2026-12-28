import { stackSizes } from "../../../shared/minigames/barrel-stack.ts";
import type { Seat } from "../../../shared/minigames/balance.ts";
import { handOf, type Course } from "../../../shared/minigames/wobbly-stack.ts";
import { bodyRadius } from "../../../shared/movement.ts";
import { colorOf } from "../../characters.ts";
import {
  drawFlatPawn,
  drawLine,
  flatAcid,
  flatBone,
  flatInk,
  type FlatPicture,
  type Projection,
} from "../frame/flat-picture.ts";
import {
  findCurrentRisk,
  findDownfall,
  findGrip,
  findPull,
  findReturn,
  riskColors,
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
      const { step, pawns, contenders } = moment;
      drawCellar(paper);
      const view = viewStack(course, step);
      const { situation } = view;
      const pull = findPull(situation, pawns, step);
      const turn = pull?.by ?? situation.turn;
      const isChoosing = situation.phase === "CHOOSING" || pull !== undefined;
      const pawn = pawns[turn];
      const chosen = pull?.slot ?? (pawn && handOf(pawn, turn).slot);
      const risk = findCurrentRisk(course, moment);
      const color = risk
        ? riskColors[risk]
        : colorOf(contenders[turn]?.character ?? 0);

      for (const board of view.boards) drawBoard(paper, board);
      for (const { slot, seat } of view.barrels) {
        const isChosen = isChoosing && slot === chosen;
        // Towards the camera, so it only gets larger.
        const isIn = findReturn(situation, slot, step);
        if (isIn === 0) continue;
        const isPulled = pull?.slot === slot;
        const size = isPulled ? 1 + 0.25 * pull.share : 0.6 + 0.4 * isIn;
        drawBarrel(paper, seat, isChosen ? color : undefined, size);
        if (!isChosen) continue;
        const grip = findGrip(turn);
        paper.lineWidth = 5;
        paper.strokeStyle = flatBone;
        const middle = seat.y + stackSizes.barrel.height / 2;
        drawLine(
          paper,
          sheet.toX(grip.x),
          sheet.toY(0, grip.y),
          sheet.toX(seat.x),
          sheet.toY(0, middle),
        );
      }
      if (view.tray) drawTray(paper, view.tray);
      const downfall = findDownfall(situation);
      if (downfall) {
        const seconds = secondsSince(step, situation.since);
        const { barrels, boards, halves = [], tray, breaksAt } = downfall;
        const { halfWidth } = stackSizes.board;
        for (const { fall } of boards) {
          drawPlank(paper, fall.placeAt(seconds), -halfWidth, halfWidth);
        }
        halves.forEach((half, index) => {
          const [from, to] =
            index === 0
              ? [-halfWidth - breaksAt, 0]
              : [0, halfWidth - breaksAt];
          drawPlank(paper, half.placeAt(seconds), from, to);
        });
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
