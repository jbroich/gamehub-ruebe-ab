# Auf die Kresse!: Implementation Plan

Status: **Approved on 2026-12-27** · Look: `mockups/images`, which is binding

A party board game for the GameHub: four rough vegetables walk across a night-time wholesale market, fight over turf and meet in minigames. It is an original game with its own characters, maps, rules, minigames, art and sound. It is a standalone game in its own repository and only knows the hub through the Game Contract v1. The hub is not changed.

## The Game

**Goal:** hold the most turfs when the last round and the two awards are over. A turf with a watchtower counts as two, an award counts as much as a turf. Between equal totals, whoever has more turfs without the awards is ahead, then whoever has more cash. Equal cash shares the placement.

**One round**
1. **Turns, one after another.** Before the dice, whoever has the turn may use one item. Decided by the owner on 2026-12-28, after the first version let everyone roll and walk at the same time. Whoever has the turn rolls two dice, picks one of them, walks pad by pad, chooses the way at forks and gets the effect of the pad. Then it is the next one's turn. Everybody watches, so nothing gets lost.
2. **The order changes.** Whoever begins in one round comes last in the next one. The lot decides who begins the first one, and everybody reads who it is. Until 2026-12-31, it was always whoever had opened the room.
3. **Minigame.** Everybody plays, and everybody for themselves, since the first evening with real players on 2026-12-29. Games with teams only come from the Eintopf pad, see below. It begins as soon as all players have pressed that they are ready, decided by the owner on 2026-12-28. Whoever does not is waited for at most 45 seconds, in a duel 30, and 20 if it is already known. Whoever practices the game meanwhile gets up to 90 seconds, in a duel 60, see below. Placement pays 8 / 5 / 3 / 2 / 1 / 0 cash with six figures, 8 / 4 / 2 / 1 with four, so a victory is worth a turf.

| Pad | Effect |
|---|---|
| Kohle (a bolt in the mockups, two notes since the feedback of 2026-12-29) | +3 cash |
| Revier (flag) | Claim the turf for 8 cash, or take it over for 4 more than its owner has put into it, on the way or at the end of it. An own one gets a watchtower for 10. Whoever steps on a foreign turf pays its owner 2, see below |
| Duell (controller) | Challenge one player to a duel of about half a minute for 5 cash |
| Eintopf (pot over flames) | A game with teams for everybody, right away, see below |
| Tausch (arrows) | Swap places with a player of your choice |
| Falle (spiral) | The map strikes. In the market, the forklift carries you somewhere else |
| Kiosk (bag) | Whoever walks past or stops there may buy one item |

**The first turf is free.** Before the first turn, everybody gets one by lot, somewhere in the district. One comes after the other: the camera flies to the turf, the flag of its owner comes down, and the line at the top says whose it is and where. Asked for by the owner on 2026-12-29, because nobody could tell who got which one while all flags fell at once. Everybody still starts together in the market with 10 cash. That way nobody has to be told what a turf is, and nobody sits there with nothing. It counts as if its owner had paid the usual 8, so taking it over costs 12.

**Where turfs lie,** since real players complained on 2026-12-29 that some hit three of them in a row and others none: 13 instead of 18, and on every way there is, six to nine steps from one to the next. Only past the start, it is twelve: on 2026-12-31, the owner noticed that whoever began got the turf three steps behind it at once. They made the first purchase in 75 % of all games, with four figures as well as with six, and now in 15 and 7 %. No die leads past two turfs, nobody else walks for more than nine steps without passing one, and whoever takes the other way at a fork passes about as many. Six of them, one in each area, are the ones that are dealt. `test/map.test.ts` holds all of that. The choice of a die or a way also tells whose turf is on the way there, because hardly anybody expected that they may buy one without stopping.

**Turfs,** both rules approved by the owner on 2026-12-28, because too much cash was left in the end:
- **Buying on the way.** Whoever walks past a turf that is free or belongs to somebody else may buy it as if they had stopped there, and then walks on. Only whoever can pay is asked, and not if a padlock is in the way. Nobody hears about it who refuses.
- **The toll counts towards the price.** Whoever steps on a foreign turf pays the toll at once, as before. If they then take the turf over, on the way or at the end, the toll is a part of the price: 12 cash are 2 of toll and 10 more. The question says so. Nobody pays twice.
- **Watchtower.** Whoever passes or stops on an own turf may build one, once per turf, for 10 cash. That includes the moment of the purchase: with enough cash, the question offers the turf with and without it. Few would ever get one otherwise, as eight rounds are less than one lap. The turf then counts as two and takes double toll: 4, or 8 with a padlock.
- **It stays when the turf is taken over,** and the new owner has it. The price follows the usual rule, 4 more than everything the owner has put in, so 22 cash after 8 and 10. That moves four turfs between two figures, which is what a rich figure saves for.
- **Items treat it like any other turf.** A padlock protects it, a crowbar saves the 4 and breaks the lock, a hand cart also rides to an own turf that has none yet. For awards, it means nothing.

