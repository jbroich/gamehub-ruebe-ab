import type { Minigame } from "./minigame.ts";
import { letGagsRain } from "./gag-games.ts";
import { alleyPainters } from "./alley-painters.ts";
import { barrelHockey } from "./barrel-hockey.ts";
import { blackIce } from "./black-ice.ts";
import { blackMarket } from "./black-market.ts";
import { bottleHunt } from "./bottle-hunt.ts";
import { bulkyWaste } from "./bulky-waste.ts";
import { cleaver } from "./cleaver.ts";
import { counterfeit } from "./counterfeit.ts";
import { cranePull } from "./crane-pull.ts";
import { crateChain } from "./crate-chain.ts";
import { crateCraze } from "./crate-craze.ts";
import { crosscut } from "./crosscut.ts";
import { feint } from "./feint.ts";
import { flySwatter } from "./fly-swatter.ts";
import { floodlight } from "./floodlight.ts";
import { foreman } from "./foreman.ts";
import { forklift } from "./forklift.ts";
import { fryingPan } from "./frying-pan.ts";
import { getaway } from "./getaway.ts";
import { guardDog } from "./guard-dog.ts";
import { hotPotato } from "./hot-potato.ts";
import { juicePress } from "./juice-press.ts";
import { kresseSays } from "./kresse-says.ts";
import { lastOrder } from "./last-order.ts";
import { loadingRamp } from "./loading-ramp.ts";
import { marketBell } from "./market-bell.ts";
import { mole } from "./mole.ts";
import { nightWatchman } from "./night-watchman.ts";
import { onionTears } from "./onion-tears.ts";
import { palletSumo } from "./pallet-sumo.ts";
import { peeler } from "./peeler.ts";
import { pickleJar } from "./pickle-jar.ts";
import { pipeBurst } from "./pipe-burst.ts";
import { potatoCannon } from "./potato-cannon.ts";
import { ratRace } from "./rat-race.ts";
import { riggedScales } from "./rigged-scales.ts";
import { safeCracker } from "./safe-cracker.ts";
import { sausageRope } from "./sausage-rope.ts";
import { scrapMagnet } from "./scrap-magnet.ts";
import { sewer } from "./sewer.ts";
import { shortCircuit } from "./short-circuit.ts";
import { shredder } from "./shredder.ts";
import { smugglerBoat } from "./smuggler-boat.ts";
import { stocktaking } from "./stocktaking.ts";
import { undercover } from "./undercover.ts";
import { trayRide } from "./tray-ride.ts";
import { wobblyStack } from "./wobbly-stack.ts";
import { wreckingBall } from "./wrecking-ball.ts";

/** A new minigame needs one more line here, and nothing else on the server. */
export const minigames: readonly Minigame[] = [
  shredder,
  palletSumo,
  marketBell,
  sewer,
  foreman,
  shortCircuit,
  feint,
  ratRace,
  crateCraze,
  wobblyStack,
  stocktaking,
  counterfeit,
  safeCracker,
  nightWatchman,
  cranePull,
  riggedScales,
  peeler,
  potatoCannon,
  blackIce,
  crateChain,
  scrapMagnet,
  forklift,
  smugglerBoat,
  getaway,
  blackMarket,
  onionTears,
  crosscut,
  guardDog,
  pickleJar,
  loadingRamp,
  wreckingBall,
  bottleHunt,
  fryingPan,
  pipeBurst,
  floodlight,
  barrelHockey,
  lastOrder,
  juicePress,
  cleaver,
  mole,
  hotPotato,
  sausageRope,
  kresseSays,
  undercover,
  alleyPainters,
  bulkyWaste,
  trayRide,
  flySwatter,
].map(letGagsRain);
