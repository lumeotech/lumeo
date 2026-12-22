import { BASS, createListener, FLOW, frameAt, historyAt, HISTORY, LOUD, RATE, STRIDE, WINDOW, type Track } from "@/lib/live/sound";

/** Where /live gets its sound: a song (a file, a recording, the demo) or the microphone. All of it stays in this browser. */

const SONG_RATE = 44100;
/** A song is held in memory whole, so it can only be so long. */
export const MAX_MINUTES = 12, MAX_BYTES = 150_000_000;

export type Song = { name: string; buffer: AudioBuffer; track: Track; /** The loudest sample of each of 480 parts, for the strip under the picture. */ peaks: Float32Array };

const peaksOf = (mono: Float32Array, n = 480) => Float32Array.from({ length: n }, (_, k) => { let top = 0; for (let i = Math.floor((k * mono.length) / n); i < ((k + 1) * mono.length) / n; i += 8) top = Math.max(top, Math.abs(mono[i])); return top; });

export function ask<T>(message: object, transfer: Transferable[] = []): Promise<T> {
  const worker = new Worker(new URL("./sound.worker.ts", import.meta.url), { type: "module" });
  return new Promise<T>((ok, fail) => {
    worker.onmessage = (e) => ok(e.data as T);
    worker.onerror = () => fail(new Error("That could not be read. Reload the page and try again."));
    worker.postMessage(message, transfer);
  }).finally(() => worker.terminate());
}

export async function demoSong(): Promise<Song> {
  const { track, l, r } = await ask<{ track: Track; l: Float32Array<ArrayBuffer>; r: Float32Array<ArrayBuffer> }>({ rate: SONG_RATE });
  const buffer = new AudioBuffer({ length: l.length, numberOfChannels: 2, sampleRate: SONG_RATE });
  buffer.copyToChannel(l, 0); buffer.copyToChannel(r, 1);
  return { name: "Lumeo demo track", buffer, track, peaks: peaksOf(l) };
}

export async function readSong(file: Blob, name: string): Promise<Song> {
  if (file.size > MAX_BYTES) throw new Error(`That file is over ${MAX_BYTES / 1e6} MB. Try an MP3 of it.`);
  let buffer: AudioBuffer;
  try { buffer = await new OfflineAudioContext(2, 1, SONG_RATE).decodeAudioData(await file.arrayBuffer()); }
  catch { throw new Error("This browser cannot read that file as sound. Try an MP3, WAV or M4A."); }
  if (buffer.duration > MAX_MINUTES * 60) throw new Error(`That is ${Math.round(buffer.duration / 60)} minutes long. Up to ${MAX_MINUTES} minutes work here.`);
  if (buffer.duration < 0.5) throw new Error("That sound is shorter than half a second.");
  const mono = buffer.getChannelData(0).slice();
  if (buffer.numberOfChannels > 1) { const r = buffer.getChannelData(1); for (let i = 0; i < mono.length; i++) mono[i] = (mono[i] + r[i]) / 2; }
  const peaks = peaksOf(mono);
  if (!peaks.some((p) => p > 0.002)) throw new Error("That file is silent.");
  const { track } = await ask<{ track: Track }>({ mono, rate: SONG_RATE }, [mono.buffer]);
  return { name, buffer, track, peaks };
}

/** What the picture is drawn from at one moment. */
export type Heard = { frame: Float32Array; past: Float32Array; at: number };

/** Plays a song in a loop, with sound or as a silent preview, and tells what is heard right now. */
export function createPlayer() {
  let ctx: AudioContext | null = null, node: AudioBufferSourceNode | null = null, song: Song | null = null, from = 0, since = 0, playing = false, muted = true, turn = 0;
  const frame = new Float32Array(STRIDE), past = new Float32Array(HISTORY * 2);
  const now = () => (ctx && !muted ? ctx.currentTime : performance.now() / 1000);
  // What is heard now left the page a moment ago (much longer over Bluetooth).
  const late = () => (ctx && !muted ? Math.min(0.4, ctx.outputLatency || ctx.baseLatency || 0) : 0);
  const raw = () => (playing ? Math.max(from, from + now() - since - late()) : from);
  const at = () => (song ? raw() % song.buffer.duration : 0);
  const halt = () => { from = at(); playing = false; turn++; if (node) { node.onended = null; node.stop(); node.disconnect(); node = null; } };

  return {
    at,
    get song() { return song; }, get playing() { return playing; }, get muted() { return muted; },
    load(next: Song) { halt(); song = next; from = 0; },
    /** `silent`: moves without a sound, which a page may do before anyone has clicked. */
    async play(silent = false) {
      if (!song) return;
      halt();
      muted = silent;
      if (!silent) {
        ctx ??= new AudioContext();
        // Waited for only when it must be, and dropped when something newer was asked for meanwhile, or two would play at once.
        const mine = turn;
        if (ctx.state !== "running") await ctx.resume();
        if (mine !== turn) return;
        node = ctx.createBufferSource();
        node.buffer = song.buffer; node.loop = true;
        node.connect(ctx.destination);
        node.start(0, from);
      }
      since = now(); playing = true;
    },
    pause: halt,
    seek(t: number) { const was = playing, silent = muted; halt(); from = Math.max(0, Math.min(t, (song?.buffer.duration ?? 0) - 0.01)); if (was) void this.play(silent); },
    hear(): Heard | null {
      if (!song) return null;
      const t = at();
      frameAt(song.track, t, frame);
      // Round the loop the scenes keep moving on instead of jumping back.
      frame[FLOW] += Math.floor(raw() / song.buffer.duration) * song.track.data[song.track.data.length - STRIDE + FLOW];
      return { frame, past: historyAt(song.track, t, past), at: t };
    },
    close() { halt(); void ctx?.close(); ctx = null; },
  };
}
export type Player = ReturnType<typeof createPlayer>;

