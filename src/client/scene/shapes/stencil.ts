/** Lines from corner to corner, in a box that is 4 wide and 6 high. */
type Glyph = readonly (readonly (readonly [x: number, y: number])[])[];

const glyphHeight = 6;
const glyphWidth = 4;
/** Narrow letters take less room. */
const narrowWidths: Readonly<Record<string, number>> = {
  I: 1,
  "1": 1.6,
  ".": 0.6,
  "!": 0.6,
  " ": 2,
  "+": 3.4,
  "-": 3,
};
const gap = 1.7;

/**
 * Letters of our own, cut out with a knife. The scene cannot use the font of the
 * page: nobody knows whether it is there by the time a texture is painted.
 */
const glyphs: Readonly<Record<string, Glyph>> = {
  A: [
    [
      [0, 6],
      [0, 1.4],
      [1.4, 0],
      [2.6, 0],
      [4, 1.4],
      [4, 6],
    ],
    [
      [0, 3.7],
      [4, 3.7],
    ],
  ],
  B: [
    [
      [0, 0],
      [3, 0],
      [4, 1],
      [4, 2],
      [3, 3],
      [4, 4],
      [4, 5],
      [3, 6],
      [0, 6],
      [0, 0],
    ],
    [
      [0, 3],
      [3, 3],
    ],
  ],
  C: [
    [
      [4, 1.4],
      [2.8, 0],
      [1.2, 0],
      [0, 1.4],
      [0, 4.6],
      [1.2, 6],
      [2.8, 6],
      [4, 4.6],
    ],
  ],
  D: [
    [
      [0, 0],
      [2.4, 0],
      [4, 1.6],
      [4, 4.4],
      [2.4, 6],
      [0, 6],
      [0, 0],
    ],
  ],
  E: [
    [
      [4, 0],
      [0, 0],
      [0, 6],
      [4, 6],
    ],
    [
      [0, 3],
      [3.2, 3],
    ],
  ],
  F: [
    [
      [4, 0],
      [0, 0],
      [0, 6],
    ],
    [
      [0, 3],
      [3.2, 3],
    ],
  ],
  G: [
    [
      [4, 1.4],
      [2.8, 0],
      [1.2, 0],
      [0, 1.4],
      [0, 4.6],
      [1.2, 6],
      [4, 6],
      [4, 3.4],
      [2.2, 3.4],
    ],
  ],
  H: [
    [
      [0, 0],
      [0, 6],
    ],
    [
      [4, 0],
      [4, 6],
    ],
    [
      [0, 3],
      [4, 3],
    ],
  ],
  I: [
    [
      [0.5, 0],
      [0.5, 6],
    ],
  ],
  K: [
    [
      [0, 0],
      [0, 6],
    ],
    [
      [4, 0],
      [0.6, 3],
      [4, 6],
    ],
  ],
  L: [
    [
      [0, 0],
      [0, 6],
      [3.8, 6],
    ],
  ],
  M: [
    [
      [0, 6],
      [0, 0],
      [2, 2.8],
      [4, 0],
      [4, 6],
    ],
  ],
  N: [
    [
      [0, 6],
      [0, 0],
      [4, 6],
      [4, 0],
    ],
  ],
  O: [
    [
      [1.2, 0],
      [2.8, 0],
      [4, 1.4],
      [4, 4.6],
      [2.8, 6],
      [1.2, 6],
      [0, 4.6],
      [0, 1.4],
      [1.2, 0],
      [2.8, 0],
    ],
  ],
  P: [
    [
      [0, 6],
      [0, 0],
      [3, 0],
      [4, 1],
      [4, 2.6],
      [3, 3.6],
      [0, 3.6],
    ],
  ],
  R: [
    [
      [0, 6],
      [0, 0],
      [3, 0],
      [4, 1],
      [4, 2.2],
      [3, 3.2],
      [0, 3.2],
    ],
    [
      [2, 3.2],
      [4, 6],
    ],
  ],
  S: [
    [
      [4, 1],
      [3, 0],
      [1, 0],
      [0, 1],
      [0, 2.2],
      [4, 3.8],
      [4, 5],
      [3, 6],
      [1, 6],
      [0, 5],
    ],
  ],
  T: [
    [
      [0, 0],
      [4, 0],
    ],
    [
      [2, 0],
      [2, 6],
    ],
  ],
  U: [
    [
      [0, 0],
      [0, 4.6],
      [1.2, 6],
      [2.8, 6],
      [4, 4.6],
      [4, 0],
    ],
  ],
  V: [
    [
      [0, 0],
      [2, 6],
      [4, 0],
    ],
  ],
  W: [
    [
      [0, 0],
      [0.9, 6],
      [2, 2.6],
      [3.1, 6],
      [4, 0],
    ],
  ],
  Z: [
    [
      [0, 0],
      [4, 0],
      [0, 6],
      [4, 6],
    ],
  ],
  "0": [
    [
      [1.2, 0],
      [2.8, 0],
      [4, 1.4],
      [4, 4.6],
      [2.8, 6],
      [1.2, 6],
      [0, 4.6],
      [0, 1.4],
      [1.2, 0],
      [2.8, 0],
    ],
  ],
  "1": [
    [
      [0, 1.3],
      [1.3, 0],
      [1.3, 6],
    ],
  ],
  "2": [
    [
      [0, 1.4],
      [1.2, 0],
      [2.8, 0],
      [4, 1.3],
      [4, 2.4],
      [0, 6],
      [4, 6],
    ],
  ],
  "3": [
    [
      [0, 0],
      [4, 0],
      [2, 2.4],
      [3, 2.6],
      [4, 3.6],
      [4, 4.8],
      [2.8, 6],
      [1.2, 6],
      [0, 4.9],
    ],
  ],
  "4": [
    [
      [3, 6],
      [3, 0],
      [0, 4.2],
      [4.2, 4.2],
    ],
  ],
  "5": [
    [
      [4, 0],
      [0.4, 0],
      [0.2, 2.6],
      [2.8, 2.4],
      [4, 3.6],
      [4, 4.8],
      [2.8, 6],
      [1.2, 6],
      [0, 5],
    ],
  ],
  "6": [
    [
      [3.4, 0],
      [0, 3],
      [0, 4.8],
      [1.2, 6],
      [2.8, 6],
      [4, 4.9],
      [4, 3.8],
      [2.8, 2.8],
      [0.2, 3],
    ],
  ],
  "7": [
    [
      [0, 0],
      [4, 0],
      [1.4, 6],
    ],
  ],
  "8": [
    [
      [1.2, 2.8],
      [0.3, 1.9],
      [0.3, 0.9],
      [1.2, 0],
      [2.8, 0],
      [3.7, 0.9],
      [3.7, 1.9],
      [2.8, 2.8],
      [1.2, 2.8],
      [0, 3.9],
      [0, 4.9],
      [1.2, 6],
      [2.8, 6],
      [4, 4.9],
      [4, 3.9],
      [2.8, 2.8],
    ],
  ],
  "9": [
    [
      [0.6, 6],
      [4, 3],
      [4, 1.2],
      [2.8, 0],
      [1.2, 0],
      [0, 1.1],
      [0, 2.2],
      [1.2, 3.2],
      [3.8, 3],
    ],
  ],
  "+": [
    [
      [0, 3],
      [3.4, 3],
    ],
    [
      [1.7, 1.3],
      [1.7, 4.7],
    ],
  ],
  "-": [
    [
      [0, 3],
      [3, 3],
    ],
  ],
  "!": [
    [
      [0.3, 0],
      [0.3, 3.9],
    ],
    [
      [0.3, 5],
      [0.3, 6],
    ],
  ],
  ".": [
    [
      [0.3, 5.1],
      [0.3, 6],
    ],
  ],
  " ": [],
};

