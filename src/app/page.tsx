import type { CSSProperties, ReactNode } from "react";
import Link from "next/link";
import { IconTile, SiteFooter, SiteNav } from "@/components/Chrome";
import BuiltWith from "@/components/BuiltWith";
import FormatPicker from "@/components/FormatPicker";

type Shape = CSSProperties;
type Tile = { w: number; bg: string; fg: string; label: string; head: [string, string]; size: number; shapes: Shape[] };
type Kit = { id: string; desc: string; tiles: Tile[] };

const circle = (size: number, bg: string, right: number, top: number): Shape => ({ width: size, height: size, borderRadius: "50%", background: bg, right, top });
const ring = (size: number, color: string, right: number, top: number): Shape => ({ width: size, height: size, borderRadius: "50%", border: `22px solid ${color}`, right, top, boxSizing: "border-box" });
const stripe = (w: number, bg: string, right: number): Shape => ({ width: w, height: 400, background: bg, right, top: -100, transform: "rotate(24deg)" });

// Sample kits: illustrations with made-up brands, as on the static site.
const KITS: Kit[] = [
  {
    id: "KIT 01", desc: "sample · plum / pink / cream",
    tiles: [
      { w: 570, bg: "#3A1D5C", fg: "#FFE9C7", label: "X banner · 1500 × 500", head: ["Compute that pays", "its own way."], size: 34, shapes: [circle(260, "#F2C4E0", -60, -40), circle(120, "#3A1D5C", 10, 30)] },
      { w: 338, bg: "#F2C4E0", fg: "#3A1D5C", label: "Post image · 16:9", head: ["Dev burn 03", "1,000,000 $SMPL"], size: 26, shapes: [circle(150, "#3A1D5C", -50, -50)] },
      { w: 190, bg: "#FFE9C7", fg: "#3A1D5C", label: "Square · 1:1", head: ["Node client", "is out."], size: 22, shapes: [circle(110, "#F2C4E0", -30, -30)] },
    ],
  },
  {
    id: "KIT 02", desc: "sample · orange / black / sand",
    tiles: [
      { w: 570, bg: "#111111", fg: "#FFE2B8", label: "X banner · 1500 × 500", head: ["Liquidity,", "without the wait."], size: 34, shapes: [stripe(70, "#FF5A1F", 90), stripe(22, "#FFE2B8", 40)] },
      { w: 338, bg: "#FF5A1F", fg: "#111111", label: "Post image · 16:9", head: ["Listed.", "Trading is open."], size: 26, shapes: [stripe(36, "#111111", 40)] },
      { w: 190, bg: "#FFE2B8", fg: "#111111", label: "Square · 1:1", head: ["Audit", "passed."], size: 22, shapes: [stripe(30, "#FF5A1F", 24)] },
    ],
  },
  {
    id: "KIT 03", desc: "sample · navy / ice / white",
    tiles: [
      { w: 570, bg: "#143A8C", fg: "#F2F6FF", label: "X banner · 1500 × 500", head: ["Every agent", "gets a wallet."], size: 34, shapes: [ring(240, "#CFE0FF", -40, -30), ring(110, "#CFE0FF", 25, 35)] },
      { w: 338, bg: "#CFE0FF", fg: "#143A8C", label: "Post image · 16:9", head: ["v0.4 is out.", "What changed:"], size: 26, shapes: [ring(160, "#143A8C", -50, -60)] },
      { w: 190, bg: "#F2F6FF", fg: "#143A8C", label: "Square · 1:1", head: ["10,000", "holders."], size: 22, shapes: [ring(120, "#CFE0FF", -40, -40)] },
    ],
  },
];

const SAMPLE = { ground: "#3A1D5C", accent: "#F2C4E0", text: "#FFE9C7" };

/** Small illustrations for the three steps (sample kit, not real output). */
function KitCard() {
  return (
    <div className="mini-card">
      <span className="mini-label mono">brand kit · sample</span>
      <div className="mini-kit">
        <span className="mini-logo">S</span>
        <div className="mini-swatches">
          {Object.values(SAMPLE).map((c) => <span key={c} style={{ background: c }} title={c} />)}
        </div>
      </div>
      <div className="mini-type">
        <span className="display">Aa</span>
        <span>Aa</span>
        <span className="mono mini-values">{Object.values(SAMPLE).join("  ")}</span>
      </div>
    </div>
  );
}

