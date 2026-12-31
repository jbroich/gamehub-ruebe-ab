# How to Add a Minigame

A minigame brings its rules, its bot, its texts and its scene. Everything else is the same for all of them: explanation, countdown, sending keys, prediction, names, ranking, payout. The board and other minigames stay untouched.

Two to six figures take part. Never assume a number: there are as many pawns as `figureCount` says, and lanes, places and cameras follow from it. The rules only know positions, from 0 to `figureCount - 1`. A **figure** is a seat at the board, a **character** is who of the gang sits there. Only looks may depend on the character.

## Rules: `src/shared/minigames/<game>.ts`

A function that takes `{ figureCount, random }` and returns `MinigameRules`: where the pawns wait, `step` to move them, `isOver` and `rank()`. Browsers run the same `step` ahead of the server. So whatever moves by itself follows from the number of the step and from `details`, which every page gets. Put a seed in there instead of positions, unless it helps to know the future, and nothing a player must not know. Whoever is out falls below 0, then every page knows without a message. Somebody may also come back.

`details` may change at any time. Pages get them before the pawns of the same step, so an entry with a step in it appears exactly then. Only add it once it may be known: whatever is sent early can be read early.

What players change for everybody, such as a crate that somebody drops, belongs into `details` together with its step. Only `step` on the server adds it, and the `move` of the pages reads it. It reaches the pages a moment late, so let it begin slowly, and nobody notices. Schichtleiter shows how.

What several games need is already there: `track.ts` has something that gets faster and faster, crates and barrels, and the ranking for games in which the last one wins. `circle.ts` is for round floors, `createRoundShot` shows them.

**Shoving** comes with `movePawns` and needs nothing from a game. A press that is a bit too early waits, whoever has nobody in front turns to the closest one in reach, and both stand still for two steps after a hit. The one who was hit has `shovedBy` as long as they stagger, `findShover` tells it once, and `ShoveWatch` remembers it for later. The picture gets a star, a lunge and a stroke for a miss from the frame. If a game only moves some of its pawns, or changes their order, it has to pass their positions as the last argument of `movePawns`, or the star appears at somebody else. In a crowd, nobody has an advantage by their position.

**Reactions:** who was faster must not depend on the connection. Show a signal when `moment.seenStep` reaches its step, not `moment.step`. In the rules, `input.seenStep` says what was on the screen when the key went down, with fractions, and the server has already checked that it is plausible. Compare those instead of the steps in which the inputs arrive, and wait with a decision until both have seen enough. Bots have no `seenStep`, unless they set it to be more exact than a step. Marktglocke shows how, and `Sight` in `sight.ts` remembers up to which step everybody has seen everything.

**Secrets:** what only one player may know comes from `privateDetailsFor(position)`. It reaches nobody but that page, whoever watches gets nothing. Everything else is public, and so is its timing: `details` may say *that* somebody has decided, but it has to look the same whatever they decided, until everything is revealed. The same goes for the pawns, so nobody may move because of a secret. Write a test that plays the same round with different secrets and compares what the others get, as in `test/private-details.test.ts`. Nothing public may come from the same `random` as a secret that is still to be drawn, because whoever tries out all of its states finds the rest.

**Who is who:** if nobody may know which figure belongs to whom, the room gets more pawns than there are players. The first ones are the players as everybody may see them. As long as nobody may, they wait behind the camera, where the frame draws neither a name nor a ring. After them comes the crowd, in an order that says nothing, and only the private details tell a page which body is its own. With `guessInput`, that one is moved ahead of the server like any own pawn, and `arrange` puts the own pawn there on the own page. Untergetaucht does all of that, and its tests let the same game run twice with other players in the same bodies.

**News from the future:** the server is ahead of the picture: when a page hears how something ended, `details` and the private ones already belong to what comes next. Until `moment.seenStep` gets there, keep showing what was, or a gauge gives the end away and things vanish for a moment (see `findPendingSale` in Schwarzmarkt).

**The start:** the frame explains the game until all players have pressed that they are ready. A game does not have to care, it begins with step 1 for everybody at the same time.

