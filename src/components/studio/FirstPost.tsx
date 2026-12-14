"use client";

import Image from "next/image";
import { LuCheck, LuGithub, LuUpload, LuX } from "react-icons/lu";
import LinkKitForm from "@/components/LinkKitForm";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

/** The getting started guide: the one thing to do next, and how far along the first post is. */
export default function FirstPost({ brand, words, exported, onUpload, onRead, onWrite, onGithub, onClose }: {
  brand: boolean; words: boolean; exported: boolean;
  onUpload: () => void; onRead: (link: string) => void; onWrite: () => void; onGithub: () => void; onClose: () => void;
}) {
  const steps = [["Brand", brand], ["Words", words], ["Download", exported]] as const;
  const next = steps.findIndex(([, done]) => !done);
  const [title, sub] = next === 0 ? ["Paste a link. Get your first post.", "Lumeo reads the logo and colors of your site, X or GitHub. With a repo, your newest push becomes the words."]
    : next === 1 ? ["Now say what happened", "One sentence is enough, like “v2 is live”. Or let your newest GitHub push say it."]
    : next === 2 ? ["Pick a layout and download it", "Every layout you can download has passed the six brand checks."]
    : ["Your first post is done", "The next one takes a sentence. It comes out in the same brand."];
  return (
    <>
      {next === 0 && <Image src="/guide/first-posts.webp" alt="Three posts made in Lumeo, each in a different brand" width={880} height={420} priority className="h-auto w-full" />}
      <button type="button" onClick={onClose} aria-label="Close the getting started guide" className={cn("absolute top-2 right-2 grid size-9 place-items-center rounded-full text-white transition", next === 0 ? "bg-black/60 hover:bg-black/80" : "hover:bg-white/[0.08]")}><LuX className="size-4" /></button>
      <div className="space-y-4 p-5">
        <div>
          <p className={cn("font-heading text-xl leading-tight font-extrabold tracking-tight text-balance", next !== 0 && "pr-8")}>{title}</p>
          <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">{sub}</p>
        </div>
        {next === 0 && (
          <div className="space-y-1">
            <LinkKitForm stacked onRead={onRead} />
            <Button variant="ghost" className="h-11 w-full rounded-full text-sm text-muted-foreground" onClick={onUpload}><LuUpload aria-hidden />Upload my logo instead</Button>
          </div>
        )}
        {next === 1 && (
          <div className="flex gap-2">
            <Button className="h-11 flex-1 rounded-full" onClick={onWrite}>Write it</Button>
            <Button variant="secondary" className="h-11 flex-1 rounded-full" onClick={onGithub}><LuGithub aria-hidden />Use a push</Button>
          </div>
        )}
        {next === -1 && <Button className="h-11 w-full rounded-full" onClick={onWrite}>Write the next one</Button>}
        <ol aria-label="Progress" className="flex gap-1.5">
          {steps.map(([label, done], i) => (
            <li key={label} aria-current={i === next ? "step" : undefined} className={cn("flex-1 space-y-1.5 text-xs", done ? "text-emerald-300" : i === next ? "text-foreground" : "text-muted-foreground")}>
              <span className={cn("block h-1 rounded-full", done ? "bg-emerald-400" : i === next ? "bg-orange-400" : "bg-white/10")} />
              <span className="flex items-center gap-1">{label}{done && <LuCheck className="size-3" aria-label="done" />}</span>
            </li>
          ))}
        </ol>
        {next === 0 && <p className="text-xs leading-relaxed text-muted-foreground">Your kit stays in this browser unless you sign in or publish a Hub.</p>}
      </div>
    </>
  );
}
