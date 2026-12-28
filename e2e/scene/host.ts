/** Shows Kresse without the district. `render-host.ts` takes its pictures here. */
import { PerspectiveCamera, Vector3 } from "three";
import {
  Host,
  type HostPose,
  hostPoses,
} from "../../src/client/scene/host/host.ts";
import { Baker } from "../../src/client/scene/ink/baker.ts";
import { InkMaterials } from "../../src/client/scene/ink/ink-materials.ts";
import { InkRenderer } from "../../src/client/scene/ink/ink-renderer.ts";
import { cel } from "../../src/client/scene/ink/paint.ts";
import { addPart, addThing } from "../../src/client/scene/ink/parts.ts";
import { createBox } from "../../src/client/scene/shapes/geometries.ts";

declare global {
  interface Window {
    host: {
      /** Three views next to each other. */
      drawViews: () => string;
      drawCloseUp: () => string;
      /** Everything she can do. */
      drawPoses: () => string;
    };
  }
}

const canvas = document.createElement("canvas");
document.body.append(canvas);
const context = canvas.getContext("webgl2", { depth: false });
if (!context) throw new Error("WebGL 2 is missing");
const renderer = new InkRenderer(canvas, context);
const materials = new InkMaterials();
const baker = new Baker();
const camera = new PerspectiveCamera(22, 1, 0.5, 200);

// The wall and the floor of the approved pictures of the gang.
const room = addThing(new PerspectiveCamera());
addPart(room, createBox(80, 0.2, 40, 0.01), cel("#3d6462"), [0, -0.1, 0]);
for (let row = 0; row < 12; row++) {
  const plank = createBox(80, 0.98, 0.2, 0.01);
  addPart(room, plank, cel("#d9cb94"), [0, 0.5 + row, -4]);
}
renderer.add(materials.createGroup(baker.bake(room)));
const host = new Host(baker, materials);
renderer.add(host.object);

function show(pose: HostPose, turn: number): void {
  host.object.rotation.y = turn;
  host.perform(pose, true);
  host.advance(1, true);
}

function draw(
  [width, height]: readonly [number, number],
  target: readonly [number, number, number],
  distance: number,
): void {
  if (canvas.width !== width || canvas.height !== height) {
    renderer.resize(width, height, height * 1.5);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
  }
  const center = new Vector3(...target);
  camera.position.set(center.x, center.y + distance * 0.06, distance);
  camera.lookAt(center);
  camera.updateMatrixWorld();
  renderer.frame({ center, extent: 6, lineScale: 1 });
  renderer.render(camera);
}

/** Many pictures end up on one large canvas. */
function lineUp(
  size: readonly [number, number],
  draws: readonly (() => void)[],
): string {
  const sheet = document.createElement("canvas");
  sheet.width = size[0] * draws.length;
  sheet.height = size[1];
  const picture = sheet.getContext("2d");
  if (!picture) throw new Error("The browser cannot draw on a canvas");
  draws.forEach((drawOne, column) => {
    drawOne();
    picture.drawImage(canvas, column * size[0], 0);
  });
  return sheet.toDataURL();
}

const middle = [0, 1.45, 0] as const;

window.host = {
  drawViews: () =>
    lineUp(
      [760, 860],
      [-0.12, 0.7, 2.5].map((turn) => () => {
        show("TALK", turn);
        draw([760, 860], middle, 9.6);
      }),
    ),
  drawCloseUp() {
    show("TALK", -0.12);
    draw([1280, 900], [0, 1.85, 0], 5);
    return canvas.toDataURL();
  },
  drawPoses: () =>
    lineUp(
      [600, 700],
      hostPoses.map((pose) => () => {
        show(pose, -0.15);
        draw([600, 700], middle, 10.4);
      }),
    ),
};