**Vehicles:** `src/shared/vehicle.ts` steers, drifts, jumps and crashes. A pawn on a vehicle is where it sits and looks where the vehicle goes. What else its game has to know goes into `ride`: quantities into the gauges, which pages show evenly, and everything else into the marks. Gauges glide to a correction for a third of a second. Whatever somebody has to react to faster than that belongs into the marks as well, as in Baumsäge. That includes the keys that are down (`packKeys`), because every step has to follow from the pawns alone. If several share a vehicle, the first one of them carries it.

**Things that slide, fly and bounce** move by `loose-things.ts`. Only tell in `details` in which step something took off and how, then every page calculates the same way for it. `throwAt` finds the throw that lands at a place after so many steps, `predictPath` and `predictRest` say where something will be. If things push each other, keep them in a `Timeline`: news from the server may change the past, and it calculates everything after that once more. Whatever can hit somebody has to be known half a second before, because the own pawn is shown ahead of the others. What flies from one figure to another is drawn with `findJourneyStep`, so that it leaves and arrives when both of them see it. With `join`, a round learns which pawn is the own one. What players did is kept in an `EventLog`: a page adds what its own player does as a guess, until the server says the same.

**Room for six:** on the field of four, six are a crowd. `growField` in `field-size.ts` gives five a quarter and six half as much area again, and `findGrowth` the same as factors, also for round floors. Use nothing else, so that all games feel alike. A field gets wider rather than deeper, because the picture is wide, too. `stepBack` moves a shot of the camera away by a factor if something is still cut off. There has to be more to fight for as well: with one goal, a larger field only makes the way longer.

**Duels** are for exactly two. The first one stands on the left, like its card. The frame gives them a shorter explanation and ranking, so one sentence and the keys have to be enough. Aim for half a minute of playing, never less than 15 seconds and hardly ever more than 45. That time must not come from waiting: a duel has several rounds with a score, the first one is the calmest, and no single accident decides. There is always a winner, also in `rank()` if the safety net of all games ends it. `src/shared/minigames/duel.ts` has what they share, such as `duelPace` for the time between two rounds and after the last one.

Between two rounds, `readBreak` says what the frame writes on its sign: who got the point, why in one short sentence, and what comes next. `describeRoundEnd` in `duel-words.ts` does that for every duel with points. Meanwhile, `performRoundEnd` lets the winner cheer and the other one sulk, and the rules bring both back to their places. `isDecisive` tells the frame that the next point can end it, for the sign and the music. A bot that only sees everything late, as in Palettensumo, does not get `shoveLikePeople` on top, or it reacts twice as late as a person.

`test/duel-length.test.ts` measures all duels. Also play somebody with 0.35 seconds of reaction against an average bot, who should win about half.

 If the keys depend on the side somebody stands on, such as towards the opponent, say with `positions` of a `KeyHelp` whom they are for, as in Finte.

**Teams:** the order of the pawns decides. For `UNEVEN_TEAMS`, the first `countSmallerTeam(figureCount)` positions are the smaller team: one against three, or two against four. For `EVEN_TEAMS`, the first half plays against the second one. Who gets which position is not up to the game: the starter changes it, so that everybody gets into the smaller team over a session. `rank()` returns one group per team, the winners first, or a single group for a draw.

**Secret teams:** everybody sees the order of the pawns, so a game in which nobody may know who is on which side draws the teams itself and says `hasSecretTeams` on the server. Then the order is just the one at the board. Tell the own side in the private details, make the page look the same for both, and leave out `teams` of the round until it is over, because cards, names and ranking show them. Maulwurf does all of that, and its tests play the same round with somebody else as the mole and compare everything that is public.

Everybody of the winning team gets 5 cash and everybody of the losing one 1, whatever their size. So it is only fair if both sides win about equally often: let the bots play a few hundred rounds, the smaller team has to win between 40 and 60 % of them. A session only ever has four or six figures, because bots fill up. A game with teams may leave out all other numbers, there are enough games for everyone.

## Server: `src/server/minigames/<game>.ts`

The `id`, the `kind` (`EVERYONE`, `EVEN_TEAMS`, `UNEVEN_TEAMS` or `DUEL`), the `figureCounts` it works with, and a bot that steers with nothing but the keys. Then one line in `list.ts`.

