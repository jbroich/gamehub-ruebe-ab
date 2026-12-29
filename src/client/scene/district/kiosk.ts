import { type Group, type Object3D, Vector3 } from "three";
import { district as pads } from "../../../shared/map.ts";
import { addItem } from "../board/item-props.ts";
import { cel, type Drawing, flat } from "../ink/paint.ts";
import { palette } from "../ink/palette.ts";
import { addDecal, addGroup, addPart, addRod, addThing } from "../ink/parts.ts";
import {
  createBall,
  createBox,
  createCone,
  createCylinder,
  createPanel,
} from "../shapes/geometries.ts";
import { writeStencil } from "../shapes/stencil.ts";

import { rankAs } from "./emphasis.ts";

/** Where the kiosk of each pad stands. The counter faces whoever comes. */
export const kioskPlaces: ReadonlyMap<
  number,
  { readonly x: number; readonly z: number; readonly turn: number }
> = new Map([
  [5, { x: -0.6, z: 2.4, turn: 0 }],
  [17, { x: 20.4, z: 2.05, turn: 0 }],
  [49, { x: 19.4, z: 15.8, turn: -0.3 }],
  [61, { x: -3.6, z: 16.1, turn: 0.3 }],
  [72, { x: -26.2, z: 15.45, turn: 0.6 }],
  [87, { x: -15.7, z: 2.8, turn: 0.3 }],
]);

const green = "#2f6b3c";

const sign: Drawing = {
  width: 512,
  height: 110,
  draw(context) {
    context.fillStyle = palette.signboard;
    context.fillRect(0, 0, 512, 110);
    context.lineJoin = context.lineCap = "round";
    context.strokeStyle = palette.acid;
    writeStencil(context, "RETTICH", { x: 256, y: 22, height: 66 });
  },
};

/** One shady booth in every area, wherever the map has a pad for it. */
export function buildKiosks(district: Object3D): void {
  // They never touch each other, so they share the numbers for their outlines.
  const booths = rankAs(addThing(district), "PAD");
  const dealers = rankAs(addThing(district), "PAD");
  for (const [pad, { kind }] of pads.entries()) {
    if (kind !== "KIOSK") continue;
    const place = kioskPlaces.get(pad);
    if (!place) throw new Error(`The kiosk of pad ${pad} has no place`);
    const [booth, dealer] = [booths, dealers].map((all) => {
      const group = addGroup(all, [place.x, 0, place.z]);
      group.rotation.y = place.turn;
      return group;
    });
    if (booth) addKiosk(booth);
    if (dealer) addDealer(dealer);
  }
}

function addKiosk(kiosk: Group): void {
  addPart(kiosk, createBox(1.7, 0.86, 0.6, 0.03), cel(green), [0, 0.43, 0.1]);
  for (const side of [-0.56, 0, 0.56]) {
    addPart(kiosk, createBox(0.46, 0.6, 0.03, 0.01), cel("#3f8a4d"), [
      side,
      0.43,
      0.41,
    ]);
  }
  const counter = createBox(1.86, 0.08, 0.8, 0.02);
  addPart(kiosk, counter, cel(palette.plank), [0, 0.9, 0.14]);
  addPart(
    kiosk,
    createBox(1.7, 2, 0.06, 0.02),
    cel(palette.oldWood),
    [0, 1, -0.5],
  );
  for (const side of [-0.82, 0.82]) {
    const foot = new Vector3(side, 0.9, 0.42);
    const top = new Vector3(side, 2.12, 0.42);
    addRod(kiosk, foot, top, 0.035, cel(palette.darkPlank));
  }
  addRoof(kiosk);
  addGoods(kiosk);
}

function addRoof(kiosk: Group): void {
  const roof = addGroup(kiosk, [0, 2.2, 0.02]);
  roof.rotation.x = 0.12;
  const stripes = 7;
  for (let stripe = 0; stripe < stripes; stripe++) {
    const cloth = createBox(1.96 / stripes, 0.05, 1.36, 0.01);
    const color = stripe % 2 ? palette.bone : palette.red;
    addPart(roof, cloth, cel(color), [
      ((stripe + 0.5) / stripes - 0.5) * 1.96,
      0,
      0,
    ]);
  }
  addPart(
    kiosk,
    createBox(1.42, 0.34, 0.06, 0.02),
    cel(palette.signboard),
    [0, 2.44, 0.42],
  );
  const lettering = cel("#ffffff", { drawing: sign });
  addDecal(kiosk, createPanel(1.36, 0.29), lettering, [0, 2.44, 0.456]);
}

/** A radish that nobody has ever seen without sunglasses. */
function addDealer(place: Group): void {
  const dealer = addGroup(place, [-0.1, 0, 0.02]);
  dealer.scale.setScalar(1.12);
  dealer.position.y = -0.14;
  const coat = createCylinder(0.24, 0.4, 0.5, 20);
  addPart(dealer, coat, cel(palette.iron), [0, 0.98, 0]);
  const head = addPart(
    dealer,
    createBall(0.3, 24, 18),
    cel("#c8325e"),
    [0, 1.4, 0],
  );
  head.scale.set(1, 1.08, 0.95);
  for (const side of [-1, 1]) {
    const collar = createBox(0.2, 0.2, 0.05, 0.02);
    const part = addPart(dealer, collar, cel("#2a2433"), [
      side * 0.14,
      1.18,
      0.22,
    ]);
    part.rotation.z = side * 0.55;
    const lens = createBox(0.2, 0.12, 0.05, 0.02);
    addPart(dealer, lens, cel(palette.ink), [side * 0.12, 1.45, 0.28]);
  }
  addPart(
    dealer,
    createBox(0.12, 0.03, 0.03, 0.01),
    cel(palette.ink),
    [0, 1.48, 0.29],
  );
  addDecal(
    dealer,
    createPanel(0.16, 0.035),
    flat(palette.ink),
    [0.03, 1.27, 0.3],
  ).rotation.z = 0.18;
  addDecal(
    dealer,
    createPanel(0.04, 0.035),
    flat(palette.acid),
    [0.06, 1.277, 0.302],
  ).rotation.z = 0.18;
  const brim = createCylinder(0.38, 0.38, 0.035, 26);
  addPart(dealer, brim, cel(palette.iron), [0, 1.65, 0]).rotation.z = 0.08;
  addPart(
    dealer,
    createCylinder(0.2, 0.24, 0.22, 22),
    cel(palette.iron),
    [0, 1.76, 0],
  ).rotation.z = 0.08;
  for (const side of [-0.1, 0.03]) {
    const leaf = createCone(0.05, 0.3, 8);
    addPart(dealer, leaf, cel(palette.leaf), [side, 1.93, -0.12]).rotation.z =
      -side * 5;
  }
}

function addGoods(kiosk: Group): void {
  const places = [
    ["PADLOCK", 0.32, 0.95, 0.28, 0.55],
    ["GLUE", 0.68, 0.95, 0.12, 0.62],
    ["THIRD_DIE", -0.66, 0.95, 0.24, 0.6],
    ["CROWBAR", 1.02, 0.1, 0.44, 0.9],
  ] as const;
  for (const [item, x, y, z, scale] of places) {
    const goods = addGroup(kiosk, [x, y, z]);
    goods.scale.setScalar(scale);
    addItem[item](goods);
  }
}
