import {
  type Bottle,
  bottleHunt as rules,
  counterToZ,
  findAlleyHalfWidth,
  findLoad,
  findMachines,
} from "../../../shared/minigames/bottle-hunt.ts";
import {
  drawFlatPawn,
  flatAcid as acid,
  flatBone as bone,
  type FlatPicture,
  flatInk as ink,
  type Projection,
  writeFlat,
} from "../frame/flat-picture.ts";
import type { Alley } from "./bottle-hunt.ts";

const width = 960;
const height = 600;
/** Seen from above at an angle, so depth and height look shorter than width. */
const depthScale = 0.8;
const heightScale = 0.55;
const glass = ["#6fbf3a", "#a8642a", "#7de8ff"] as const;

/** How far a bottle is on its way, from 0 to 1. */
export function findFlight({ step, from }: Bottle, now: number): number {
  const steps = from ? rules.spillSteps : rules.fallSteps;
  return Math.min(1, Math.max(0, 1 - (step - now) / steps));
}

/** Pfandjagd seen from above. */
export function createFlatBottleHunt(alley: Alley): FlatPicture {
  const { figureCount } = alley.details;
  const halfWidth = findAlleyHalfWidth(figureCount);
  const machines = findMachines(figureCount);
  const pixelsPerMeter = 440 / halfWidth;
  const paper: Projection = {
    pixelsPerMeter,
    toX: (x) => width / 2 + x * pixelsPerMeter,
    toY: (z, up = 0) =>
      height * 0.54 + (z * depthScale - up * heightScale) * pixelsPerMeter,
  };

  function drawAlley(canvas: CanvasRenderingContext2D): void {
    canvas.fillStyle = "#1c1826";
    canvas.fillRect(0, 0, width, height);
    const top = paper.toY(-rules.halfDepth);
    const deep = 2 * rules.halfDepth * depthScale * pixelsPerMeter;
    canvas.fillStyle = "#4a4658";
    canvas.fillRect(paper.toX(-halfWidth), top, 880, deep);
    canvas.strokeStyle = ink;
    canvas.lineWidth = 6;
    canvas.strokeRect(paper.toX(-halfWidth), top, 880, deep);
  }

  function drawMachine(canvas: CanvasRenderingContext2D, index: number): void {
    const machine = machines[index];
    const state = alley.details.machines[index];
    if (!machine || !state) return;
    const isJammed = state.kicksLeft > 0;
    const left = paper.toX(machine.x - machine.halfWidth);
    const wide = 2 * machine.halfWidth * pixelsPerMeter;
    const front = paper.toY(machine.z + machine.halfDepth);
    canvas.fillStyle = isJammed ? "#e5341c50" : "#6fbf3a50";
    canvas.fillRect(left, front, wide, paper.toY(counterToZ) - front);
    canvas.fillStyle = isJammed ? "#c9402a" : "#3f8a4a";
    canvas.fillRect(left, front - 130, wide, 130);
    canvas.strokeStyle = ink;
    canvas.lineWidth = 6;
    canvas.strokeRect(left, front - 130, wide, 130);
    canvas.beginPath();
    canvas.arc(left + wide / 2, front - 60, 26, 0, 2 * Math.PI);
    canvas.fillStyle = ink;
    canvas.fill();
    const text = isJammed ? `${state.kicksLeft}× treten` : "Pfand";
    const color = isJammed ? acid : bone;
    writeFlat(canvas, text, {
      x: left + wide / 2,
      y: front - 98,
      size: 28,
      color,
    });
  }

  function drawBottle(
    canvas: CanvasRenderingContext2D,
    bottle: Bottle,
    step: number,
  ): void {
    const share = findFlight(bottle, step);
    const { from = { x: bottle.x, z: bottle.z } } = bottle;
    const x = paper.toX(from.x + (bottle.x - from.x) * share);
    const z = from.z + (bottle.z - from.z) * share;
    const up = bottle.from ? 6 * share * (1 - share) : 8 * (1 - share ** 2);
    canvas.fillStyle = "#0006";
    canvas.fillRect(paper.toX(bottle.x) - 9, paper.toY(bottle.z) - 3, 18, 8);
    drawGlass(canvas, x, paper.toY(z, up), bottle.id);
  }

  return {
    width,
    height,
    draw(canvas, moment) {
      const { step, pawns } = moment;
      drawAlley(canvas);
      for (const index of machines.keys()) drawMachine(canvas, index);
      for (const bottle of alley.details.bottles) {
        drawBottle(canvas, bottle, step);
      }
      const inOrder = [...pawns.keys()].toSorted(
        (one, other) => (pawns[one]?.z ?? 0) - (pawns[other]?.z ?? 0),
      );
      for (const position of inOrder) {
        const pawn = pawns[position];
        if (!pawn) continue;
        drawFlatPawn(canvas, paper, moment, position, 0);
        const load = findLoad(pawn);
        for (let bottle = 0; bottle < load; bottle++) {
          const x = paper.toX(pawn.x) + ((bottle % 5) - 2) * 15;
          const row = Math.floor(bottle / 5);
          drawGlass(
            canvas,
            x,
            paper.toY(pawn.z, pawn.y) - 2 - row * 24,
            bottle,
          );
        }
      }
    },
  };
}

function drawGlass(
  canvas: CanvasRenderingContext2D,
  x: number,
  y: number,
  number: number,
): void {
  canvas.fillStyle = glass[number % glass.length] ?? glass[0];
  canvas.strokeStyle = ink;
  canvas.lineWidth = 3;
  canvas.beginPath();
  canvas.rect(x - 6, y - 18, 12, 20);
  canvas.rect(x - 3, y - 27, 6, 9);
  canvas.fill();
  canvas.stroke();
}