**Eintopf.** 14 pads, at least one in every area. They were nine until 2026-12-29, when real players hardly ever got to see a game with teams. The real players wanted everybody against everybody to be the normal case, and the other games only where somebody stops:
- **Whoever stops there gets everybody into a game with teams,** in the middle of the round. A pot drops onto them, and a headline says what comes and who is with whom. It is drawn from the even and the uneven games together, and none returns before all others had their turn.
- **Few against many: whoever stopped there is among the few.** With six figures, a partner is drawn, somebody else each time. In even teams, partners change as before.
- **Maulwurf keeps its secret.** The headline only says that nobody knows who is with whom, and whoever stopped there is a mole as rarely as anybody else.
- **Everybody of the winning side gets 5 cash and everybody of the losing one 1,** however large they are, a draw is worth 3 to all. A victory counts for Streber des Abends.
- **Once per round.** Whoever stops there later in the same round finds 2 cash in the empty pot. The choice of the die says that it is empty.
- Then it is the next one's turn, as if nothing had happened.

**Items.** The kiosk "Rettichs Restposten", run by a shady radish, stands once in each of the six areas, where cash pads were before. It shows three random items somebody can pay and does not have yet, for ten seconds. Everybody carries at most two different ones, and all cards show them. In the last round it is closed, because nothing could be used any more.

| Item | Cash | Effect |
|---|---|---|
| Dritter Würfel | 2 | Three dice to choose from in this turn |
| Vorhängeschloss | 2 | For three rounds, nobody takes over one own turf, and passing it costs twice as much |
| Brecheisen | 2 | The next takeover costs no surcharge, and a padlock does not help. Works by itself |
| Sackkarre | 4 | Instead of the dice, a ride without toll to a turf at most eight pads away that the figure can pay or extend, or to the next free one |
| Kleister | 2 | One opponent gets no dice in the next turn, just a single step |
| Lange Finger | 3 | Takes up to 5 cash from one opponent, close up like a toll |
| Schmierseife | 2 | Stays on the own pad. Whoever walks there next slips and has to stop, once, whoever it is |
| Gezinkter Würfel | 3 | A single die that shows what its owner wants, from 1 to 6 |
| Wettschein | 2 | A tip who wins the minigame of this round, the own figure included. Pays 6 cash |
| Umzugswagen | 4 | An own turf for one of an opponent, without asking. None with a watchtower or a padlock |

The last five were chosen by the owner on 2026-12-29. Among bots, whoever buys nothing but one of them wins 20 to 27 of 100 games with four figures, where 25 are fair. That is why the loaded die costs 3 instead of the 4 and the moving van 4 instead of the 6 that were planned. The van offers the five turfs that come next on the way, and the five own ones that are farthest ahead.

**Awards.** After the last minigame, two of six are drawn and handed out one after the other. Each counts as a turf, and everybody who did equally much gets it. What nobody did more than once, or everybody just as often, is never drawn.

| Award | For the most |
|---|---|
| Streber des Abends | Minigames won |
| Fallobst | Traps |
| Melkkuh | Toll paid |
| Krawallgemüse | Duels, whoever started them |
| Wanderpokal | Steps |
| Stammkunde | Cash spent at the kiosk |

**The end is a show.** The real players of 2026-12-29 saw who got an award, but not why, nor that it changed anything. It took ten seconds and had no tension. Since then:
- **Before the last round,** one large sign shows everybody where they stand, and how much is still possible.
- **A stage with Kresse as the host.** Everybody stands on one crate for each of their turfs, a watchtower are two. So the standings are a picture: whoever has more stands higher, and further to the left.
- **An award has three steps.** Kresse asks who did it most often. Then everybody counts at the same speed, and whoever has less has to stop, until only the winner goes on. After a moment of silence, the turf flies below their feet as a yellow crate, and they overtake whoever has less now.
- **The final ranking counts once more.** The light goes out, all crates disappear, and everybody goes to another place, so that nobody can read the result from the picture. The places follow from the last one upwards. The first two get equally many crates, the drums stop, and only then the rest of the crates says who has won.
- **The page that stays** has places, turfs, cash and one thing about everybody that really happened, see `src/client/ending/facts.ts`. The numbers behind all awards are one click away.
- **It takes 46 seconds** with four figures and the usual tempo, and 50 with six. Normal is 42 and 45, brisk 38 and 41. A step ends earlier once all people want that, but one alone cannot skip it for the others, and none is shorter than 0.9 seconds.
- **The server says which step it is,** and pages never get anything in advance that decides something. Only the numbers of an award come about two seconds before the race is over. A reload joins in the middle. `src/client/ending/stage-moment.ts` is the timetable that scene, labels and sounds follow. Without a graphics card, the same stage is cut out of paper.
- **The result for the hub** comes with the last step, as before. Whoever was there after the last game has finished, even if they leave during the show. If nobody is there for 20 seconds, the show is skipped and the result sent.

