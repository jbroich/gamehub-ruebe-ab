import {
  Bone,
  BufferGeometry,
  Float32BufferAttribute,
  Group,
  MathUtils,
  Matrix4,
  type Object3D,
  RepeatWrapping,
  Skeleton,
  Vector3,
} from "three";
import { type Grip, Jointed } from "../ink/joints.ts";
import { cel, type Drawing, flat, type Paint } from "../ink/paint.ts";
import { palette } from "../ink/palette.ts";
import { addDecal, addPart, addThing, type Thing } from "../ink/parts.ts";
import { createTone, emphasizeField, giveTone } from "../minigame/emphasis.ts";
import type { Workshop } from "../minigame/minigame-scene.ts";
import {
  createBall,
  createBlock,
  createCutout,
  createCylinder,
  createDisc,
  createRing,
  type FlatPoint,
} from "../shapes/geometries.ts";
import { createRandom } from "../shapes/random.ts";
import type { Course } from "./course.ts";
import { addRat } from "./rats.ts";
import {
  farthestAhead,
  farthestBehind,
  ledge,
  period,
  vaultFrom,
  vaultTop,
  waterY,
} from "./measures.ts";

const linkLength = 2;
/** Where the grate is within a period. */
const grateShift = 6;
/** As the canal moves by up to one period, it has to be that much longer. */
const length = farthestBehind + farthestAhead + period;
const linkCount = Math.ceil(length / linkLength) + 1;

const colors = {
  wall: "#2f6a62",
  brick: "#285a55",
  darkBrick: "#214b49",
  slime: "#7fae2c",
  rib: "#a8532f",
  darkRib: "#8a4027",
  ledge: "#8f9a84",
  curb: "#6d7a6c",
  // Lighter than whoever rides on it, or a dark coat would get lost.
  water: "#5c9a80",
  wave: "#6fae90",
  foam: "#a8d3a4",
} as const;

/** Everything around the water. Nobody ever gets there. */
const vaultTone = createTone("surroundings", "#2c4f5c");

/**
 * The canal under the market. It is built straight and as one piece, and bends
 * because every point follows the two links closest to it.
 */
export class Tunnel {
  readonly object = new Group();
  readonly #links: readonly Bone[];

