import type { CSSProperties } from "react";
import Link from "next/link";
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

const STEPS = [
  { n: "01", title: "Build your brand kit", body: "Upload the logo as SVG or PNG. Choose up to four colors and one or two typefaces. Done once per project." },
  { n: "02", title: "Pick a format", body: "Choose where the visual is going. Lumeo sets the size, the safe area and the text limits for that placement." },
  { n: "03", title: "Write one sentence", body: "Type what you are announcing. You get several layouts in your brand, ready to download and post." },
];

const FIXED = ["Logo file, proportions and clear space", "Exact color values from the kit", "Typeface, weights and casing", "Size and safe area of the format"];
const CHANGES = ["Headline and numbers you typed", "Layout and composition", "Generated background or scene", "Which kit color leads"];

const STATUS = [
  { when: "Building now", now: true, title: "Brand kit and static images.", body: "Kit editor, built-in formats, PNG download." },
  { when: "Planned next", now: false, title: "Short announcement video.", body: "The same kit applied to clips of a few seconds." },
  { when: "Planned later", now: false, title: "API and external compute.", body: "Generate from your own tools, with jobs able to run on outside GPU networks." },
];

export default function Home() {
  return (
    <div className="page">
      <div style={{ position: "relative" }}>
        <span aria-hidden="true" className="glow" />
        <header className="wrap site-header">
          <a href="#top" className="brand">
            <img src="/lumeo-icon.svg" alt="" width={30} height={30} />
            lumeo
          </a>
          <nav className="site-nav">
            <a href="#how">How it works</a>
            <a href="#outputs">Formats</a>
            <a href="#status">Status</a>
            <Link href="/docs" className="pill-dark">Docs</Link>
          </nav>
        </header>

        <section id="top" className="wrap hero">
          <span className="eyebrow">Visual studio for token projects · in development</span>
          <h1>One brand.<br /><span className="grad">Every visual.</span></h1>
          <div className="hero-row">
            <p>Upload your logo, set your colors and type once. Lumeo turns one sentence into banners, post images and headers that all look like they came from the same team.</p>
            <div className="btns">
              <Link href="/docs" className="btn gradbg">Read the docs</Link>
              <a href="#how" className="btn btn-outline">See how it works</a>
            </div>
          </div>
        </section>
      </div>

      <section className="wrap kits">
        {KITS.map((k) => (
          <div className="kit" key={k.id}>
            <div className="kit-meta"><b>{k.id}</b><span>{k.desc}</span><span>one logo, three colors, one typeface</span></div>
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
      </section>

      <section className="dark-band">
        <div className="wrap">
          <h2>General generators forget your logo by the second image.</h2>
          <p>A token project posts a new visual almost every day: a burn, a listing, a release. Each one has to look like the last. Lumeo keeps the logo, colors and type fixed and changes only what the announcement needs.</p>
        </div>
      </section>

      <section id="how" className="wrap how">
        <h2 className="h2">How it works</h2>
        <div className="steps">
          {STEPS.map((s) => (
            <div className="step" key={s.n}>
              <span className="step-num grad">{s.n}</span>
              <h3>{s.title}</h3>
              <p>{s.body}</p>
            </div>
          ))}
        </div>
      </section>

      <section id="outputs" className="wrap outputs">
        <div className="stack-12">
          <h2 className="h2">Formats built in</h2>
          <p className="lede">Pick one to see its frame. The kit stays the same in every format.</p>
        </div>
        <FormatPicker />
      </section>

      <section className="lock">
        <div className="wrap">
          <div className="stack-12" style={{ gap: 14 }}>
            <h2 className="h2">The model never draws your logo.</h2>
            <p className="lede">Logo, color and type are placed by the layout engine from the kit you saved. They are not generated, so they cannot drift.</p>
          </div>
          <div className="cols">
            <div className="col">
              <h3 style={{ color: "var(--purple)" }}>Stays fixed</h3>
              <ul>{FIXED.map((x) => <li key={x}>{x}</li>)}</ul>
            </div>
            <div className="col">
              <h3 style={{ color: "var(--muted)" }}>Changes each time</h3>
              <ul>{CHANGES.map((x) => <li key={x}>{x}</li>)}</ul>
            </div>
          </div>
        </div>
      </section>

      <section id="status" className="wrap status">
        <div className="stack-12">
          <h2 className="h2">Where Lumeo stands</h2>
          <p className="lede">Nothing on this list is live yet. This page changes as each part ships.</p>
        </div>
        <div className="status-list">
          {STATUS.map((s) => (
            <div className="status-row" key={s.when}>
              <span className={`when${s.now ? " now" : ""}`}>{s.when}</span>
              <span className="what"><strong>{s.title}</strong> <span>{s.body}</span></span>
            </div>
          ))}
        </div>
      </section>

      <section className="wrap credits">
        <div className="credits-card gradbg">
          <div>
            <h2>Credits run on $LUMEO.</h2>
            <p>Each generation costs credits, paid in $LUMEO. Holders get a free daily allowance. Prices and tiers will be published before the studio opens.</p>
          </div>
          <Link href="/docs#credits">How credits work</Link>
        </div>
      </section>

      <footer className="site-footer">
        <div className="wrap">
          <span className="wordmark">lumeo</span>
          <span className="links"><Link href="/docs">Docs</Link><span>X: [YOUR X HANDLE]</span><span>Contact: [YOUR EMAIL]</span></span>
          <span className="legal">Lumeo is in development. Nothing on this site is financial advice or an offer to sell tokens.</span>
        </div>
      </footer>
    </div>
  );
}
