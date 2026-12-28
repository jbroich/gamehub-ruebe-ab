import { writeStencil } from "../../scene/shapes/stencil.ts";

/** In pixels, from side to side. */
export const dialSize = 640;

/** A dial with 100 marks. At 0, the zero is at the top. */
export function drawDial(context: CanvasRenderingContext2D): void {
  const middle = dialSize / 2;
  const fillDisc = (radius: number, color: string) => {
    context.beginPath();
    context.arc(0, 0, radius, 0, 2 * Math.PI);
    context.fillStyle = color;
    context.fill();
  };
  context.save();
  context.clearRect(0, 0, dialSize, dialSize);
  context.translate(middle, middle);
  fillDisc(middle, "#120d18");
  fillDisc(middle - 14, "#efe4c8");
  fillDisc(middle - 176, "#120d18");
  fillDisc(middle - 188, "#5a6a70");
  context.strokeStyle = "#120d18";
  for (let mark = 0; mark < 100; mark++) {
    context.save();
    // Turning the dial to the right brings smaller numbers to the top.
    context.rotate((mark / 100) * 2 * Math.PI);
    const isLong = mark % 10 === 0;
    const isMiddle = mark % 5 === 0;
    context.lineWidth = isLong ? 11 : isMiddle ? 8 : 5;
    context.beginPath();
    context.moveTo(0, -middle + 20);
    context.lineTo(0, -middle + (isLong ? 74 : isMiddle ? 60 : 46));
    context.stroke();
    if (isLong) {
      const text = { x: 0, y: -middle + 88, height: 58, weight: 0.2 };
      writeStencil(context, String(mark), text);
    }
    context.restore();
  }
  context.restore();
}