export type Mic = { hear: () => Heard; /** Keeps what the microphone hears until `stop`, which hands it back. */ record: () => { stop: () => Promise<Blob> }; close: () => void };

/** Asks for the microphone. Call it from a click; the browser shows its own question. */
export async function openMic(): Promise<Mic> {
  if (!navigator.mediaDevices?.getUserMedia) throw new Error("This browser gives no access to a microphone.");
  let stream: MediaStream;
  // Music is what is listened to here, so the filters that clean up speech are off.
  try { stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } }); }
  catch (e) { throw new Error((e as Error).name === "NotFoundError" ? "No microphone was found." : "The microphone is blocked. Allow it for this site in your browser, then try again."); }
  return hearStream(stream);
}

/** Asks for the sound of a tab or the whole screen (the browser's own picker; call it from a click or key). */
export async function openDesktop(): Promise<Mic> {
  if (!navigator.mediaDevices?.getDisplayMedia) throw new Error("This browser cannot share the sound of your screen.");
  let stream: MediaStream;
  try { stream = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: true }); }
  catch { throw new Error("Sharing was stopped."); }
  // Only the sound is listened to; the picture is let go at once.
  stream.getVideoTracks().forEach((t) => { t.stop(); stream.removeTrack(t); });
  if (!stream.getAudioTracks().length) throw new Error("No sound came with it. Share a tab or your screen with “Share audio” on.");
  return hearStream(stream);
}

async function hearStream(stream: MediaStream): Promise<Mic> {
  const ctx = new AudioContext(), ear = ctx.createAnalyser(), listener = createListener(ctx.sampleRate), win = new Float32Array(WINDOW), frame = new Float32Array(STRIDE), past = new Float32Array(HISTORY * 2);
  ear.fftSize = WINDOW;
  ctx.createMediaStreamSource(stream).connect(ear);
  await ctx.resume();
  const start = ctx.currentTime;
  let last = start, owed = 0;
  return {
    hear() {
      const now = ctx.currentTime, dt = Math.min(0.1, now - last);
      if (dt > 0.004) {
        last = now;
        ear.getFloatTimeDomainData(win);
        listener.hear(win, dt, frame);
        for (owed += dt * RATE; owed >= 1; owed--) { past.copyWithin(2, 0); past[0] = frame[LOUD]; past[1] = frame[BASS]; }
      }
      return { frame, past, at: now - start };
    },
    record() {
      const parts: Blob[] = [], tape = new MediaRecorder(stream);
      tape.ondataavailable = (e) => parts.push(e.data);
      tape.start();
      return { stop: () => new Promise<Blob>((ok) => { tape.onstop = () => ok(new Blob(parts, { type: tape.mimeType })); if (tape.state === "inactive") ok(new Blob(parts)); else tape.stop(); }) };
    },
    close() { stream.getTracks().forEach((t) => t.stop()); void ctx.close(); },
  };
}

/** The sound of a clip, cut from its song, with a short fade where it starts or stops in the middle. */
export function clipSound(song: Song, from: number, seconds: number): AudioBuffer {
  const { buffer } = song, sr = buffer.sampleRate, a = Math.round(from * sr), n = Math.max(1, Math.min(buffer.length - a, Math.round(seconds * sr))), out = new AudioBuffer({ length: n, numberOfChannels: buffer.numberOfChannels, sampleRate: sr });
  const up = from > 0.01 ? 0.04 * sr : 1, down = a + n < buffer.length - sr * 0.01 ? 0.6 * sr : 1;
  for (let c = 0; c < buffer.numberOfChannels; c++) {
    const part = buffer.getChannelData(c).slice(a, a + n);
    for (let i = 0; i < up && i < n; i++) part[i] *= i / up;
    for (let i = 0; i < down && i < n; i++) part[n - 1 - i] *= i / down;
    out.copyToChannel(part, c);
  }
  return out;
}
