import { goods } from "../../../shared/minigames/black-market.ts";
import { stepsPerSecond } from "../../../shared/movement.ts";
import { hasPassed } from "../../sound/minigame-sounds.ts";
import type { Happening, ScenePlace } from "../minigame.ts";
import type { Moment } from "../moment.ts";
import { type MarketWatch, outSecondsOf } from "./market-watch.ts";
import { valueOf } from "./words.ts";

/** In the middle of the crate, as the scene shows it. */
export const cratePlace: ScenePlace = [0, 2.3, -0.8];
const aboveCrate: ScenePlace = [0, 2.5, -0.8];
/** So long before the time is up, whoever still thinks gets nervous. */
const warningSteps = 1.6 * stepsPerSecond;

/** What nobody may miss: who is done, who buys, and what comes out. */
export function findMarketHappenings(
  watch: MarketWatch,
  own: number,
  now: Moment,
  before: Moment,
): readonly Happening[] {
  if (now.phase !== "PLAYING") return [];
  const happenings: Happening[] = [];
  const scene = watch.findScene(now);
  if (scene) {
    const { sale } = scene;
    const passes = (seconds: number) =>
      hasPassed(
        sale.step + seconds * stepsPerSecond,
        before.seenStep,
        now.seenStep,
      );
    if (sale.buyer !== undefined && passes(0)) {
      happenings.push({ kind: "TAKE", position: sale.buyer, text: "Gekauft!" });
    }
    for (const [index, good] of sale.hidden.entries()) {
      if (!passes(outSecondsOf(index))) continue;
      const kind = goods[good] < 0 ? "LOSE" : "BRING";
      happenings.push({ kind, at: aboveCrate, text: valueOf(good) });
    }
    return happenings;
  }
  const { closesAt } = watch.details;
  const isLate = hasPassed(closesAt - warningSteps, before.step, now.step);
  if (own >= 0 && isLate && !watch.readOwnBid(now)?.isDone) {
    happenings.push({ kind: "WARN", position: own, text: "Gleich zu!" });
  }
  return happenings;
}
