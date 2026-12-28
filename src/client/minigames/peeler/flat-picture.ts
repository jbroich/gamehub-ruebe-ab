import {
  createPeelerPawns,
  findRoller,
  isAlarmed,
  peeler as rules,
  type PeelerDetails,
  stepsOutside,
} from "../../../shared/minigames/peeler.ts";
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
import { findOwnImpact } from "./impact.ts";

const height = 560;
const pixelsPerMeter = 104;
const groundY = 380;
const tableY = 400;
const travel = 250;

/** Schälmaschine from the front. The roller comes down over all hands. */
export function createFlatPeeler(
  readDetails: () => PeelerDetails,
): FlatPicture {
  const { figureCount } = readDetails();
  const places = createPeelerPawns(figureCount);
  const machine = figureCount * rules.distance * pixelsPerMeter;
  const width = Math.max(760, machine + 120);
  const left = (width - machine) / 2;
  const paper: Projection = {
    pixelsPerMeter,
    toX: (x) => width / 2 + x * pixelsPerMeter,
    toY: (z, up = 0) => groundY + (z - up) * pixelsPerMeter,
  };
  return {
    width,
    height,
    draw(canvas, moment) {
      const { rounds, moves } = readDetails();
      const { seenStep, pawns } = moment;
      canvas.fillStyle = "#3f6b5c";
      canvas.fillRect(0, 0, width, height);
      for (const position of pawns.keys()) {
        drawFlatPawn(canvas, paper, moment, position, 0);
      }
      canvas.fillStyle = "#8fa3a8";
      canvas.strokeStyle = ink;
      canvas.lineWidth = 7;
      canvas.fillRect(left, tableY, machine, 110);
      canvas.strokeRect(left, tableY, machine, 110);
      const impact = findOwnImpact(rounds, moves, seenStep);
      places.forEach(({ x }, position) => {
        const pawn = pawns[position];
        if (!pawn) return;
        const center = paper.toX(x);
        const isInside = stepsOutside(pawn) === 0;
        if (!isInside) return;
        canvas.beginPath();
        canvas.arc(center, tableY + 2, 27, 0, 2 * Math.PI);
        canvas.fillStyle = bone;
        canvas.fill();
        canvas.stroke();
        if (impact > seenStep) return;
        writeFlat(canvas, "AUA", {
          x: center,
          y: tableY + 74,
          size: 54,
          color: acid,
        });
      });
      const y = tableY - 56 - findRoller(moves, seenStep) * travel;
      const isAlarm = impact === Infinity && isAlarmed(moves, seenStep);
      canvas.fillStyle = isAlarm ? acid : "#e5341c";
      canvas.fillRect(left - 20, y, machine + 40, 44);
      canvas.strokeRect(left - 20, y, machine + 40, 44);
      canvas.lineWidth = 5;
      canvas.strokeStyle = bone;
      const shift = (seenStep * 5) % 40;
      for (let x = left - 10 + shift; x < left + machine; x += 40) {
        drawLine(canvas, x, y + 4, x - 18, y + 40);
      }
    },
  };
}
