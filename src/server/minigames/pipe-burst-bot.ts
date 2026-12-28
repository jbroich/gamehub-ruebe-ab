import {
  directionOf,
  findCellar,
  findTurn,
  pipeBurst,
  type PipeBurstDetails,
  readSwing,
  sideOf,
} from "../../shared/minigames/pipe-burst.ts";
import { bodyRadius, idle, type Input } from "../../shared/movement.ts";
import type { Autopilot } from "../room.ts";
import type { BotOptions, BotStrength } from "./minigame.ts";

/** What makes a bot human. */
interface Weaknesses {
  /** So many steps it leans against the pipe, before it takes a run-up. */
  patience: number;
  /** How far it goes back for that, in meters. */
  runUp: number;
  /** So many steps it just stands there, whenever something new begins. */
  slowness: number;
  /** How far out the first of a team pushes. The end, at 1, is the best place. */
  lever: number;
}

const weaknesses: Record<BotStrength, Weaknesses> = {
  WEAK: { patience: 75, runUp: 1.6, slowness: 17, lever: 0.8 },
  AVERAGE: { patience: 50, runUp: 2, slowness: 11, lever: 0.88 },
  STRONG: { patience: 30, runUp: 2.3, slowness: 7, lever: 0.96 },
};

type Plan = "WAIT" | "PUSH" | "BACK";

/** Leans against the pipe, goes back a few steps and rams it. */
export function createPipeBurstBot(
  rules: { readonly details: PipeBurstDetails },
  { position, strength, random }: BotOptions,
): Autopilot {
  const weakness = weaknesses[strength];
  const vary = (value: number) => value * (0.5 + random());
  let plan: Plan = "WAIT";
  let until = vary(weakness.slowness);
  let distance = 0;
  let turnCount = -1;

  return (pawns, step) => {
    const me = pawns[position];
    if (!me) return idle;
    const side = sideOf(position, pawns.length);
    const { joint, pipeLength } = findCellar(pawns.length);
    const { state, count } = findTurn(rules.details, step);
    if (state === "FREE" && count !== turnCount) {
      turnCount = count;
      plan = "WAIT";
      until = step + vary(weakness.slowness);
    }
    const swing = readSwing(pawns);
    const direction = directionOf(swing);
    // Straight away from the pipe, on the own side of it.
    const away = { x: side * direction.z, z: -side * direction.x };
    const half = pawns.length / 2;
    // The others next to each other, towards the joint.
    const lever = weakness.lever - (position % half) * (half > 2 ? 0.25 : 0.36);
    const from = { x: me.x - joint.x, z: me.z - joint.z };
    const gap =
      from.x * away.x + from.z * away.z - pipeBurst.pipeRadius - bodyRadius;
    const along =
      lever * pipeLength - (from.x * direction.x + from.z * direction.z);

    if (plan === "WAIT") {
      if (step < until) return idle;
      plan = "PUSH";
      until = step + vary(weakness.patience);
    } else if (plan === "PUSH" && step >= until && gap < 0.3) {
      plan = "BACK";
      distance = vary(weakness.runUp);
    } else if (plan === "BACK" && (gap >= distance || step > until + 40)) {
      plan = "PUSH";
      until = step + 12 + vary(weakness.patience);
    }
    // While the pipe lies over a tank, there is nothing to push.
    const isRetreating = plan === "BACK" || (state !== "FREE" && gap < 1.6);
    const forth = isRetreating ? 1 : -1;
    const slide = Math.abs(along) > 0.35 ? Math.sign(along) * 0.7 : 0;
    return head(
      forth * away.x + slide * direction.x,
      forth * away.z + slide * direction.z,
    );
  };
}

/** Rounds a direction to what the keys can do. */
function head(x: number, z: number): Input {
  const length = Math.hypot(x, z) || 1;
  return { ...idle, x: Math.round(x / length), z: Math.round(z / length) };
}
