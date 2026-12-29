import { Group, type Object3D } from "three";
import { potatoCannon as rules } from "../../../shared/minigames/potato-cannon.ts";
import { buildHall, buildTruck, containerColors } from "../district/market.ts";
import { addContainer, addCrate, addLamp } from "../district/props.ts";
import { cel, flat } from "../ink/paint.ts";
import { palette } from "../ink/palette.ts";
import {
  addDecal,
  addGroup,
  addPart,
  addThing,
  layDown,
  type Position,
} from "../ink/parts.ts";
import {
  createBall,
  createBox,
  createCutout,
  createCylinder,
  createPanel,
  type FlatPoint,
} from "../shapes/geometries.ts";
import { createTone, giveTone } from "../minigame/emphasis.ts";
import { addStreet, addSunset } from "../minigame/yard-props.ts";
import { createRandom } from "../shapes/random.ts";
import { hallZ, wall } from "./measures.ts";

const yardTone = createTone("surroundings", "#5f4a55");
const streetTone = createTone("ground", "#8ba3a2");

/** The yard behind the market. Nothing in here moves. */
export function buildPotatoYard(place: Object3D): void {
  const street = giveTone(addGroup(place), streetTone);
  addStreet(street, {
    colors: ["#93aba8", "#6f8a8a"],
    seed: 40,
    left: -8,
    right: wall.left - 0.1,
    back: -3.4,
    front: 5.6,
  });
  addLines(place);
  addMud(place);
  const yard = giveTone(addGroup(place), yardTone);
  // The explanation looks along the yard, so there has to be a sky as well.
  addSunset(yard, { leftX: -30 });
  const hall = new Group();
  // The hall was built for its own place, this moves its front to here.
  hall.position.set(-0.6, 0, hallZ + 5.3);
  yard.add(hall);
  buildHall(hall);
  const truck = new Group();
  truck.position.set(-15.3, 0, -4.5);
  yard.add(truck);
  buildTruck(truck);
  addSideStreet(yard);
  addLamp(yard, -9.6, -3.7);
  addLamp(yard, 10.6, -3.4);
  addStores(yard);
  for (const x of [-6, -2.2, 1.6, 4.9]) addCone(yard, [x, 0, 4.1]);
}

/** What stands at the far end, where only the explanation looks. */
function addSideStreet(yard: Object3D): void {
  for (const [z, height, colors] of [
    [-3.6, 0, containerColors.teal],
    [0.2, 0, containerColors.red],
    [4, 0, containerColors.blue],
    [-1.8, 1.5, containerColors.orange],
    [2.2, 1.5, containerColors.purple],
    [0.4, 3, containerColors.teal],
  ] as const) {
    addContainer(yard, [-16, height, z], 3.6, colors).rotation.y = Math.PI / 2;
  }
}

function addLines(yard: Object3D): void {
  const length = 2 * rules.halfDepth;
  // Where everybody begins, and where it hurts to end up again.
  for (let stripe = 0; stripe < 14; stripe++) {
    const z = ((stripe + 0.5) / 14 - 0.5) * length;
    const color = flat(stripe % 2 ? palette.ink : palette.acid);
    const shape = createPanel(0.24, length / 14);
    layDown(addDecal(yard, shape, color, [rules.startX + 0.75, 0.008, z]));
  }
}

/** What is left of the potatoes from last night. */
function addMud(yard: Object3D): void {
  const { between } = createRandom(12);
  for (const [x, z, size, color] of [
    [-3, 1.4, 0.8, "#86a0a2"],
    [1.6, -2.1, 1, "#86a0a2"],
    [4.4, 1.8, 0.7, "#86a0a2"],
    [-5.9, -2.3, 0.6, "#86a0a2"],
    [-1.1, 5.4, 1.4, "#86a0a2"],
    [6.2, 6, 1.2, "#86a0a2"],
    [2.4, 2.9, 0.42, "#d9cb98"],
    [-0.6, -1.2, 0.3, "#d9cb98"],
  ] as const) {
    const corners = Array.from({ length: 12 }, (_, corner): FlatPoint => {
      const angle = (corner / 12) * 2 * Math.PI;
      const radius = size * between(0.6, 1.15);
      return [Math.cos(angle) * radius, Math.sin(angle) * radius * 0.65];
    });
    const place: Position = [x, 0.005, z];
    layDown(addDecal(yard, createCutout(corners), flat(color), place));
  }
}

/** No crates behind the field, or somebody would look for cover there. */
function addStores(yard: Object3D): void {
  addCrate(yard, [-8.6, 0, -4.1], 1.05, 0.2);
  addCrate(yard, [-7.4, 0, -4.4], 1, -0.12);
  addCrate(yard, [-8, 1.05, -4.25], 0.85, 0.4, palette.palePlank);
  for (const [x, z] of [
    [4.7, -4.4],
    [1.2, -4.6],
    [0.6, -4.5],
  ] as const) {
    addSack(yard, [x, 0, z]);
  }
}

/** Potatoes, as the market sells them. */
export function addSack(parent: Object3D, place: Position): void {
  const sack = addThing(parent, place);
  const cloth = cel("#c9a86a");
  addPart(sack, createCylinder(0.3, 0.4, 0.62, 14), cloth, [0, 0.31, 0]);
  const collar = createCylinder(0.4, 0.3, 0.14, 14);
  addPart(sack, collar, cel("#a98848"), [0, 0.68, 0]);
  for (const [x, y, z] of [
    [0, 0.74, 0],
    [0.16, 0.7, 0.12],
    [-0.17, 0.71, 0.08],
    [0.02, 0.7, -0.17],
  ] as const) {
    addPart(sack, createBall(0.15, 10, 8), cel("#b9823f"), [x, y, z]);
  }
}

function addCone(yard: Object3D, place: Position): void {
  const cone = addThing(yard, place);
  const orange = cel("#ef5a1a");
  addPart(cone, createBox(0.5, 0.05, 0.5, 0.02), orange, [0, 0.03, 0]);
  addPart(cone, createCylinder(0.05, 0.19, 0.6, 24), orange, [0, 0.34, 0]);
  const stripe = createCylinder(0.105, 0.14, 0.15, 24);
  addPart(cone, stripe, cel(palette.bone), [0, 0.36, 0]);
}
