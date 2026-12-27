import { type Bone, Group, type Object3D } from "three";
import { createHazardStripes } from "../district/props.ts";
import { cel, flat } from "../ink/paint.ts";
import { palette } from "../ink/palette.ts";
import { addDecal, addPart, addThing, type Thing } from "../ink/parts.ts";
import type { Workshop } from "../minigame/minigame-scene.ts";
import type { Pieces } from "../minigame/pieces.ts";
import {
  createBall,
  createBox,
  createCylinder,
  createPanel,
  createSlab,
} from "../shapes/geometries.ts";
import { teethZ } from "./measures.ts";

const paintColor = "#c9402a";
const postWidth = 0.95;
const postHeight = 4.7;
const beamHeight = 1.05;
const frontZ = teethZ + 0.12;

const drumRadius = 0.68;
const toothLength = 0.8;
const drumZ = teethZ - drumRadius - toothLength - 0.02;
const drums = [
  // The lower one is half below the belt. Both pull towards their middle.
  { y: 0.18, direction: -1, shift: 0 },
  { y: 2.86, direction: 1, shift: 0.5 },
] as const;
const toothDistance = 0.72;
const teethPerColumn = 7;

/** Compared to the belt. Otherwise nobody would see the teeth anymore. */
const drumPace = 0.75;

export interface MachineScenery {
  readonly object: Object3D;
  /** @param distance How far the belt has moved, because one motor drives both. */
  turn(distance: number): void;
  /** How much the machine has to chew, from 0 to 1. `beat` counts evenly. */
  rattle(strength: number, beat: number): void;
}

export function buildMachine(
  { baker, materials }: Workshop,
  pieces: Pieces,
  halfWidth: number,
): MachineScenery {
  const joints = drums.map(({ y, shift }) => {
    const joint = pieces.add((drum) => buildDrum(drum, halfWidth, shift));
    joint.position.set(0, y, drumZ);
    return joint;
  });
  const lamps = [-1, 1].map((side) => {
    const lamp = pieces.add(buildLampLight);
    lamp.position.set(side * (halfWidth - 0.1), postHeight + 0.2, teethZ - 0.7);
    return lamp;
  });
  const plan = new Group();
  buildFrame(plan, halfWidth);
  const object = materials.createGroup(baker.bake(plan));
  return {
    object,
    turn(distance) {
      drums.forEach(({ direction }, index) => {
        const joint = joints[index];
        if (!joint) return;
        const angle = (distance * drumPace) / drumRadius;
        joint.rotation.x = direction * (angle % (2 * Math.PI));
      });
    },
    rattle(strength, beat) {
      const jump = strength * 0.035;
      object.position.set(
        jump * Math.sin(beat * 83),
        jump * Math.abs(Math.sin(beat * 61)),
        0,
      );
      for (const lamp of lamps) flash(lamp, strength, beat);
    },
  };
}

/** The lamps on top wake up as soon as something is between the teeth. */
function flash(lamp: Bone, strength: number, beat: number): void {
  const isBright = Math.sin(beat * 24) > 0;
  lamp.scale.setScalar(strength > 0 && isBright ? 1.35 : 1);
}

function buildLampLight(lamp: Thing): void {
  addPart(lamp, createBall(0.22, 16, 10), flat("#ff5a2a"));
}

function buildFrame(plan: Object3D, halfWidth: number): void {
  const beamWidth = 2 * halfWidth + 2 * postWidth + 0.35;
  const machine = addThing(plan);
  const bodyDepth = 1.2;
  const body = createBox(beamWidth - 0.4, postHeight - 0.1, bodyDepth, 0.05);
  addPart(machine, body, cel("#8c3a28"), [0, 2.05, drumZ - 1.9]);
  // Whatever gets this far only sees red.
  const throat = createPanel(2 * halfWidth + 0.2, 4.4);
  const throatZ = drumZ - 1.28;
  addDecal(machine, throat, flat("#3a0c10"), [0, 1.9, throatZ]);
  const glow = createPanel(2 * halfWidth - 0.6, 1.9);
  addDecal(machine, glow, flat("#8c1a12"), [0, 1.6, throatZ + 0.02]);

  const postDepth = 1.8;
  const postZ = frontZ - postDepth / 2;
  for (const side of [-1, 1]) {
    const x = side * (halfWidth + 0.06 + postWidth / 2);
    const post = createBox(postWidth, postHeight + 0.6, postDepth, 0.06);
    addPart(machine, post, cel(paintColor), [x, postHeight / 2 - 0.3, postZ]);
    for (let bolt = 0; bolt < 5; bolt++) {
      const head = createCylinder(0.085, 0.085, 0.1, 6);
      const y = 0.5 + bolt * 0.78;
      const part = addPart(machine, head, cel(palette.bone), [x, y, frontZ]);
      part.rotation.x = Math.PI / 2;
    }
  }
  const beamY = postHeight - beamHeight / 2 + 0.12;
  const beam = createBox(beamWidth, beamHeight, postDepth + 0.3, 0.06);
  addPart(machine, beam, cel(paintColor), [0, beamY, postZ]);
  const [stripesWidth, stripesHeight] = [beamWidth - 0.35, beamHeight * 0.62];
  const stripes = createHazardStripes(
    stripesWidth,
    stripesHeight,
    Math.round(stripesWidth / 0.57),
  );
  const sign = createPanel(stripesWidth, stripesHeight);
  addDecal(machine, sign, cel("#ffffff", { drawing: stripes }), [
    0,
    beamY,
    frontZ + 0.17,
  ]);
  for (const side of [-1, 1]) {
    const socket = createCylinder(0.25, 0.28, 0.14, 20);
    addPart(machine, socket, cel(palette.rubber), [
      side * (halfWidth - 0.1),
      postHeight + 0.19,
      teethZ - 0.7,
    ]);
  }
}

/** Seen from the side, a tooth bends to where it bites. */
const tooth = [
  [-0.32, 0],
  [0.32, 0],
  [0.42, 0.3],
  [-0.02, toothLength],
] as const;

function buildDrum(drum: Thing, halfWidth: number, shift: number): void {
  const length = 2 * halfWidth + 0.1;
  const barrel = createCylinder(drumRadius, drumRadius, length, 26);
  addPart(drum, barrel, cel(palette.slate)).rotation.z = Math.PI / 2;
  const columnCount = Math.round((length - 0.5) / toothDistance);
  const distance = (length - 0.5) / columnCount;
  const thickness = 0.18;
  const steel = createSlab(tooth, thickness);
  // Lies in the plane in which the drum turns.
  steel.translate(0, drumRadius * 0.94, -thickness / 2);
  steel.rotateY(Math.PI / 2);
  for (let column = 0; column < columnCount; column++) {
    const x = (column - (columnCount - 1) / 2 + shift / 2) * distance;
    for (let index = 0; index < teethPerColumn; index++) {
      const color = index % 2 ? "#e6ecea" : "#c3cfce";
      const part = addPart(drum, steel, cel(color), [x, 0, 0]);
      part.rotation.x = (index / teethPerColumn) * 2 * Math.PI + column * 0.42;
    }
  }
}
