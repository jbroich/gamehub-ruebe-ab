import type { Press } from "./demo-play.ts";

/** A key as it lies on the desk. */
export interface KeyCap {
  readonly label: string;
  /** What it does in the game. */
  readonly press: Press;
}

/** Keys that belong together. Any of the groups does the same. */
export interface KeyGroup {
  readonly caps: readonly KeyCap[];
  /** Four of them lie around the finger that rests on the middle one. */
  readonly isCross: boolean;
}

const directions: readonly Press[] = ["UP", "LEFT", "DOWN", "RIGHT"];
const letters = ["W", "A", "S", "D"];
const arrows = ["↑", "←", "↓", "→"];

const nameCaps = (labels: readonly string[]): [string, Press][] =>
  directions.map((press, index) => [labels[index] ?? "", press]);

const presses = new Map<string, Press>([
  ...nameCaps(letters),
  ...nameCaps(arrows),
  ["Leertaste", "JUMP"],
  ["Umschalt", "SHOVE"],
  ["J", "SHOVE"],
]);

/** Everything that is more than one key. */
const crosses = new Map([
  ["WASD", letters],
  ["Pfeile", arrows],
]);

/** Words after a key that say how to press it. */
const manners = ["halten", "loslassen", "hämmern"];

export interface DrawnKeys {
  /** At least one, and one of them is enough. */
  readonly groups: readonly KeyGroup[];
  /** How to press it, if a short press is not what it takes. */
  readonly manner?: string;
}

/**
 * Finds the keys in a text such as "S oder ↓" or "Leertaste halten", so that
 * they can be drawn. Returns nothing if the text names something else.
 */
export function findKeyCaps(text: string): DrawnKeys | undefined {
  const manner = manners.find((word) => text.endsWith(` ${word}`));
  const names = manner ? text.slice(0, -manner.length - 1) : text;
  const groups: KeyGroup[] = [];
  for (const alternative of names.split(" oder ")) {
    const cross = crosses.get(alternative);
    const caps: KeyCap[] = [];
    for (const label of cross ?? alternative.split(", ")) {
      const press = presses.get(label);
      if (!press) return undefined;
      caps.push({ label, press });
    }
    groups.push({ caps, isCross: cross !== undefined });
  }
  return { groups, ...(manner && { manner }) };
}
