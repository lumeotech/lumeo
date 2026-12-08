import React from "react";
import { AbsoluteFill } from "remotion";
import { Backdrop, Burst, C, DISPLAY, MONO, TEXT, Wordmark, sunsetText } from "./Ad";

/**
 * Still for the post "the code is public": headline on the left, a repository card on the right.
 * Every figure on the card is read from the public repo (github.com/lumeotech/lumeo) on 2026-12-09:
 * top-level entries, commit count, the three newest commit subjects (cut with an ellipsis), tests passing locally.
 * Nothing personal: no wallet, no contract address, no ticker, no names besides the lumeotech account.
 */

const ENTRIES: { name: string; dir: boolean; note: string }[] = [
  { name: "src", dir: true, note: "studio, API v1, agent, proof pages" },
  { name: "video", dir: true, note: "launch and build-log videos" },
  { name: "tests", dir: true, note: "the test suite" },
  { name: "docs", dir: true, note: "how the pipeline works" },
  { name: "public", dir: true, note: "site assets" },
  { name: "README.md", dir: false, note: "start here" },
];

const COMMITS: { hash: string; msg: string }[] = [
  { hash: "b566099", msg: "3D video export: any passing visual as a 16:9 full HD clip…" },
  { hash: "24d05f0", msg: "footer: link the public GitHub repository and its releases…" },
  { hash: "f408132", msg: "proof QR and /check: visuals made from a transaction carry a QR…" },
];

const Folder: React.FC = () => (
  <svg width="26" height="26" viewBox="0 0 24 24" fill={C.ember} style={{ flexShrink: 0 }}>
    <path d="M3 6.5A1.5 1.5 0 0 1 4.5 5h4.6l2 2h8.4A1.5 1.5 0 0 1 21 8.5v9a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 17.5z" />
  </svg>
);

const File: React.FC = () => (
  <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="#a29d95" strokeWidth="1.8" style={{ flexShrink: 0 }}>
    <path d="M6 3h8l4 4v14H6z" /><path d="M14 3v4h4" />
  </svg>
);

const Pill: React.FC<{ children: React.ReactNode; tone?: string }> = ({ children, tone = C.green }) => (
  <span style={{ fontFamily: TEXT, fontWeight: 600, fontSize: 20, color: tone, border: `1.5px solid ${tone}66`, background: `${tone}14`, padding: "4px 14px", borderRadius: 999 }}>{children}</span>
);

const RepoCard: React.FC = () => (
  <div style={{ width: 880, borderRadius: 26, overflow: "hidden", background: "rgba(17,15,14,.92)", boxShadow: "0 0 0 1px rgba(255,255,255,.12), 0 60px 160px -40px rgba(0,0,0,.85), 0 40px 120px -60px rgba(255,107,53,.55)" }}>
    <div style={{ padding: "30px 36px 24px", borderBottom: "1px solid rgba(255,255,255,.08)" }}>
      <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
        <span style={{ fontFamily: MONO, fontSize: 30, color: "#a29d95" }}>lumeotech /</span>
        <span style={{ fontFamily: MONO, fontWeight: 500, fontSize: 30, color: C.cream }}>lumeo</span>
        <Pill>Public</Pill>
      </div>
      <div style={{ marginTop: 14, fontFamily: TEXT, fontWeight: 500, fontSize: 22, color: "#a29d95" }}>A visual studio for brands that post every day</div>
      <div style={{ marginTop: 18, display: "flex", gap: 28, fontFamily: MONO, fontSize: 20, color: "#cfc9bf" }}>
        <span><span style={{ color: C.amber }}>●</span> TypeScript</span>
        <span>118 commits</span>
        <span>122 tests passing</span>
      </div>
    </div>
    {ENTRIES.map((e, i) => (
      <div key={e.name} style={{ display: "flex", alignItems: "center", gap: 18, padding: "15px 36px", borderBottom: i < ENTRIES.length - 1 ? "1px solid rgba(255,255,255,.06)" : "none" }}>
        {e.dir ? <Folder /> : <File />}
        <span style={{ width: 190, fontFamily: MONO, fontWeight: 500, fontSize: 23, color: C.cream }}>{e.name}</span>
        <span style={{ fontFamily: TEXT, fontWeight: 500, fontSize: 21, color: "#8f8a83" }}>{e.note}</span>
      </div>
    ))}
    <div style={{ padding: "20px 36px 26px", background: "rgba(255,255,255,.025)", borderTop: "1px solid rgba(255,255,255,.08)" }}>
      <div style={{ fontFamily: TEXT, fontWeight: 600, fontSize: 18, letterSpacing: "0.08em", textTransform: "uppercase", color: "#8f8a83", marginBottom: 12 }}>Latest commits</div>
      {COMMITS.map((c) => (
        <div key={c.hash} style={{ display: "flex", gap: 18, padding: "6px 0", fontSize: 20, whiteSpace: "nowrap", overflow: "hidden" }}>
          <span style={{ fontFamily: MONO, color: C.ember }}>{c.hash}</span>
          <span style={{ fontFamily: TEXT, fontWeight: 500, color: "#cfc9bf", overflow: "hidden", textOverflow: "ellipsis" }}>{c.msg}</span>
        </div>
      ))}
    </div>
  </div>
);

