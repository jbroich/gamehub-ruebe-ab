import type { Minigame } from "./minigame.ts";
import { letGagsRain } from "./gag-games.ts";
import { alleyPainters } from "./alley-painters/alley-painters.ts";
import { barrelHockey } from "./barrel-hockey/barrel-hockey.ts";
import { blackIce } from "./black-ice/black-ice.ts";
import { blackMarket } from "./black-market/black-market.ts";
import { bottleHunt } from "./bottle-hunt/bottle-hunt.ts";
import { bulkyWaste } from "./bulky-waste/bulky-waste.ts";
import { cleaver } from "./cleaver/cleaver.ts";
import { counterfeit } from "./counterfeit/counterfeit.ts";
import { cranePull } from "./crane-pull/crane-pull.ts";
import { crateChain } from "./crate-chain/crate-chain.ts";
import { crateCraze } from "./crate-craze/crate-craze.ts";
import { crosscut } from "./crosscut/crosscut.ts";
import { feint } from "./feint/feint.ts";
import { flySwatter } from "./fly-swatter/fly-swatter.ts";
import { floodlight } from "./floodlight/floodlight.ts";
import { foreman } from "./foreman/foreman.ts";
import { forklift } from "./forklift/forklift.ts";
import { fryingPan } from "./frying-pan/frying-pan.ts";
import { getaway } from "./getaway/getaway.ts";
import { guardDog } from "./guard-dog/guard-dog.ts";
import { hotPotato } from "./hot-potato/hot-potato.ts";
import { juicePress } from "./juice-press/juice-press.ts";
import { kresseSays } from "./kresse-says/kresse-says.ts";
import { lastOrder } from "./last-order/last-order.ts";
import { loadingRamp } from "./loading-ramp/loading-ramp.ts";
import { marketBell } from "./market-bell/market-bell.ts";
import { mole } from "./mole/mole.ts";
import { nightWatchman } from "./night-watchman/night-watchman.ts";
import { onionTears } from "./onion-tears/onion-tears.ts";
import { palletSumo } from "./pallet-sumo/pallet-sumo.ts";
import { peeler } from "./peeler/peeler.ts";
import { pickleJar } from "./pickle-jar/pickle-jar.ts";
import { pipeBurst } from "./pipe-burst/pipe-burst.ts";
import { potatoCannon } from "./potato-cannon/potato-cannon.ts";
import { ratRace } from "./rat-race/rat-race.ts";
import { riggedScales } from "./rigged-scales/rigged-scales.ts";
import { safeCracker } from "./safe-cracker/safe-cracker.ts";
import { sausageRope } from "./sausage-rope/sausage-rope.ts";
import { scrapMagnet } from "./scrap-magnet/scrap-magnet.ts";
import { sewer } from "./sewer/sewer.ts";
import { shortCircuit } from "./short-circuit/short-circuit.ts";
import { shredder } from "./shredder/shredder.ts";
import { smugglerBoat } from "./smuggler-boat/smuggler-boat.ts";
import { stocktaking } from "./stocktaking/stocktaking.ts";
import { undercover } from "./undercover/undercover.ts";
import { trayRide } from "./tray-ride/tray-ride.ts";
import { wobblyStack } from "./wobbly-stack/wobbly-stack.ts";
import { wreckingBall } from "./wrecking-ball/wrecking-ball.ts";

/**
 * By the same names as on the server. A new minigame needs one more line here,
 * and nothing else in the browser.
 */
const games: Readonly<Record<string, Minigame>> = {
  "black-market": blackMarket,
  shredder,
  "pallet-sumo": palletSumo,
  "market-bell": marketBell,
  sewer,
  foreman,
  counterfeit,
  "short-circuit": shortCircuit,
  feint,
  "rat-race": ratRace,
  "crate-craze": crateCraze,
  "wobbly-stack": wobblyStack,
  stocktaking,
  "safe-cracker": safeCracker,
  "night-watchman": nightWatchman,
  "crane-pull": cranePull,
  "rigged-scales": riggedScales,
  peeler,
  "potato-cannon": potatoCannon,
  "black-ice": blackIce,
  "crate-chain": crateChain,
  "scrap-magnet": scrapMagnet,
  forklift,
  "smuggler-boat": smugglerBoat,
  getaway,
  "onion-tears": onionTears,
  crosscut,
  "guard-dog": guardDog,
  "pickle-jar": pickleJar,
  "loading-ramp": loadingRamp,
  "wrecking-ball": wreckingBall,
  "bottle-hunt": bottleHunt,
  "frying-pan": fryingPan,
  "pipe-burst": pipeBurst,
  floodlight,
  "barrel-hockey": barrelHockey,
  "last-order": lastOrder,
  "juice-press": juicePress,
  cleaver,
  mole,
  "hot-potato": hotPotato,
  "sausage-rope": sausageRope,
  "kresse-says": kresseSays,
  undercover,
  "alley-painters": alleyPainters,
  "bulky-waste": bulkyWaste,
  "tray-ride": trayRide,
  "fly-swatter": flySwatter,
};

/** With everything that falls from the sky in some of them. */
export const minigames: Readonly<Record<string, Minigame>> = Object.fromEntries(
  Object.entries(games).map(([id, game]) => [id, letGagsRain(id, game)]),
);
