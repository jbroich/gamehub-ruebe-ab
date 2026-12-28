/**
 * The picture that advertises the game in the catalog of the hub: the whole gang
 * showing off. `render-cover.ts` takes it from here.
 */
import { Group, PerspectiveCamera, Vector3 } from "three";
import "@fontsource/londrina-solid/latin-900.css";
import type { Action } from "../../src/client/scene/figures/animation.ts";
import {
  createFigure,
  figureDesigns,
  type FigureName,
  figureNames,
} from "../../src/client/scene/figures/cast.ts";
import { addCrate } from "../../src/client/scene/district/props.ts";
import { Baker } from "../../src/client/scene/ink/baker.ts";
import { InkMaterials } from "../../src/client/scene/ink/ink-materials.ts";
import { InkRenderer } from "../../src/client/scene/ink/ink-renderer.ts";
import { cel, type Drawing, flat } from "../../src/client/scene/ink/paint.ts";
import { palette } from "../../src/client/scene/ink/palette.ts";
import { addDecal, addPart } from "../../src/client/scene/ink/parts.ts";
import {
  createBox,
  createPanel,
} from "../../src/client/scene/shapes/geometries.ts";

declare global {
  interface Window {
    drawCover: () => Promise<string>;
  }
}

const width = 1920;
const height = 1080;
/** The ink has no smoothing of its own, so the picture is drawn larger first. */
const oversize = 2;

interface Performance {
  readonly action: Action;
  /** As a share of the loop if the action has one, otherwise in seconds. */
  readonly moment: number;
  readonly at: readonly [x: number, y: number, z: number];
  readonly heading: number;
  readonly scale: number;
}

const gang: Record<FigureName, Performance> = {
  SPLITTER: {
    action: "CHEER",
    moment: 0.28,
    at: [-5.35, 1.9, -2],
    heading: 0.12,
    scale: 1.22,
  },
  ZUNDER: {
    action: "CHEER",
    moment: 0.78,
    at: [-0.75, 1.75, -2.2],
    heading: -0.2,
    scale: 1.25,
  },
  BARON: {
    action: "CHEER",
    moment: 0.02,
    at: [2.35, 2.1, -2.4],
    heading: -0.35,
    scale: 1.2,
  },
  KNARZ: {
    action: "CHEER",
    moment: 0.8,
    at: [-2.75, 0, 0.7],
    heading: 0.1,
    scale: 1.2,
  },
  LOCKE: {
    action: "CHEER",
    moment: 0.27,
    at: [0.75, 0, 1.5],
    heading: -0.45,
    scale: 1.12,
  },
  KOLBEN: {
    action: "CHEER",
    moment: 0.4,
    at: [4.05, 0, 0.7],
    heading: -0.35,
    scale: 1.22,
  },
};

/** Rays behind the gang, in the colors of the sunset over the market. */
const sunburst: Drawing = {
  width: 2048,
  height: 1152,
  draw(context) {
    const [middle, horizon] = [1024, 640];
    context.fillStyle = "#96301f";
    context.fillRect(0, 0, 2048, 1152);
    const rays = 26;
    for (let ray = 0; ray < rays; ray++) {
      const [from, to] = [ray, ray + 0.5].map(
        (part) => (part / rays) * Math.PI * 2 + 0.06,
      ) as [number, number];
      context.fillStyle = ray % 2 ? "#ef8a24" : "#d1531f";
      context.beginPath();
      context.moveTo(middle, horizon);
      context.lineTo(
        middle + Math.cos(from) * 2400,
        horizon + Math.sin(from) * 2400,
      );
      context.lineTo(
        middle + Math.cos(to) * 2400,
        horizon + Math.sin(to) * 2400,
      );
      context.fill();
    }
    context.fillStyle = "#f7d24a";
    context.beginPath();
    context.arc(middle, horizon, 345, 0, 7);
    context.fill();
    // The market stands black in front of it.
    context.fillStyle = "#2a1622";
    for (const [left, top, size] of [
      [150, 330, 46],
      [235, 400, 36],
      [1540, 380, 40],
    ] as const) {
      context.fillRect(left, top, size, 700);
    }
    for (const [from, to] of [
      [-40, 520],
      [1500, 2060],
    ] as const) {
      const tooth = (to - from) / 4;
      context.beginPath();
      context.moveTo(from, 1152);
      for (let left = from; left < to; left += tooth) {
        context.lineTo(left, 690);
        context.lineTo(left + tooth * 0.72, 590);
        context.lineTo(left + tooth, 690);
      }
      context.lineTo(to, 1152);
      context.fill();
    }
    context.fillRect(0, 760, 2048, 400);
    // The crane of the port
    context.strokeStyle = context.fillStyle;
    const beams = [
      [16, 1812, 780, 1812, 190],
      [12, 1560, 262, 2030, 262],
      [6, 1812, 190, 1575, 262],
      [6, 1812, 190, 2020, 262],
      [4, 1600, 262, 1600, 372],
    ] as const;
    for (const [thickness, fromX, fromY, toX, toY] of beams) {
      context.lineWidth = thickness;
      context.beginPath();
      context.moveTo(fromX, fromY);
      context.lineTo(toX, toY);
      context.stroke();
    }
    context.fillRect(1574, 372, 52, 34);
  },
};