`npx vite e2e/scene` and `/show.html` play the end of an evening without the hub.

**What the simulation says about it,** measured on 2026-12-29 with 2000 sessions of each kind, in which every game is decided by lot. In brackets, how it was with 18 turfs and without the first one for free. "People" know no plan: half of them take the die that leads to a turf, cash or a kiosk, as far as they can see that, the others take any die, and all of them turn down some offers. "Bots" are the ones of the game.

| | People, 4 figures, 5 rounds | People, 4 figures, 8 rounds | People, 6 figures, 8 rounds | People, 2 figures, 8 rounds | Bots, 4 figures, 8 rounds |
|---|---|---|---|---|---|
| Turfs per figure, watchtowers count twice | 2.4 (1.7) | 3.1 (2.9) | 2.5 (2.4) | 4.6 (4.1) | 3.8 (3.4) |
| Between the first and the last | 2.2 (2.3) | 2.9 (2.9) | 3.4 (3.4) | 1.8 (2.0) | 3.2 (3.0) |
| Sessions in which somebody ends without any | 6 % (53 %) | 7 % (17 %) | 31 % (41 %) | 0 % (3 %) | 4 % (7 %) |
| Sessions in which somebody was never asked to buy one | 8 % (18 %) | 0.4 % (2.5 %) | 1.7 % (3.8 %) | 0 % (1 %) | 0.1 % (0.2 %) |
| Takeovers per session | 2.1 (1.1) | 4.1 (2.2) | 7.9 (4.4) | 1.2 (0.6) | 6.5 (4.2) |
| Tolls per session | 5 (2) | 9 (4) | 18 (9) | 2 (1) | 10 (5) |
| Stews per session | 1.3 (0.9) | 2.2 (1.5) | 3.0 (2.1) | 1.2 (0.7) | 3.4 (2.5) |
| Duels per session | 1.0 (0.8) | 1.5 (1.3) | 2.3 (1.9) | 0.7 (0.6) | 1.7 (1.1) |
| Cash left per figure | 19 (19) | 24 (21) | 23 (20) | 35 (33) | 16 (14) |
| The awards change who wins | 23 % (21 %) | 17 % (18 %) | 17 % (18 %) | 12 % (11 %) | 16 % (17 %) |
| Minutes longer than before | 0.7 | 1.0 | 1.5 | 0.6 | 1.3 |

Since a duel is about 5 cash instead of 3, bots fight 1.5 instead of 1.7 of them per session, because they only do so if both can pay. The awards change the winner in 14 % instead of 16 %, and everything else stays as it is. Measured with 1500 sessions of bots, not with people.

A single bot among three people wins 50 % (40 %). By seat, whoever begins the first round wins 29 % (27 %) among four people and 21 % (16 %) among six, because the first turf that was for sale lay three steps after the start. That turf is gone, and the lot decides who begins. Among bots, it is 25 % and 19 %. By the area of the first turf, it is 23 to 27 % with four figures, and with six figures 13 % for the greenhouse and 16 to 19 % for the others. With four figures, whoever earned most in minigames wins 41 % among people and 52 % among bots.

Ways that did not work: with 10 to 12 turfs and nothing for free, 25 to 40 % of the sessions had somebody without any. A discount for whoever has none did not change that, because the others are still first. A last turf that nobody may take away helped, but halved the takeovers. Letting everybody start on their own turf made some places twice as good as others.

Before the turfs moved, a whole session of eight rounds between bots, with all games really played, took 14.7 minutes with four figures (12.7) and 18.2 with six (15.4), and a stew 58 seconds of that, from the pot to the next turn. A turn takes a bit more than nine seconds without minigames, stews, duels and awards. In these sessions, the few won 22 of 55 uneven games.

What single habits are worth, measured before the Eintopf with four figures over eight rounds, where 25 % would be fair: whoever never buys on the way wins 10 %, whoever never takes a turf from others 17 %, whoever never builds a watchtower 20 %. Whoever buys one whenever possible wins 26 %, and whoever never buys at the kiosk 26 %. `test/economy.test.ts` keeps the coarse picture.

All numbers are starting values. Bots play thousands of games without graphics to find obvious imbalance, friends do the rest (3.1).

**The host:** Kresse, a tray of cress with a megaphone. She announces the rounds and minigames and has a comment on everything, but on the board only while nobody has to read anything else. The name of the game is a pun on her and on what the gang does to each other. She does not take part. Everything she says is in `src/client/host/lines.ts`. Pages choose from it on their own, but only depending on the events of the session, so that everybody reads the same at the same time.

