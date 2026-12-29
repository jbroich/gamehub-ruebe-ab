import type { Screen } from "../src/client/connection.ts";
import type { StartContest } from "../src/server/contest.ts";
import type { Controls } from "../src/server/room.ts";
import { Onlooker } from "../src/server/onlooker.ts";
import { createContestStarter } from "../src/server/minigames/starter.ts";
import { Session } from "../src/server/session.ts";
import type { BoardEvent } from "../src/shared/board.ts";
import type { ClientMessage, Snapshot } from "../src/shared/messages.ts";
import { createRandom } from "../src/shared/random.ts";

const you = "you";
/** More often than pawns take steps, like on the server. */
const tickMs = 10;
/** How soon the page learns that something changed, like on the server. */
const updateIntervalMs = 100;

/**
 * Runs the rules of the server inside of the page, for a single person against
 * bots. Takes the place of the connection.
 */
export class LocalServer {
  readonly #session: Session;
  readonly #show: (screen: Screen) => void;
  readonly #ticks: ReturnType<typeof setInterval>;
  #place: Controls | Onlooker | undefined;
  #showSnapshot: ((snapshot: Snapshot) => void) | undefined;
  #events: readonly BoardEvent[] = [];
  #shown = "";
  #shownDetails = "";
  #updatedAt = -Infinity;

  constructor(
    figureCount: number,
    show: (screen: Screen) => void,
    startContest: StartContest = createContestStarter(),
  ) {
    this.#show = show;
    this.#session = new Session({
      participants: [{ playerId: you, displayName: "Boss", host: true }],
      now: () => performance.now(),
      random: createRandom(Math.floor(Math.random() * 2 ** 32)),
      startContest,
      fewestPlayers: 1,
      fewestFigures: figureCount,
      // There is no hub that would want to know.
      onResult: () => {},
    });
    this.#session.join(you);
    this.#session.connect(you);
    this.#ticks = setInterval(() => this.#advance(), tickMs);
    this.#update();
  }

  stop(): void {
    clearInterval(this.#ticks);
  }

  send(message: ClientMessage): void {
    switch (message.type) {
      case "PICK_CHARACTER":
        this.#session.pickCharacter(you, message.character);
        break;
      case "SET_ROUNDS":
        this.#session.setRounds(you, message.rounds);
        break;
      case "SET_TEMPO":
        this.#session.setTempo(you, message.tempo);
        break;
      case "START":
        this.#session.start(you);
        break;
      case "DECIDE":
        this.#session.decide(you, message.kind, message.choice);
        break;
      case "READY":
        this.#session.setReady(you);
        break;
      case "PRACTICE":
        this.#session.setPracticing(you, message.isPracticing);
        break;
      case "INPUT":
        return this.#place?.receive(message);
    }
    this.#update();
  }

  onSnapshot(showSnapshot: (snapshot: Snapshot) => void): () => void {
    this.#showSnapshot = showSnapshot;
    return () => {
      if (this.#showSnapshot === showSnapshot) this.#showSnapshot = undefined;
    };
  }

  #advance(): void {
    this.#session.advance();
    const { room } = this.#session;
    const isNewRoom = room !== this.#place?.room;
    if (isNewRoom) {
      this.#place =
        room &&
        (this.#session.isInRoom(you) ? room.open(you) : new Onlooker(room));
    }
    const isNews = isNewRoom || this.#describeDetails() !== this.#shownDetails;
    const now = performance.now();
    // The page has to know the game and its details before it sees its pawns.
    if (isNews || now - this.#updatedAt >= updateIntervalMs) this.#update();
    const snapshot = this.#place?.takeSnapshot();
    if (snapshot) this.#showSnapshot?.(snapshot);
  }

  #describeDetails(): string {
    const { contestDetails } = this.#session;
    const privateDetails = this.#session.privateDetailsFor(you);
    return JSON.stringify([contestDetails, privateDetails]);
  }

  #update(): void {
    this.#updatedAt = performance.now();
    this.#shownDetails = this.#describeDetails();
    const news = this.#session.takeEvents();
    const view = this.#session.viewFor(you);
    // The remaining time alone is no news, the page counts down on its own.
    const content = JSON.stringify(view, (key, value: unknown) =>
      key === "remainingMs" ? undefined : value,
    );
    if (content === this.#shown && news.length === 0) return;
    this.#shown = content;
    this.#events = [...this.#events, ...news];
    this.#show({
      name: "GAME",
      // A copy, as if it came over the network.
      view: structuredClone(view),
      events: [...this.#events],
      history: this.#events,
      receivedAt: performance.now(),
      connected: true,
    });
  }
}
