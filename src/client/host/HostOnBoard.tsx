import { useEffect, useRef } from "react";
import type { DistrictScene } from "../scene/district-scene.ts";
import { HostSpeech } from "./HostSpeech.tsx";
import type { Remark } from "./script.ts";
import { useSpeech } from "./use-speech.ts";

/** Kresse in the corner of the board, for as long as she says something. */
export function HostOnBoard({
  remark,
  scene,
  place,
}: {
  remark: Remark | undefined;
  /** Shows her, if there is one. */
  scene: DistrictScene | undefined;
  place: "BOARD" | "ENDING";
}) {
  const booth = useRef<HTMLDivElement>(null);
  const isTalking = useSpeech(remark?.text);
  useEffect(() => scene?.inviteHost(), [scene]);
  useEffect(() => {
    if (!scene || !remark) return;
    const { mood } = remark;
    const show = () => {
      const box = booth.current?.getBoundingClientRect();
      if (!box) return;
      scene.showHost({
        x: (box.left + box.right) / 2 / innerWidth,
        bottom: box.bottom / innerHeight,
        height: box.height / innerHeight,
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