**Players:** two to six, decided by the owner on 2026-12-27. Bots fill up to four figures. If five people play, one bot joins, so that teams are even.

**Figures:** Knarz (onion), Zunder (chili), Baron (aubergine), Splitter (leek) and two new ones, Locke (cauliflower, a hard-boiled grandmother with a perm, handbag and brass knuckles) and Kolben (corn, a show-off with a quiff, gold chain and short fuse). The owner approved the looks of the two in `mockups/images/locke-und-kolben.jpg` on 2026-12-27, they are as binding as the others. They differ in look and animation only, not in strength. Everyone picks one of the six, bots take what is left.

**The map: one whole district.** 103 pads in six areas: market, cold store, container port, greenhouse, food alley and scrapyard. A canal with three bridges divides it. Five forks lead to detours and shortcuts, so that two players rarely take the same way. The map exists as data in `prototype`, a check proves that no way ends and every pad can be reached.

**What matters is seen first.** The first real players found the map too full and could not tell what they saw, so the owner decided on 2026-12-29 that the way, the pads and the figures come first:

- The way is a light strip with bold arrows, yellow where somebody has to choose. Town, stalls, neighbors and sky step back behind it, landmarks less than the rest.
- The game starts on the deck of the barge that brought the gang into town. It lies in the canal, clear of the way, and a plank leads ashore. Everybody has a place of their own that stays theirs until they leave. No way leads back there. Asked for by the owner on 2026-12-29, because all of them were crammed onto the first pad.
- Whoever uses an item holds it up first. Then the camera goes to where it works, such as the turf that gets a padlock, and is back in time for the dice.
- All pads are of the same size and have eight corners, decided by the owner on 2026-12-29. Pads with cash show two notes and stay pale. All others carry a sign that is recognized by its outline: bats, a pot, two arrows, teeth, the booth of the kiosk. A free turf has a white flag, a taken one a rim and a banner in the color of its owner. The page shows the same symbols, in the explanation and next to the dice.
- Whoever has the turn has a yellow rim, the own figure a white one, as in the minigames.
- While somebody plays, areas far away step back further. On the whole map, all are equally clear.

**48 minigames.** The owner decided on 40 for 1.0. After the first evening with real players on 2026-12-29, the owner approved eight more in which everybody plays for themselves, because these are the normal case now. At the end of a round, everybody plays for themselves. The two kinds with teams start on the Eintopf pad, duels on the Duell pad. No game comes back before all others that start at the same place had their turn.

| Kind | Games |
|---|---|
| Everyone for themselves (26) | Häcksler, Rampensau, Nachtwächter, Schwarzmarkt, Stapelwahn, Pfandjagd, Gurkenglas, Falsche Waage, Kanalratte, Kurzschluss, Inventur, Abrissbirne, Schälmaschine, Glatteis, Falschgeld, Bratfett, Rattenrennen, Letzte Bestellung, Heiße Knolle, Wurstspringen, Kresse sagt, Untergetaucht, Gassenmaler, Sperrmüll, Schlittenfahrt, Fliegenklatsche |
| Two against two, three against three with six figures (8) | Staplerfahrer, Kranziehen, Kistenkette, Baumsäge, Fluchtwagen, Rohrbruch, Fasshockey, Schmugglerboot |
| One against three, two against four with six figures (8) | Hackbeil, Schrottmagnet, Flutlicht, Saftpresse, Kettenhund, Kartoffelkanone, Schichtleiter, Maulwurf |
| Duels (6) | Finte, Marktglocke, Palettensumo, Zwiebeltränen, Wackelstapel, Tresorknacker |

Party games as a genre are the model for the size and the mix. Ideas, names, rules and scenes are our own. What each game is about is described on the page of the map.

**How so many games stay affordable.** They share eight building blocks. A block brings controls, camera, bots and scoring. A game adds its rules and its scene.

| Block | Games built with it |
|---|---|
| Arena: walk, jump, shove, carry, and gags in some of them | Rampensau, Pfandjagd, Gurkenglas, Abrissbirne, Bratfett, Letzte Bestellung, Fasshockey, Hackbeil, Kettenhund, Palettensumo |
| Track: run towards something, dodge | Häcksler, Kanalratte, Schichtleiter |
| Vehicle: steer | Rattenrennen, Staplerfahrer, Fluchtwagen, Schmugglerboot |
| Aim and throw | Glatteis, Kistenkette, Schrottmagnet, Kartoffelkanone |
| Timing | Nachtwächter, Falsche Waage, Schälmaschine, Kranziehen, Baumsäge, Flutlicht, Saftpresse, Marktglocke |
| Look and remember | Kurzschluss, Inventur, Falschgeld, Tresorknacker |
| Bluff | Schwarzmarkt, Maulwurf, Finte, Zwiebeltränen |
| Stack and connect | Stapelwahn, Rohrbruch, Wackelstapel |

