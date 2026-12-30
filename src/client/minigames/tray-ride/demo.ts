import { iceRamp } from "../../../shared/minigames/ice-ramp.ts";
import { findSide } from "../../../shared/minigames/tray-pilot.ts";
import {
  createTrayRideRules,
  readTray,
  trayRide,
  wayOf,
} from "../../../shared/minigames/tray-ride.ts";
import { idle, type Input, type Pawn } from "../../../shared/movement.ts";
import type { Demo, DemoCaption, DemoRound } from "../minigame.ts";

const star = 0;
/** First everybody looks for the star, and learns what trays do. */
const calmSteps = 110;
/** Nobody wants to watch the whole race, so it begins shortly before the end. */
const startWay = iceRamp.length - 104;
/**
 * By the number of figures. On these ramps, the star flies off once, turns in the
 * air, rams somebody and still wins.
 */
const seeds: Readonly<Record<number, number>> = {
  2: 126,
  3: 337,
  4: 214,
  5: 307,
  6: 229,
};

export const trayRideDemo: Demo = {
  start(figureCount) {
    const seed = seeds[figureCount] ?? 1;
    const { captions, length } = writeCaptions(play(seed, figureCount));
    return { ...play(seed, figureCount), star, captions, length };
  },
};

type Script = Pick<DemoRound, "rules" | "steer">;

/** What has to be told, and when it happens. */
export interface Story {
  readonly crash: number;
  /** When it begins to turn in the air, and lands that well. */
  readonly turn: number;
  readonly ram: number;
  readonly arrival: number;
  readonly hasWon: boolean;
}

export function play(seed: number, figureCount: number): Script {
  const rules = createTrayRideRules(
    // The rules draw nothing but the seed of the ramp.
    { figureCount, random: () => seed / 2 ** 31 },
    startWay,
  );
  const { run } = rules;
  const rows = [
    ...new Set(
      run.ramp.hazards
        .filter(({ way }) => way > startWay + 4)
        .map(({ row }) => row),
    ),
  ];
  const [first] = rows;
  const sides = rules.pawns.map(() => 0);
  let rammedAt = -Infinity;
  /** The more there are, the more of them have to dream. */
  const dreamEvery = figureCount > 4 ? 2 : 3;

  return {
    rules,
    steer: (pawns, step) =>
      pawns.map((me, position): Input => {
        const { place, crash } = readTray(me);
        const isStar = position === star;
        // The others never keep their fingers still.
        const beat = Math.floor((step + 13 * position) / 3);
        const twitch = !isStar && beat % 14 === 0 ? (beat % 28 ? 1 : -1) : 0;
        if (place > 0) return { ...idle, x: twitch };
        if (isStar && !crash && rammedAt < 0 && step > calmSteps) {
          const prey = pawns.find(
            (other, index) => index !== star && isPrey(me, other),
          );
          if (prey) {
            rammedAt = step;
            sides[star] = Math.sign(prey.x - me.x) || 1;
          }
        }
        if (isStar && me.velocityY > 3 && step % 2 === 0) {
          return { ...idle, x: sides[star] ?? 0, jump: true };
        }
        if (isStar && step < rammedAt + 5) {
          return { ...idle, x: sides[star] ?? 0, jump: true };
        }
        // Somebody with a keyboard does not press another key all the time.
        if (step % 5 === position % 5) {
          sides[position] = findSide(run, me, step, {
            sight: 12,
            late: 0,
            errorFor: (row) => {
              // Only the first thing comes as a surprise.
              if (isStar) return row === first ? undefined : 0;
              // The others are not that good, or nobody could show how to win.
              return (row + position) % dreamEvery === 0 ? undefined : 0.3;
            },
          });
        }
        return { ...idle, x: sides[position] || twitch };
      }),
  };
}

/** Plays it once in advance, to find out when something has to be explained. */
export function findStory({ rules, steer }: Script): Story {
  let { pawns } = rules;
  const steps = { crash: 0, turn: 0, ram: 0, arrival: 0 };
  for (let step = 1; !rules.isOver && step < 600; step++) {
    const before = readTray(pawns[star] as Pawn);
    pawns = rules.step(pawns, steer(pawns, step), step);
    const pawn = pawns[star] as Pawn;
    const tray = readTray(pawn);
    if (tray.crash) steps.crash ||= step;
    if (pawns.some(({ shovedBy }) => shovedBy === star)) steps.ram ||= step;
    // Only a turn that ends well is worth a word.
    if (before.hasTurned && !tray.hasTurned && !tray.crash) {
      steps.turn ||= step - trayRide.trick.steps;
    }
    if (tray.place > 0) steps.arrival ||= step;
  }
  return { ...steps, hasWon: rules.rank()[0]?.includes(star) ?? false };
}

function writeCaptions(script: Script): {
  captions: DemoCaption[];
  length: number;
} {
  const { crash, turn, ram, arrival } = findStory(script);
  const captions = [
    { from: 0, text: "Links, rechts: Das Blech rutscht nach" },
    { from: crash - 4, text: "Wer etwas trifft, fliegt vom Blech" },
    { from: turn - 26, text: "Im Sprung drehen: Leertaste gibt Schwung" },
    { from: ram - 6, text: "Rammen wirft andere aus der Spur" },
    { from: arrival - 24, text: "Wer zuerst unten ist, gewinnt" },
  ].toSorted((one, other) => one.from - other.from);
  return { captions, length: arrival + 60 };
}

function isPrey(me: Pawn, other: Pawn): boolean {
  const { reach } = trayRide.ram;
  const [x, way] = [Math.abs(other.x - me.x), wayOf(other) - wayOf(me)];
  const isFree = !readTray(other).crash && other.staggerSteps === 0;
  return isFree && x < reach - 0.8 && x > 0.5 && Math.abs(way) < 0.7;
}
