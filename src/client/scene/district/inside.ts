import type { Object3D } from "three";
import { fillFoodAlley } from "./alley-kitchens.ts";
import { fillColdStore } from "./cold-yard.ts";
import { fillGreenhouse } from "./green-beds.ts";
import type { Mover } from "./life.ts";
import { fillMarket } from "./market-goods.ts";
import { fillPort } from "./port-cargo.ts";
import { fillScrapyard } from "./scrap-heaps.ts";
import { createPutter } from "./stock.ts";

/**
 * Whatever the areas are full of: stalls, stacks, beds and heaps. What stands
 * behind a pad may be large, what stands in front of it must leave it visible.
 * @returns what moves on its own.
 */
export function fillAreas(district: Object3D): Mover[] {
  const put = createPutter(district, 5);
  fillMarket(put);
  fillColdStore(put);
  fillPort(put);
  fillGreenhouse(put);
  fillFoodAlley(put);
  return fillScrapyard(district, put);
}