export const GithubPublic: React.FC = () => (
  <AbsoluteFill style={{ background: C.ink, overflow: "hidden" }}>
    <Backdrop />
    <AbsoluteFill style={{ flexDirection: "row", alignItems: "center", padding: "0 110px", gap: 70 }}>
      <div style={{ flex: 1 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
          <Burst size={50} />
          <Wordmark size={44} />
        </div>
        <div style={{ marginTop: 46, fontFamily: DISPLAY, fontWeight: 800, fontSize: 96, lineHeight: 1.02, letterSpacing: "-0.045em", color: C.cream }}>
          Our code is<br /><span style={sunsetText(0)}>public.</span>
        </div>
        <div style={{ marginTop: 30, maxWidth: 640, fontFamily: TEXT, fontWeight: 500, fontSize: 30, lineHeight: 1.35, color: "#b9b3aa" }}>
          The whole studio, built in the open. Every commit, on GitHub.
        </div>
        <div style={{ marginTop: 44, display: "inline-flex", alignItems: "center", gap: 14, padding: "16px 26px", borderRadius: 999, background: "rgba(255,255,255,.06)", boxShadow: "0 0 0 1px rgba(255,255,255,.12)" }}>
          <svg width="30" height="30" viewBox="0 0 24 24" fill={C.cream}><path d="M12 .5a11.5 11.5 0 0 0-3.64 22.41c.58.1.79-.25.79-.56v-2c-3.2.7-3.88-1.37-3.88-1.37-.52-1.33-1.28-1.69-1.28-1.69-1.05-.72.08-.7.08-.7 1.16.08 1.77 1.19 1.77 1.19 1.03 1.77 2.7 1.26 3.36.96.1-.75.4-1.26.73-1.55-2.55-.29-5.24-1.28-5.24-5.68 0-1.26.45-2.28 1.18-3.09-.12-.29-.51-1.46.11-3.04 0 0 .97-.31 3.17 1.18a11 11 0 0 1 5.77 0c2.2-1.49 3.17-1.18 3.17-1.18.62 1.58.23 2.75.11 3.04.74.81 1.18 1.83 1.18 3.09 0 4.41-2.69 5.38-5.25 5.67.41.36.78 1.06.78 2.14v3.17c0 .31.21.67.8.56A11.5 11.5 0 0 0 12 .5z" /></svg>
          <span style={{ fontFamily: MONO, fontWeight: 500, fontSize: 28, color: C.cream }}>github.com/lumeotech/lumeo</span>
        </div>
      </div>
      <RepoCard />
    </AbsoluteFill>
  </AbsoluteFill>
);
