# Auf die Kresse!

A party board game for two to six players and a game for the [GameHub](https://github.com/jbroich/gamehub). Rough vegetables walk across a night-time market district, fight over turf and meet in minigames, while Kresse, a tray of cress with a megaphone, comments on everything.

An original game: name, characters, maps, rules, minigames and art are our own. It only knows the hub through the Game Contract and contains no code from it.

Under construction. What is built when is in the [plan](PLAN.md).

## Structure

| Path | Contents |
|---|---|
| `src/server` | Game server. TypeScript that Node.js runs directly, `ws` is its only dependency |
| `src/client` | User interface with React, built by Vite |
| `src/shared` | What server and browser both know, such as their messages |
| `test` | Rules and access, tested through HTTP and WebSocket with a controlled clock |
| `e2e` | A whole session with two players in the browser, and a round with six |
| `solo` | The whole game in one page, for one person against bots |
| `mockups` | The approved look, binding for everything that follows |
| `prototype` | The whole district in real time. Serve the folder and open it in a browser |

The server decides everything and sends each page what its player may know. Pages only send what their player wants to do.

## Development

You need Node.js 22.18 or later and Docker.

```sh
npm ci
docker run --rm --publish 8081:8081 --volume ./manifest.json:/manifest.json:ro \
  ghcr.io/jbroich/gamehub-mock-hub:1 --game-url http://localhost:5173
npm run dev:server
npm run dev:client
```

The last three commands each need their own terminal. Then open http://localhost:8081 and join as both players, the second one in a private window. After "New session" in the mock hub, restart the server.

`npm run check` runs the format check, type check, tests and build.

## The Look

`e2e/scene.spec.ts` compares the board with two pictures that the owner approved and fails if it drifts. If the look changes with the owner's consent, `node e2e/scene/render-district.ts e2e/scene references` renders new ones. `node e2e/scene/render-district.ts <folder>` shows the board as it is now, in every area and with the number of draw calls. `node e2e/scene/render-board.ts <folder>` does the same with the signs and panels of the page on top. `src/client/scene/district/emphasis.ts` says how far everything steps back that is not important for a player.

In the game, F2 shows the frame rate and the resolution. A slow computer gets a lower resolution, never a simpler look.

## The Sound

Everything that can be heard is code in `src/client/sound`: effects, instruments and music. The browser records every sound once with the Web Audio API and brings it to a common loudness. The music is composed bar by bar while it plays, unless there is a recording of it: `docs/music.md` says how to add one.

`e2e/sound.spec.ts` measures all of it and fails if something clips, clicks, is too quiet, or has a gap. `node e2e/sound/render-sounds.ts` lists the numbers, `node e2e/sound/render-tour.ts <folder>` writes the music and a tour of all effects as WAV files. How a minigame brings its own sounds is described in `docs/minigames.md`.

## On a Phone

Whoever has fingers instead of a mouse gets a stick and buttons below the thumbs. `src/client/touch` makes them out of the keys that a game names for its explanation, and they press the same keys, so neither the games nor the server know the difference. The first tap leads to full screen and turns the picture on its side, where the browser allows it. iPhones do not, so there the bars of the browser stay. Whoever leaves full screen is not pulled back, and in the panel for the sound there is a button for everybody.

`e2e/touch.spec.ts` plays with several fingers at once. Everything about the layout is in `phone.css`. The game stands in a frame that leaves out cameras, bars, and whatever an app cuts off around the page (`visible-area.ts`), so lengths follow `--wide` and `--high`, a hundredth of that frame, instead of `vw` and `dvh`. The same test checks at five shapes of phones that nothing sticks out.

## Practicing

Before a minigame and in the waiting room, players practice against bots. `src/client/practice` runs the rules of the server inside of the page for it. `npx vite e2e/scene` shows both at `/practice.html` and `/practice.html?waiting`, without a hub or a server.

## Solo Version

`npm run build:solo` builds the whole game into `dist-solo`: rules, bots and scenes in one page, without a hub, a server or other people. Any web server can serve the folder. It is meant for trying things out, the hub gets the image. It can also play every minigame on its own, with the list and the rounds of `src/client/practice`, which the real game uses for practicing. `npm run build:solo -- --mode practice` starts right there, for showing new ones to the owner before they reach `main`.

## Check Against the Game Contract

```sh
docker build --tag auf-die-kresse .
docker build --tag auf-die-kresse:fast e2e
docker run --detach --name check --user root --volume /var/run/docker.sock:/var/run/docker.sock \
  --volume ./manifest.json:/manifest.json:ro --publish 8080:8080 --publish 8081:8081 \
  ghcr.io/jbroich/gamehub-mock-hub:1 check --image auf-die-kresse:fast --strict
npx playwright install chromium
npm run test:e2e
curl --request POST http://localhost:8081/finish
docker rm --force check
```

The second image only sets `TEST_PACE`. Walking, bots and minigames then run faster, people keep the time they have for a decision. Without it, the test plays a session of five rounds in real time. The variable also helps during development: `TEST_PACE=4 npm run dev:server`.

## Release

**Every push to `main` goes live.** Once all checks are green, CI publishes the image for amd64 and arm64 as `latest`. With automatic updates turned on in the hub, the next session uses it, and sessions that are already running keep theirs. So only what the owner has approved belongs on `main`.

Everything else goes to a branch whose name starts with `wip/`. CI checks it there in the same way, on several machines at once, but publishes nothing. Once the owner has approved it, push the same commit to `main`: it has passed already, so it goes live within a minute or two. Only a commit that CI has not seen yet is checked first.

Every image also carries its commit as a tag. To go back, revert the commit and push.

Only if something in `manifest.json` changes, such as the number of players, it needs a new `version` and has to be submitted in the hub again. The package on GitHub has to be public.