**Length:** the host chooses 5, 8 or 12 rounds. Target: 60 seconds per minigame, and per turn what the tempo below says.

**Tempo,** since the first evening with real players on 2026-12-29 was too fast and confusing. The host chooses it in the waiting room. It changes walks, dice, pauses, how long everything stays that has to be read, how long bots think and the limit for decisions, but no minigame. All numbers are in `tempos` in `src/shared/board.ts`. Measured on 2026-12-29 with 30 sessions of bots each, where a session counts 60 seconds per minigame and 46 per duel, from the explanation to the result. A turn is everything that the board shows from the first turn to the show, divided by the number of turns:

| | Gemütlich (default) | Normal | Flott (as before) |
|---|---|---|---|
| Time for a decision, in the first round | 45 s | 40 s | 30 s |
| Later | 30 s | 25 s | 20 s |
| A turn, 4 figures | 21.5 s | 16.4 s | 10.9 s |
| Session of 8 rounds, 4 figures | 25 min | 22 min | 19 min |
| Session of 8 rounds, 6 figures | 33 min | 29 min | 25 min |
| The show after the last round, 4 figures | 46 s | 42 s | 38 s |

Since the second feedback of 2026-12-29, everything that has to be read stays longer once more, and a second line below it says what the news mean, such as who gets the toll from now on.

That is 4 to 8 minutes more than in 0.11.0, measured in the same way: close-ups, first turfs one after another, the show, longer duels, and more time to read. People think longer than bots. If six of them play 12 rounds and need the whole time for every decision, a session takes up to about 145 minutes. That is why the manifest allows 180 since round 7. The hub allows 240 at most.

**Close-ups.** When somebody takes something from somebody, everybody stays on their own pad, and the camera comes close to one after the other: first to whoever pays, whose cash goes up and out of the picture bundle by bundle, then to whoever gets it, where it comes down again. The amount next to them counts along. That is how it works for toll and for the stake of a duel. A turf that is taken over comes first, and then whoever has lost it. Whoever has the map open or has to decide is not disturbed. See `src/client/scene/board/close-up.ts`.

**One thing at a time.** A single line at the top says what is going on, see `src/client/announcement.ts`: what has just happened comes before what somebody is doing. Kresse waits until nobody has to read anything. While somebody decides, everybody else sees the same options in the same place, then what was taken. Nothing of that is a secret. The countdown appears for the last eight seconds.

**Before the first round,** one page explains the goal, a turn and every kind of pad, for at most 30 seconds or until all are ready. The kinds come from the map, their words from `src/client/pads.ts`.

**Practicing,** wished for after the first evening with real players on 2026-12-29:
- **Before every minigame and duel.** "Erst üben" next to "Bereit!" runs the very same game against bots on the page of the player, at the same place and in the same team, as often as they want. A yellow tape and a large "Übung" say that it does not count. Enter says "Bereit!" at any time, and whoever is ready may go on until everybody else is. The portraits show who is ready, who reads and who practices. When the real one begins, it interrupts every practice.
- **Never without an end.** The limit counts from when the game was announced, however often somebody begins again. Whoever goes back to the explanation still has 15 seconds to read, within the same limit. A whole round without a key leads back there, too.
- **In the waiting room,** everybody can choose any minigame from a list, ordered by kind, until the host starts.
- **Nothing leaks.** The practice draws its own random numbers and only gets the name of the game and the order of the figures, which everybody sees anyway. In Maulwurf, the role is drawn again for every round.

## Architecture

| Topic | Decision | Reason |
|---|---|---|
| Language and tools | TypeScript, Node.js, Vite, React for menus and HUD, Vitest, Playwright | Same as Quiz Battle, its hub client and pipeline can be taken over |
| Rules | The server decides everything, browsers only send input | No cheating, one truth after a reload |
| Transport | WebSocket through `ws`, the only runtime dependency of the server | The quiz uses server-sent events and requests. That is too slow for running and shoving, and Node.js has no WebSocket server of its own |
| Simulation | Fixed steps, 30 per second, in `src/shared`. The browser predicts its own figure with the same code and smooths the others | Immediate response to keys despite the way to the server |
| Physics | Circles and boxes on a plane, written by us | The minigames need no more than that. A physics engine adds megabytes |
| Graphics | three.js, all figures and maps generated from code | The mockups already work this way. No model files, no licences |
| Practicing | The page runs the rules and bots of the server itself, loaded once somebody practices | No load on the server, no way to the real game, and no slower first load |
| Randomness and time | Seeded generator and clock are passed in | Every game can be replayed in a test |

```text
src/server     hub client, web server, session, rounds, bots
src/shared     messages, map data, movement, minigame rules
src/client     scene (ink look, figures, maps), HUD, sound
test           rules with a controlled clock
e2e            a whole session in several browsers against the mock hub
mockups        code and images of the approved look, the reference for every change
prototype      the district in real time, starting point for src/client
```