`playWithBots` in `test/play-with-bots.ts` plays a whole round, which is all it takes to find out how long a game lasts and who wins how often.

If a bot shoves, wrap it in `shoveLikePeople` from `bot-shove.ts`. The bot only says when it would like to. The wrapper lets it react after a third of a second, hesitate, miss, and leave whoever was just shoved alone for a while.

A bot must not know more than a player in its place. In games with secrets, give it `observeFrom(rules, position)` instead of the rules, and prove in a test that it does the same whatever the others hide.

## Gags: shoving is not enough

On 2026-12-31, the owner found that in too many games, shoving was all that anybody could do to anybody. So gags fall into some of them, on a parachute: a boxing glove on a spring, a bucket for somebody else's head, beans, chili and manure. Whoever picks one up uses it with the key for shoving, or it works at once, so nobody has to learn another key.

A game gets them with one line in `src/shared/minigames/gag-fields.ts` that says where they may land. Its rules know nothing about it: `movement.ts` does what a gag does to a pawn, see `gags.ts`, so a game notices a punch like any other shove. `gag-rain.ts` lets them fall and adds them to `details` as `gags`, and both `list.ts` wrap the game with bots that use them, the scene, the flat picture, the sounds and the news. Tests of a single game do not see any of that, because they create it without the list. Do not let them fall into duels, or into games in which one shove from far away decides everything.

## Texts: `src/client/minigames/<game>/<game>.ts`

A `Minigame` object, and one line in `list.ts` with the same `id`. `start` gets `details`, and the private ones if this page has any, and returns the round: the `move` of the rules, the large number at the top right, a few words per player, and `teams` if there are any. If a game is decided in rounds, `tellNews` says who won the last one. `describeTag` writes a few characters above somebody's name, such as a bid that everybody may see now. `CardNote` is a component below the words on a card, for signs such as what somebody did in every round so far. `Overlay` is a component of your own above the picture, for whatever has to be read, such as a choice between several things. It hides during the explanation and the ranking, because their panels cover the left side. If something carries the pawns, `adjust` moves the others along, because they are shown in the past (see `ride.ts`).

Games with vehicles bring `guessInput`, usually the keys from the marks. Then a page shows everybody at the moment of its own pawn instead of in the past, guesses what the others do and glides to where they really are. So two can steer the same boat without ever seeing it jump, see `test/crew.test.ts`. `arrange` puts everybody back onto their seats after that.

Each `Team` has a name, its positions, and its own `task` and `keys`. The explanation shows the own side with its keys and says what the other one is up to, cards and ranking name both sides. Leave `keys` of the minigame empty then, unless both sides use the same ones. Teams differ in light and dark everywhere, never in color alone: the first one is light and plain, the second one dark and striped, see `team-looks.ts`. With `teams`, everybody gets a ring below the feet and a scarf in these colors. If a game already dresses them, its scenery says `hasOwnTeamWear`, and `hasOwnTeamRings` for whoever does not stand on the ground, such as on a forklift.

It also needs a `flatPicture`, drawn from above on a simple canvas. Computers without a graphics card get it automatically. `drawFlatPawn` draws the figures.

## Feedback: whatever happens has an answer

Nobody may have to guess whether something has worked. A round only says what is going on, and the frame does the rest, in the scene as well as in the flat picture:

| Part of the round | What the frame makes of it |
|---|---|
| `readScore` | A large number on every card, with a bar if there is a `goal`, and a crown for whoever is ahead alone. Every change flies up at the figure and into its card, with a sound. In games with `teams`, both scores stand at the top against each other |
| `findHappenings` | `TAKE` sparkles, `BRING` is ticked off, `HIT` is a star, with `by` right where both of them touch, `LOSE` is crossed out and falls down, `WARN` is a sign. Each has its sound, and the picture shakes if it was the own figure |
| `findTarget` | An arrow for the first six seconds, and again for whoever has achieved nothing for nine |

