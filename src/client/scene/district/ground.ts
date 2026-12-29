import { type BufferGeometry, type Object3D, PlaneGeometry } from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { cel, type Paint } from "../ink/paint.ts";
import { addGroup, addPart, addThing, layDown } from "../ink/parts.ts";
import { createCutout, type FlatPoint } from "../shapes/geometries.ts";
import { rankAs } from "./emphasis.ts";
import { ballastTile, streetTile, waterTile } from "./ground-around.ts";
import type { GroundDrawing, Plot } from "./ground-brush.ts";
import { coldStoreGround, marketGround, portGround } from "./ground-north.ts";
import {
  foodAlleyGround,
  greenhouseGround,
  scrapyardGround,
} from "./ground-south.ts";

/** Where the ground of the district ends and the sky begins */
export const horizon = -13.6;
/** The harbor is so high that the ship floats, a lock keeps it from the canal. */
export const harborLevel = -0.3;

/** The outlines of the six areas, `borders.ts` builds what lies between them. */
const areas: readonly (readonly [GroundDrawing, readonly FlatPoint[]])[] = [
  [coldStoreGround, createRectangle(-27.2, -7.4, -11.75, 7.2)],
  [
    marketGround,
    [
      [-11.75, -7.4],
      [11.7, -7.4],
      [11.7, 4.5],
      [10.3, 5.1],
      [10.3, 7.2],
      [-11.75, 7.2],
    ],
  ],
  [
    portGround,
    [
      [11.7, -7.4],
      [30.3, -7.4],
      [30.3, 7.2],
      [10.3, 7.2],
      [10.3, 5.1],
      [11.7, 4.5],
    ],
  ],
  [greenhouseGround, createRectangle(-28.2, 12.4, -10.45, 23.1)],
  [foodAlleyGround, createRectangle(-10.45, 12.4, 10.65, 23.1)],
  [scrapyardGround, createRectangle(10.65, 12.4, 28.8, 23.1)],
];

/** Everything that is flat: the areas, the streets around them, the harbor. */
export function buildGround(district: Object3D): void {
  const ground = addThing(district);
  for (const [drawing, corners] of areas) {
    const piece = createGroundPiece(corners, drawing.plot);
    addFloor(ground, piece, cel("#ffffff", { drawing }));
  }
  const surroundings = rankAs(addGroup(ground), "TOWN");
  addTiles(surroundings, streetTile, [
    { left: -66, back: horizon, width: 77.7, depth: -7.4 - horizon },
    { left: -66, back: -7.4, width: 38.8, depth: 14.6 },
    { left: -66, back: 12.4, width: 37.8, depth: 10.7 },
    { left: 28.8, back: 12.4, width: 37.2, depth: 10.7 },
    { left: -66, back: 26.7, width: 132, depth: 32 },
  ]);
  addTiles(surroundings, ballastTile, [
    { left: -66, back: 23.1, width: 132, depth: 3.6 },
  ]);
  const harbor = addThing(district, [0, harborLevel, 0]);
  addTiles(harbor, waterTile, [
    { left: 11.7, back: horizon - 3, width: 54.3, depth: -4.4 - horizon },
    { left: 30.3, back: -7.4, width: 35.7, depth: 19.8 },
  ]);
}

function createRectangle(
  left: number,
  back: number,
  right: number,
  front: number,
): FlatPoint[] {
  return [
    [left, back],
    [right, back],
    [right, front],
    [left, front],
  ];
}

/** Shapes are drawn upright and laid down, so what is north has to be up. */
function createGroundPiece(
  corners: readonly FlatPoint[],
  { left, back, width, depth }: Plot,
): BufferGeometry {
  const piece = createCutout(corners.map(([x, z]) => [x, -z]));
  const position = piece.getAttribute("position");
  const uv = piece.getAttribute("uv");
  for (let point = 0; point < position.count; point++) {
    uv.setXY(
      point,
      (position.getX(point) - left) / width,
      1 - (-position.getY(point) - back) / depth,
    );
  }
  return piece;
}

/** Covers the places with one picture that repeats, all in one part. */
function addTiles(
  ground: Object3D,
  drawing: GroundDrawing,
  places: readonly Plot[],
): void {
  const { width: tileWidth, depth: tileDepth } = drawing.plot;
  const tiles: BufferGeometry[] = [];
  for (const { left, back, width, depth } of places) {
    for (let across = 0; across < width; across += tileWidth) {
      for (let along = 0; along < depth; along += tileDepth) {
        // At the end, only a piece of the picture still fits.
        const size = {
          x: Math.min(tileWidth, width - across),
          z: Math.min(tileDepth, depth - along),
        };
        const tile = new PlaneGeometry(size.x, size.z);
        const uv = tile.getAttribute("uv");
        for (let point = 0; point < uv.count; point++) {
          uv.setXY(
            point,
            (uv.getX(point) * size.x) / tileWidth,
            1 - ((1 - uv.getY(point)) * size.z) / tileDepth,
          );
        }
        const [x, z] = [left + across + size.x / 2, back + along + size.z / 2];
        tiles.push(tile.translate(x, -z, 0));
      }
    }
  }
  addFloor(ground, mergeGeometries(tiles), cel("#ffffff", { drawing }));
}

function addFloor(ground: Object3D, shape: BufferGeometry, paint: Paint): void {
  const floor = addPart(ground, shape, paint);
  // Nothing is below it that could lie in its shadow.
  layDown(floor).castShadow = false;
}
