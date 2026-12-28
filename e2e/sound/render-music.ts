import { Library } from "../../src/client/sound/library.ts";
import { Band } from "../../src/client/sound/music/band.ts";
import type { Piece } from "../../src/client/sound/music/piece.ts";

/** As often as the page does it, see `Mixer`. */
const intervalSeconds = 0.2;
/** Browsers only stop at the borders of their blocks. */
const blockSize = 128;

/** Lets the band of the game play, only faster than anybody could listen. */
export async function renderPiece(
  piece: Piece,
  {
    fromBar,
    seconds,
    sampleRate,
  }: { fromBar: number; seconds: number; sampleRate: number },
): Promise<AudioBuffer> {
  const length = Math.ceil(seconds * sampleRate);
  const context = new OfflineAudioContext(2, length, sampleRate);
  const library = new Library(context);
  const band = new Band(context, library, context.destination);
  await band.play({ piece, fromBar });
  const step =
    Math.round((intervalSeconds * sampleRate) / blockSize) * blockSize;
  for (let sample = step; sample < length; sample += step) {
    void context.suspend(sample / sampleRate).then(() => {
      band.advance();
      return context.resume();
    });
  }
  return context.startRendering();
}