  constructor({ baker, materials }: Workshop, halfWidth: number) {
    this.#links = Array.from({ length: linkCount }, () => new Bone());
    const plan = giveTone(new Jointed(gripAt), vaultTone);
    buildShell(plan, halfWidth);
    const sections = Math.ceil(length / period);
    for (let section = 0; section < sections; section++) {
      const start = farthestBehind - (section + 1) * period;
      buildSection(plan, halfWidth, start);
    }
    // Undoes where each link was when the canal was built.
    const undone = this.#links.map((_, link) =>
      new Matrix4().makeTranslation(0, 0, aheadOf(link)),
    );
    const skeleton = new Skeleton([...this.#links], undone);
    const surface = materials.createJointedGroup(
      baker.bake(plan, { toneOf: emphasizeField(baker) }),
      skeleton,
    );
    // Three.js would have to look at every point to find out how large it is.
    for (const mesh of surface.children) mesh.frustumCulled = false;
    this.object.add(surface, ...this.#links);
    for (const drawing of [brickwork, broth]) {
      const texture = materials.textureOf(drawing);
      texture.wrapS = texture.wrapT = RepeatWrapping;
    }
  }

  /** @param distance How far the ride has come. */
  show(course: Course, distance: number): void {
    const moved = distance % period;
    for (const [link, joint] of this.#links.entries()) {
      course.place(joint, 0, 0, aheadOf(link) - moved);
    }
  }
}

/** How far ahead the grates are, from the closest one on. */
export function findGrates(distance: number): number[] {
  const closest = 2 * period - farthestBehind - grateShift;
  return [0, 1, 2, 3].map(
    (grate) => closest + grate * period - (distance % period),
  );
}

/** Where a link is when the ride begins. */
function aheadOf(link: number): number {
  return link * linkLength - farthestBehind;
}

const gripAt: Grip = ({ z }: Vector3) => {
  const place = MathUtils.clamp(
    (farthestBehind - z) / linkLength,
    0,
    linkCount - 1,
  );
  const link = Math.min(Math.floor(place), linkCount - 2);
  const share = place - link;
  return [
    [link, 1 - share],
    [link + 1, share],
  ];
};

/** Walls and water are one piece each, so that no line runs across them. */
function buildShell(plan: Object3D, halfWidth: number): void {
  const depth = Math.ceil(length / period) * period;
  const start = farthestBehind - depth;
  const outline = createOutline(halfWidth + ledge.width);
  const walls = createStrip(outline, start, depth, period / 5);
  addPart(plan, walls, cel("#ffffff", { drawing: brickwork })).castShadow =
    false;
  const water: FlatPoint[] = [
    [halfWidth, waterY],
    [-halfWidth, waterY],
  ];
  const surface = createStrip(water, start, depth, period / 3);
  giveTone(addPart(plan, surface, cel("#ffffff", { drawing: broth })), "NONE");
}

/** One period of the canal, from `start` towards the camera. */
function buildSection(plan: Object3D, halfWidth: number, start: number): void {
  const wallX = halfWidth + ledge.width;

  for (let from = 0; from < period; from += linkLength) {
    const z = start + from + linkLength / 2;
    for (const side of [-1, 1]) addLedge(plan, side, halfWidth, z, from);
  }
  addArch(plan, wallX, start + 2);
  addArch(plan, wallX, start + 2 + period / 2);
  addDrips(plan, wallX, start + 2);
  addDrips(plan, wallX, start + 2 + period / 2);
  addAudience(plan, wallX, start);
  addGrate(plan, start + grateShift);
  addOutlet(plan, -1, wallX, halfWidth, start + 13);
  addOutlet(plan, 1, wallX, halfWidth, start + 5.4);
  addPipes(plan, wallX, start);
}

/** The inside of the canal, from the left ledge over the top to the right one. */
function createOutline(wallX: number): FlatPoint[] {
  const points: FlatPoint[] = [[-wallX, ledge.height]];
  const steps = 14;
  for (let step = 0; step <= steps; step++) {
    const angle = Math.PI * (1 - step / steps);
    points.push([
      Math.cos(angle) * wallX,
      vaultFrom + Math.sin(angle) ** 0.8 * (vaultTop - vaultFrom),
    ]);
  }
  points.push([wallX, ledge.height]);
  return points;
}

/**
 * A surface that follows an outline and is as long as `depth`. It looks to the
 * right side of the outline, and has enough rows to bend with the canal.
 * @param drawnWidth So many meters of it show the drawing once. A period has to be
 * a multiple of it.
 */
function createStrip(
  outline: readonly FlatPoint[],
  start: number,
  depth: number,
  drawnWidth: number,
): BufferGeometry {
  const rows = Math.max(1, Math.round(depth / linkLength));
  const positions: number[] = [];
  const normals: number[] = [];
  const drawn: number[] = [];
  let along = 0;
  outline.forEach(([x, y], index) => {
    const [beforeX, beforeY] = outline[Math.max(0, index - 1)] ?? [x, y];
    const [afterX, afterY] = outline[
      Math.min(outline.length - 1, index + 1)
    ] ?? [x, y];
    along += Math.hypot(x - beforeX, y - beforeY);
    const width = Math.hypot(afterX - beforeX, afterY - beforeY);
    for (let row = 0; row <= rows; row++) {
      const z = start + (row / rows) * depth;
      positions.push(x, y, z);
      normals.push((afterY - beforeY) / width, -(afterX - beforeX) / width, 0);
      drawn.push(along / drawnWidth, z / drawnWidth);
    }
  });
  const corners: number[] = [];
  for (let index = 0; index < outline.length - 1; index++) {
    for (let row = 0; row < rows; row++) {
      const left = index * (rows + 1) + row;
      const right = left + rows + 1;
      corners.push(left, right, left + 1, right, right + 1, left + 1);
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(positions, 3));
  geometry.setAttribute("normal", new Float32BufferAttribute(normals, 3));
  geometry.setAttribute("uv", new Float32BufferAttribute(drawn, 2));
  geometry.setIndex(corners);
  return geometry;
}

const drawnPixels = 512;

/** Only a few bricks show, as in every drawing of a wall. */
const brickwork: Drawing = {
  width: drawnPixels,
  height: drawnPixels,
  draw(context) {
    const { between, pick } = createRandom(11);
    context.fillStyle = colors.wall;
    context.fillRect(0, 0, drawnPixels, drawnPixels);
    const [rows, columns] = [16, 5];
    const [width, height] = [drawnPixels / columns, drawnPixels / rows];
    for (let row = 0; row < rows; row++) {
      for (let column = 0; column < columns; column++) {
        if (between(0, 1) > 0.34) continue;
        context.fillStyle = pick([
          colors.brick,
          colors.darkBrick,
          colors.brick,
          "#3a7a6a",
        ]);
        const left = (column + (row % 2) / 2) * width;
        // The courses run along the canal, so the drawing lies on its side.
        const [x, y] = [row * height + 2, left + 3];
        context.fillRect(x, y, height - 4, width - 6);
        context.fillRect(x, y - drawnPixels, height - 4, width - 6);
      }
    }
  },
};

/** What the gang surfs on. Nobody wants to know more. */
const broth: Drawing = {
  width: drawnPixels,
  height: drawnPixels,
  draw(context) {
    const { between, pick } = createRandom(23);
    context.fillStyle = colors.water;
    context.fillRect(0, 0, drawnPixels, drawnPixels);
    context.lineCap = "round";
    for (let stroke = 0; stroke < 46; stroke++) {
      const x = between(0, drawnPixels);
      const y = between(0, drawnPixels);
      const long = between(24, 120);
      context.strokeStyle = pick([
        colors.wave,
        colors.wave,
        colors.wave,
        colors.foam,
      ]);
      context.lineWidth = between(3, 8);
      for (const shift of [0, -drawnPixels]) {
        context.beginPath();
        context.moveTo(x, y + shift);
        context.quadraticCurveTo(
          x + between(-9, 9),
          y + long / 2 + shift,
          x,
          y + long + shift,
        );
        context.stroke();
      }
    }
  },
};

/** Where workers walk, and where the broth splashes against. */
function addLedge(
  plan: Object3D,
  side: number,
  halfWidth: number,
  z: number,
  number: number,
): void {
  const x = side * (halfWidth + ledge.width / 2);
  const height = ledge.height - waterY + 0.3;
  const slab = createBlock(ledge.width, height, linkLength);
  const y = ledge.height - height / 2;
  addPart(plan, slab, cel(colors.ledge), [x, y, z]).castShadow = false;
  // Yellow marks on the edge rush past, so everybody sees how fast it is.
  const isMarked = (number / linkLength) % 2 === 0;
  const curb = createBlock(0.16, 0.12, linkLength);
  const paint = cel(isMarked ? palette.acid : palette.ink);
  addPart(plan, curb, paint, [
    side * (halfWidth + 0.07),
    ledge.height + 0.03,
    z,
  ]).castShadow = false;
}

/** A ring of bricks that holds the vault. */
function addArch(plan: Object3D, wallX: number, z: number): void {
  const arch = addThing(plan);
  const outer = createOutline(wallX + 0.05);
  const thickness = 0.42;
  const depth = 0.9;
  const inner = outer.map(([x, y]): FlatPoint => {
    if (y <= vaultFrom) return [x - Math.sign(x) * thickness, y];
    const share = (y - vaultFrom) / (vaultTop - vaultFrom);
    return [x * (1 - thickness / wallX), y - thickness * share];
  });
  const under = createStrip(inner, z - depth, depth, 1);
  addPart(arch, under, cel(colors.darkRib)).castShadow = false;
  for (let stone = 0; stone < outer.length - 1; stone++) {
    const corners = [
      outer[stone],
      outer[stone + 1],
      inner[stone + 1],
      inner[stone],
    ];
    const face = createCutout(corners.filter((corner) => corner !== undefined));
    const color = stone % 2 ? colors.rib : "#b8623a";
    addPart(arch, face, cel(color), [0, 0, z]).castShadow = false;
  }
}

/** Up there is the market. Its light falls down here, and more than that. */
function addGrate(plan: Object3D, z: number): void {
  const grate = addThing(plan, [0, vaultTop - 0.14, z]);
  const size = 1.5;
  const sky = createDisc(size * 0.72, 4, Math.PI / 4);
  addDecal(grate, sky, flat(palette.lampCore), [0, 0.02, 0]).rotation.x =
    Math.PI / 2;
  for (let bar = -2; bar <= 2; bar++) {
    const iron = createBlock(0.1, 0.1, size);
    addPart(grate, iron, cel(palette.rubber), [bar * 0.3, -0.04, 0]);
  }
  for (const side of [-1, 1]) {
    const across = createBlock(size + 0.3, 0.16, 0.16);
    addPart(grate, across, cel(palette.iron), [0, -0.04, (side * size) / 2]);
    const along = createBlock(0.16, 0.16, size);
    addPart(grate, along, cel(palette.iron), [(side * size) / 2, -0.04, 0]);
  }
}

/** Somebody up there flushed. */
function addOutlet(
  plan: Object3D,
  side: number,
  wallX: number,
  halfWidth: number,
  z: number,
): void {
  const outlet = addThing(plan, [side * (wallX - 0.06), 1.35, z]);
  outlet.rotation.y = (-side * Math.PI) / 2;
  addDecal(outlet, createDisc(0.52, 24), flat("#0c1a18"), [0, 0, 0.03]);
  addPart(outlet, createRing(0.56, 0.12, 8), cel(palette.rust), [0, 0, 0.04]);
  for (let bolt = 0; bolt < 6; bolt++) {
    const angle = (bolt / 6) * Math.PI * 2;
    const head = createBall(0.05, 8, 6);
    addPart(outlet, head, cel(palette.bone), [
      Math.cos(angle) * 0.56,
      Math.sin(angle) * 0.56,
      0.16,
    ]);
  }
  addSlime(outlet, wallX - halfWidth);
}

/** Runs out of the pipe, over the ledge and into the canal. */
function addSlime(outlet: Thing, toWater: number): void {
  const slime = cel(colors.slime);
  const tongue = createBlock(0.62, 1.05, 0.12);
  addPart(outlet, tongue, slime, [0, -0.62, 0.12]);
  addPart(
    outlet,
    createCylinder(0.31, 0.31, 0.14, 18),
    slime,
    [0, -0.12, 0.12],
  ).rotation.x = Math.PI / 2;
  const puddle = createBlock(0.78, 0.07, toWater + 0.1);
  const y = ledge.height - 1.35 + 0.05;
  addPart(outlet, puddle, slime, [0, y, toWater / 2]);
  const fall = createBlock(0.6, 0.5, 0.08);
  addPart(outlet, fall, slime, [0, y - 0.24, toWater + 0.12]);
  for (const [x, long] of [
    [-0.24, 0.3],
    [0.12, 0.5],
    [0.27, 0.22],
  ] as const) {
    const drop = createCylinder(0.05, 0.05, long, 8);
    addPart(outlet, drop, slime, [x, -1.1 - long * 0.2, 0.2]);
  }
}

/** Hangs from the arches, because nothing ever dries down here. */
function addDrips(plan: Object3D, wallX: number, z: number): void {
  const slime = cel(colors.slime);
  const drips = addThing(plan);
  const { between } = createRandom(37);
  for (let drip = 0; drip < 9; drip++) {
    const angle = Math.PI * (0.16 + (0.68 * (drip + between(0.1, 0.9))) / 9);
    const x = Math.cos(angle) * (wallX - 0.36);
    const y = vaultFrom + Math.sin(angle) ** 0.8 * (vaultTop - vaultFrom - 0.4);
    const long = between(0.25, 0.8);
    const drop = createCylinder(0.07, 0.03, long, 8);
    addPart(drips, drop, slime, [x, y - long / 2 + 0.08, z + 0.02]);
    const bead = createBall(0.055, 8, 6);
    addPart(drips, bead, slime, [x, y - long + 0.06, z + 0.02]);
  }
}

/** Whoever lives here comes to watch, and to collect what is left over. */
function addAudience(plan: Object3D, wallX: number, start: number): void {
  for (const [side, z, count] of [
    [-1, 9.2, 2],
    [1, 1.2, 1],
    [1, 11, 3],
  ] as const) {
    const group = addThing(plan);
    for (let rat = 0; rat < count; rat++) {
      const x = side * (wallX - 0.42 - (rat % 2) * 0.16);
      const place = [x, ledge.height, start + z + rat * 0.42] as const;
      addRat(group, place, 1.25 - 0.12 * rat, -side * (0.5 + 0.3 * rat));
    }
  }
}

/** Two of them run along the walls, held by a clamp at every link. */
function addPipes(plan: Object3D, wallX: number, start: number): void {
  for (const [side, y, radius, color] of [
    [-1, 2.3, 0.13, palette.orange],
    [-1, 2.65, 0.09, palette.teal],
    [1, 2.45, 0.15, palette.teal],
  ] as const) {
    const pipe: Paint = cel(color);
    const x = side * (wallX - radius - 0.12);
    for (let from = 0; from < period; from += linkLength) {
      const z = start + from + linkLength / 2;
      const piece = createCylinder(radius, radius, linkLength, 12);
      const clamp = createCylinder(radius + 0.05, radius + 0.05, 0.14, 12);
      for (const part of [
        addPart(plan, piece, pipe, [x, y, z]),
        addPart(plan, clamp, cel(palette.iron), [x, y, z - 0.6]),
      ]) {
        part.rotation.x = Math.PI / 2;
        // Its shadow would be one long line across the water.
        part.castShadow = false;
      }
    }
  }
}
