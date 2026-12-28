import {
  countPoints,
  marketBell as rules,
  type MarketBellEvent,
  type Signal,
} from "../../../shared/minigames/market-bell.ts";
import { stepsPerSecond } from "../../../shared/movement.ts";
import {
  drawFlatPawn,
  flatAcid as acid,
  type FlatPicture,
  flatInk as ink,
  type Projection,
  writeFlat,
} from "../frame/flat-picture.ts";

const width = 960;
const height = 600;
const pixelsPerMeter = 150;

const paper: Projection = {
  pixelsPerMeter,
  toX: (x) => width / 2 + x * pixelsPerMeter,
  toY: (z, up = 0) => 440 + (z - up) * pixelsPerMeter,
};

/** So long, a noise is to be seen. */
const noiseSeconds: Readonly<Record<Signal, number>> = {
  BELL: 1.3,
  PAN: 0.6,
  HORN: 0.6,
};

const places: Readonly<Record<Signal, readonly [x: number, word: string]>> = {
  PAN: [width * 0.27, "KLONK"],
  BELL: [width / 2, "DONG!"],
  HORN: [width * 0.73, "TRÖT"],
};

/** Marktglocke, with everything that makes noise above the two. */
export function createFlatMarketBell(
  readLog: () => readonly MarketBellEvent[],
): FlatPicture {
  return {
    width,
    height,
    draw(canvas, moment) {
      const { seenStep, pawns } = moment;
      const log = readLog();
      canvas.fillStyle = "#41677a";
      canvas.fillRect(0, 0, width, height);
      canvas.fillStyle = "#7d4232";
      canvas.fillRect(0, 0, width, 300);
      canvas.fillStyle = "#8a5a30";
      canvas.fillRect(60, 62, width - 120, 26);
      const noise = findNoise(log, seenStep);
      for (const signal of ["PAN", "HORN", "BELL"] as const) {
        drawInstrument(canvas, signal, noise === signal, seenStep);
      }
      countPoints(log, seenStep).forEach((points, side) =>
        drawBulbs(canvas, side, points),
      );
      for (const position of pawns.keys()) {
        drawFlatPawn(canvas, paper, moment, position, 0);
      }
    },
  };
}

function findNoise(
  log: readonly MarketBellEvent[],
  seenStep: number,
): Signal | undefined {
  const latest = log.findLast(
    (event) => "signal" in event && event.step <= seenStep,
  );
  if (!latest || !("signal" in latest)) return undefined;
  const seconds = (seenStep - latest.step) / stepsPerSecond;
  return seconds < noiseSeconds[latest.signal] ? latest.signal : undefined;
}

function drawInstrument(
  canvas: CanvasRenderingContext2D,
  signal: Signal,
  isLoud: boolean,
  step: number,
): void {
  const [x, word] = places[signal];
  const y = 175;
  const turn = isLoud ? 0.3 * Math.cos(step * 0.6) : 0;
  if (isLoud && signal === "BELL") {
    canvas.fillStyle = acid;
    fillStar(canvas, x, y + 20, 190, 120, 14);
  }
  canvas.save();
  canvas.translate(x, 80);
  canvas.rotate(turn);
  canvas.translate(0, y - 80);
  canvas.lineWidth = 6;
  canvas.strokeStyle = ink;
  canvas.beginPath();
  canvas.moveTo(0, -95);
  canvas.lineTo(0, -40);
  canvas.stroke();
  canvas.beginPath();
  if (signal === "BELL") {
    canvas.fillStyle = "#e2a62c";
    canvas.moveTo(-22, -60);
    canvas.lineTo(22, -60);
    canvas.lineTo(40, 10);
    canvas.lineTo(66, 50);
    canvas.lineTo(-66, 50);
    canvas.lineTo(-40, 10);
    canvas.closePath();
  } else if (signal === "PAN") {
    canvas.fillStyle = "#4a4354";
    canvas.arc(0, 10, 44, 0, 2 * Math.PI);
  } else {
    canvas.fillStyle = "#e5341c";
    canvas.arc(34, 0, 24, 0, 2 * Math.PI);
    canvas.moveTo(12, -8);
    canvas.lineTo(-48, -34);
    canvas.lineTo(-48, 34);
    canvas.lineTo(12, 8);
  }
  canvas.fill();
  canvas.stroke();
  canvas.restore();
  if (!isLoud) return;
  const isBell = signal === "BELL";
  const size = isBell ? 84 : 46;
  const color = isBell ? acid : "#efe4c8";
  writeFlat(canvas, word, { x, y: isBell ? 330 : 290, size, color });
}

function fillStar(
  canvas: CanvasRenderingContext2D,
  x: number,
  y: number,
  outer: number,
  inner: number,
  points: number,
): void {
  canvas.beginPath();
  for (let corner = 0; corner < points * 2; corner++) {
    const angle = (corner / points) * Math.PI;
    const reach = corner % 2 ? inner : outer;
    canvas.lineTo(x + Math.cos(angle) * reach, y + Math.sin(angle) * reach);
  }
  canvas.closePath();
  canvas.fill();
}

function drawBulbs(
  canvas: CanvasRenderingContext2D,
  side: number,
  points: number,
): void {
  const x = side === 0 ? 40 : width - 40;
  for (let bulb = 0; bulb < rules.pointsToWin; bulb++) {
    const isLit = bulb < points;
    canvas.beginPath();
    canvas.arc(x, 250 - bulb * 62, isLit ? 24 : 16, 0, 2 * Math.PI);
    canvas.fillStyle = isLit ? acid : "#4a5a66";
    canvas.fill();
    canvas.lineWidth = 5;
    canvas.strokeStyle = ink;
    canvas.stroke();
  }
}
