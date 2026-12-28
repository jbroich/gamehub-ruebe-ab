import type { Bone, Object3D } from "three";
import { worthPerLamp } from "../../minigames/peeler/lamps.ts";
import { createHazardStripes } from "../district/props.ts";
import { cel, flat } from "../ink/paint.ts";
import { palette } from "../ink/palette.ts";
import {
  addDecal,
  addPart,
  addThing,
  layDown,
  type Thing,
} from "../ink/parts.ts";
import { hidePiece, type Pieces } from "../minigame/pieces.ts";
import {
  createBall,
  createBox,
  createCutout,
  createCylinder,
  createPanel,
  createSlab,
} from "../shapes/geometries.ts";
import {
  findHalfWidth,
  handX,
  handZ,
  rollerLift,
  rollerRadius,
  rollerY,
  tableBackZ,
  tableFrontZ,
  tableY,
} from "./measures.ts";

const bodyColor = "#a9382a";
const steelColor = "#94a6ab";
const postWidth = 0.42;
const postHeight = rollerY + rollerLift + 0.75;
const bladeDistance = 0.42;
const bladesPerRing = 3;
const mostLamps = 18;

/** A steel table with a hollow for every hand, and two posts for the roller. */
export function buildMachineBody(
  kitchen: Object3D,
  places: readonly number[],
): void {
  const halfWidth = findHalfWidth(places.length);
  const machine = addThing(kitchen);
  const red = cel(bodyColor);
  const steel = cel(steelColor);
  const depth = tableFrontZ - tableBackZ;
  const middle = (tableFrontZ + tableBackZ) / 2;
  const base = createBox(2 * halfWidth, tableY - 0.12, depth - 0.08, 0.04);
  addPart(machine, base, red, [0, (tableY - 0.12) / 2, middle]);
  const top = createBox(2 * halfWidth + 0.1, 0.12, depth + 0.06, 0.04);
  addPart(machine, top, steel, [0, tableY - 0.06, middle]);
  const stripes = createHazardStripes(
    2 * halfWidth - 0.1,
    0.2,
    Math.round(halfWidth * 5),
  );
  const strip = createPanel(2 * halfWidth - 0.1, 0.2);
  const paint = cel("#ffffff", { drawing: stripes });
  addDecal(machine, strip, paint, [0, 0.13, tableFrontZ - 0.03]);
  const slot = createPanel(lampSpan(halfWidth) + 0.24, 0.18);
  addDecal(machine, slot, flat(palette.ink), [0, 0.37, tableFrontZ - 0.032]);

  for (const x of places) {
    // A hollow with a rim, exactly where a hand lies.
    const rim = createCylinder(0.27, 0.29, 0.05, 26);
    addPart(machine, rim, cel(palette.acid), [x + handX, tableY + 0.02, handZ]);
    const hollow = createCylinder(0.215, 0.215, 0.02, 26);
    addPart(machine, hollow, cel(palette.iron), [
      x + handX,
      tableY + 0.045,
      handZ,
    ]);
  }
  for (const side of [-1, 1]) {
    const x = side * (halfWidth + postWidth / 2 + 0.04);
    const post = createBox(postWidth, postHeight, 0.62, 0.05);
    addPart(machine, post, red, [x, postHeight / 2, handZ]);
    const rail = createBox(0.13, postHeight - 0.5, 0.05, 0.01);
    addPart(machine, rail, cel(palette.iron), [
      x,
      postHeight / 2 + 0.1,
      handZ + 0.32,
    ]);
    addHeightScale(machine, x);
    const cap = createBox(postWidth + 0.16, 0.16, 0.78, 0.04);
    addPart(machine, cap, steel, [x, postHeight, handZ]);
    for (const y of [0.55, 1.3, 2.05, 2.8]) {
      const bolt = createCylinder(0.05, 0.05, 0.06, 6);
      const part = addPart(machine, bolt, cel(palette.bone), [
        x - side * 0.13,
        y,
        handZ + 0.32,
      ]);
      part.rotation.x = Math.PI / 2;
    }
    const socket = createCylinder(0.14, 0.16, 0.12, 16);
    const place = [x, postHeight + 0.13, handZ] as const;
    addPart(machine, socket, cel(palette.rubber), place);
  }
}

/** How dangerous it is up there, down there and in between. */
const zones = [
  { from: 0, to: 0.4, color: "#e8321e" },
  { from: 0.4, to: 0.7, color: palette.acid },
  { from: 0.7, to: 1, color: "#58a03c" },
] as const;

/** On the post, right where the arrow of the roller goes up and down. */
function addHeightScale(machine: Object3D, x: number): void {
  for (const { from, to, color } of zones) {
    const plate = createBox(0.2, (to - from) * rollerLift - 0.03, 0.04, 0.01);
    const y = rollerY + ((from + to) / 2) * rollerLift;
    addPart(machine, plate, flat(color), [x, y, handZ + 0.35]);
  }
}

function lampSpan(halfWidth: number): number {
  return Math.min(5.4, 2 * halfWidth - 0.8);
}

/** The roller, the lamps that count what is at stake, and the alarm. */
export class PeelingRoller {
  readonly #drum: Bone;
  readonly #arms: readonly Bone[];
  readonly #lamps: readonly Bone[];
  readonly #alarms: readonly Bone[];
  readonly #arrows: readonly Bone[];
  /** What lies on the hands below it, and gets wider the closer it is. */
  readonly #shadows: Readonly<Record<"CALM" | "ALARM", Bone>>;
  readonly #halfWidth: number;
  #turned = 0;

