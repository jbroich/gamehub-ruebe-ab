import { packPawn, type Snapshot } from "../shared/messages.ts";
import type { Room } from "./room.ts";

/** As often as those who play. */
const stepsPerSnapshot = 2;

/** A page that shows a room without a pawn of its own, such as during a duel. */
export class Onlooker {
  readonly room: Room;
  #sentStep = -stepsPerSnapshot;

  constructor(room: Room) {
    this.room = room;
  }

  /** Whoever only watches cannot do anything. */
  receive(): void {}

  close(): void {}

  /** Returns nothing if the page already knows a recent one. */
  takeSnapshot(): Snapshot | undefined {
    const { step, pawns } = this.room;
    if (step - this.#sentStep < stepsPerSnapshot) return undefined;
    this.#sentStep = step;
    return { type: "SNAPSHOT", step, pawns: pawns.map(packPawn) };
  }
}
