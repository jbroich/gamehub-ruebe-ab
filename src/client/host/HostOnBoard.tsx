import { findFrame } from "../touch/visible-area.ts";
import { useEffect, useRef } from "react";
import type { DistrictScene } from "../scene/district-scene.ts";
import { HostSpeech } from "./HostSpeech.tsx";
import type { Remark } from "./script.ts";
import { useSpeech } from "./use-speech.ts";

/** Whatever scene lets her in. */
type HostScene = Pick<DistrictScene, "inviteHost" | "showHost">;

/** Kresse in the corner of the board, for as long as she says something. */
export function HostOnBoard({
  remark,
  scene,
  place,
  isQuiet = false,
}: {
  remark: Remark | undefined;
  /** Shows her, if there is one. */
  scene: HostScene | undefined;
  place: "BOARD" | "SHOW" | "ENDING";
  /** Whether she can only be read. */
  isQuiet?: boolean;
}) {
  const booth = useRef<HTMLDivElement>(null);
  const isTalking = useSpeech(isQuiet ? undefined : remark?.text);
  useEffect(() => scene?.inviteHost(), [scene]);
  useEffect(() => {
    if (!scene || !remark) return;
    const { mood } = remark;
    const show = () => {
      const box = booth.current?.getBoundingClientRect();
      if (!box) return;
      const { left, top, width, height } = findFrame();
      scene.showHost({
        x: ((box.left + box.right) / 2 - left) / width,
        bottom: (box.bottom - top) / height,
        height: box.height / height,
        pose: mood,
        isTalking,
      });
    };
    show();
    addEventListener("resize", show);
    return () => removeEventListener("resize", show);
  }, [scene, remark, isTalking, place]);
  const isSilent = remark === undefined;
  useEffect(() => {
    if (isSilent) scene?.showHost(undefined);
    return () => scene?.showHost(undefined);
  }, [scene, isSilent]);
  if (!remark) return null;
  return (
    <HostSpeech
      remark={remark}
      place={place}
      isTalking={isTalking}
      booth={scene ? booth : undefined}
    />
  );
}