- Both read the same `Moment` as everything else. Use `seenStep` for what the others do and `step` for the own figure, or a number changes before anybody can see why.
- A score changes in steps that are worth telling, not a little in every frame. Points that come within half a second add up in a single number. If the points of a team belong to somebody, report a happening with their `position` at the same time, and they fly up there.
- A happening is told once. Compare `moment` with `before`, or remember what was already told. Warn again only after the danger was really over.
- Whoever has to be told something in words gets a `text` of at most ten characters.
- Shoves that meet somebody are answered in every game, without doing anything for it. That is found out from the pawns alone, so it only works if the hit follows at once. If the rules decide later who was hit, like the umpire of Marktglocke, the game has to report the `HIT` itself. Nobody gets two stars for the same blow.
- `Alarm` warns once and again only after the danger was over, `findFalls` tells who has just gone down.
- `watchGame` in `test/watch-game.ts` plays whole games among bots and collects everything the frame tells a page. Compare that with the ranking: whoever wins must not have the smaller number.
- `Outlived` is the score for games in which the last one wins, `answer-looks.ts` has all shapes.

## The End: nothing to do

Every game ends in the same way, and none of them has to know about it. Once the rules have decided, the picture goes on in slow motion below a large "Schluss!", a shutter comes down, and behind it is the stage of the winner: `src/client/scene/finale`. It is part of the scene of the game and uses its figures, so whoever is black with soot stays that way. `src/client/minigames/finale` has everything that is written above it, and `plan.ts` says when what happens, for the picture, the texts and the sounds alike.

- The scenery never sees the phase `RANKING` on the page, only the last moments as `PLAYING`. Single pictures and tests still get it.
- `verdicts.winner` stands below the name of the winner in large letters, so it has to make sense there, for a team as well.
- The server sends `prizes` with the ranking. One coin that flies is worth exactly one.

`e2e/scene/finale.html` shows the stage without a game, and `e2e/feet.spec.ts` measures there whether everybody stands on something.

## Example: `src/client/minigames/<game>/demo.ts`

**Practicing** works for every game without any help: the page runs its rules and its bot from `src/server` itself, see `src/client/practice`. So neither of them may need anything of Node.js. Enter and Escape belong to the page there, so no game uses them.

While a game is explained, the page shows it on an old television, again and again: the real scene, with rules of its own. Next to it are only `title`, `goal` and `explanation`, in games with teams also the task of the own side. Nobody reads more than that, so whatever matters has to be **seen**.

`demo.start(figureCount, own)` returns a `DemoRound`: `rules` with a fixed seed, `steer` for everybody, the `star` whose keys are shown, `length` and `captions`. `shredder/demo.ts` and `pallet-sumo/demo.ts` are examples.

- **Tell the point of the game within ten seconds:** do it right once, be hit or fail once, and show how it is won. The first two seconds are calm, because everybody looks for the star first.
- **The star only uses what the keyboard can do**, so directions are -1, 0 or 1. Every key the game names is pressed at least once. The keys light up by themselves, so no caption has to name them. While the star waits, it stands still, or keys light up that mean nothing. Let the others shift from one foot to the other.
- **The star has the same job as whoever watches.** With teams or jobs, choose it by `own`. The frame puts the character of the player into its place.
- **React instead of counting steps** wherever you can: jump when the crate is close, shove when somebody is in reach. Then it still works after somebody has changed a number of the rules. If chance decides, look for a good seed with a small script, one for each number of figures if necessary.
- **Captions** say what happens right now and why, in at most 45 characters. Each one stays for at least 1.4 seconds. They cover the same lowest seventh of the picture as the cards do in the game.
- If the rules are over before the example is, everybody cheers and sulks until `length`, like in the game. That is a good ending.
- `keys` are drawn, so they have to be keys: `WASD oder Pfeile`, `A, D oder ←, →`, `S oder ↓`, `Leertaste`, `Umschalt oder J`, and after any of them `halten`. At most three, with a meaning of two or three words. On phones, the same lines become the stick and the buttons, and the meaning up to its first comma is the label, so no word may be longer than eleven letters. If two directions at once are wrong, say `isStraight`, as in Kresse sagt.

`test/demos.test.ts` checks all of that for every game with a demo. To see it: `npx vite e2e/scene`, then `/minigame.html?game=<id>&figures=6`. In a browser without a graphics card, the same example plays in the flat picture.