function FormatsCard() {
  return (
    <div className="mini-card mini-formats">
      <span className="mini-label mono">formats</span>
      <div className="mini-frames">
        <span style={{ aspectRatio: "3 / 1", width: "100%" }}><i className="mono">3:1</i></span>
        <span style={{ aspectRatio: "16 / 9", width: "62%" }}><i className="mono">16:9</i></span>
        <span style={{ aspectRatio: "1 / 1", width: "34%" }}><i className="mono">1:1</i></span>
      </div>
    </div>
  );
}

function SentenceCard() {
  return (
    <div className="mini-card">
      <span className="mini-label mono">one sentence</span>
      <div className="mini-input">Dev burn 03: 1,000,000 $SMPL<span className="caret" aria-hidden="true" /></div>
      <div className="mini-outs">
        {[SAMPLE.ground, SAMPLE.accent, SAMPLE.text].map((bg, i) => (
          <span key={bg} style={{ background: bg, color: i === 0 ? SAMPLE.text : SAMPLE.ground }}>Dev burn 03</span>
        ))}
      </div>
    </div>
  );
}

const STEPS: { n: string; tag: string; title: string; body: string; art: ReactNode }[] = [
  { n: "01", tag: "Once per project", title: "Build your brand kit", body: "Upload the logo as SVG or PNG. Choose up to four colors and one or two typefaces. Done once per project.", art: <KitCard /> },
  { n: "02", tag: "Per placement", title: "Pick a format", body: "Choose where the visual is going. Lumeo sets the size, the safe area and the text limits for that placement.", art: <FormatsCard /> },
  { n: "03", tag: "Every post", title: "Write one sentence", body: "Type what you are announcing. You get several layouts in your brand, ready to download and post.", art: <SentenceCard /> },
];

const FIXED = ["Logo file, proportions and clear space", "Exact color values from the kit", "Typeface, weights and casing", "Size and safe area of the format"];
const CHANGES = ["Headline and numbers you typed", "Layout and composition", "Generated background or scene", "Which kit color leads"];

const STATUS = [
  { when: "Building now", tone: "tag-purple", title: "Brand kit and static images.", body: "Kit editor, built-in formats, PNG download." },
  { when: "Planned next", tone: "tag-peach", title: "Short announcement video.", body: "The same kit applied to clips of a few seconds." },
  { when: "Planned later", tone: "tag-grey", title: "API and external compute.", body: "Generate from your own tools, with jobs able to run on outside GPU networks." },
];

const CHIPS = [
  { label: "X banner", color: "#FFB627" },
  { label: "Post image", color: "#FF6B35" },
  { label: "Square post", color: "#E0348C" },
  { label: "DEX header", color: "#7B3FE4" },
];

