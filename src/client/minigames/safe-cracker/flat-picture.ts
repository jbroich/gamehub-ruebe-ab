import {
  readDial,
  safeCracker,
} from "../../../shared/minigames/safe-cracker.ts";
import { colorOf } from "../../characters.ts";
import {
  drawLine,
  flatAcid,
  flatBone,
  flatInk,
  type FlatMoment,
  type FlatPicture,
  writeFlat,
} from "../frame/flat-picture.ts";
import { dialSize, drawDial } from "./draw-dial.ts";
import type { Locks } from "./locks.ts";

const width = 920;
const height = 520;
const doorWidth = 396;
const dialRadius = 118;

/** Tresorknacker: nothing but the two doors, because that is all there is. */
export function createFlatSafeCracker(locks: Locks): FlatPicture {
  let dial: OffscreenCanvas | undefined;

  return {
    width,
    height,
    draw(paper, moment) {
      if (!dial) {
        dial = new OffscreenCanvas(dialSize, dialSize);
        // Both kinds of canvas draw the same way, only their types differ.
        const face = dial.getContext("2d") as unknown;
        drawDial(face as CanvasRenderingContext2D);
      }
      paper.fillStyle = "#2b2a3d";
      paper.fillRect(0, 0, width, height);
      for (const position of moment.pawns.keys()) {
        const middle = width / 2 + (position === 0 ? -1 : 1) * 222;
        drawDoor(paper, locks, moment, position, middle, dial);
      }
    },
  };
}

function drawDoor(
  paper: CanvasRenderingContext2D,
  locks: Locks,
  { pawns, contenders, own, step, seenStep, winners }: FlatMoment,
  position: number,
  middle: number,
  dial: OffscreenCanvas,
): void {
  const pawn = pawns[position];
  const contender = contenders[position];
  if (!pawn || !contender) return;
  const opener = locks.findInterval(seenStep)?.win.winner ?? winners[0];
  const isOpen = opener === position;
  const left = middle - doorWidth / 2;
  paper.fillStyle = isOpen ? flatAcid : "#4f6070";
  paper.fillRect(left, 92, doorWidth, 408);
  paper.strokeStyle = position === own ? flatAcid : flatInk;
  paper.lineWidth = 12;
  paper.strokeRect(left, 92, doorWidth, 408);

  const isOwn = position === own;
  writeFlat(paper, isOwn ? `${contender.name} (du)` : contender.name, {
    x: middle,
    y: 60,
    size: 40,
    color: isOwn ? flatAcid : colorOf(contender.character),
  });
  for (let bolt = 0; bolt < safeCracker.boltCount; bolt++) {
    const x = middle + (bolt - (safeCracker.boltCount - 1) / 2) * 62;
    paper.beginPath();
    paper.arc(x, 128, 19, 0, 2 * Math.PI);
    paper.fillStyle = bolt < locks.countOf(position) ? flatAcid : "#2b2136";
    paper.fill();
    paper.strokeStyle = flatInk;
    paper.lineWidth = 6;
    paper.stroke();
  }

  const turned = readDial(pawn);
  const [centerX, centerY] = [middle, 360];
  const needle = needleAngleAt(
    locks.trembleOf(position, turned),
    step,
    locks.hasCaughtAt(position, pawn),
  );
  drawGauge(paper, middle, needle);
  paper.save();
  paper.translate(centerX, centerY);
  paper.rotate((turned / safeCracker.marks) * 2 * Math.PI);
  paper.drawImage(
    dial,
    -dialRadius,
    -dialRadius,
    2 * dialRadius,
    2 * dialRadius,
  );
  paper.restore();
  paper.beginPath();
  paper.moveTo(centerX, centerY - dialRadius + 12);
  paper.lineTo(centerX - 14, centerY - dialRadius - 16);
  paper.lineTo(centerX + 14, centerY - dialRadius - 16);
  paper.closePath();
  paper.fillStyle = "#e5341c";
  paper.fill();
  paper.strokeStyle = flatInk;
  paper.lineWidth = 5;
  paper.stroke();
}

/** Stands still, until there is something to hear. */
function drawGauge(
  paper: CanvasRenderingContext2D,
  x: number,
  needle: number,
): void {
  const y = 214;
  paper.beginPath();
  paper.arc(x, y, 50, Math.PI, 0);
  paper.closePath();
  paper.fillStyle = flatBone;
  paper.fill();
  paper.strokeStyle = flatInk;
  paper.lineWidth = 6;
  paper.stroke();
  const angle = needle - Math.PI / 2;
  paper.strokeStyle = "#e5341c";
  paper.lineWidth = 6;
  drawLine(paper, x, y, x + Math.cos(angle) * 42, y + Math.sin(angle) * 42);
}

/**
 * From the left, silence, to the right. It never stands still in between, only
 * once the bolt has caught.
 */
export function needleAngleAt(
  tremble: number,
  step: number,
  hasCaught = false,
): number {
  const rest = -1.15;
  if (tremble === 0) return rest;
  if (hasCaught) return -rest;
  const wave = Math.sin(step * 2.3) * 0.6 + Math.sin(step * 3.7) * 0.4;
  return rest + tremble * 1.75 + wave * 0.32 * tremble;
}
