/**
 * Recorded music: `files/chase.ogg` plays instead of the piece `chase`. None of
 * them has to be there. See "Recorded music" in docs/music.md.
 */
const files = import.meta.glob<string>("./files/*.{ogg,mp3}", {
  eager: true,
  import: "default",
  query: "?url",
});

/** By the names of the pieces, where to download them. */
export const musicFiles: ReadonlyMap<string, string> = new Map(
  Object.entries(files).map(([path, address]) => [
    path.replace(/^.*\/(.+)\.\w+$/, "$1"),
    address,
  ]),
);