export default function Home() {
  return (
    <div className="page" id="top">
      <SiteNav
        links={[{ href: "#how", label: "How it works" }, { href: "#outputs", label: "Formats" }, { href: "#status", label: "Status" }]}
        cta={{ href: "/docs", label: "Docs" }}
      />

      <section className="hero">
        <span className="tag tag-purple">Visual studio for token projects · in development</span>
        <h1>
          One <IconTile size="inline" /> brand.<br />
          <span className="grad">Every visual.</span>
        </h1>
        <div className="chips">
          {CHIPS.map((c) => (
            <a key={c.label} href="#outputs" className="chip">
              <span className="chip-swatch" style={{ background: c.color }} aria-hidden="true" />
              {c.label}
            </a>
          ))}
        </div>
        <p className="hero-lede">Upload your logo, set your colors and type once. Lumeo turns one sentence into banners, post images and headers that all look like they came from the same team.</p>
        <div className="btns">
          <Link href="/docs" className="pill pill-grad">Read the docs</Link>
          <a href="#how" className="pill pill-outline">See how it works</a>
        </div>
      </section>

      <section className="shell">
        <div className="panel-xl panel-cream showcase">
          {KITS.map((k) => (
            <div className="kit" key={k.id}>
              <div className="kit-meta"><span className="tag tag-white">{k.id}</span><span>{k.desc}</span><span>one logo, three colors, one typeface</span></div>
              <div className="kit-row">
                {k.tiles.map((t) => (
                  <div key={t.label} className="tile" style={{ flex: `0 0 ${t.w}px`, background: t.bg, color: t.fg }}>
                    {t.shapes.map((s, i) => <span key={i} aria-hidden="true" className="shape" style={{ ...s, position: "absolute" }} />)}
                    <span className="tile-label">{t.label}</span>
                    <span className="tile-head" style={{ fontSize: t.size }}>{t.head[0]}<br />{t.head[1]}</span>
                  </div>
                ))}
              </div>
            </div>
          ))}
          <p className="note">Illustrations with made-up sample kits, not real projects. Read each row left to right: three formats, the same brand.</p>
        </div>
      </section>

      <BuiltWith />

      <section className="shell section">
        <div className="panel-xl panel-lavender problem">
          <span className="tag tag-white">The problem</span>
          <h2>General generators forget your logo by the second image.</h2>
          <p>A token project posts a new visual almost every day: a burn, a listing, a release. Each one has to look like the last. Lumeo keeps the logo, colors and type fixed and changes only what the announcement needs.</p>
        </div>
      </section>

      <section id="how" className="shell section">
        <h2 className="h2-center">How it works</h2>
        <div className="rows">
          {STEPS.map((s) => (
            <div className="step-row" key={s.n}>
              <div className="row-art">{s.art}</div>
              <div className="row-text">
                <span className="tag tag-purple">{s.tag}</span>
                <span className="step-num grad">{s.n}</span>
                <h3>{s.title}</h3>
                <p>{s.body}</p>
              </div>
            </div>
          ))}
        </div>
      </section>

      <section id="outputs" className="shell section">
        <div className="panel-xl panel-cream">
          <div className="section-head">
            <span className="tag tag-white">In development</span>
            <h2 className="h2-left">Formats built in</h2>
            <p className="lede">Pick one to see its frame. The kit stays the same in every format.</p>
          </div>
          <FormatPicker />
        </div>
      </section>

      <section className="shell section">
        <div className="panel-xl panel-peach lock">
          <div className="section-head">
            <span className="tag tag-white">Brand lock</span>
            <h2 className="h2-left">The model never draws your logo.</h2>
            <p className="lede">Logo, color and type are placed by the layout engine from the kit you saved. They are not generated, so they cannot drift.</p>
          </div>
          <div className="cols">
            <div className="card">
              <h3 className="card-title" style={{ color: "var(--purple)" }}>Stays fixed</h3>
              <ul>{FIXED.map((x) => <li key={x}>{x}</li>)}</ul>
            </div>
            <div className="card">
              <h3 className="card-title" style={{ color: "var(--muted)" }}>Changes each time</h3>
              <ul>{CHANGES.map((x) => <li key={x}>{x}</li>)}</ul>
            </div>
          </div>
        </div>
      </section>

      <section id="status" className="shell section">
        <h2 className="h2-center">Where Lumeo stands</h2>
        <p className="lede center">Nothing on this list is live yet. This page changes as each part ships.</p>
        <div className="status-list">
          {STATUS.map((s) => (
            <div className="status-row" key={s.when}>
              <span className={`tag ${s.tone}`}>{s.when}</span>
              <span className="what"><strong>{s.title}</strong> <span>{s.body}</span></span>
            </div>
          ))}
        </div>
      </section>

      <section className="shell section">
        <div className="panel-xl gradbg credits">
          <span className="tag tag-white">Not final</span>
          <h2>Credits run on $LUMEO.</h2>
          <p>Each generation costs credits, paid in $LUMEO. Holders get a free daily allowance. Prices and tiers will be published before the studio opens.</p>
          <Link href="/docs#credits" className="pill pill-dark">How credits work</Link>
        </div>
      </section>

      <SiteFooter />
    </div>
  );
}