For the scene, an example looks like a game that is running: `phase` is `PLAYING`. It is built anew for every repetition, so it does not have to be able to go back in time. What is only right for the explanation, such as a shot with room for a panel on the left, is still used by games without a demo, and disappears with the last one of them.

## Scene: `src/client/scene/<game>/`

A function that gets a `Workshop` and returns the `Scenery`:

| Part | What for |
|---|---|
| `objects` | Everything visible except the figures. Build it with `addThing` and `addPart`, then bake it once |
| `shotFor` | Where the camera stands in each phase. The explanation and the ranking cover the left side |
| `advance` | Moves everything for the current `Moment`. Use `moment.step`, or `moment.seenStep` for what somebody has to react to, never a clock of your own |
| `groundBelow` | How high the marker of the own figure lies. Without it, on whatever the pawn stands on, or stood on before it jumped |
| `dress` | Puts something onto a figure or into its hands, once it is where it belongs |
| `raiseTag` | How much higher the name hangs, for whoever holds something above their head |
| `takeOut` | How somebody leaves who is out. Without it, they fall |
| `performFor` | What somebody does whose pawn alone does not tell, such as `SURF`, `DUCK`, `SHOCK`, `LISTEN`, `SNEAK`, `REACH`, `SAW`, `PUSH`, or `HAUL` on a rope that hangs at its `ropePlaces`, `heading` for where they look, and `tilt` for how far they lean with what they stand on. Nothing for everybody who just walks, jumps and shoves |
| `coatFor` | What somebody is covered in, such as soot or paint |
| `direct` | Moves a figure itself, instead of letting it follow its pawn. For seats on something that moves (`RIDE`, `DRIVE`, `ROW`, see `seatHeightOf`), and if everything is decided at once and secretly, so that the scene shows afterwards how it went, as in Finte. Returns whether it did |
| `turnToCamera` | By which angle everybody turns the face to the camera while looking to the side. 0.6 is a good value for two who face each other |

- Whatever leans, swings or falls for longer than a moment has to follow from `details` on both sides. `Math.sin` differs in its last digit from browser to browser, `trigonometry.ts` does not.
- `Pieces` holds many small things that move on their own and still need a single draw call. Create all of them in advance and hide what is not needed.
- The own figure gets a light rim, a thick ring that shimmers through whatever is in front of it, and "Du" on top of everything. Nothing of that needs any work, but keep the same spot free of other bright rings.
- `minigameScale` makes everybody about as wide as their body in the rules, half a meter around the center. Never show a figure in another size, or hits look wrong.
- Whatever comes from outside of the picture has to be announced a second before it matters. Write a test for that, as in `test/scene/shredder-view.test.ts`.
- Words in the scene must not depend on a font, or the reference picture looks different on every computer. `market-bell/lettering.ts` cuts them out of paper.
- The cards cover the lowest seventh of the picture, the title the upper left and the large number the upper right corner. `camera.project` tells where something appears, so a test can prove that everybody stays in between, as in `test/scene/foreman-view.test.ts`.
- A decal shows the shadows and lines of what is below it. A window or a lamp that shines by itself is a part with `flat` paint instead.
- `scene/minigame/` has crates, barrels, belts and lamps for any hall.
- The scenery is freed with the scene. Every minigame has its own graphics context and leaves nothing behind.

## Sound: `src/client/minigames/<game>/sounds.ts`

Every game already has a countdown, a start signal, steps, jumps, landings, shoves, exits and a result. They come from the frame, follow the pawns and need nothing from you. Whatever only your game has goes into `sounds` of the round, a `MinigameSounds`:

```ts
const doorbell: SoundDesign = {
  name: "doorbell",
  seconds: 1.4,
  level: "EVENT",
  build(studio) {
    studio.strike(materials.bell, { pitch: 660 });
  },
};

const sounds: MinigameSounds = {
  designs: [doorbell],
  play(speaker, { now, before }) {
    if (hasPassed(ringsAt, before.seenStep, now.seenStep)) {
      speaker.play(doorbell, { pan: panOf(doorX, halfWidth) });
    }
  },
};
```

