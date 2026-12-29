import { Group } from "three";
import { addGroup } from "../ink/parts.ts";
import { buildBorders } from "./borders.ts";
import { buildCanal } from "./canal.ts";
import { buildColdStore } from "./cold-store.ts";
import { Crowd } from "./crowd.ts";
import { buildDetails } from "./details.ts";
import { buildFoodAlley } from "./food-alley.ts";
import { buildGreenhouse } from "./greenhouse.ts";
import { buildGround } from "./ground.ts";
import { buildHarbor } from "./harbor.ts";
import { buildKiosks } from "./kiosk.ts";
import { buildMarket } from "./market.ts";
import type { Mover } from "./life.ts";
import { addStreetLamp, buildNightLights } from "./night-lights.ts";
import { buildClearPads } from "./clear-pads.ts";
import { type Emphasis, rankAs } from "./emphasis.ts";
import { buildPads } from "./pads.ts";
import { buildPort } from "./port.ts";
import { buildScrapyard } from "./scrapyard.ts";
import { buildTown } from "./town.ts";
import { buildWayStrip } from "./way-strip.ts";

export interface District {
  readonly root: Group;
  /** Part of the root, but they move on their own. */
  readonly flames: Group;
  readonly forklift: Group;
  /** Stand still as soon as somebody wants a calm picture. */
  readonly movers: readonly Mover[];
  /** Not part of the root, because joints move it. */
  readonly crowd: Crowd;
}

const lamps = [
  { x: -10.6, z: 0.2 },
  { x: 10.6, z: 0.4 },
  { x: -25.6, z: 1.2 },
  { x: 27.6, z: 5.6 },
  { x: -26.2, z: 16.8 },
  { x: 10.7, z: 14.6 },
  { x: 27.2, z: 16.2 },
  { x: -10.8, z: 14.6 },
];

/**
 * The whole map with its six areas. The street is at y = 0, z points south.
 * @param emphasis What stands out how much. Without it, nothing does.
 */
export function buildDistrict(emphasis?: Emphasis): District {
  const root = new Group();
  buildGround(root);
  buildBorders(root);
  buildTown(rankAs(addGroup(root), "TOWN"));
  buildHarbor(root);
  const { flames, forklift, cleaver } = buildMarket(root);
  buildCanal(root);
  const fans = buildColdStore(root);
  buildPort(root);
  buildScrapyard(root);
  buildFoodAlley(root);
  buildGreenhouse(root);
  for (const { x, z } of lamps) addStreetLamp(root, x, z);
  buildNightLights(root);
  buildKiosks(root);
  const movers = [cleaver, ...fans, ...buildDetails(root)];
  if (emphasis) {
    buildWayStrip(root, emphasis);
    buildClearPads(root);
  } else buildPads(root);
  const crowd = new Crowd(emphasis?.neighborSize);
  return { root, flames, forklift, movers, crowd };
}