**A minigame is a plug-in.** One file with its rules (`create`, `step`, `rank`), one with its scene, one line in a list. The board does not know any of them by name. The same goes for maps: pads, connections and turfs are data.

**What the contract demands here**
- Health check, one-time codes, `__Host-` cookie, origin check for the WebSocket, heartbeat every 15 seconds, result with retries. All of it exists in Quiz Battle and is adapted.
- Bots never appear in the result. The placements are recalculated among the participants the hub named, including those who never joined.
- A bot takes over for whoever loses the connection, until they return. If nobody is there for a minute, the game ends as `ABORTED`.
- First values for the manifest: 2 to 6 players, since 0.13.0 also a single one against three bots, `500m`, `256Mi`, 60 minutes, since 1.3b 90 minutes, since round 7 180 minutes. 0.3 and 1.6 measure what is really needed. The server allows 2 GiB for all games together.

## Risks

| Risk | Answer |
|---|---|
| **The look must stay exactly as in the mockups.** This is a requirement of the owner. The way the still images were rendered is far too slow for a game | The way of rendering changes, the picture does not. A real-time version exists in `prototype`: one pass instead of four, same outlines, hatching and light. Compared with the still image, 0.3 % of the pixels differ noticeably. If a computer is too slow, only the resolution goes down, never the outlines, hatching or light |
| **The figures cannot move yet.** They are built in one fixed pose | Rebuilt with joints (1.1). Every point follows its joints on the graphics card, which needs four draw calls per figure and lets coat and leaves bend without gaps |
| **Shoving feels unfair with delay** | 0.3 tests with 100 ms of artificial delay before a minigame is built on it |
| **Waiting is boring** | Since turns go one after another, every second counts: something to see in every turn, also what the others choose from, and a tempo for whoever knows the game. Target there: at most 8 seconds per turn on average, so less than 50 seconds for six |
| **40 games become 40 half-finished games** | Built in waves by block. A game only counts once it passes the list in 2.x. Whatever is not fun on a test evening is replaced, not patched |
| **The big map costs speed** | Only what the camera sees is drawn. Close up that is about as much as the small market, the overview needs about 230 draw calls |
| **Speed cannot be measured in the cloud session**, it has no graphics card | The owner checks 0.2 on a real computer, the page shows the frame rate |

## Milestones

| Milestone | After phase | Visible result |
|---|---|---|
| M1 | 0 | The market runs smoothly in the browser and looks exactly like the mockup |
| M2 | 1 | First playable version: the market, four figures, Häcksler, bots, from the waiting room to the result |
| M3 | 2 | All pads, all 40 minigames, sound |
| M4 | 3 | Version 1.0 is playable in the GameHub |

Each work package is one pull request and leaves `main` in a working state. Size: **S** small, **M** medium, **L** large.

## Phase 0: Foundation and Risks

### 0.1 Project skeleton (S)
Repository, tools, hub client, CI and publishing after the example of Quiz Battle.
- [x] `npm run check` checks format, types, tests and build
- [x] The mock hub's strict check is green in CI with an empty game that ends by itself
- [ ] The image is public on GHCR for amd64 and arm64

### 0.2 Look in real time (M), after 0.1
Take over the prototype of the market. The mockup is the reference.
- [ ] 60 frames per second at 1920 × 1080 on the owner's computer
- [x] The owner has compared it with the mockup and approved it
- [x] An automatic comparison with the reference image fails the build if the look drifts
- [ ] Outlines and hatching stay calm while the camera moves
- [x] Slow computers get a lower resolution, never simpler graphics. A browser without WebGL 2 gets a clear message

The scene differs from the prototype in less than 0.1 % of the pixels. On 2026-12-28, the owner found the figures hard to recognize behind the hatching, and approved faces and bodies without it. Prototype and reference images follow that. On 2026-12-27, the owner reported that the prototype of the whole district runs smoothly on their computer. It uses the same way of rendering. The criteria stay open until the game itself was measured there with F2, with moving figures and Häcksler.

### 0.3 Real-time connection (M), after 0.1
Four pawns run around on an empty plane.
- [x] The WebSocket refuses foreign origins and connections without a valid cookie
- [ ] Playable with 100 ms delay and fluctuations, checked with an artificial delay
- [x] Reloading returns to the same pawn
- [x] CPU and memory with four players have been measured

Measured with four players: about 3 % of one core, less than 100 MiB, 3.6 kB per second to each page. With an artificial delay of 100 ms, the own pawn reacts at once and 95 % of the corrections stay below 10 cm, but about one in three shoves misses. Whether that is playable, only people can say, so this criterion stays open until the owner has tried it.

## Phase 1: First Playable Version

