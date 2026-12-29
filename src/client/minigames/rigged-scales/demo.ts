import {
  countHeld,
  countResting,
  createRiggedScalesRules,
  findOpening,
  isOpen,
  readPointer,
  type RiggedScalesDetails,
  type ScalesRound,
} from "../../../shared/minigames/rigged-scales.ts";
import { idle } from "../../../shared/movement.ts";
import type { Demo } from "../minigame.ts";

/** Nobody needs a lesson about a scale that tells the truth. */
const lesson: ScalesRound = {
  from: 0,
  target: 800,
  goods: "SAND",
  fault: { kind: "STONE", grams: 200 },
};
/** What the scale of the star shows once enough is on it. */
const goal = lesson.target + 200;
/**
 * When everybody else begins, and when they let go by what they read. The first
 * one forgets the stone.
 */
const habits = [
  { delay: 30, stopsAt: 800 },
  { delay: 8, stopsAt: 920 },
  { delay: 20, stopsAt: 1130 },
  { delay: 14, stopsAt: 870 },
  { delay: 36, stopsAt: 1060 },
] as const;

export const riggedScalesDemo: Demo = {
  start(figureCount, own) {
    const rules = createRiggedScalesRules({ figureCount, random: () => 0 }, [
      lesson,
    ]);
    const star = Math.max(0, own);
    const opensAt = findOpening(lesson);
    return {
      rules,
      star,
      // Long enough to read the bill.
      length: 332,
      captions: [
        { from: 0, text: "Gesucht: 800 g. Der Stein wiegt 200 g" },
        { from: 58, text: "Die Waage zeigt also erst bei 1000 g genug" },
        { from: opensAt - 4, text: "Halten, bis der Zeiger zur Fahne kommt" },
        { from: opensAt + 78, text: "Loslassen!" },
        { from: opensAt + 122, text: "Am nächsten dran: ein Punkt" },
      ],
      steer: (pawns, step) =>
        pawns.map((pawn, position) => {
          const { rounds } = rules.details as RiggedScalesDetails;
          const round = rounds.at(-1);
          const other = position < star ? position : position - 1;
          const { delay, stopsAt } =
            position === star
              ? { delay: 0, stopsAt: goal - 10 }
              : (habits[other] ?? habits[0]);
          const isTime = step >= opensAt + 4 + delay;
          if (!round || !isTime || !isOpen(round, step)) return idle;
          if (countResting(pawn) > 0) return idle;
          const isEnough =
            countHeld(pawn) > 0 && readPointer(pawn, round) >= stopsAt;
          return { ...idle, jump: !isEnough };
        }),
    };
  },
};
