import { DistrictScene } from "../../src/client/scene/district-scene.ts";
import { compareImages, type Difference } from "./compare-images.ts";

/** The two views the owner approved, see `render-district.ts`. */
export type LookName = "market" | "overview";

declare global {
  interface Window {
    /** Renders the same frame every time and compares it with an image. */
    checkLook: (
      name: LookName,
      reference: string,
    ) => Promise<{ difference: Difference; picture: string }>;
  }
}

const canvas = document.createElement("canvas");
const context = canvas.getContext("webgl2", { depth: false });
if (!context) throw new Error("WebGL 2 is missing");
const scene = new DistrictScene(canvas, context);

window.checkLook = async (name, reference) => {
  const image = new Image();
  image.src = reference;
  await image.decode();
  scene.resize(image.width, image.height);
  if (name === "market") {
    scene.view.focusOn(scene.figures.ZUNDER.position);
  } else scene.view.showOverview();
  // The camera is at its goal immediately, and no time ever passes.
  scene.view.advance();
  scene.advance(0);
  scene.render();
  // Has to happen in the same task, afterwards the browser clears the canvas.
  const picture = canvas.toDataURL();
  return { difference: compareImages(canvas, image), picture };
};