### 1.1 Figures in motion (L), after 0.2
- [x] All four can stand, walk, run, jump, stagger, shove, fall, cheer and sulk
- [x] Each has a gait of its own
- [x] The animations come from code and are independent of the frame rate

### 1.1b Locke and Kolben (M), after 1.1
- [x] Both look like the approved picture, next to the other four
- [x] Both have all nine actions, five faces and a gait of their own
- [x] Handbag, brass knuckles, chain and leaf jacket move along without gaps

### 1.2 Board rules (M), after 0.1
Map data, dice, walking, forks, cash and turfs, on the server without graphics.
- [x] Every pad is reachable, and no way ends, proven by a test over the map data
- [x] The same seed and the same input lead to the same game
- [x] Nobody sees another player's choice of dice before everyone has chosen

The district had 18 turfs at first, now 13, see above. With the 8 of the prototype, a third of the simulated games for two over 8 rounds ended without a single owner.

### 1.3 Board in the browser (L), after 1.1 and 1.2
The whole district from the prototype.
- [x] Rolling, walking, choosing a way and claiming a turf work with keyboard and mouse
- [x] The camera follows the action, an overview of the map is always one key away
- [x] Pads differ in symbol and color, not in color alone

### 1.3b Turns one after another (M), after 1.3
- [x] Only the figure whose turn it is rolls, walks and decides, on the server and in the scene
- [x] Everybody sees whose turn it is, and who comes next
- [x] The camera follows the figure whose turn it is
- [x] A turn of a bot takes at most 8 seconds on average if the tempo is "Flott", measured

A turn of a bot takes 6.0 s on average with four and with six figures, 95 % take less than 7.9 s. With people who think for 4 s, 8 rounds take 15 minutes for four figures and 19 minutes for six. If six people answer everything at the last moment, 12 rounds take 41 minutes on average, and up to 64 with a duel at every chance, because a duel is a whole Häcksler until 2.1. That is why the manifest allowed 90 minutes until round 7. The owner played it on 2026-12-28 and is fine with the pace.

### 1.4 Minigame frame and Häcksler (L), after 0.3 and 1.1
Kresse announces the game and explains the keys.
- [x] Explanation with keys, countdown, game, ranking, payout
- [x] Häcksler follows its rules for two, three and four players
- [x] A test proves that a second minigame can be added without a change to the board

The owner played Häcksler in the solo version on 2026-12-28 and is fine with how it feels. Running, jumping and shoving are settled for the games that follow. The solo version has no network, so the delay in 0.3 is still open.

### 1.5 Bots (M), after 1.2 and 1.4
- [x] They fill up to four figures and take over for absent players
- [x] They play the board and Häcksler without standing still
- [x] 1000 games with bots only run through without an error

### 1.6 The whole session (M), after 1.3, 1.4 and 1.5
Waiting room, choice of figure and rounds, final ranking, result.
- [x] Two to six players play a session from the waiting room to the result, also in CI
- [x] Players who leave, return or never join are handled as described above
- [x] The strict check of the mock hub is green, and the manifest contains measured limits

Milestone M2 is reached with version 0.2.0. In CI, two people play five rounds and six people one round. Compared with the mockup, the figures in Häcksler are smaller while running, because crates have to be visible early enough. How to add a minigame is described in `docs/minigames.md`. What only people can judge is open: speed on real computers, how it feels, and six real people over the internet.

## Phase 2: The Whole Party

### 2.1 Duell, Tausch and Falle (M), after 1.6
The pads themselves work since 1.3b, and the market has its forklift. What is missing are duels worth the name: until now, two figures play a whole Häcksler. The first two also lay the ground for their building blocks, Palettensumo for the arena and Marktglocke for timing.
- [x] Palettensumo and Marktglocke are played on the Duell pad, Häcksler is not a duel any more
- [x] From the start of a duel to its result, it takes 20 seconds at most on average, with about ten seconds of playing
- [x] Since the owner found them too short and too fast on 2026-12-29, see below: about half a minute of playing in several rounds
- [ ] Somebody who sees a duel for the first time understands it from the explanation alone
- [x] Every pad says what happened, even if nothing did, such as on the own turf
- [x] The owner has approved the look of both

Measured between bots: Palettensumo takes 7 s of playing on average and Marktglocke 8 s, and the left side wins 50 to 51 % of both. From the start to the result, it is 17 to 19 s. With people, that depends on how fast they are ready. Whether newcomers understand both from the explanation alone, only people can say.

**Longer duels.** All six are decided in several rounds with a score, so that no single accident decides. The first round is the calmest one. After each of them, a sign says who got the point and why, the two get up again, and the last round is announced as such. There are no draws. What is still even in the end goes to a lot, or to whoever did not have the turn. Seconds of playing between two average bots, with at least 1000 duels each, and 100 of Wackelstapel:

