import type { BoardEvent } from "../../shared/board.ts";

/** What somebody may be remembered for. */
interface Habit {
  /** From how often on it is worth a word. */
  readonly from: number;
  /** The higher, the funnier. Compares habits that are equally remarkable. */
  readonly spice: number;
  /** Does not know who is a he or a she, so it goes without any of these. */
  readonly tell: (count: number) => string;
}

/** "Einmal", but "3-mal" */
const times = (count: number) => (count === 1 ? "Einmal" : `${count}-mal`);
const choose = (count: number, one: string, several: string) =>
  count === 1 ? one : several.replace("{n}", String(count));

const habits = {
  TRAPPED: {
    from: 1,
    spice: 1.3,
    tell: (count) => `${times(count)} in die Falle getappt. Plumps.`,
  },
  ROBBED: {
    from: 1,
    spice: 1.3,
    tell: (count) =>
      choose(
        count,
        "Ein Revier geklaut bekommen. Tat gar nicht weh.",
        "{n} Reviere geklaut bekommen. Tag der offenen Tür.",
      ),
  },
  THEFTS: {
    from: 1,
    spice: 1.3,
    tell: (count) =>
      choose(
        count,
        "Ein Revier geklaut und nicht mal rot geworden.",
        "{n} Reviere geklaut und nicht mal rot geworden.",
      ),
  },
  TOLL: {
    from: 4,
    spice: 1,
    tell: (count) => `${count} Kohle Wegzoll geblecht. Die anderen danken.`,
  },
  UNPAID: {
    from: 1,
    spice: 1.5,
    tell: (count) => `${times(count)} blank durch fremdes Revier. Frech.`,
  },
  ONES: {
    from: 3,
    spice: 1.1,
    tell: (count) => `${times(count)} die 1 genommen. Immer mit der Ruhe.`,
  },
  SIXES: {
    from: 3,
    spice: 0.9,
    tell: (count) => `${times(count)} die 6 genommen. Hatte es eilig.`,
  },
  LAST_PLACES: {
    from: 2,
    spice: 1.2,
    tell: (count) => `${times(count)} letzter Platz im Minispiel. Respekt.`,
  },
  WINS: {
    from: 2,
    spice: 1,
    tell: (count) => `${count} Spiele gewonnen. Heimlich geübt, ganz klar.`,
  },
  DUELS_LOST: {
    from: 1,
    spice: 1.4,
    tell: (count) =>
      choose(
        count,
        "Ein Duell verloren. Große Klappe, kleine Fäuste.",
        "{n} Duelle verloren. Große Klappe, kleine Fäuste.",
      ),
  },
  DUELS_WON: {
    from: 1,
    spice: 1.2,
    tell: (count) =>
      choose(
        count,
        "Ein Duell gewonnen. Bitte nicht ansprechen.",
        "{n} Duelle gewonnen. Bitte nicht ansprechen.",
      ),
  },
  DUELS_REFUSED: {
    from: 1,
    spice: 1.3,
    tell: (count) => `${times(count)} vor einem Duell gekniffen. Hühnersuppe.`,
  },
  SHOPPING: {
    from: 2,
    spice: 0.9,
    tell: (count) => `${count} Sachen bei Rettich gekauft. Garantie: keine.`,
  },
  GLUED: {
    from: 1,
    spice: 1.4,
    tell: (count) => `${times(count)} am Boden festgeklebt. Sehr anhänglich.`,
  },
  GLUING: {
    from: 1,
    spice: 1.3,
    tell: (count) => `${times(count)} wen festgeklebt. So findet man Freunde.`,
  },
  STEALING: {
    from: 1,
    spice: 1.4,
    tell: (count) => `${count} Kohle geklaut. Lange Finger, kurze Skrupel.`,
  },
  SLIPPED: {
    from: 1,
    spice: 1.5,
    tell: (count) =>
      `${times(count)} auf Seife ausgerutscht. Frisch gewaschen.`,
  },
  BETS_WON: {
    from: 1,
    spice: 1.4,
    tell: (count) =>
      choose(
        count,
        "Eine Wette gewonnen. Riecher oder Bestechung.",
        "{n} Wetten gewonnen. Riecher oder Bestechung.",
      ),
  },
  TOWERS: {
    from: 1,
    spice: 1,
    tell: (count) =>
      choose(
        count,
        "Einen Wachturm gebaut. Vertraut hier keinem.",
        "{n} Wachtürme gebaut. Vertraut hier keinem.",
      ),
  },
  FOUND: {
    from: 6,
    spice: 0.8,
    tell: (count) => `${count} Kohle im Dreck gefunden. Augen auf!`,
  },
  STEPS: {
    from: 0,
    spice: 0.6,
    tell: (count) =>
      choose(
        count,
        "Ein einziges Feld gelatscht. Schont die Schuhe.",
        "{n} Felder gelatscht. Die Schuhe sind durch.",
      ),
  },
} as const satisfies Record<string, Habit>;

