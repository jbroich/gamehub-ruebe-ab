import { findSeatWidth } from "../../../shared/minigames/counterfeit.ts";
import {
  drawFlatPawn,
  drawLine,
  flatAcid,
  flatBone,
  flatInk,
  type FlatPicture,
  type Projection,
  writeFlat,
} from "../frame/flat-picture.ts";
import type { Desk } from "./desk.ts";
import { drawNote, drawWear, noteSize } from "./draw-note.ts";

const width = 920;
const height = 600;
const tableTop = 178;
const noteScale = 0.5;
const noteTop = 292;
const dye = "#3f8fe0";

/** Falschgeld: the table from above, and the own note as large as possible. */
export function createFlatCounterfeit(desk: Desk): FlatPicture {
  /** Every fake is only drawn once. */
  const drawings = new Map<string, OffscreenCanvas>();

  function drawingOf(flaw: Parameters<typeof drawNote>[1], wear: number) {
    const key = `${flaw} ${wear}`;
    const known = drawings.get(key);
    if (known) return known;
    const drawing = new OffscreenCanvas(noteSize.width, noteSize.height);
    // Both kinds of canvas draw the same way, only their types differ.
    const paper = drawing.getContext("2d") as unknown;
    drawNote(paper as CanvasRenderingContext2D, flaw);
    if (wear >= 0) drawWear(paper as CanvasRenderingContext2D, wear);
    drawings.set(key, drawing);
    return drawing;
  }

  return {
    width,
    height,
    draw(paper, moment) {
      const { pawns, phase, step, own } = moment;
      paper.fillStyle = "#3d2f45";
      paper.fillRect(0, 0, width, height);
      paper.fillStyle = "#2f6b4c";
      paper.fillRect(0, tableTop - 18, width, 74);
      paper.strokeStyle = flatInk;
      paper.lineWidth = 6;
      paper.strokeRect(-10, tableTop - 18, width + 20, 74);
      const pixelsPerMeter = Math.min(
        72,
        (width - 40) / (pawns.length * findSeatWidth(pawns.length)),
      );
      const projection: Projection = {
        pixelsPerMeter,
        toX: (x) => width / 2 + x * pixelsPerMeter,
        toY: (z, above = 0) => 112 + (z - above) * pixelsPerMeter,
      };
      pawns.forEach((pawn, position) => {
        const x = projection.toX(pawn.x);
        if (pawn.staggerSteps > 0) {
          paper.fillStyle = dye;
          paper.beginPath();
          paper.arc(x, 112, pixelsPerMeter * 0.78, 0, 2 * Math.PI);
          paper.fill();
        }
        drawFlatPawn(paper, projection, moment, position, 0);
        writeFlat(paper, String(desk.counts[position] ?? 0), {
          x,
          y: tableTop + 34,
          size: 44,
          color: flatBone,
        });
      });

      drawGoal(paper, 118, "FALSCH", "←", "#ef7d1a");
      drawGoal(paper, width - 118, "ECHT", "→", "#6b9a35");
      const place = (x: number, turn: number, drawing: OffscreenCanvas) => {
        paper.save();
        paper.translate(x, noteTop + (noteSize.height * noteScale) / 2);
        paper.scale(noteScale * turn, noteScale);
        const { width: wide, height: high } = noteSize;
        paper.drawImage(drawing, -wide / 2, -high / 2);
        paper.lineWidth = 12;
        paper.strokeStyle = flatInk;
        paper.strokeRect(-wide / 2, -high / 2, wide, high);
        paper.restore();
      };
      if (phase === "EXPLAINING" || phase === "COUNTDOWN") {
        return place(width / 2, 1, drawingOf(undefined, -1));
      }
      if (phase === "RANKING") return;
      const { lying, flying } = desk.viewAt(step, pawns[own]);
      if (lying) {
        const { flaw, wear } = lying.note;
        place(width / 2, lying.turnedShare, drawingOf(flaw, wear));
      }
      if (flying) {
        const { flaw, wear } = flying.note;
        const x = width / 2 + flying.side * flying.share * 420;
        place(x, 1 - 0.7 * flying.share, drawingOf(flaw, wear));
      }
    },
  };
}

function drawGoal(
  paper: CanvasRenderingContext2D,
  x: number,
  name: string,
  arrow: string,
  color: string,
): void {
  const y = noteTop + 30;
  paper.fillStyle = color;
  paper.fillRect(x - 74, y, 148, 170);
  paper.strokeStyle = flatInk;
  paper.lineWidth = 7;
  paper.strokeRect(x - 74, y, 148, 170);
  drawLine(paper, x - 74, y + 58, x + 74, y + 58);
  writeFlat(paper, name, { x, y: y + 44, size: 33, color: flatBone });
  writeFlat(paper, arrow, { x, y: y + 140, size: 86, color: flatAcid });
}
