"use client";

import React from "react";
import { AbsoluteFill, Img, useCurrentFrame } from "remotion";
import { MOTION, WIPE, type SeriesPlan, type SeriesScene } from "@/lib/brand-series";
import { Backdrop, PixelWipe, Words, io } from "./BrandVideo";

/**
 * A video of a brand series (update 49b) as a Remotion composition. Every box, size and frame comes from planSeries;
 * this draws them with the same moves in every video of the series: blocks rise in their slot order, table rules draw
 * from the left, the takeaway sits on a full-bleed card in the kit's accent (to its extra), and the series' transition
 * (pixel wipe or color sweep) runs at every cut. The logo is the kit's own file, only moved and scaled.
 */

const rgba = (hex: string, a: number) => `rgba(${parseInt(hex.slice(1, 3), 16)},${parseInt(hex.slice(3, 5), 16)},${parseInt(hex.slice(5, 7), 16)},${a})`;

/** A panel in the kit's accent that slides in from the left until it covers the frame at `at`, then slides off to the right. */
const Sweep: React.FC<{ plan: SeriesPlan; at: number }> = ({ plan, at }) => {
  const f = useCurrentFrame();
  const t = f - at;
  if (t < -WIPE.before || t > WIPE.after) return null;
  const x = t <= 0 ? -1 + io(t, -WIPE.before, 0) : io(t, 2, WIPE.after);
  return <AbsoluteFill style={{ transform: `translateX(${x * 100}%)`, background: `linear-gradient(90deg, ${[plan.accent, plan.extra].join(", ")})` }} />;
};

const Scene: React.FC<{ plan: SeriesPlan; s: SeriesScene; at: number }> = ({ plan, s, at }) => {
  const f = useCurrentFrame();
  const when = (order: number) => at + MOTION.delay + order * MOTION.stagger;
  const ca = s.texts.find((t) => t.slot === "ca" && t.lines.length);
  return (
    <AbsoluteFill>
      {s.logos.map((l, i) => {
        const p = io(f, at, at + MOTION.dur + 2);
        return <Img key={i} src={l.src} style={{ position: "absolute", left: l.rect.x, top: l.rect.y, width: l.rect.w, height: l.rect.h, objectFit: "contain", opacity: p, transform: `scale(${0.86 + 0.14 * p})` }} />;
      })}
      {s.rules.map((r, i) => {
        const p = io(f, when(1 + i), when(1 + i) + MOTION.dur);
        return <div key={i} style={{ position: "absolute", left: r.x, top: r.y, width: r.w, height: Math.max(1, r.h), background: rgba(plan.text, 0.16), transform: `scaleX(${p})`, transformOrigin: "0 0" }} />;
      })}
      {ca && (() => {
        const p = io(f, when(ca.order), when(ca.order) + MOTION.dur);
        const padX = ca.size * 1.1, padY = ca.size * 0.5;
        return <div style={{ position: "absolute", left: ca.box.x - padX, top: ca.box.y - padY, width: ca.box.w + 2 * padX, height: ca.box.h + 2 * padY, borderRadius: 999, background: rgba(plan.text, 0.07), boxShadow: `inset 0 0 0 1.5px ${rgba(plan.text, 0.18)}`, opacity: p }} />;
      })()}
      {s.texts.map((t, i) => <Words key={i} t={t} at={when(t.order)} />)}
    </AbsoluteFill>
  );
};

export const SeriesVideo: React.FC<{ plan: SeriesPlan }> = ({ plan }) => {
  const f = useCurrentFrame();
  const { scenes, cuts } = plan.timeline;
  const cur = [...scenes].reverse().find((s) => f >= s.from) ?? scenes[0];
  const s = plan.scenes[cur.id];
  return (
    <AbsoluteFill style={{ background: plan.ground, overflow: "hidden" }}>
      <Backdrop plan={plan} />
      {s.card && <AbsoluteFill style={{ background: s.card.length > 1 ? `linear-gradient(120deg, ${s.card.join(", ")})` : s.card[0] }} />}
      <Scene key={cur.id} plan={plan} s={s} at={cur.from === 0 ? 0 : cur.from + MOTION.lead} />
      {cuts.map((c) => (plan.series.transition === "sweep" ? <Sweep key={c} plan={plan} at={c} /> : <PixelWipe key={c} plan={plan} at={c} />))}
    </AbsoluteFill>
  );
};
