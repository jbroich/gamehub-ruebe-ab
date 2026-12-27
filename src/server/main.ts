import { readConfig } from "./config.ts";
import { createGame } from "./game.ts";

const config = readConfig(process.env);
const game = createGame({ config });
await game.listen();
console.log(`Halt die Kresse! listens on port ${config.port}`);
setInterval(() => game.advance(), 100);

for (const signal of ["SIGINT", "SIGTERM"]) {
  // The state only lives in memory, so there is nothing to save.
  process.once(signal, () => process.exit(0));
}
