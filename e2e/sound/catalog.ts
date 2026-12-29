import { minigames as looks } from "../../src/client/minigames/list.ts";
import type { SoundDesign } from "../../src/client/sound/design.ts";
import * as answers from "../../src/client/sound/effects/answers.ts";
import * as board from "../../src/client/sound/effects/board.ts";
import * as finale from "../../src/client/sound/effects/finale.ts";
import * as frame from "../../src/client/sound/effects/frame.ts";
import { hostDesigns } from "../../src/client/sound/effects/host.ts";
import * as house from "../../src/client/sound/effects/house.ts";
import * as moves from "../../src/client/sound/effects/moves.ts";
import { steps } from "../../src/client/sound/effects/steps.ts";
import * as throws from "../../src/client/sound/effects/throws.ts";
import { minigames } from "../../src/server/minigames/list.ts";
import type { Minigame } from "../../src/server/minigames/minigame.ts";
import { createRandom } from "../../src/shared/random.ts";

export interface CatalogEntry {
  readonly group: string;
  readonly design: SoundDesign;
}

const group = (name: string, designs: readonly SoundDesign[]) =>
  designs.map((design) => ({ group: name, design }));

/** What a minigame brings along, in any round of it. */
function designsOf(game: Minigame): readonly SoundDesign[] {
  const figureCount = game.figureCounts[0] ?? 4;
  const { rules } = game.create({ figureCount, random: createRandom(1) });
  const round = looks[game.id]?.start(rules.details, figureCount);
  return round?.sounds?.designs ?? [];
}

const entries: readonly CatalogEntry[] = [
  ...group("house", Object.values(house)),
  ...group("board", Object.values(board)),
  ...group("throws", Object.values(throws)),
  ...group("steps", Object.values(steps)),
  ...group("moves", Object.values(moves)),
  ...group("frame", Object.values(frame)),
  ...group("finale", Object.values(finale)),
  ...group("host", hostDesigns),
  ...group("answers", Object.values(answers)),
  ...minigames.flatMap((game) => group(game.id, designsOf(game))),
];

/** Every effect of the game, also those of minigames that are yet to come. */
export const catalog: readonly CatalogEntry[] = entries.filter(
  // Some games also use what everybody else already has.
  ({ design }, index) =>
    entries.findIndex((entry) => entry.design === design) === index,
);
