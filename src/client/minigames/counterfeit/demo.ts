import {
  type CounterfeitSecrets,
  createCounterfeitRules,
  isSorting,
  type Note,
} from "../../../shared/minigames/counterfeit.ts";
import { idle, type Input, type Pawn } from "../../../shared/movement.ts";
import { createRandom } from "../../../shared/random.ts";
import type { Demo } from "../minigame.ts";

/**
 * How long the star looks at one note after the other, in steps. Everybody who
 * watches has to see as well what is wrong with it.
 */
const looks = [75, 85, 45, 40];
/** The third one goes wrong, on purpose. */
const mistakeAt = 2;
/** The others are faster, or it would be boring. By the order of the seats. */
const slowness = [34, 41, 29, 46, 38];

/** The star sorts a real note, a fake and then one that was too fast. */
export const demo: Demo = {
  start(figureCount, own) {
    const star = Math.max(0, own);
    const rules = createCounterfeitRules({
      figureCount,
      random: createRandom(findSeed(figureCount, star)),
    });
    const [first = 0, second = 0] = looks;
    const noteOf = (position: number) =>
      (rules.privateDetailsFor(position) as CounterfeitSecrets).note;
    const { shownAt = 0 } = noteOf(star) ?? {};
    // A hand, a flip, and there is the next one.
    const pause = 18;
    const fakeAt = shownAt + first + pause;
    const hastyAt = fakeAt + second + pause;

    function decide(position: number, step: number): Input {
      const note = noteOf(position);
      if (!note) return idle;
      const isStar = position === star;
      const seat = (position - star + figureCount) % figureCount;
      const look = isStar
        ? (looks[note.number] ?? 45)
        : (slowness[seat - 1] ?? 40);
      if (step !== note.shownAt + look) return idle;
      const isFake = note.flaw !== undefined;
      const isWrong = isStar
        ? note.number === mistakeAt
        : (note.number + seat) % 6 === 5;
      return { ...idle, x: isFake === isWrong ? 1 : -1 };
    }

    return {
      rules,
      star,
      length: hastyAt + 125,
      captions: [
        { from: 0, text: "Alles wie auf dem Plakat? Echt, nach rechts" },
        { from: fakeAt, text: "Ein Fehler? Falsch, nach links ins Feuer" },
        { from: hastyAt, text: "Und wer zu hastig ist …" },
        { from: hastyAt + 48, text: "… sieht erst mal nichts mehr" },
      ],
      steer: (pawns: readonly Pawn[], step) =>
        pawns.map((pawn, position) =>
          isSorting(pawn) ? idle : decide(position, step),
        ),
    };
  },
};

/** The first note has to be a real one, and the next one an obvious fake. */
function findSeed(figureCount: number, star: number): number {
  for (let seed = 1; seed < 500; seed++) {
    const [first, second] = peek(figureCount, star, seed);
    if (first?.flaw) continue;
    if (second?.flaw === "SEAL" || second?.flaw === "TONGUE") return seed;
  }
  return 1;
}

/** The first two notes of somebody. */
function peek(figureCount: number, position: number, seed: number) {
  const rules = createCounterfeitRules({
    figureCount,
    random: createRandom(seed),
  });
  const notes: Note[] = [];
  let { pawns } = rules;
  for (let step = 1; step < 60 && notes.length < 2; step++) {
    const { note } = rules.privateDetailsFor(position) as CounterfeitSecrets;
    if (note && note.number === notes.length) notes.push(note);
    const isDue = note !== undefined && step > note.shownAt;
    const x = note?.flaw ? -1 : 1;
    pawns = rules.step(
      pawns,
      pawns.map((_, one) =>
        one === position && isDue ? { ...idle, x } : idle,
      ),
      step,
    );
  }
  return notes;
}
