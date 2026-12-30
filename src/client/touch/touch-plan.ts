// Turns the keys of a game into what lies below the thumbs. Every game names its
// keys for its explanation anyway, so none of them has to know about phones.

import { findKeyCaps } from "../minigames/frame/key-caps.ts";
import type { Press } from "../minigames/frame/demo-play.ts";
import type { KeyHelp } from "../minigames/minigame.ts";

/** Under the left thumb, all directions at once. */
export interface StickPlan {
  readonly kind: "STICK";
  readonly meaning: string;
  /** Whether it only knows four directions, because two at once are wrong. */
  readonly isStraight: boolean;
}

/** Two directions that belong together, and a thumb slides between them. */
export interface RockerPlan {
  readonly kind: "ROCKER";
  readonly meaning: string;
  readonly presses: readonly [Press, Press];
}

/** A single thing to press. */
export interface ButtonPlan {
  readonly kind: "BUTTON";
  readonly press: Press;
  /** Short enough to be on the button. */
  readonly label: string;
  /** How to press it, if a short press is not what it takes. */
  readonly manner?: string;
}

export type TouchPlan = StickPlan | RockerPlan | ButtonPlan;

/** What one line of the explanation becomes. */
export function planTouch({
  keys,
  meaning,
  isStraight = false,
}: KeyHelp): TouchPlan | undefined {
  const drawn = findKeyCaps(keys);
  const [group] = drawn?.groups ?? [];
  const [first, second] = group?.caps ?? [];
  if (!group || !first) return undefined;
  if (group.isCross) return { kind: "STICK", meaning, isStraight };
  if (second) {
    return { kind: "ROCKER", meaning, presses: [first.press, second.press] };
  }
  return {
    kind: "BUTTON",
    press: first.press,
    label: shorten(meaning),
    ...(drawn?.manner && { manner: drawn.manner }),
  };
}

export interface Thumbs {
  readonly left: readonly TouchPlan[];
  readonly right: readonly TouchPlan[];
}

/** Which thumb does what. */
export function planThumbs(helps: readonly KeyHelp[]): Thumbs {
  const plans = helps.flatMap((help) => planTouch(help) ?? []);
  // Whoever has to go left finds that on the left, even if it is a single key.
  const isLeft = (plan: TouchPlan) =>
    plan.kind !== "BUTTON" || plan.press === "LEFT";
  return {
    left: plans.filter(isLeft),
    // Jumping is always in the same corner, whatever the game names first.
    right: plans
      .filter((plan) => !isLeft(plan))
      .toSorted((one, other) => Number(isJump(other)) - Number(isJump(one))),
  };
}

function isJump(plan: TouchPlan): boolean {
  return plan.kind === "BUTTON" && plan.press === "JUMP";
}

/** "Springen, dann beißt nix" is too long for a thumb. */
function shorten(meaning: string): string {
  const [short = meaning] = meaning.split(/[,.]/);
  return short.charAt(0).toUpperCase() + short.slice(1);
}

/** For whoever reads instead of looking at the drawing. */
export function describeTouch(help: KeyHelp): string {
  const plan = planTouch(help);
  switch (plan?.kind) {
    case "STICK":
      return "Stick links";
    case "ROCKER":
      return "Pfeile links";
    case "BUTTON":
      return `Knopf „${plan.label}“${plan.manner ? ` ${plan.manner}` : ""}`;
    case undefined:
      return help.keys;
  }
}
