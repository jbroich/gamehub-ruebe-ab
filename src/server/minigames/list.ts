import type { Minigame } from "./minigame.ts";
import { shredder } from "./shredder.ts";

/** A new minigame needs one more line here, and nothing else on the server. */
export const minigames: readonly Minigame[] = [shredder];
