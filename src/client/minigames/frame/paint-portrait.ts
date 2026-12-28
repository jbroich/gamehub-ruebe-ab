import { figureDesigns, type FigureName } from "../../scene/figures/cast.ts";
import { portraitLooks } from "../looks.ts";

/** Paints a close view of a face, for whatever shows a player in HTML. */
export function paintPortrait(
  paper: CanvasRenderingContext2D,
  name: FigureName,
  size: number,
  /** Instead of the usual one */
  background = portraitLooks[name].background,
): void {
  const { skin, trunkWidth, curls } = portraitLooks[name];
  paper.reset();
  paper.fillStyle = background;
  paper.fillRect(0, 0, size, size);

  const width = trunkWidth * size;
  const left = (size - width) / 2;
  paper.beginPath();
  paper.roundRect(left, -0.3 * size, width, 1.7 * size, 0.2 * size);
  paper.fillStyle = skin;
  paper.fill();
  // The light comes from the left, as everywhere in the game.
  paper.save();
  paper.clip();
  paper.fillStyle = "#120d1833";
  paper.fillRect(left + width * 0.72, 0, width, size);
  paper.restore();
  paper.lineWidth = 0.035 * size;
  paper.strokeStyle = "#120d18";
  paper.stroke();

  const face = figureDesigns[name].face.paint("CALM");
  paper.save();
  paper.scale(size / face.width, size / face.height);
  face.draw(paper);
  paper.restore();
  if (curls) paintCurls(paper, curls, size);
}

/** Two rows of florets, from one side of the picture to the other. */
function paintCurls(
  paper: CanvasRenderingContext2D,
  color: string,
  size: number,
): void {
  paper.lineWidth = 0.025 * size;
  for (const { count, y, radius } of [
    { count: 5, y: 0.02, radius: 0.15 },
    { count: 4, y: 0.17, radius: 0.13 },
  ]) {
    for (let curl = 0; curl < count; curl++) {
      const x = (curl + 0.5) / count;
      paper.beginPath();
      paper.arc(x * size, y * size, radius * size, 0, 2 * Math.PI);
      paper.fillStyle = color;
      paper.fill();
      paper.stroke();
    }
  }
}
