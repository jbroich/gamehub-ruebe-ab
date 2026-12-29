import { useEffect, useState } from "react";

/** The rules and bots of every minigame, and the pages to practice them. */
type Kit = typeof import("./kit.tsx");

let loading: Promise<Kit> | undefined;

/**
 * Practicing needs what only the server has otherwise. Nobody has to wait for it
 * who does not want to practice.
 */
function loadKit(): Promise<Kit> {
  loading ??= import("./kit.tsx").catch((error: unknown) => {
    // The connection may be better at the next try.
    loading = undefined;
    throw error;
  });
  return loading;
}

/** Loads the kit once it is wanted. */
export function useKit(
  isWanted: boolean,
  onFailure: () => void,
): Kit | undefined {
  const [kit, setKit] = useState<Kit>();
  useEffect(() => {
    if (!isWanted || kit) return;
    let isOver = false;
    loadKit().then(
      (loaded) => {
        if (!isOver) setKit(loaded);
      },
      (error: unknown) => {
        console.error(error);
        if (!isOver) onFailure();
      },
    );
    return () => {
      isOver = true;
    };
  }, [isWanted, kit, onFailure]);
  return isWanted ? kit : undefined;
}
