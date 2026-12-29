# Music

Every minigame has a mood, and every mood has a piece. `src/client/sound/music/moods.ts` says which one belongs to which game, and when a game is over, so that its music gets urgent in the last ten seconds, or in a duel as soon as the next point can end it. A new minigame needs one more line there.

| Piece     | For                                                       | Beats per minute       |
| --------- | --------------------------------------------------------- | ---------------------- |
| `market`  | the map and the waiting room                              | 108, swing             |
| `chase`   | running away and dodging                                  | 174, in the end 188    |
| `sneak`   | tiptoeing and hiding, and the show after the last round   | 116, swing, then 138   |
| `brawl`   | shoving, smashing, falling                                | 138, shuffle, then 152 |
| `work`    | many hands and one beat                                   | 120, then 134          |
| `kitchen` | orders, prices and full hands                             | 156, then 176          |
| `nerves`  | waiting for the one moment                                | 66, the recording 110  |
| `ring`    | two against each other, and everybody around them shouts  | 134                    |
| `drill`   | orders, one after the other                               | 150                    |
| `doom`    | heavy machines that do not stop for anybody               | 120                    |
| `beast`   | something with teeth is behind you                        | 170                    |
| `frost`   | whatever slides                                           | 153                    |
| `road`    | engines and too much speed                                | 174                    |
| `deal`    | everybody cheats                                          | 105                    |
| `flood`   | everything is wet                                         | 146                    |
| `winning` | whoever has won, on the stage and at the very end, ends | 146, the recording is a jingle of a second |
| `losing` | everybody else at the same time, ends | 146, the recording is a jingle of two seconds |
| `closing`      | the final ranking, a waltz, ends                     | about 140              |

From `ring` to `flood`, there are only recordings. `recorded()` in `moods.ts` names the written piece that plays if one of them is missing.

Games in which somebody has to listen, such as Tresorknacker, have no music at all.

## Written Music

The pieces are rules instead of recordings. `compose(bar, urgency)` returns the notes of a bar: `WAITING` while the game is explained, `PLAYING`, and `URGENT` in the last ten seconds. The tunes that several pieces share are in `themes.ts`, above all `knock`, with the two knocks at its end. `test/sound/music.test.ts` checks every bar against its chord.

`Bar` in `arrangement.ts` is the band: `beat` for percussion (`X`, `x`, `o`, and `g` for ghost notes), `bass`, `melody`, `chords` and `pad`. Everybody is a bit early or late in their own way, soft notes are duller, and no recording comes twice in a row. `room.ts` puts all of them into one cellar.

You cannot hear it, but you can measure it. This writes WAV files with the numbers: a whole game of 42 seconds, 16 seconds of the explanation, and the bass alone:

    node e2e/sound/render-pieces.ts <folder> chase:0:42:42 chase:0:16:waiting chase:0:20:solo=bass

`e2e/sound.spec.ts` fails if a piece clips, stops, or is not as loud as all others.

## Recorded Music

Any piece can be replaced by a file. Put it into `src/client/sound/music/files`, named like the piece: `chase.ogg` or `chase.mp3`. Nothing else has to be changed. Without a file, or if it cannot be played, the written piece sounds. Since 2026-12-29, all pieces have one; `files/README.md` says where they come from. `e2e/sound.spec.ts` listens to every one of them, above all to the seam.

- **Format:** OGG (Vorbis) or MP3, stereo, 44.1 or 48 kHz, about 160 kbit/s. OGG is better, because an MP3 file has a moment of nothing at both ends. The game cuts up to 70 milliseconds of it away.
- **Length:** 60 to 120 seconds. A game takes about 40, and only `market` runs for longer. Two minutes are 3 MB to download and 40 MB of memory, so the game keeps at most two of them.
- **Loop:** the end has to lead straight into the beginning, so the file contains a whole number of bars and has no fade at either end. `winning`, `losing` and `closing` are the exception: they are played once and need a real ending. The first two may take 5 seconds, and `closing` about 25.
- **Beginning:** the game starts the file together with the start signal. So the first beat is at the very beginning, and the first bar already has everything that belongs to the mood.
- **Loudness:** does not matter. The game measures the file and brings it to the same loudness as everything else. `tapeLevel` in the piece makes a recording quieter than that on purpose, as for `nerves` and `sneak`. It only must not be distorted, so it should not be louder than -1 dB at its highest peak.
- **Tempo:** as in the table, or close to it. For the last ten seconds, the game plays it 6 % faster, which also makes it a note higher. While a game is explained, it sounds as if it came through a closed door.
- **No voices,** or nobody hears what happens in the game. And nothing that sounds like the music of another game.

To cut a loop, count the bars: at 174 beats per minute, 32 bars of four beats take 32 × 4 × 60 / 174 = 44.138 seconds. If the first beat is at 8.27 seconds:

    ffmpeg -ss 8.27 -t 44.138 -i source.wav -c:a libvorbis -q:a 5 chase.ogg

Whoever adds a file has to know that it may be used in a game, and write down in the pull request where it comes from.

## Recorded Effects

Every effect is written as code, too, and can be replaced by a file. `src/client/sound/effects/takes.ts` lists which recording belongs to which designs, because one recording is good for several of them, each at its own pitch. Put the file into `src/client/sound/effects/files`, named like the recording: `crate-drop.ogg`. Files such as `die-hit-1.ogg` and `die-hit-2.ogg` are versions that take turns. Without a file, or if it cannot be played, the design sounds.

- **Format:** OGG (Vorbis), mono, 44.1 or 48 kHz.
- **Length:** the game cuts away the silence at the beginning, and everything that is longer than one and a half times the design, because the scenes were made for the designs. Loops are used as a whole.
- **Loudness:** does not matter. The game brings every file to the level of its design.
- **Origin:** write down in `files/README.md` where a file comes from.

`e2e/sound.spec.ts` measures every file like any other effect.
