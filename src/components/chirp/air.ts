import { Ear, type Heard } from "@/lib/chirp";

/** The two ends of /chirp that touch the device: its speaker and its microphone. The sound stays in this page. */

/** Between two playings of the message, and how often it is played: whoever starts to listen late gets the next one. */
export const PAUSE = 0.7, TIMES = 3;

export type Playing = { /** Seconds into the message, negative in a pause; null once all is over. */ at: () => number | null; stop: () => void };
/** Plays it. Only from a click: browsers keep a page silent until then. */
export async function play(make: (rate: number) => Float32Array<ArrayBuffer>, over: () => void): Promise<Playing> {
  const ctx = new AudioContext();
  try {
    await ctx.resume();
    const x = make(ctx.sampleRate), round = Math.round(PAUSE * ctx.sampleRate) + x.length, buffer = ctx.createBuffer(1, round * TIMES, ctx.sampleRate), data = buffer.getChannelData(0), node = ctx.createBufferSource();
    for (let i = 0; i < TIMES; i++) data.set(x, i * round);
    node.buffer = buffer; node.connect(ctx.destination);
    let gone = false;
    const stop = () => { if (gone) return; gone = true; node.onended = null; node.stop(); void ctx.close(); over(); };
    const from = ctx.currentTime + 0.08;
    node.onended = stop; node.start(from);
    return { stop, at: () => { if (gone) return null; const t = ctx.currentTime - from - (ctx.outputLatency || 0), r = round / ctx.sampleRate; return t < 0 ? 0 : t % r > x.length / ctx.sampleRate ? -1 : t % r; } };
  } catch (e) { void ctx.close(); throw e; }
}

const TAP = `registerProcessor("tap", class extends AudioWorkletProcessor {
  constructor() { super(); this.box = new Float32Array(2048); this.n = 0; }
  process([input]) { const x = input[0]; if (x) for (let i = 0; i < x.length; i++) { this.box[this.n++] = x[i]; if (this.n === this.box.length) { this.port.postMessage(this.box); this.n = 0; } } return true; }
})`;

export type Listening = { ear: Ear; stop: () => void };
/** Asks for the microphone, hence only from a click, and hands on what the ear makes of it. The filters that clean up speech would clean the notes away, so they are off. */
export async function listen(tell: (h: Heard) => void, lost: () => void): Promise<Listening> {
  if (!navigator.mediaDevices?.getUserMedia) throw new Error("This browser gives web pages no microphone.");
  let stream: MediaStream;
  try { stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } }); }
  catch (e) { throw new Error((e as Error).name === "NotFoundError" ? "No microphone was found on this device." : "The microphone is blocked. Allow it for this site in your browser, then press Listen again."); }
  const ctx = new AudioContext(), url = URL.createObjectURL(new Blob([TAP], { type: "text/javascript" }));
  const stop = () => { stream.getTracks().forEach((t) => { t.onended = null; t.stop(); }); if (ctx.state !== "closed") void ctx.close(); };
  try {
    const ear = new Ear(ctx.sampleRate);
    await ctx.resume(); await ctx.audioWorklet.addModule(url);
    const tap = new AudioWorkletNode(ctx, "tap", { numberOfOutputs: 0 });
    tap.port.onmessage = ({ data }: MessageEvent<Float32Array>) => { if (ctx.state !== "closed") tell(ear.push(data)); };
    ctx.createMediaStreamSource(stream).connect(tap);
    stream.getAudioTracks().forEach((t) => { t.onended = () => { stop(); lost(); }; });
    return { ear, stop };
  } catch (e) { stop(); throw e; } finally { URL.revokeObjectURL(url); }
}
