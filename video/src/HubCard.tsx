import React from "react";
import { AbsoluteFill, Img } from "remotion";
import icon from "../../public/lumeo-icon.svg";
import { MONO, TEXT } from "./Ad";
import { SUNSET } from "./HubFilm";
import { Art, by, setOf } from "./HubFilm2";
import { P } from "./IdlexBadges";
import { grad } from "./IdlexCollab";
import { Ground, LIGHT } from "./StyleStudy";

/**
 * The picture a link to the Robinhood Chain Hub shows on X and in chats (public/og/robinhood-chain-hub.png). The posts
 * are the engine's, in kits read from each project's own site (projects.json, as in HubFilm2). The market cards stay
 * out: their figures would be old by the time someone sees the link.
 */
const COLS = [["PLAYR", "HARMONIC", "SPORTS", "PONS", "HEY"], ["HEY", "GAGE", "OFFROUTER", "HOOKR", "HARMONIC"]];
const W = 300;

export const HubCard: React.FC = () => (
  <AbsoluteFill style={{ overflow: "hidden" }}>
    <Ground />
    <div style={{ position: "absolute", inset: 0, perspective: 1700 }}>
      <div style={{ position: "absolute", left: 622, top: -62, transformStyle: "preserve-3d", transformOrigin: "0 50%", transform: "rotateX(12deg) rotateY(-16deg) rotateZ(5deg)", display: "flex", gap: 18 }}>
        {COLS.map((col, c) => (
          <div key={c} style={{ display: "flex", flexDirection: "column", gap: 18, marginTop: c ? -70 : 0 }}>
            {col.map((s) => { const p = by(s); return <Art key={s} v={setOf(p)[0]} p={p} w={W} />; })}
          </div>
        ))}
      </div>
    </div>
    <div style={{ position: "absolute", left: 64, top: 60, display: "flex", alignItems: "center", gap: 14, fontFamily: LIGHT, fontWeight: 600, fontSize: 38, letterSpacing: "-0.04em", color: P.ink }}>
      <Img src={icon} width={46} height={46} alt="" />lumeo
    </div>
    <div style={{ position: "absolute", left: 64, top: 196, fontFamily: LIGHT, fontWeight: 600, fontSize: 80, lineHeight: 1.0, letterSpacing: "-0.05em", color: P.ink }}>
      Every brand<br />on <span style={{ ...grad(SUNSET), paddingRight: "0.05em" }}>Robinhood<br />Chain</span>
    </div>
    <div style={{ position: "absolute", left: 64, top: 462, width: 500, fontFamily: TEXT, fontWeight: 500, fontSize: 27, lineHeight: 1.35, color: "#5E5850" }}>
      A brand kit for each project, read from its own site.
    </div>
    <div style={{ position: "absolute", right: 24, bottom: 22, fontFamily: MONO, fontWeight: 500, fontSize: 17, color: "#F5C451", background: "#2A2210", padding: "9px 16px", borderRadius: 999 }}>Examples by Lumeo, not by these teams</div>
  </AbsoluteFill>
);