const canvas = document.createElement("canvas");
const context = canvas.getContext("webgl2", { depth: false });
if (!context) throw new Error("WebGL 2 is missing");
const renderer = new InkRenderer(canvas, context);
const materials = new InkMaterials();
const baker = new Baker();
const camera = new PerspectiveCamera(30, width / height, 0.5, 200);

const stage = new Group();
addPart(stage, createBox(60, 0.4, 24, 0.01), cel("#3d6462"), [0, -0.2, 0]);
addDecal(
  stage,
  createPanel(28, 15.75),
  flat("#ffffff", { drawing: sunburst }),
  [0, 3.6, -11],
);
for (const [x, y, z, size, turn] of [
  [-5.35, 0, -2, 1.9, 0.14],
  [-7.4, 0, -2.6, 1.7, -0.2],
  [-3.4, 0, -3, 1.5, -0.1],
  [-0.75, 0, -2.2, 1.75, 0.06],
  [2.35, 0, -2.4, 2.1, -0.08],
  [4.6, 0, -2.7, 1.6, 0.1],
  [6.4, 0, -2.3, 1.6, -0.16],
  [6.2, 1.6, -2.4, 1.2, 0.3],
] as const) {
  addCrate(stage, [x, y, z], size, turn);
}
renderer.add(materials.createGroup(baker.bake(stage)));

for (const name of figureNames) {
  const { action, moment, at, heading, scale } = gang[name];
  const figure = createFigure(name, baker, materials, scale);
  const { cheer } = figureDesigns[name].temperament;
  figure.place(new Vector3(...at), heading);
  figure.perform(action, 0);
  figure.advance(
    action === "CHEER" ? 0.25 + moment * (cheer.loopSeconds ?? 1) : moment,
    false,
  );
  renderer.add(figure.object);
}

/** The title, on a sheet of cardboard like everything the game says. */
function drawTitle(picture: CanvasRenderingContext2D): void {
  picture.save();
  picture.translate(width / 2, height - 122);
  picture.rotate(-0.025);
  picture.font = '900 176px "Londrina Solid"';
  picture.textAlign = "center";
  picture.textBaseline = "middle";
  const title = "Auf die Kresse!";
  const half = picture.measureText(title).width / 2 + 56;
  picture.fillStyle = palette.ink;
  picture.beginPath();
  for (const [x, y] of [
    [-half, -88],
    [half - 14, -102],
    [half, 86],
    [-half + 18, 100],
  ] as const) {
    picture.lineTo(x, y);
  }
  picture.fill();
  picture.fillStyle = palette.acid;
  picture.fillText(title, 0, 4);
  picture.restore();
}

window.drawCover = async () => {
  await document.fonts.load('900 176px "Londrina Solid"');
  renderer.resize(width * oversize, height * oversize, height * oversize);
  const target = new Vector3(0.05, 2.2, 0);
  // From below, everybody looks larger, and nothing is quite level.
  camera.position.set(-0.5, 0.95, 12.9);
  camera.lookAt(target);
  camera.rotateZ(-0.035);
  camera.updateMatrixWorld();
  renderer.frame({ center: target, extent: 9, lineScale: 1 });
  renderer.render(camera);
  const cover = document.createElement("canvas");
  cover.width = width;
  cover.height = height;
  const picture = cover.getContext("2d");
  if (!picture) throw new Error("The browser cannot draw on a canvas");
  picture.imageSmoothingQuality = "high";
  picture.drawImage(canvas, 0, 0, width, height);
  drawTitle(picture);
  return cover.toDataURL("image/png");
};
