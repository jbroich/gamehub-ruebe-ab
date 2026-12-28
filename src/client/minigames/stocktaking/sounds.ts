import {
  findSchedule,
  stocktaking as rules,
} from "../../../shared/minigames/stocktaking.ts";
import type { SoundDesign } from "../../sound/design.ts";
import { tick } from "../../sound/effects/house.ts";
import { materials } from "../../sound/materials.ts";
import type { MinigameSounds } from "../../sound/minigame-sounds.ts";
import type { Stock } from "./stock.ts";

const seconds = rules.shutterSteps / 30;

/** One slat after the other. Up or down, that sounds the same. */
const shutterRattles: SoundDesign = {
  name: "Inventur shutter",
  seconds: seconds + 0.25,
  level: "ACTION",
  build(studio) {
    const slatCount = 9;
    for (let slat = 0; slat < slatCount; slat++) {
      const at = (slat / slatCount) * seconds;
      const pitch = 310 + (slat % 3) * 45;
      studio.strike(materials.sheet, { at, pitch, force: 0.7, ringing: 0.3 });
    }
  },
};

/** Onto the floor of the shelf. From now on, nobody sees anything. */
const shutterLands: SoundDesign = {
  name: "Inventur shutter is down",
  seconds: 0.6,
  level: "EVENT",
  build(studio) {
    studio.strike(materials.sheet, { pitch: 230, force: 1, ringing: 0.8 });
    studio.strike(materials.wood, { pitch: 150, force: 0.9, ringing: 0.5 });
  },
};

/** What happens behind it, nobody wants to have heard either. */
const thiefWorks: SoundDesign = {
  name: "Inventur behind the shutter",
  seconds: 0.4,
  level: "ACTION",
  build(studio) {
    studio.strike(materials.glass, { at: 0, pitch: 880, force: 0.4 });
    studio.strike(materials.wood, { at: 0.12, pitch: 260, force: 0.6 });
    studio.strike(materials.wood, { at: 0.24, pitch: 210, force: 0.8 });
  },
};

export function createStocktakingSounds(stock: Stock): MinigameSounds {
  return {
    designs: [shutterRattles, shutterLands, thiefWorks, tick],

    play(speaker, { now, before }) {
      if (now.phase !== "PLAYING") return;
      const { round } = stock;
      const { closesAt, closedAt, reopensAt, endsAt, leavesAt } =
        findSchedule(round);
      const hasPassed = (step: number) =>
        before.seenStep < step && now.seenStep >= step;
      for (const step of [round.startsAt, closesAt, reopensAt, leavesAt]) {
        if (hasPassed(step)) speaker.play(shutterRattles);
      }
      if (hasPassed(closedAt)) speaker.play(shutterLands);
      if (hasPassed(closedAt + 3)) speaker.play(thiefWorks);
      // The last two seconds to change one's mind.
      for (const left of [60, 45, 30, 15]) {
        if (hasPassed(endsAt - left)) speaker.play(tick);
      }
    },
  };
}
