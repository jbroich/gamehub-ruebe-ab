import type { Volumes } from "./mixer.ts";

const key = "auf-die-kresse.sound";

/** The music belongs behind the effects. */
export const usualVolumes: Volumes = {
  music: 0.6,
  effects: 0.8,
  isMuted: false,
};

type Store = Pick<Storage, "getItem" | "setItem">;

/**
 * What the player has chosen the last time. Every session of the hub has an
 * address of its own, so browsers only remember it for one session.
 */
export function readVolumes(findStore: () => Store): Volumes {
  try {
    const saved: unknown = JSON.parse(findStore().getItem(key) ?? "null");
    if (typeof saved !== "object" || saved === null) return usualVolumes;
    const { music, effects, isMuted } = saved as Record<string, unknown>;
    return {
      music: isVolume(music) ? music : usualVolumes.music,
      effects: isVolume(effects) ? effects : usualVolumes.effects,
      isMuted: isMuted === true,
    };
  } catch {
    // Some browsers forbid to remember anything, and that must not matter.
    return usualVolumes;
  }
}

export function saveVolumes(volumes: Volumes, findStore: () => Store): void {
  try {
    findStore().setItem(key, JSON.stringify(volumes));
  } catch {
    // Then it is forgotten with the page.
  }
}

function isVolume(value: unknown): value is number {
  return typeof value === "number" && value >= 0 && value <= 1;
}