type HabitName = keyof typeof habits;
const habitNames = Object.keys(habits) as HabitName[];

type Counts = Record<HabitName, number>;

function countHabits(
  history: readonly BoardEvent[],
  figureCount: number,
): Counts[] {
  const all = Array.from(
    { length: figureCount },
    () => Object.fromEntries(habitNames.map((name) => [name, 0])) as Counts,
  );
  const add = (figure: number, name: HabitName, amount = 1) => {
    const counts = all[figure];
    if (counts) counts[name] += amount;
  };
  /** In a stew, half of everybody is last, so that says nothing. */
  let isForAll = false;
  let paid: { figure: number; placement: number }[] = [];
  for (const event of history) {
    switch (event.type) {
      case "TRAPPED":
        add(event.figure, "TRAPPED");
        break;
      case "TURF_TAKEN_OVER":
        add(event.figure, "THEFTS");
        add(event.previousOwner, "ROBBED");
        break;
      case "TOLL_PAID":
        if (event.amount > 0) add(event.figure, "TOLL", event.amount);
        else add(event.figure, "UNPAID");
        break;
      case "PICKED":
        if (event.die === 1) add(event.figure, "ONES");
        if (event.die === 6) add(event.figure, "SIXES");
        break;
      case "MINIGAME_STARTED":
        isForAll = true;
        paid = [];
        break;
      case "STEW_STARTED":
        isForAll = false;
        break;
      case "PAID_OUT": {
        if (event.placement === 1) add(event.figure, "WINS");
        paid.push(event);
        if (!isForAll || paid.length < figureCount) break;
        const last = Math.max(...paid.map(({ placement }) => placement));
        for (const { figure, placement } of paid) {
          if (placement === last && last > 1) add(figure, "LAST_PLACES");
        }
        break;
      }
      case "DUEL_WON":
        add(event.winner, "DUELS_WON");
        add(event.loser, "DUELS_LOST");
        break;
      case "PASSED":
        if (event.kind === "DUEL") add(event.figure, "DUELS_REFUSED");
        break;
      case "ITEM_BOUGHT":
        add(event.figure, "SHOPPING");
        break;
      case "GLUE_SPILLED":
        add(event.figure, "GLUING");
        add(event.other, "GLUED");
        break;
      case "CASH_STOLEN":
        add(event.figure, "STEALING", event.amount);
        break;
      case "SOAP_SLIPPED":
        add(event.figure, "SLIPPED");
        break;
      case "BET_WON":
        add(event.figure, "BETS_WON");
        break;
      case "TURF_EXTENDED":
        add(event.figure, "TOWERS");
        break;
      case "CASH_FOUND":
      case "STEW_LEFTOVERS":
        add(event.figure, "FOUND", event.amount);
        break;
      case "STEPPED":
        add(event.figure, "STEPS");
        break;
    }
  }
  return all;
}

/**
 * One thing about everybody that really happened, by the number of the figure:
 * whatever they did more often than all the others. Nobody gets the same as
 * somebody else, as long as there is something else to tell.
 * @param history Everything since the beginning of the session.
 */
export function findFacts(
  history: readonly BoardEvent[],
  figureCount: number,
): string[] {
  const all = countHabits(history, figureCount);
  const candidates = all
    .flatMap((counts, figure) =>
      habitNames.map((name) => {
        const others = all.filter((other) => other !== counts);
        const sum = others.reduce((total, other) => total + other[name], 0);
        const usual = sum / Math.max(1, others.length);
        const { spice, from } = habits[name];
        const count = counts[name];
        return {
          figure,
          name,
          count,
          isWorthIt: count >= from,
          score: (spice * count) / (usual + Math.max(1, from) / 2),
        };
      }),
    )
    .filter(({ isWorthIt }) => isWorthIt)
    .toSorted((one, other) => other.score - one.score);
  const facts = new Map<number, string>();
  const told = new Set<HabitName>();
  for (const { figure, name, count } of candidates) {
    if (facts.has(figure) || told.has(name)) continue;
    facts.set(figure, habits[name].tell(count));
    told.add(name);
  }
  return all.map(
    (counts, figure) => facts.get(figure) ?? habits.STEPS.tell(counts.STEPS),
  );
}
