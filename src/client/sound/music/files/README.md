Files in here play instead of the written music, for example `chase.ogg` or `chase.mp3` instead of the piece `chase`. What they have to be like is described in `docs/music.md`.

All recordings but `losing` were made by the project owner on 2026-12-29 with ACE Music V1 Flash on their own computer, from descriptions written for this game. Its license does not claim what it generates, and asks to say that an AI was involved. The loops were cut from longer songs:

| File          | From the song, in seconds | Length |
| ------------- | ------------------------- | ------ |
| `market.ogg`  | 41.5                      | 114.1  |
| `brawl.ogg`   | 87.4                      | 69.2   |
| `chase.ogg`   | 31.3                      | 59.5   |
| `kitchen.ogg` | 14.0                      | 89.1   |
| `work.ogg`    | 18.2                      | 80.9   |
| `sneak.ogg`   | 35.6                      | 49.7   |
| `nerves.ogg`  | 17.7                      | 30.5   |
| `ring.ogg`    | 28.6, see below           | 28.7   |
| `drill.ogg`   | 29.8                      | 54.4   |
| `doom.ogg`    | 9.0, without 25.0 to 27.0 | 29.9   |
| `beast.ogg`   | 64.0                      | 42.0   |
| `frost.ogg`   | 4.8                       | 34.4   |
| `road.ogg`    | 72.9, see below           | 44.2   |
| `deal.ogg`    | 15.9                      | 36.7   |
| `flood.ogg`   | 30.5                      | 46.2   |
| `closing.ogg` | all of it                 | 37.9   |
| `winning.ogg` | 26.2, up to the end       | 5.5    |

The loops of `ring` and `road` begin in the middle, right after a quiet part, because the games start with full speed. They were cut at 10.7 and 63.3 seconds, and their end leads into that.

`winning` is as long as the stage after a game, see `src/server/minigames/frame.ts`. After a duel, there is less time, so it begins one bar later, see `tapeFrom` in `finale.ts`.

`losing.ogg` comes from the [Music Jingles](https://kenney.nl/assets/music-jingles) by Kenney, which are in the public domain ([CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/)), downloaded by the project owner on 2026-12-29: SAX07 together with PIZZI07.
