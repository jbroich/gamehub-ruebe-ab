import { guardDog, type Yard } from "../../../shared/minigames/guard-dog.ts";
import type { Spot } from "../../../shared/minigames/leash.ts";
import { bodyRadius, type Pawn } from "../../../shared/movement.ts";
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

const width = 1120;
const height = 630;
/** Seen from above at an angle, so depth and height look shorter than width. */
const depthScale = 0.9;
const heightScale = 0.55;
const sausageColor = "#c4472c";

type Paper = CanvasRenderingContext2D;

/** Kettenhund seen from above. */
export function createFlatGuardDog(yard: Yard): FlatPicture {
  const { plan } = yard;
  const pixelsPerMeter = width / (2 * plan.halfWidth + 1.6);
  const projection: Projection = {
    pixelsPerMeter,
    toX: (x) => width / 2 + x * pixelsPerMeter,
    toY: (z, up = 0) =>
      height * 0.53 + (z * depthScale - up * heightScale) * pixelsPerMeter,
  };
  const { toX, toY } = projection;
  const scale = pixelsPerMeter / 72;

  const drawRing = (paper: Paper, spot: Spot, radius: number) => {
    paper.beginPath();
    const [x, y] = [toX(spot.x), toY(spot.z)];
    const reach = radius * pixelsPerMeter;
    paper.ellipse(x, y, reach, reach * depthScale, 0, 0, 2 * Math.PI);
  };

  function drawYard(paper: Paper, pawns: readonly Pawn[]): void {
    paper.fillStyle = "#4c6b3a";
    paper.fillRect(0, 0, width, height);
    paper.fillStyle = "#8a6238";
    for (const anchor of plan.anchors) {
      drawRing(paper, anchor, plan.chainLength + bodyRadius);
      paper.fill();
    }
    paper.setLineDash([22, 16]);
    paper.lineWidth = 6;
    paper.strokeStyle = acid;
    plan.anchors.forEach((_, dog) => {
      const pawn = pawns[dog];
      if (!pawn) return;
      const range = yard.rangeOf(dog, pawn);
      drawRing(paper, range, range.radius + bodyRadius);
      paper.stroke();
    });
    paper.setLineDash([]);
    paper.fillStyle = "#8c4a35";
    paper.fillRect(0, 0, width, toY(-plan.halfDepth) - 16);
  }

  function drawChain(paper: Paper, dog: number, pawn: Pawn): void {
    const corners = yard.chainOf(dog, pawn);
    const isTaut = yard.isTaut(dog, pawn);
    for (const [line, color] of [
      [12, ink],
      [6, isTaut ? bone : "#8fa3a8"],
    ] as const) {
      paper.lineWidth = line * scale;
      paper.strokeStyle = color;
      corners.slice(1).forEach((to, index) => {
        const from = corners[index] as Spot;
        drawLine(paper, toX(from.x), toY(from.z), toX(to.x), toY(to.z));
      });
    }
  }

  function drawSausage(paper: Paper, x: number, y: number, turn: number): void {
    paper.save();
    paper.translate(x, y);
    paper.rotate(turn);
    paper.lineCap = "round";
    for (const [line, color] of [
      [15, ink],
      [9, sausageColor],
    ] as const) {
      paper.lineWidth = line * scale;
      paper.strokeStyle = color;
      drawLine(paper, -11 * scale, 0, 11 * scale, 0);
    }
    paper.restore();
  }

  function drawTree(paper: Paper, tree: Spot, count: number): void {
    const [x, y] = [toX(tree.x), toY(tree.z)];
    paper.fillStyle = ink;
    const trunk = 20 * scale;
    const top = toY(tree.z, 2);
    paper.fillRect(x - trunk / 2, top, trunk, y - top);
    for (let sausage = 0; sausage < count; sausage++) {
      const angle = (sausage / Math.max(1, count)) * 2 * Math.PI;
      const reach = 0.62 * pixelsPerMeter;
      const across = x + Math.sin(angle) * reach;
      drawSausage(paper, across, top + Math.cos(angle) * reach * 0.5, 1.4);
    }
  }

  function drawBarrow(paper: Paper, spot: Spot, count: number): void {
    const [x, y] = [toX(spot.x), toY(spot.z)];
    drawRing(paper, spot, guardDog.barrowReach);
    paper.lineWidth = 4;
    paper.strokeStyle = bone;
    paper.stroke();
    paper.fillStyle = "#3f7f5a";
    paper.lineWidth = 5;
    paper.strokeStyle = ink;
    const [wide, deep] = [92 * scale, 52 * scale];
    paper.fillRect(x - wide / 2, y - deep / 2, wide, deep);
    paper.strokeRect(x - wide / 2, y - deep / 2, wide, deep);
    writeFlat(paper, String(count), {
      x,
      y: y + 14 * scale,
      size: 40 * scale,
      color: bone,
    });
  }

  return {
    width,
    height,
    draw(paper, moment) {
      const { pawns } = moment;
      drawYard(paper, pawns);
      const { trees, barrows, loose } = yard.details;
      plan.barrows.forEach((spot, index) =>
        drawBarrow(paper, spot, barrows[index] ?? 0),
      );
      for (let dog = 0; dog < yard.dogCount; dog++) {
        const pawn = pawns[dog];
        if (pawn) drawChain(paper, dog, pawn);
      }
      for (const { id, x, z } of loose) {
        drawSausage(paper, toX(x), toY(z), id * 1.3);
      }
      for (const { x, z } of plan.hydrants) {
        paper.fillStyle = "#2f7f92";
        drawRing(paper, { x, z }, 0.3);
        paper.fill();
        paper.lineWidth = 5;
        paper.strokeStyle = ink;
        paper.stroke();
      }
      const parts = [
        ...plan.trees.map((tree, index) => ({
          z: tree.z,
          draw: () => drawTree(paper, tree, trees[index] ?? 0),
        })),
        ...pawns.map((pawn, position) => ({
          z: pawn.z,
          draw() {
            drawFlatPawn(paper, projection, moment, position, 0);
            const { loot = 0, x, y, z } = pawn;
            if (yard.isDog(position)) drawEars(paper, pawn);
            for (let sausage = 0; sausage < loot; sausage++) {
              const across = toX(x) + (sausage - (loot - 1) / 2) * 20 * scale;
              drawSausage(paper, across, toY(z, y) + 34 * scale, 1.5);
            }
          },
        })),
      ];
      parts.sort((one, other) => one.z - other.z);
      for (const part of parts) part.draw();
    },
  };

  /** Without them, nobody would know who has to be afraid of whom. */
  function drawEars(paper: Paper, { x, y, z }: Pawn): void {
    const radius = bodyRadius * pixelsPerMeter;
    paper.fillStyle = "#8a5426";
    paper.strokeStyle = ink;
    paper.lineWidth = 4;
    for (const side of [-1, 1]) {
      paper.beginPath();
      paper.ellipse(
        toX(x) + side * radius * 0.95,
        toY(z, y) - radius * 0.15,
        radius * 0.3,
        radius * 0.62,
        side * -0.35,
        0,
        2 * Math.PI,
      );
      paper.fill();
      paper.stroke();
    }
  }
}
