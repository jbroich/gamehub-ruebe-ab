import { type Drawing, flat } from "../ink/paint.ts";
import { palette } from "../ink/palette.ts";
import { addPart, type Thing } from "../ink/parts.ts";
import { createBox, createPanel } from "../shapes/geometries.ts";
import { measureStencil, writeStencil } from "../shapes/stencil.ts";

/** What a board means, before anybody has read it. */
export type BoardMood = "GO" | "STOP" | "WAIT";

const paints: Readonly<Record<BoardMood, readonly [string, string]>> = {
  GO: [palette.acid, palette.ink],
  STOP: ["#e8321e", "#fff4dc"],
  WAIT: ["#4a4652", "#b9b2a6"],
};

const known = new Map<string, Drawing>();

/** Every word is only painted once, however many boards show it. */
function drawWord(text: string, mood: BoardMood): Drawing {
  const key = `${mood} ${text}`;
  const drawing = known.get(key) ?? createDrawing(text, mood);
  known.set(key, drawing);
  return drawing;
}

function createDrawing(text: string, mood: BoardMood): Drawing {
  const [ground, writing] = paints[mood];
  const letters = 88;
  const width = Math.ceil(measureStencil(text, letters)) + 72;
  const height = 152;
  return {
    width,
    height,
    draw(context) {
      context.fillStyle = ground;
      context.fillRect(0, 0, width, height);
      context.strokeStyle = writing;
      writeStencil(context, text, { x: width / 2, y: 32, height: letters });
    },
  };
}

/**
 * A board with one word on it, in capital letters. For whatever somebody has to
 * know right there, without looking away. Its middle is the origin.
 * @param height Of the whole board, in meters.
 * @returns How wide it is.
 */
export function buildWordBoard(
  board: Thing,
  text: string,
  mood: BoardMood,
  height: number,
): number {
  const drawing = drawWord(text, mood);
  const width = (height * drawing.width) / drawing.height;
  const back = createBox(width + 0.07, height + 0.07, 0.05, 0.02);
  addPart(board, back, flat(palette.ink), [0, 0, -0.03]);
  const face = createPanel(width, height);
  addPart(board, face, flat("#ffffff", { drawing }), [0, 0, 0.005]);
  board.traverse((part) => {
    part.castShadow = false;
  });
  return width;
}
