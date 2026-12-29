# Auf die Kresse! Development Guidelines

Binding for all changes in this repository. Order and acceptance criteria: `PLAN.md`. The rules of the hub's `CLAUDE.md` for naming, tests, Git and documentation apply here, too. The most important ones:

## The Game Is Our Own

- An original game: name, characters, maps, rules, minigames, texts, art and sound are our own. Other party games are a model for size and pace only. Never take over their characters, names, items, boards, minigames, music or interface.
- No files of others without a license that allows it, and no model or image files at all for the scene. Figures and maps come from code.

## The Look Is Binding

- `mockups/images` is the reference, the owner approved it. Ink outlines, hatching, hard light and the palette do not get simpler, not even for speed. Slow computers get a lower resolution.
- One exception, approved by the owner on 2026-12-28: faces and bodies of the gang have no hatching, their limbs and clothes a finer one. Otherwise nobody recognizes them at the size of the game. `gesichter-ohne-striche.jpg` shows it, the older images still show the old faces.
- Another one, approved by the owner on 2026-12-29: on the board, the way, the pads and the figures come first, and everything else steps back, with calmer colors, softer lines and fewer strokes. New players did not know where to look. `src/client/scene/district/emphasis.ts` has the numbers.
- The gang is rough, not cute: long limbs, small eyes under heavy brows, scars and gold teeth.

## Architecture

- The server decides everything. Pages only send what their player wants to do, and only receive what their player may know.
- `src/shared` runs on both sides: no DOM, no Node.js modules, no clock, no `Math.random`. Time steps and random numbers are passed in.
- The board knows no minigame by name, and no minigame knows another one.
- `ws` is the only runtime dependency of the server. New dependencies need approval.

## Code

- TypeScript in strict mode, no `any`. Node.js runs the server directly, so only syntax that can be erased: no enums, no parameter properties.
- Names say what they mean, without abbreviations: `error`, not `e`. Functions start with a verb, booleans read like a statement: `isPresent`.
- Comments explain why. Everything in the repository is in English, everything players see is in German.
- New behavior comes with tests, a bug fix with a test that failed before. No sleeping in tests: control the time or wait for a state.
- `npm run check` is green before every commit.

## Git

- Every push to `main` goes live in the hub with the next session. Whatever the owner has to approve first stays on its branch until then.
- Conventional Commits. The project owner is the author of every commit, Claude only appears as `Co-Authored-By`.
- Criteria in `PLAN.md` are only ticked off once they have actually been verified.
