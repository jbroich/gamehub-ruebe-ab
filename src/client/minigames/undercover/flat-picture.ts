import {
  createGround,
  findBusyBodies,
  findPrey,
  type UndercoverDetails,
  type UndercoverSecret,
} from "../../../shared/minigames/undercover.ts";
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
import {
  findAngry,
  findLook,
  findUnmasking,
  rattleSteps,
  slapSteps,
} from "./show.ts";

const width = 980;
/** For the house. The news cover the upper half of it. */
const top = 148;
const sill = { y: 56, width: 124, height: 72 } as const;

/** Untergetaucht from above: everybody is a brown circle, and one is you. */
export function createFlatUndercover(
  readDetails: () => UndercoverDetails,
  readSecret: () => UndercoverSecret | undefined,
): FlatPicture {
  const { figureCount } = readDetails();
  const { halfWidth, halfDepth, obstacles } = createGround(figureCount);
  const pixelsPerMeter = (width - 24) / (2 * halfWidth);
  const height = Math.round(top + 2 * halfDepth * pixelsPerMeter + 16);
  const paper: Projection = {
    pixelsPerMeter,
    toX: (x) => width / 2 + x * pixelsPerMeter,
    toY: (z, up = 0) => top + (z + halfDepth - up) * pixelsPerMeter,
  };
  return {
    width,
    height,
    draw(canvas, moment) {
      const details = readDetails();
      const { seenStep, step, pawns } = moment;
      canvas.fillStyle = "#4d6f78";
      canvas.fillRect(0, 0, width, height);
      drawHouse(canvas, details, seenStep);
      canvas.strokeStyle = ink;
      canvas.lineWidth = 6;
      for (const box of obstacles) {
        const place = [
          paper.toX(box.x - box.halfWidth),
          paper.toY(box.z - box.halfDepth),
          2 * box.halfWidth * pixelsPerMeter,
          2 * box.halfDepth * pixelsPerMeter,
        ] as const;
        canvas.fillStyle = "#a86f36";
        canvas.fillRect(...place);
        canvas.strokeRect(...place);
      }
      const bodies = pawns.slice(figureCount);
      const shown = new Set(
        details.unmasked
          .filter((one) => findUnmasking(details, one.position, seenStep))
          .map(({ body }) => body),
      );
      const angry = findAngry(details, seenStep);
      bodies.forEach((body, index) => {
        if (shown.has(index)) return;
        const rage = angry.find((one) => one.body === index);
        const isSlapping = rage && slapSteps.some((at) => near(rage.age, at));
        drawPotato(canvas, paper, body, index, rage !== undefined, isSlapping);
      });
      for (let position = 0; position < figureCount; position++) {
        if (!findUnmasking(details, position, seenStep)) continue;
        drawFlatPawn(canvas, paper, moment, position, 0);
      }
      const secret = readSecret();
      const own = secret && bodies[secret.body];
      if (!own || shown.has(secret.body)) return;
      const prey = findPrey(bodies, secret.body, findBusyBodies(details, step));
      drawOwnMarks(canvas, paper, own, bodies[prey ?? -1]);
    },
  };
}

const near = (age: number, at: number) => age >= at - 3 && age < at + 3;

/** The same for all of them: nobody is a bit larger or brighter. */
function drawPotato(
  canvas: CanvasRenderingContext2D,
  { toX, toY, pixelsPerMeter }: Projection,
  { x, z, facingX, facingZ }: Pawn,
  index: number,
  isAngry: boolean,
  isSlapping = false,
): void {
  const radius = 0.44 * pixelsPerMeter;
  const [left, down] = [toX(x), toY(z)];
  fillCircle(canvas, left, down + 6, radius, "#0006");
  fillCircle(canvas, left, down, radius, isAngry ? "#c9402a" : "#a88050");
  canvas.lineWidth = 5;
  canvas.strokeStyle = ink;
  canvas.stroke();
  // Hats that come back several times, so that one can say "the one there".
  const hat = ["#3a4a52", "#6b3a44", "", "#a98d48", ""][index % 5];
  if (hat) fillCircle(canvas, left, down, radius * 0.6, hat);
  const eyeX = left + facingX * radius * 0.62;
  const eyeY = down + facingZ * radius * 0.62;
  fillCircle(canvas, eyeX, eyeY, radius * 0.24, bone);
  if (isSlapping) {
    const spot = { x: left, y: down - radius, size: 34, color: acid };
    writeFlat(canvas, "Batsch!", spot);
  }
}

/** Only ever on the own page: who you are, and whom you would hit. */
function drawOwnMarks(
  canvas: CanvasRenderingContext2D,
  { toX, toY, pixelsPerMeter }: Projection,
  own: Pawn,
  prey: Pawn | undefined,
): void {
  const radius = 0.44 * pixelsPerMeter;
  const [x, y] = [toX(own.x), toY(own.z)];
  canvas.lineWidth = 7;
  canvas.strokeStyle = bone;
  canvas.beginPath();
  canvas.arc(x, y, radius + 9, 0, 2 * Math.PI);
  canvas.stroke();
  writeFlat(canvas, "du", { x, y: y - radius - 16, size: 34, color: acid });
  if (!prey) return;
  canvas.strokeStyle = acid;
  canvas.lineWidth = 6;
  const reach = radius + 8;
  for (const [side, up] of [
    [-1, -1],
    [1, -1],
    [-1, 1],
    [1, 1],
  ] as const) {
    const cornerX = toX(prey.x) + side * reach;
    const cornerY = toY(prey.z) + up * reach;
    drawLine(canvas, cornerX, cornerY, cornerX - side * 13, cornerY);
    drawLine(canvas, cornerX, cornerY, cornerX, cornerY - up * 13);
  }
}

function drawHouse(
  canvas: CanvasRenderingContext2D,
  details: UndercoverDetails,
  seenStep: number,
): void {
  canvas.fillStyle = "#7d4232";
  canvas.fillRect(0, 0, width, top - 8);
  const look = findLook(details, seenStep);
  const isOpen = look !== undefined && look.age >= rattleSteps;
  const shake = look && !isOpen ? 4 * Math.sin(look.age * 2.4) : 0;
  const middle = width / 2 + shake;
  canvas.lineWidth = 6;
  canvas.strokeStyle = ink;
  canvas.fillStyle = isOpen ? "#f7c62c" : "#3f6b3a";
  const { y, width: across, height } = sill;
  const frame = [middle - across / 2, y, across, height] as const;
  canvas.fillRect(...frame);
  canvas.strokeRect(...frame);
  if (!isOpen) return drawLine(canvas, middle, y, middle, y + height);
  fillCircle(canvas, middle, y + 40, 27, "#b2a991");
  canvas.stroke();
  for (const side of [-1, 1]) {
    fillCircle(canvas, middle + side * 10, y + 36, 7, ink);
  }
  const text = { x: middle + 190, y: y + 52, size: 48, color: acid };
  writeFlat(canvas, "Still!", text);
}

function fillCircle(
  canvas: CanvasRenderingContext2D,
  x: number,
  y: number,
  radius: number,
  color: string,
): void {
  canvas.beginPath();
  canvas.arc(x, y, radius, 0, 2 * Math.PI);
  canvas.fillStyle = color;
  canvas.fill();
}
