export interface Difference {
  /** How much of the picture looks different, from 0 to 1. */
  readonly share: number;
  /** The same for the tile with the largest share. */
  readonly worstTileShare: number;
  /** Average over all pixels, in the 256 steps of a color. */
  readonly average: number;
}

/** From this difference on, a pixel looks different, in steps of a color. */
const noticeableSteps = 32;
const tileSize = 24;

function readPixels(
  image: CanvasImageSource,
  width: number,
  height: number,
): Uint8ClampedArray {
  const canvas = new OffscreenCanvas(width, height);
  const context = canvas.getContext("2d");
  if (!context) throw new Error("The browser cannot draw on a canvas");
  context.drawImage(image, 0, 0);
  return context.getImageData(0, 0, width, height).data;
}

/** Compares two pictures of the same size pixel by pixel. */
export function compareImages(
  picture: HTMLCanvasElement,
  reference: HTMLImageElement,
): Difference {
  const { width, height } = reference;
  const first = readPixels(picture, width, height);
  const second = readPixels(reference, width, height);
  const columns = Math.ceil(width / tileSize);
  const tiles = new Uint32Array(columns * Math.ceil(height / tileSize));
  let noticeable = 0;
  let sum = 0;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      let largest = 0;
      for (let channel = 0; channel < 3; channel++) {
        const place = (y * width + x) * 4 + channel;
        const steps = Math.abs((first[place] ?? 0) - (second[place] ?? 0));
        largest = Math.max(largest, steps);
      }
      sum += largest;
      if (largest < noticeableSteps) continue;
      noticeable++;
      const tile =
        Math.floor(y / tileSize) * columns + Math.floor(x / tileSize);
      tiles[tile] = (tiles[tile] ?? 0) + 1;
    }
  }
  const pixels = width * height;
  return {
    share: noticeable / pixels,
    worstTileShare: Math.max(...tiles) / tileSize ** 2,
    average: sum / pixels,
  };
}
