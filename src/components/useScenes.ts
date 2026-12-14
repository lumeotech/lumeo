"use client";

import { useEffect, useRef, useState } from "react";
import { finishImage } from "@/lib/finish";

/**
 * Lumeo's ready scenes (sceneOfPost: drawn by code, or kept GPU renders) in a kit's colors, made one at a time in the
 * browser: the scene's address to the address of the finished picture. A scene that is not ready yet, or cannot be made here (no
 * WebGL 2), is missing, and the poster uses its flat pattern. After a color change the last picture stays until the new
 * one is ready.
 */
export function useScenes(srcs: readonly string[], palette: string): Record<string, string> {
  const [urls, setUrls] = useState<Record<string, string>>({});
  const made = useRef<Record<string, { palette: string; url: string }>>({});
  const want = [...new Set(srcs)].join();
  useEffect(() => {
    let off = false;
    void (async () => {
      for (const src of want ? want.split(",") : []) {
        const old = made.current[src];
        if (old?.palette === palette) continue;
        const blob = await finishImage(src, palette.split(",")).catch(() => null);
        if (off) return;
        if (!blob) continue;
        const url = URL.createObjectURL(blob);
        made.current[src] = { palette, url };
        setUrls((u) => ({ ...u, [src]: url }));
        if (old) URL.revokeObjectURL(old.url);
      }
    })();
    return () => { off = true; };
  }, [want, palette]);
  useEffect(() => () => { for (const m of Object.values(made.current)) URL.revokeObjectURL(m.url); made.current = {}; }, []);
  return urls;
}