| | Before: shortest, median, longest | Now: one in ten is shorter | Median | One in ten is longer | Decided by |
|---|---|---|---|---|---|
| Palettensumo | 3 / 7 / 10 | 19 | 27 | 35 | 3 falls of the other one |
| Marktglocke | 4 / 8 / 15 | 19 | 29 | 37 | 3 points |
| Finte | 7 / 11 / 14 | 19 | 29 | 38 | 6 teeth each |
| Wackelstapel | 3 / 16 / 30 | 22 | 31 | 46 | 2 of 3 stacks |
| Tresorknacker | 5 / 9 / 18 | 19 | 28 | 35 | 2 of 3 safes |
| Zwiebeltränen | 12 / 15 / 21 | 23 | 29 | 38 | 3 tears, after one slice for practice |

The left side wins 48 to 52 % everywhere. `test/duel-length.test.ts` keeps the length, the sides, and that no single key wins.

### 2.2 to 2.9 Minigames in waves, after 1.6
One package per building block, each with all games of the block. The order brings variety early: 2.2 Arena (L), 2.3 Timing (L), 2.4 Bluff (M), 2.5 Vehicle (L), 2.6 Look and remember (M), 2.7 Aim and throw (M), 2.8 Track (S), 2.9 Stack and connect (M). They can be played in the GameHub after every wave.

The Track block comes first, because Häcksler already laid its ground and the owner approved how it feels: Kanalratte (everyone) and Schichtleiter, the first game with teams. With it, the kind of game is drawn each round.

Since 2026-12-28, several packages are built at the same time, each on its own branch. A branch only reaches `main` once the owner has approved the look of its games.

| Branch | Package |
|---|---|
| `memory` | 2.6: Kurzschluss, Inventur, Falschgeld, Tresorknacker |
| `bluff` | 2.4 without Maulwurf, which needs the teams first: Schwarzmarkt, Finte, Zwiebeltränen, and what only one player may know |
| `stack` | 2.9 without Rohrbruch, for the same reason: Stapelwahn, Wackelstapel |
| `sound` | 2.10 |
| `vehicle` | 2.5: Rattenrennen, Staplerfahrer, Fluchtwagen, Schmugglerboot |
| `throw` | 2.7: Glatteis, Kistenkette, Kartoffelkanone, Schrottmagnet |
| `timing` | 2.3, first half: Nachtwächter, Falsche Waage, Schälmaschine, Kranziehen |
| `arena` | 2.2, first half: Rampensau, Pfandjagd, Gurkenglas, Abrissbirne, Bratfett |
| `brawl` | 2.2, second half: Letzte Bestellung, Fasshockey, Hackbeil, Kettenhund |

For each game:
- [ ] Rules tested, also with two and three players and bots in the teams
- [ ] A new player understands it from the explanation alone
- [ ] Looks like the reference: same outlines, hatching and light
- [ ] No change to the board or to another minigame

**On `main`, released by the owner on 2026-12-28:** all 40 games, after the owner had played them in the solo version and every finding was fixed. The first Glatteis was rejected, because the ice filled up until nobody could do anything.

After all waves:
- [x] A test counts 40 games in the four kinds and starts each of them once with bots

### 2.10 Sound (M), after 1.6
- [x] Effects and original music for the map and one piece per building block, generated by code
- [x] Volume and mute are remembered in the browser

## Phase 3: Release

### 3.1 Evening with friends (M), after phase 2
- [ ] At least two complete sessions with real players, findings recorded and the important ones fixed
- [ ] Length and payouts adjusted to what was observed

### 3.2 Into the hub (S), after 3.1
- [ ] Preview image, description and README are finished
- [ ] Registered, approved and played in the GameHub without a change to the hub

## Later, Not in 1.0

More maps (sewer, canteen kitchen, night train).

This game does not replace package 6.3 of the hub's plan. That one asks for a very small game in a third language.

## Open Questions

| Question | Assumption until answered | Needed for |
|---|---|---|
| Which devices? | Computer with keyboard first, like the hub itself. Phones and tablets since 2026-12-30, at the request of the owner: thumbs instead of keys, best on its side and in full screen | 0.2 |
| On which computer do we measure? | An ordinary laptop without a graphics card of its own | 0.2 |
| Name of the repository | Created as `gamehub-ruebe-ab` before the name was decided. GitHub redirects after a rename | 3.2 |

**Decided:** the name is "Auf die Kresse!" with the ID `auf-die-kresse`. The owner changed it on 2026-12-28, before the first release in the hub. Until then, it was "Halt die Kresse!". A first web search found no game of that name, a trademark search has not been done.

## Rules for the Work

The conventions of the hub's `CLAUDE.md` apply here, too: English in the repository, German in the game, Conventional Commits, the project owner as author, one branch and one pull request per package. Criteria are only ticked off once they have actually been verified.
