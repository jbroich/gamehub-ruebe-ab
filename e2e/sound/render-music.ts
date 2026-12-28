import { Library } from "../../src/client/sound/library.ts";
import { Band, type MusicRequest } from "../../src/client/sound/music/band.ts";
import type { Piece } from "../../src/client/sound/music/piece.ts";

/** As often as the page does it, see `Mixer`. */
const intervalSeconds = 0.2;
/** Browsers only stop at the borders of their blocks. */
const blockSize = 128;

/** Lets the band of the game play, only faster than anybody could listen. */
export async function renderPiece(
  piece: Piece,
  {
    seconds,
    sampleRate,
    ...request
  }: Omit<MusicRequest, "piece" | "seconds"> & {
    readonly seconds: number;
    readonly sampleRate: number;
    /** After so many seconds, the game would be over. */
    readonly endsAfter?: number;
    /** Where to find recorded music, by the names of the pieces. */
    readonly files?: ReadonlyMap<string, string>;
  },
): Promise<AudioBuffer> {
  const length = Math.ceil(seconds * sampleRate);
  const context = new OfflineAudioContext(2, length, sampleRate);
  const library = new Library(context);
  const { endsAfter, files = new Map(), ...others } = request;
  const band = new Band(context, library, context.destination, { files });
  await band.play({
    ...others,
    piece,
    ...(endsAfter !== undefined && { seconds: endsAfter }),
  });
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