const widthOf = (letter: string) => narrowWidths[letter] ?? glyphWidth;

/** How wide a text gets that is `height` high. */
export function measureStencil(text: string, height: number): number {
  const letters = [...text];
  const units = letters.reduce((sum, letter) => sum + widthOf(letter) + gap, 0);
  return ((units - gap) * height) / glyphHeight;
}

/**
 * Writes capital letters, digits and a few signs in the current stroke style.
 * @param x The middle of the text.
 * @param y Its upper edge.
 * @param weight How thick the lines are, compared to the height.
 */
export function writeStencil(
  context: CanvasRenderingContext2D,
  text: string,
  {
    x,
    y,
    height,
    weight = 0.17,
  }: {
    x: number;
    y: number;
    height: number;
    weight?: number;
  },
): void {
  const scale = height / glyphHeight;
  context.save();
  context.translate(x - measureStencil(text, height) / 2, y);
  context.scale(scale, scale);
  context.lineWidth = weight * glyphHeight;
  context.lineJoin = "miter";
  context.lineCap = "butt";
  for (const letter of text) {
    const glyph = glyphs[letter];
    if (!glyph) throw new Error(`Nobody has cut a "${letter}" yet`);
    for (const line of glyph) {
      context.beginPath();
      for (const [across, down] of line) context.lineTo(across, down);
      context.stroke();
    }
    context.translate(widthOf(letter) + gap, 0);
  }
  context.restore();
}
