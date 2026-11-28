"use client";

import { useRef, useState } from "react";
import { LuPlay } from "react-icons/lu";

/**
 * The 25-second trailer. Nothing downloads until the visitor presses play (preload="none"), so the page stays light;
 * the poster is a small JPEG. After the first click the native controls take over.
 */
export default function Trailer() {
  const ref = useRef<HTMLVideoElement>(null);
  const [started, setStarted] = useState(false);
  const start = () => {
    setStarted(true);
    void ref.current?.play();
  };
  return (
    <div className="group relative overflow-hidden rounded-3xl bg-[#100e0d] shadow-[0_40px_120px_-40px_rgba(255,107,53,0.45)] ring-1 ring-white/10">
      <video
        ref={ref}
        src="/video/lumeo-trailer.mp4"
        poster="/video/lumeo-trailer-poster.jpg"
        preload="none"
        playsInline
        controls={started}
        className="aspect-video w-full"
        aria-label="Lumeo trailer, 25 seconds, no sound"
      />
      {!started && (
        <button type="button" onClick={start} aria-label="Play the Lumeo trailer" className="absolute inset-0 grid cursor-pointer place-items-center bg-gradient-to-t from-black/60 via-black/10 to-transparent outline-none focus-visible:ring-2 focus-visible:ring-orange-400">
          <span className="relative grid size-20 place-items-center rounded-full bg-white/10 ring-1 ring-white/25 backdrop-blur-md transition duration-300 group-hover:bg-white/15 group-hover:shadow-[0_0_70px_-4px_rgba(255,107,53,0.85)] motion-safe:group-hover:scale-110 sm:size-24">
            <span aria-hidden="true" className="absolute inset-0 rounded-full ring-1 ring-orange-300/40 motion-safe:animate-ping" />
            <LuPlay aria-hidden="true" className="ml-1 size-8 fill-current text-white sm:size-9" />
          </span>
          <span className="absolute inset-x-4 bottom-4 flex flex-wrap items-center gap-2 font-mono text-[11px] tracking-wider text-white/80 uppercase sm:inset-x-6 sm:bottom-6">
            <span className="rounded-full bg-black/50 px-2.5 py-1 ring-1 ring-white/15 backdrop-blur">Trailer</span>
            <span className="rounded-full bg-black/50 px-2.5 py-1 ring-1 ring-white/15 backdrop-blur">0:25</span>
            <span className="rounded-full bg-black/50 px-2.5 py-1 ring-1 ring-white/15 backdrop-blur">No sound</span>
          </span>
        </button>
      )}
    </div>
  );
}
