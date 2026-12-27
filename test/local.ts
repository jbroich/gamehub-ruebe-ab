import type { StartContest } from "../src/server/contest.ts";
import type { Result } from "../src/server/hub.ts";
import { Session } from "../src/server/session.ts";
import type { View } from "../src/shared/messages.ts";
import { createRandom } from "../src/shared/random.ts";
import { createContests } from "./contests.ts";

const names = ["Mia", "Jonas", "Lena", "Tom", "Ida", "Paul"];

/** A session without any network. Its clock only moves when told to. */
export function startLocalSession({
  players = 2,
  joined = names.slice(0, players),
  seed = 1,
  startContest = createContests().startContest,
}: {
  players?: number;
  /** Everybody who comes before the game starts. The first one is the host. */
  joined?: string[];
  seed?: number;
  startContest?: StartContest;
} = {}) {
  let now = 0;
  const results: Result[] = [];
  const session = new Session({
    participants: names.slice(0, players).map((displayName, position) => ({
      playerId: displayName,
      displayName,
      host: position === 0,
    })),
    now: () => now,
    random: createRandom(seed),
    startContest,
    onResult: (result) => results.push(result),
  });

  function come(playerId: string) {
    session.join(playerId);
    session.connect(playerId);
  }

  function pass(seconds: number) {
    const end = now + seconds * 1000;
    while (now < end) {
      now = Math.min(end, now + 100);
      session.advance();
    }
  }

  function phaseFor<Name extends View["phase"]["name"]>(
    playerId: string,
    name: Name,
  ) {
    const { phase } = session.viewFor(playerId);
    if (phase.name !== name) throw new Error(`The session is ${phase.name}`);
    return phase as Extract<View["phase"], { name: Name }>;
  }

  /** Until the last round is over. Who is there takes what is offered. */
  function playToTheEnd(isDone = () => false) {
    while (session.viewFor("Mia").phase.name === "PLAYING" && !isDone()) {
      for (const playerId of names.slice(0, players)) {
        const { board } = phaseFor(playerId, "PLAYING");
        const [choice] = board.decision?.options ?? [];
        if (!board.decision || choice === undefined) continue;
        const player = session.viewFor(playerId).players.find(({ you }) => you);
        if (player?.present) {
          session.decide(playerId, board.decision.kind, choice);
        }
        if (session.viewFor("Mia").phase.name !== "PLAYING") return;
      }
      pass(0.1);
    }
  }

  for (const playerId of joined) come(playerId);
  return { session, results, come, pass, phaseFor, playToTheEnd };
}