  constructor(pieces: Pieces, figureCount: number) {
    this.#halfWidth = findHalfWidth(figureCount);
    const length = 2 * this.#halfWidth;
    this.#drum = pieces.add((drum) => buildDrum(drum, length));
    this.#arms = [-1, 1].map(() => pieces.add(buildSlide));
    const span = lampSpan(this.#halfWidth);
    this.#lamps = Array.from({ length: mostLamps }, (_, index) => {
      const lamp = pieces.add((piece) => {
        const color = index < 12 ? palette.acid : "#ff7a2a";
        addPart(piece, createBox(0.13, 0.1, 0.03, 0.01), flat(color));
      });
      lamp.position.set(
        ((index + 0.5) / mostLamps - 0.5) * span,
        0.37,
        tableFrontZ - 0.01,
      );
      return lamp;
    });
    this.#arrows = [-1, 1].map((side) =>
      pieces.add((piece) => {
        const arrow = createCutout([
          [side * 0.05, 0],
          [side * -0.26, 0.16],
          [side * -0.26, -0.16],
        ]);
        addPart(piece, arrow, flat(palette.bone));
      }),
    );
    const buildShadow = (color: string, opacity: number) => (piece: Thing) => {
      const strip = createPanel(length - 0.06, 1);
      const paint = flat(color, { opacity });
      layDown(addDecal(piece, strip, paint, [0, 0, 0]));
    };
    this.#shadows = {
      CALM: pieces.add(buildShadow(palette.ink, 0.45)),
      ALARM: pieces.add(buildShadow("#e8321e", 0.75)),
    };
    this.#alarms = [-1, 1].map((side) => {
      const lamp = pieces.add((piece) => {
        addPart(piece, createBall(0.14, 14, 10), flat("#ff4a2a"));
      });
      lamp.position.set(
        side * (this.#halfWidth + postWidth / 2 + 0.04),
        postHeight + 0.24,
        handZ,
      );
      return lamp;
    });
  }

  /**
   * @param height From 1, all the way up, to 0, where the hands are.
   * @param speed How fast it comes down, compared to a strike.
   */
  show(
    height: number,
    speed: number,
    worth: number,
    time: number,
    seconds: number,
    { isCalm, isAlarm }: { isCalm: boolean; isAlarm: boolean },
  ): void {
    const hurry = Math.min(1, Math.abs(speed));
    this.#turned += seconds * (2.5 + 22 * hurry);
    const unrest = isAlarm ? 0.035 : 0.006 + 0.014 * hurry;
    const rattle = isCalm ? 0 : unrest;
    const y = rollerY + height * rollerLift + rattle * Math.sin(time * 61);
    this.#drum.position.set(0, y, handZ);
    this.#drum.rotation.x = isCalm ? 0 : this.#turned % (2 * Math.PI);
    this.#arms.forEach((arm, index) => {
      const side = index === 0 ? -1 : 1;
      arm.position.set(side * (this.#halfWidth + 0.05), y, handZ);
    });
    this.#arrows.forEach((arrow, index) => {
      const side = index === 0 ? -1 : 1;
      const x = side * (this.#halfWidth + postWidth / 2 - 0.1);
      arrow.position.set(x, y, handZ + 0.42);
    });
    const isRed = isAlarm || hurry > 0.5;
    const { CALM, ALARM } = this.#shadows;
    for (const shadow of [CALM, ALARM]) {
      const isShown = (shadow === ALARM) === isRed;
      const reach = 0.12 + 0.58 * (1 - Math.min(1, Math.max(0, height)));
      shadow.position.set(0, tableY + 0.012, handZ);
      shadow.scale.set(isShown ? 1 : 0, isShown ? 1 : 0, isShown ? reach : 0);
    }
    this.#lamps.forEach((lamp, index) => {
      if (index * worthPerLamp >= worth) return hidePiece(lamp);
      lamp.scale.setScalar(1);
    });
    const isBright = isRed && (isCalm || Math.sin(time * 34) > -0.2);
    for (const alarm of this.#alarms) {
      alarm.scale.setScalar(isBright ? 1.9 : 0.85);
    }
  }
}

/** Slides up and down the posts. */
function buildSlide(slide: Thing): void {
  const block = createBox(0.2, 0.36, 0.5, 0.04);
  addPart(slide, block, cel(palette.iron));
}

/** Like the tool in a kitchen, only for people who do not count twice. */
const blade = [
  [-0.13, 0],
  [0.13, 0],
  [0.17, 0.05],
  [0.02, 0.13],
  [-0.15, 0.08],
] as const;

function buildDrum(drum: Thing, length: number): void {
  const barrel = createCylinder(rollerRadius, rollerRadius, length, 24);
  addPart(drum, barrel, cel("#5f6f76")).rotation.z = Math.PI / 2;
  const axle = createCylinder(0.07, 0.07, length + 0.34, 12);
  addPart(drum, axle, cel(palette.iron)).rotation.z = Math.PI / 2;
  const count = Math.round((length - 0.2) / bladeDistance);
  const steel = createSlab(blade, 0.045);
  steel.translate(0, rollerRadius * 0.94, -0.022);
  steel.rotateY(Math.PI / 2 - 0.32);
  for (let ring = 0; ring < count; ring++) {
    const x = (ring - (count - 1) / 2) * bladeDistance;
    for (let index = 0; index < bladesPerRing; index++) {
      const color = index % 2 ? "#f2f5f1" : "#cfdada";
      const part = addPart(drum, steel, cel(color), [x, 0, 0]);
      // Wound around the drum like the thread of a screw.
      part.rotation.x = (index / bladesPerRing) * 2 * Math.PI + ring * 0.55;
    }
  }
}
