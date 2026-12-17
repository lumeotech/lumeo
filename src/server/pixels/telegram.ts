import "server-only";
import type { PixelKind } from "@/lib/pixels";
import type { JobRow } from "./service";

const METHOD: Record<PixelKind, [string, string, string]> = { scene: ["sendPhoto", "photo", "scene.jpg"], desktop: ["sendDocument", "document", "wallpaper-desktop.jpg"], phone: ["sendDocument", "document", "wallpaper-phone.jpg"], banner: ["sendDocument", "document", "header.jpg"], post: ["sendPhoto", "photo", "post.jpg"], intro: ["sendVideo", "video", "intro.mp4"] };

/** A drawn job's file to the chat that asked for it, as a reply. Wallpapers go as files, so Telegram keeps their full size. */
export async function sendJob(token: string, job: JobRow, file: Blob, caption: string): Promise<boolean> {
  if (!job.chat) return false;
  // A WebM intro (browsers without an MP4 encoder) goes as a file: Telegram plays only MP4 inline.
  const [method, field, name] = file.type === "video/webm" ? ["sendDocument", "document", "intro.webm"] : METHOD[job.kind], form = new FormData();
  form.set("chat_id", job.chat);
  // A GPU node's picture is a PNG or WebP: the name says so.
  const ext = { "image/png": ".png", "image/webp": ".webp" }[file.type];
  form.set(field, file, `${job.input.name.toLowerCase().replace(/[^a-z0-9]+/g, "-")}-${ext ? name.replace(/\.jpg$/, ext) : name}`);
  form.set("caption", caption);
  if (job.replyTo) form.set("reply_parameters", JSON.stringify({ message_id: job.replyTo, allow_sending_without_reply: true }));
  try {
    const r = await fetch(`https://api.telegram.org/bot${token}/${method}`, { method: "POST", body: form, signal: AbortSignal.timeout(20_000) });
    return ((await r.json().catch(() => ({}))) as { ok?: boolean }).ok === true;
  } catch { return false; }
}
