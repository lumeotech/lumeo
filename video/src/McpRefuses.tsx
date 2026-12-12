import React from "react";
import { AbsoluteFill } from "remotion";
import { C, MONO, TEXT } from "./Ad";
import { DARK_CARD, grad } from "./IdlexCollab";
import { Label, SUNSET } from "./HubFilm";
import { Ground, LIGHT } from "./StyleStudy";
import data from "../../brand/x/mcp-fun-fact/calls.json";
import returned from "../../brand/x/mcp-fun-fact/returned-image.png";

/**
 * X still for the MCP fun fact (12 Dec 2026), in the house look of HubFilm: make_post refusing a sentence as an X banner,
 * next to the same sentence passing as a 16:9 post. Every word in the cards is read from brand/x/mcp-fun-fact/calls.json,
 * the two raw answers of https://lumeo.technology/api/mcp; returned-image.png is a capture of the link the second
 * answer gave. The dashed frame is ours: it marks where an image would be. No CA (it goes in the first reply).
 * Render: npx remotion still src/index-mcp-refuses.tsx McpRefuses ../brand/x/mcp-fun-fact/mcp-refuses-16x9.png --scale=0.8333333333 --config=remotion.site.config.js
 */

const INK = "#141211", DIM = "#B3AEA6", RED = "#FF7A66", W = 820;
const [refused, passed] = data.calls;
const when = new Date(refused.at);
const stamp = `${when.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" })}, ${refused.at.slice(11, 16)} UTC`;
const mono: React.CSSProperties = { fontFamily: MONO, fontSize: 22, lineHeight: 1.5 };

const Call: React.FC<{ x: number; call: (typeof data.calls)[number]; status: string; color: string; children: React.ReactNode }> = ({ x, call, status, color, children }) => (
  <div style={{ position: "absolute", left: x, top: 64, width: W, height: 604, boxSizing: "border-box", ...DARK_CARD, padding: "28px 34px", color: C.cream }}>
    <div style={{ display: "flex", justifyContent: "space-between" }}>
      <Label color={DIM} style={{ textTransform: "none", letterSpacing: "0.04em" }}>tools/call · <span style={{ color: C.cream }}>make_post</span></Label>
      <Label color={color} style={{ textTransform: "none", letterSpacing: "0.04em" }}>{status}</Label>
    </div>
    <div style={{ ...mono, marginTop: 14 }}>
      {Object.entries(call.request.params.arguments).map(([k, v]) => <div key={k} style={{ paddingLeft: 105.6, textIndent: -105.6 }}><span style={{ color: DIM }}>{`${k}:`.padEnd(8, "\u00a0")}</span><span style={{ color: k === "format" ? C.amber : C.cream }}>{v}</span></div>)}
    </div>
    <div style={{ height: 1.5, background: "rgba(244,241,234,.14)", margin: "20px 0" }} />
    {children}
  </div>
);

const refusal = refused.response.result.content[0].text.split("\n");
const checks = passed.response.result.structuredContent!.checks;

export const McpRefuses: React.FC = () => (
  <AbsoluteFill style={{ overflow: "hidden" }}>
    <Ground glow={[50, 14]} />
    <Call x={128} call={refused} status={`isError: ${refused.response.result.isError}`} color={RED}>
      <div style={mono}>{refusal.map((l) => <div key={l} style={l.includes("FAIL") ? { color: RED, marginTop: 12, fontWeight: 500 } : undefined}>{l}</div>)}</div>
      <div style={{ position: "absolute", left: 34, right: 34, bottom: 34, height: 132, borderRadius: 14, border: "2px dashed rgba(244,241,234,.26)", display: "flex", alignItems: "center", justifyContent: "center", fontFamily: TEXT, fontWeight: 600, fontSize: 28, color: DIM }}>No image returned</div>
    </Call>
    <Call x={128 + W + 24} call={passed} status={`${checks.filter((c) => c.pass).length}/${checks.length} checks pass`} color={C.green}>
      <div style={{ ...mono, fontSize: 20, wordBreak: "break-all" }}>{passed.response.result.content[0].text.split("\n")[0]}</div>
      <div style={{ position: "absolute", left: 34, right: 34, bottom: 34, display: "flex", justifyContent: "space-between", alignItems: "center" }}>
        <img src={returned} style={{ width: 388, borderRadius: 14, boxShadow: "0 0 0 1px rgba(244,241,234,.16)" }} />
        <div style={{ display: "flex", flexDirection: "column", gap: 5, width: 320 }}>
          {checks.map((c) => <div key={c.name} style={{ display: "flex", alignItems: "center", gap: 14, fontFamily: TEXT, fontWeight: 600, fontSize: 26, lineHeight: "32px" }}><svg width="24" height="24" viewBox="0 0 24 24" style={{ opacity: c.pass ? 1 : 0 }}><path d="M5 12.5l4.5 4.5L19 7.5" fill="none" stroke={C.green} strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" /></svg>{c.name}</div>)}
        </div>
      </div>
    </Call>

    <div style={{ position: "absolute", left: 128, top: 712, width: 1664, height: 1.5, background: "rgba(20,18,17,.18)" }} />
    <div style={{ position: "absolute", left: 128, top: 746 }}>
      <div style={{ fontFamily: MONO, fontWeight: 500, fontSize: 22, letterSpacing: "0.2em", color: C.ember }}>MCP · FUN FACT</div>
      <div style={{ marginTop: 20, fontFamily: LIGHT, fontWeight: 500, fontSize: 108, lineHeight: 1.02, letterSpacing: "-0.045em", color: INK, whiteSpace: "nowrap" }}>
        <div>No passing layout,</div>
        <div style={{ display: "inline-block", ...grad(SUNSET), paddingBottom: 14, paddingRight: 8 }}>no post.</div>
      </div>
    </div>
    <div style={{ position: "absolute", right: 128, top: 746, display: "flex", flexDirection: "column", alignItems: "flex-end", gap: 14 }}>
      <Label color={INK} style={{ textTransform: "none", letterSpacing: "0.04em" }}>{data.endpoint}</Label>
      <Label>Two live calls, same sentence</Label>
      <Label>{stamp}</Label>
    </div>
  </AbsoluteFill>
);
