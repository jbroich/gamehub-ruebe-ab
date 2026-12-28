import {
  createScalesPawns,
  type Fault,
  findRound,
  findWeight,
  countHeld,
  readPointer,
  riggedScales as rules,
  type RiggedScalesDetails,
  type ScalesRound,
} from "../../../shared/minigames/rigged-scales.ts";
import type { Pawn } from "../../../shared/movement.ts";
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

const height = 560;
const pixelsPerMeter = 92;
const dialY = 170;
const dialRadius = 74;
const groundY = 470;

/** From 0 grams, at the lower left, clockwise to the lower right. */
export function angleOf(grams: number): number {
  const share = Math.min(1.04, Math.max(0, grams / rules.fullDial));
  return Math.PI * (0.75 + 1.5 * share);
}

/** Falsche Waage from the front, with a large dial for everybody. */
export function createFlatScales(
  readDetails: () => RiggedScalesDetails,
): FlatPicture {
  const { figureCount } = readDetails();
  const width = Math.max(760, figureCount * rules.distance * pixelsPerMeter);
  const paper: Projection = {
    pixelsPerMeter,
    toX: (x) => width / 2 + x * pixelsPerMeter,
    toY: (z, up = 0) => groundY + (z - up) * pixelsPerMeter,
  };
  const places = createScalesPawns(figureCount);
  return {
    width,
    height,
    draw(canvas, moment) {
      const { rounds } = readDetails();
      const round = findRound(rounds, moment.step) ?? rounds[0];
      canvas.fillStyle = "#24505f";
      canvas.fillRect(0, 0, width, height);
      canvas.fillStyle = "#33566a";
      canvas.fillRect(0, groundY - 30, width, height);
      if (!round) return;
      places.forEach(({ x }, position) => {
        const pawn = moment.pawns[position];
        if (!pawn) return;
        const isOver =
          round.endsAt !== undefined && moment.seenStep >= round.endsAt;
        drawDial(canvas, paper.toX(x), pawn, round, isOver);
        drawFlatPawn(canvas, paper, moment, position, 0);
      });
    },
  };
}

function drawDial(
  canvas: CanvasRenderingContext2D,
  x: number,
  pawn: Pawn,
  round: ScalesRound,
  isOver: boolean,
): void {
  const weight = findWeight(pawn, round);
  canvas.lineWidth = 7;
  canvas.strokeStyle = ink;
  canvas.beginPath();
  canvas.arc(x, dialY, dialRadius, 0, 2 * Math.PI);
  canvas.fillStyle = weight === undefined ? "#e5341c" : bone;
  canvas.fill();
  canvas.stroke();
  const goal = angleOf(round.target);
  canvas.beginPath();
  canvas.arc(x, dialY, dialRadius - 12, goal, goal + 0.6);
  canvas.lineWidth = 16;
  canvas.strokeStyle = "#e5341c";
  canvas.stroke();
  canvas.lineWidth = 9;
  canvas.strokeStyle = "#2f7f3a";
  drawHand(canvas, x, goal, dialRadius - 24, dialRadius);
  const shown = isOver ? (weight ?? rules.fullDial) : readPointer(pawn, round);
  canvas.lineWidth = 7;
  canvas.strokeStyle = ink;
  drawHand(canvas, x, angleOf(shown), 0, dialRadius - 16);
  if (countHeld(pawn) > 0) {
    canvas.fillStyle = "#d9b36c";
    const heap = Math.min(80, 14 + (weight ?? rules.fullDial) / 20);
    canvas.fillRect(x - 40, groundY - 118 - heap, 80, heap);
  }
  canvas.fillStyle = "#8fa3a8";
  canvas.fillRect(x - 52, groundY - 118, 104, 12);
  if (!isOver) drawFault(canvas, x, round.fault);
}

function drawHand(
  canvas: CanvasRenderingContext2D,
  x: number,
  angle: number,
  from: number,
  to: number,
): void {
  const [across, down] = [Math.cos(angle), Math.sin(angle)];
  drawLine(
    canvas,
    x + across * from,
    dialY + down * from,
    x + across * to,
    dialY + down * to,
  );
}

function drawFault(
  canvas: CanvasRenderingContext2D,
  x: number,
  fault: Fault,
): void {
  const texts: Readonly<Record<Fault["kind"], string>> = {
    NONE: "",
    STONE: "Stein",
    BALLOON: "Ballon",
    GUM: "Kaugummi",
  };
  const sign = fault.kind === "STONE" ? "+" : "\u2212";
  const text =
    fault.kind === "STONE" || fault.kind === "BALLOON"
      ? `${texts[fault.kind]} ${sign}${fault.grams}`
      : texts[fault.kind];
  if (!text) return;
  writeFlat(canvas, text, { x, y: dialY + 112, size: 26, color: acid });
}
