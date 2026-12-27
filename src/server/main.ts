import { readConfig } from "./config.ts";
import { createGame } from "./game.ts";
import { createContestStarter } from "./minigames/starter.ts";

const config = readConfig(process.env);
const game = createGame({ config, startContest: createContestStarter() });
await game.listen();
console.log(`Halt die Kresse! listens on port ${config.port}`);
if (config.pace !== 1) {
  console.warn(`Runs ${config.pace} times as fast, which is only for tests`);
}
// Pawns move every 33 ms. Asking more often keeps their steps even.
setInterval(() => game.advance(), 10);

for (const signal of ["SIGINT", "SIGTERM"]) {
  // The state only lives in memory, so there is nothing to save.
  process.once(signal, () => process.exit(0));
}