- `play` is called for every frame, with the scene and without it. Compare `now` with `before` to find out what has just happened. It gets the same `Moment` as the picture, and that is the rule for all sounds: **whoever listens must not know more, or earlier, than whoever looks.** So whatever somebody has to react to sounds at its `seenStep`, and a secret that is not on the page cannot be heard, either. Not even the own one may be heard: the others may sit in the same room. The other way round, nobody must need the sound: whatever can be heard is also to be seen, even in a game that is played by ear.
- `speaker.play(design, { volume, pan, pitch, delay })` plays a sound once. `pan` goes from -1, left, to 1, right.
- `speaker.keep(design, { volume, pan, pitch, voice })` is for a design with `isLoop`: it sounds as long as you call it for every frame, and nobody has to stop it. Several at once, such as an engine for everybody, need a `voice` each.
- `designs` lists everything you play. It is recorded while the game is explained.
- The music is not chosen here, but with one line in `src/client/sound/music/moods.ts`: which mood fits, and in which step the game is over at the latest. Games in which everybody has to listen closely have none. See [music.md](music.md).
- `hasSteps: false` is for pawns that move without walking, a function decides it for every position.
- `findPan` says where a pawn is to be heard, if the camera moves along or the picture is wider than sixteen meters.

**A design** is code that puts a sound together in a `Studio`, out of `tone`, `noise` and `strike` with something from `materials`: wood, barrel, sheet, iron, glass, coin, bell, crackedBell, bone, body. `filter`, `dirt`, `flutter` and `fader` change whatever goes `into` them. `players.ts` blows a horn and squeezes an accordion. What several games need already exists in `src/client/sound/effects`: belts, crates, barrels and fridges in `goods.ts`, splashes in `water.ts`, a ticking clock in `house.ts`. Choose a `level` instead of a volume: every recording is measured and brought to the same loudness, never clips and never clicks. No audio files, no speech, and nothing that sounds like an existing game.

**You cannot hear it, but you can measure it:** `node e2e/sound/render-sounds.ts <folder> doorbell` writes a WAV file and a picture with the waveform and the frequencies, and lists the numbers. `e2e/sound.spec.ts` checks the same for all sounds, also for yours. Laptops play next to nothing below 200 hertz, so a deep sound also needs something above that.

`test/sound/fake-audio.ts` has a `FakeSpeaker` for tests of what sounds when, and `listen-to-game.ts` next to it shows a game one moment after the other. `market-bell/sounds.ts` is a short example, `shredder/sounds.ts` one with loops and crates.

## Try It

`npx vite e2e/scene` serves the minigame at `/minigame.html?game=<id>&figures=6`, against bots and without hub, board and server. `you=-1` only watches, like everybody else during a duel. With `autoplay`, a bot presses your keys. All the others, such as `characters`, `seed`, `skip` and `teams`, are explained in `e2e/scene/minigame.tsx`.

**The reference picture:** describe a round that always runs the same way in `e2e/scene/examples/<game>.ts`, add one line in `list.ts` next to it, and `e2e/scene.spec.ts` compares it from then on. `node e2e/scene/render-minigame.ts <game>` renders the reference, the same command with a folder, a size and some steps shows any other moment.

**Feet on the ground:** `e2e/feet.spec.ts` plays the same round without drawing it, and once more with everybody hitting the keys like a monkey. It measures the gap between the boots of whoever stands and the triangles below them. A pawn whose `velocityY` is 0 stands, however high that is, so ramps, walls and crates need nothing but the right `y`. Whoever places a figure on their own, in `direct`, has to get the height right.

**Helpers for tests:** `test/duel.ts` plays duels between bots and compares both sides. `test/network.ts` lets pages play over slow connections, a different one for each player if you want. `test/crowd.ts` plays games for everybody and tells whether they are fair, whether strength counts, and whether they stay open until the end.

**Kresse announces it** with a line of its own in `src/client/host/lines.ts`, at most 60 characters. A duel needs three, because duels come back within a session.

It is finished once it has tests for its rules with two to six figures, a reference picture, and the approval of the owner for its look.
